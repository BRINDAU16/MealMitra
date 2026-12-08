import crypto from 'crypto';
import Razorpay from 'razorpay';
import Order from '../models/Order.js';
import Cart from '../models/Cart.js';
import Meal from '../models/Meal.js';
import User from '../models/User.js';

const getRazorpay = () => {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    const error = new Error('Razorpay test keys are not configured on the server.');
    error.statusCode = 503;
    throw error;
  }

  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

// Create pending MealMitra orders and a matching Razorpay order.
export const createRazorpayOrder = async (req, res, next) => {
  try {
    const { deliveryAddress, paymentMethod } = req.body;
    const validMethods = ['razorpay'];

    if (!deliveryAddress || !validMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: 'A delivery address and valid online payment method are required.',
      });
    }

    const requiredFields = ['fullName', 'phone', 'line1', 'city', 'state', 'pincode'];
    for (const field of requiredFields) {
      if (!String(deliveryAddress[field] || '').trim()) {
        return res.status(400).json({
          success: false,
          message: `${field} is required in delivery address.`,
        });
      }
    }

    const cart = await Cart.findOne({ user: req.user._id }).populate('items.meal');
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ success: false, message: 'Your cart is empty.' });
    }

    const chefId = cart.items[0].meal?.chef?.toString();
    if (!chefId || cart.items.some((item) => !item.meal || item.meal.chef.toString() !== chefId)) {
      return res.status(400).json({
        success: false,
        message: 'Please place separate orders for meals from different chefs.',
      });
    }

    const chef = await User.findOne({ _id: chefId, role: 'chef', isActive: true });
    if (!chef || chef.chefProfile?.isAcceptingOrders === false) {
      return res.status(400).json({
        success: false,
        message: 'This chef is currently not accepting orders.',
      });
    }

    const orderItems = [];
    for (const item of cart.items) {
      const meal = await Meal.findOne({
        _id: item.meal._id,
        isActive: true,
        isAvailable: true,
      });

      if (!meal) {
        return res.status(400).json({
          success: false,
          message: `${item.meal.name} is currently unavailable.`,
        });
      }

      if (Number(item.priceAtAdd) !== Number(meal.effectivePrice)) {
        return res.status(409).json({
          success: false,
          message: `The price of ${meal.name} has changed. Please update your cart before paying.`,
        });
      }

      const deliveryDate = new Date(item.deliveryDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (Number.isNaN(deliveryDate.getTime()) || deliveryDate < today) {
        return res.status(400).json({
          success: false,
          message: `Please select a valid future delivery date for ${meal.name}.`,
        });
      }

      if (meal.availability?.days?.length && !meal.availability.days.includes(deliveryDate.getDay())) {
        return res.status(400).json({
          success: false,
          message: `${meal.name} is not available on the selected day.`,
        });
      }

      if (!meal.availability?.slots?.includes(item.deliverySlot)) {
        return res.status(400).json({
          success: false,
          message: `Selected delivery slot for ${meal.name} is unavailable.`,
        });
      }

      orderItems.push({
        meal: meal._id,
        mealName: meal.name,
        mealImage: meal.images?.[0],
        cuisine: meal.cuisine,
        dietType: meal.dietType,
        quantity: item.quantity,
        unitPrice: meal.effectivePrice,
        deliveryDate: item.deliveryDate,
        deliverySlot: item.deliverySlot,
        specialInstructions: item.specialInstructions,
      });
    }

    const itemsByDate = new Map();
    for (const item of orderItems) {
      const dateKey = new Date(item.deliveryDate).toISOString().split('T')[0];
      if (!itemsByDate.has(dateKey)) itemsByDate.set(dateKey, []);
      itemsByDate.get(dateKey).push(item);
    }

    const orderDocuments = Array.from(itemsByDate.values()).map((items) => {
      const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
      return {
        customer: req.user._id,
        chef: chefId,
        items,
        deliveryAddress,
        payment: { method: paymentMethod, status: 'pending' },
        subtotal,
        deliveryFee: 0,
        discount: 0,
        totalAmount: subtotal,
      };
    });

    const totalRupees = orderDocuments.reduce((sum, order) => sum + order.totalAmount, 0);
    const amountInPaise = Math.round(totalRupees * 100);

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise < 100) {
      return res.status(400).json({
        success: false,
        message: 'The payment amount must be at least ₹1.',
      });
    }

    const razorpay = getRazorpay();
    const gatewayOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt: `mm_${Date.now()}`,
      notes: { customerId: req.user._id.toString() },
    });

    const orders = await Order.create(orderDocuments.map((order) => ({
      ...order,
      payment: {
        ...order.payment,
        gatewayOrderId: gatewayOrder.id,
      },
    })));

    res.status(201).json({
      success: true,
      keyId: process.env.RAZORPAY_KEY_ID,
      razorpayOrderId: gatewayOrder.id,
      amount: gatewayOrder.amount,
      currency: gatewayOrder.currency,
      orders,
    });
  } catch (error) {
    next(error);
  }
};

// Verify the Checkout signature and confirm the payment with Razorpay.
export const verifyRazorpayPayment = async (req, res, next) => {
  try {
    const {
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
    } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        success: false,
        message: 'Payment verification details are incomplete.',
      });
    }

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    const received = Buffer.from(razorpaySignature);
    const expected = Buffer.from(expectedSignature);
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
      return res.status(400).json({
        success: false,
        message: 'Payment signature verification failed.',
      });
    }

    const orders = await Order.find({
      customer: req.user._id,
      'payment.gatewayOrderId': razorpayOrderId,
      'payment.status': 'pending',
    });

    if (!orders.length) {
      return res.status(404).json({
        success: false,
        message: 'No pending MealMitra orders were found for this payment.',
      });
    }

    const razorpay = getRazorpay();
    const payment = await razorpay.payments.fetch(razorpayPaymentId);
    const expectedAmount = Math.round(
      orders.reduce((sum, order) => sum + order.totalAmount, 0) * 100
    );

    if (
      payment.order_id !== razorpayOrderId ||
      payment.amount !== expectedAmount ||
      payment.currency !== 'INR' ||
      payment.status !== 'captured'
    ) {
      return res.status(400).json({
        success: false,
        message: 'Razorpay has not confirmed a captured payment for the expected amount.',
      });
    }

    await Order.updateMany(
      {
        _id: { $in: orders.map((order) => order._id) },
        customer: req.user._id,
        'payment.status': 'pending',
      },
      {
        $set: {
          'payment.status': 'paid',
          'payment.transactionId': razorpayPaymentId,
          'payment.paidAt': new Date(),
        },
      }
    );

    const cart = await Cart.findOne({ user: req.user._id });
    if (cart) {
      cart.items = [];
      cart.appliedCoupon = undefined;
      await cart.save();
    }

    const paidOrders = await Order.find({ _id: { $in: orders.map((order) => order._id) } });

    res.status(200).json({
      success: true,
      message: 'Payment verified and order placed successfully.',
      orders: paidOrders,
    });
  } catch (error) {
    next(error);
  }
};

// Record only a failure confirmed by Razorpay. Closing Checkout is not a failure.
export const markRazorpayPaymentFailed = async (req, res, next) => {
  try {
    const { razorpayOrderId, razorpayPaymentId } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId) {
      return res.status(400).json({
        success: false,
        message: 'Razorpay order and payment IDs are required.',
      });
    }

    const orders = await Order.find({
      customer: req.user._id,
      'payment.gatewayOrderId': razorpayOrderId,
      'payment.status': 'pending',
    });

    if (!orders.length) {
      return res.status(404).json({
        success: false,
        message: 'No pending MealMitra orders were found for this payment.',
      });
    }

    const razorpay = getRazorpay();
    const payment = await razorpay.payments.fetch(razorpayPaymentId);

    if (payment.order_id !== razorpayOrderId || payment.status !== 'failed') {
      return res.status(400).json({
        success: false,
        message: 'Razorpay has not confirmed a failed payment for this order.',
      });
    }

    await Order.updateMany(
      {
        _id: { $in: orders.map((order) => order._id) },
        customer: req.user._id,
        'payment.gatewayOrderId': razorpayOrderId,
        'payment.status': 'pending',
      },
      { $set: { 'payment.status': 'failed' } }
    );

    return res.status(200).json({
      success: true,
      message: 'Razorpay confirmed the failed payment. You can retry from your cart.',
    });
  } catch (error) {
    next(error);
  }
};
