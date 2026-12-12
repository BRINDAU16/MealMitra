import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Cart from '../models/Cart.js';
import Meal from '../models/Meal.js';
import User from '../models/User.js';
import PaymentCheckout from '../models/PaymentCheckout.js';
import { isApprovedChef } from '../middleware/authMiddleware.js';

const defaultPaymentGatewayFactory = async (keyId, keySecret) => {
  const { default: Razorpay } = await import('razorpay');
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};
let paymentGatewayFactory = defaultPaymentGatewayFactory;

// Dependency seam for focused tests; production uses the Razorpay SDK.
export const setPaymentGatewayFactory = (factory) => {
  paymentGatewayFactory = factory || defaultPaymentGatewayFactory;
};

export const validateRazorpayCredentials = (env = process.env) => {
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: keySecret } = env;
  if (
    typeof keyId !== 'string' ||
    !/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId) ||
    typeof keySecret !== 'string' ||
    keySecret.trim().length < 16 ||
    /replace|your_.*secret|placeholder/i.test(keySecret)
  ) {
    const error = new Error('Razorpay credentials are missing or invalid.');
    error.statusCode = 503;
    throw error;
  }

  if ((env.NODE_ENV || 'development') !== 'production' && !keyId.startsWith('rzp_test_')) {
    const error = new Error('Development and non-production environments require Razorpay test credentials.');
    error.statusCode = 503;
    throw error;
  }
  return { keyId, keySecret };
};

const getRazorpay = async () => {
  const { keyId, keySecret } = validateRazorpayCredentials();
  return paymentGatewayFactory(keyId, keySecret);
};

const sendError = (res, status, message) =>
  res.status(status).json({ success: false, message });

export const verifyCheckoutSignature = (orderId, paymentId, signature, secret) => {
  if (
    typeof orderId !== 'string' || !orderId ||
    typeof paymentId !== 'string' || !paymentId ||
    typeof signature !== 'string' || !/^[a-f\d]{64}$/i.test(signature) ||
    typeof secret !== 'string' || !secret
  ) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest();
  const received = Buffer.from(signature, 'hex');
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
};

const requiredAddressFields = ['fullName', 'phone', 'line1', 'city', 'state', 'pincode'];

const stableValue = (value) => {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, stableValue(value[key])])
    );
  }
  return value;
};

const checkoutPayloadHash = (deliveryAddress, cartItems, orderItems) => {
  const items = cartItems.map((item, index) => ({
    cartItemId: String(item._id),
    mealId: String(item.meal._id),
    quantity: Number(item.quantity),
    deliveryDate: new Date(item.deliveryDate).toISOString(),
    deliverySlot: item.deliverySlot,
    specialInstructions: item.specialInstructions || '',
    priceAtAdd: Number(item.priceAtAdd),
    serverUnitPrice: Number(orderItems[index].unitPrice),
  }));
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(stableValue({ deliveryAddress, items })))
    .digest('hex');
};

const customerCheckoutId = (customerId, idempotencyKey) =>
  crypto.createHash('sha256').update(`${customerId}:${idempotencyKey}`).digest('hex');

const gatewayReceiptFor = (attemptId) => `mm_${attemptId.slice(0, 36)}`;

const sendCheckout = async (attempt, res, status = 201) => {
  const orders = await Order.find({
    _id: { $in: attempt.orderIds },
    customer: attempt.customer,
  });
  if (!attempt.orderIds?.length || orders.length !== attempt.orderIds.length) {
    return sendError(res, 409, 'The saved checkout is incomplete and requires reconciliation.');
  }
  return res.status(status).json({
    success: true,
    reused: true,
    keyId: attempt.keyId,
    razorpayOrderId: attempt.gatewayOrderId,
    amount: attempt.amount,
    currency: attempt.currency,
    orders,
  });
};

const recoverGatewayAssociation = async (attempt) => {
  if (!attempt.orderIds?.length) return false;
  if (!attempt.gatewayOrderId && attempt.gatewayRequestStarted && attempt.receipt) {
    // Razorpay treats receipt as a unique create idempotency value. Fetching by
    // receipt lets a retry recover a gateway order whose create response timed out.
    const razorpay = await getRazorpay();
    const result = await razorpay.orders.all({ receipt: attempt.receipt, count: 100 });
    const matches = (result?.items || []).filter((item) => item.receipt === attempt.receipt);
    if (matches.length !== 1) return false;
    const [gatewayOrder] = matches;
    if (gatewayOrder.amount !== attempt.amount || gatewayOrder.currency !== 'INR') return false;
    attempt.gatewayOrderId = gatewayOrder.id;
    await attempt.save();
  }
  if (!attempt.gatewayOrderId) return false;
  await Order.updateMany(
    {
      _id: { $in: attempt.orderIds },
      customer: attempt.customer,
      'payment.method': 'razorpay',
      $or: [
        { 'payment.gatewayOrderId': { $exists: false } },
        { 'payment.gatewayOrderId': null },
        { 'payment.gatewayOrderId': attempt.gatewayOrderId },
      ],
    },
    { $set: { 'payment.gatewayOrderId': attempt.gatewayOrderId } }
  );
  const orders = await Order.find({
    _id: { $in: attempt.orderIds },
    customer: attempt.customer,
    'payment.method': 'razorpay',
  });
  if (
    orders.length !== attempt.orderIds.length ||
    orders.some((order) => order.payment.gatewayOrderId !== attempt.gatewayOrderId)
  ) return false;
  attempt.state = 'ready';
  await attempt.save();
  return true;
};

const existingCheckout = async (attempt, payloadHash, res) => {
  if (attempt.payloadHash !== payloadHash) {
    return sendError(res, 409, 'This idempotency key was already used for a different checkout payload.');
  }
  if (attempt.state === 'ready') return sendCheckout(attempt, res, 200);
  if (attempt.state === 'creating') {
    if ((attempt.gatewayOrderId || attempt.gatewayRequestStarted) && await recoverGatewayAssociation(attempt)) {
      return sendCheckout(attempt, res, 200);
    }
    return sendError(res, 409, 'Checkout creation is still being processed. Retry this key shortly.');
  }
  return null;
};

// Create local pending orders first, then attach one Razorpay order. Compensating
// deletes prevent partial local orders from being exposed if either operation fails.
export const createRazorpayOrder = async (req, res, next) => {
  let localOrderIds = [];
  let attempt;
  let ownsCreation = false;
  try {
    const { deliveryAddress, paymentMethod } = req.body || {};
    if (!deliveryAddress || paymentMethod !== 'razorpay') {
      return sendError(res, 400, 'A delivery address and Razorpay payment method are required.');
    }
    for (const field of requiredAddressFields) {
      if (typeof deliveryAddress[field] !== 'string' || !deliveryAddress[field].trim()) {
        return sendError(res, 400, `${field} is required in delivery address.`);
      }
    }

    const idempotencyKey = req.get?.('Idempotency-Key') || req.headers?.['idempotency-key'];
    if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
      return sendError(res, 400, 'A valid Idempotency-Key header is required.');
    }
    const { keyId } = validateRazorpayCredentials();
    const razorpay = await getRazorpay();

    const cart = await Cart.findOne({ user: req.user._id }).populate('items.meal');
    if (!cart || cart.items.length === 0) return sendError(res, 400, 'Your cart is empty.');

    const chefId = cart.items[0].meal?.chef?.toString();
    if (!chefId || cart.items.some((item) => !item.meal || item.meal.chef.toString() !== chefId)) {
      return sendError(res, 400, 'Please place separate orders for meals from different chefs.');
    }

    const chef = await User.findOne({ _id: chefId, isActive: true });
    if (!isApprovedChef(chef) || chef.chefProfile?.isAcceptingOrders === false) {
      return sendError(res, 400, 'This chef is currently not accepting orders.');
    }

    const orderItems = [];
    for (const item of cart.items) {
      const meal = await Meal.findOne({ _id: item.meal._id, isActive: true, isAvailable: true });
      if (!meal) return sendError(res, 400, `${item.meal.name} is currently unavailable.`);

      const deliveryDate = new Date(item.deliveryDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (Number.isNaN(deliveryDate.getTime()) || deliveryDate < today) {
        return sendError(res, 400, `Please select a valid future delivery date for ${meal.name}.`);
      }
      if (meal.availability?.days?.length && !meal.availability.days.includes(deliveryDate.getDay())) {
        return sendError(res, 400, `${meal.name} is not available on the selected day.`);
      }
      if (!meal.availability?.slots?.includes(item.deliverySlot)) {
        return sendError(res, 400, `Selected delivery slot for ${meal.name} is unavailable.`);
      }
      if (Number(item.priceAtAdd) !== Number(meal.effectivePrice)) {
        return sendError(res, 409, `The price of ${meal.name} has changed. Please update your cart before paying.`);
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
      const key = new Date(item.deliveryDate).toISOString().slice(0, 10);
      if (!itemsByDate.has(key)) itemsByDate.set(key, []);
      itemsByDate.get(key).push(item);
    }
    const orderDocuments = Array.from(itemsByDate.values()).map((items) => {
      const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
      return {
        customer: req.user._id,
        chef: chefId,
        items,
        deliveryAddress,
        payment: { method: 'razorpay', status: 'pending' },
        subtotal,
        deliveryFee: 0,
        discount: 0,
        totalAmount: subtotal,
      };
    });
    const totalAmount = orderDocuments.reduce((sum, order) => sum + order.totalAmount, 0);
    const amountInPaise = Math.round(totalAmount * 100);
    if (!Number.isFinite(totalAmount) || !Number.isSafeInteger(amountInPaise) || amountInPaise < 100) {
      return sendError(res, 400, 'The payment amount must be at least ₹1 and within supported limits.');
    }

    const payloadHash = checkoutPayloadHash(deliveryAddress, cart.items, orderItems);
    const attemptId = customerCheckoutId(req.user._id, idempotencyKey);
    attempt = await PaymentCheckout.findById(attemptId);
    if (attempt) {
      const existingResult = await existingCheckout(attempt, payloadHash, res);
      if (existingResult !== null) return existingResult;
      // Failed means local persistence failed before any gateway request began.
      attempt = await PaymentCheckout.findOneAndUpdate(
        { _id: attemptId, customer: req.user._id, payloadHash, state: 'failed', gatewayRequestStarted: false },
        { $set: { state: 'creating', orderIds: [], gatewayOrderId: undefined, receipt: gatewayReceiptFor(attemptId), amount: undefined, currency: undefined, keyId, cartItemIds: cart.items.map((item) => String(item._id)) } },
        { new: true }
      );
      if (!attempt) {
        const latest = await PaymentCheckout.findById(attemptId);
        if (latest) {
          const existingResult = await existingCheckout(latest, payloadHash, res);
          if (existingResult !== null) return existingResult;
        }
        return sendError(res, 409, 'Checkout creation could not be reserved. Retry this key.');
      }
      ownsCreation = true;
    } else {
      try {
        attempt = await PaymentCheckout.create({
          _id: attemptId,
          customer: req.user._id,
          idempotencyKey,
          payloadHash,
          state: 'creating',
          cartItemIds: cart.items.map((item) => String(item._id)),
          receipt: gatewayReceiptFor(attemptId),
          keyId,
        });
        ownsCreation = true;
      } catch (error) {
        if (error.code !== 11000) throw error;
        const concurrentAttempt = await PaymentCheckout.findById(attemptId);
        if (!concurrentAttempt || String(concurrentAttempt.customer) !== String(req.user._id)) {
          return sendError(res, 409, 'Checkout creation could not be reserved. Retry this key.');
        }
        const existingResult = await existingCheckout(concurrentAttempt, payloadHash, res);
        if (existingResult !== null) return existingResult;
        return sendError(res, 409, 'Checkout creation is already in progress.');
      }
    }

    // Assign IDs up front so all partial insertions can be compensated.
    const documentsWithIds = orderDocuments.map((doc) => ({ _id: new mongoose.Types.ObjectId(), ...doc }));
    localOrderIds = documentsWithIds.map((doc) => doc._id);
    attempt.orderIds = localOrderIds;
    await attempt.save();
    await Order.create(documentsWithIds);
    attempt.receipt = attempt.receipt || gatewayReceiptFor(attemptId);
    attempt.amount = amountInPaise;
    attempt.currency = 'INR';
    attempt.keyId = keyId;
    attempt.gatewayRequestStarted = true;
    await attempt.save();
    const gatewayOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt: attempt.receipt,
      notes: { customerId: String(req.user._id) },
    });

    if (
      !gatewayOrder?.id || gatewayOrder.amount !== amountInPaise || gatewayOrder.currency !== 'INR'
    ) throw new Error('Razorpay returned an invalid order response.');

    // Persist the gateway association before touching local order rows so a
    // retry can finish attaching these orders without creating another gateway order.
    attempt.gatewayOrderId = gatewayOrder.id;
    attempt.amount = amountInPaise;
    attempt.currency = 'INR';
    attempt.keyId = keyId;
    await attempt.save();

    const attached = await Order.updateMany(
      { _id: { $in: localOrderIds }, customer: req.user._id, 'payment.method': 'razorpay', 'payment.status': 'pending' },
      { $set: { 'payment.gatewayOrderId': gatewayOrder.id } }
    );
    if (attached.modifiedCount !== localOrderIds.length) {
      throw new Error('Could not associate every local order with the Razorpay order.');
    }
    const orders = await Order.find({ _id: { $in: localOrderIds }, customer: req.user._id });
    attempt.state = 'ready';
    await attempt.save();

    res.status(201).json({
      success: true,
      reused: false,
      keyId,
      razorpayOrderId: gatewayOrder.id,
      amount: amountInPaise,
      currency: 'INR',
      orders,
    });
  } catch (error) {
    // Only failures known to have happened before a gateway request are safe
    // to compensate and retry. After the request starts, retain the reservation
    // to prevent ambiguous timeouts from creating duplicate gateway orders.
    if (ownsCreation && attempt && !attempt.gatewayRequestStarted) {
      if (localOrderIds.length) {
        try { await Order.deleteMany({ _id: { $in: localOrderIds }, customer: req.user?._id, 'payment.method': 'razorpay' }); }
        catch (cleanupError) { error.cleanupError = cleanupError; }
      }
      try {
        attempt.state = 'failed';
        attempt.orderIds = [];
        await attempt.save();
      } catch (reservationError) { error.reservationError = reservationError; }
    } else if (!attempt && localOrderIds.length) {
      try { await Order.deleteMany({ _id: { $in: localOrderIds }, customer: req.user?._id, 'payment.method': 'razorpay' }); }
      catch (cleanupError) { error.cleanupError = cleanupError; }
    }
    next(error);
  }
};

const successfulResponse = async (res, orders) => {
  const checkout = await PaymentCheckout.findOne({
    customer: orders[0].customer,
    gatewayOrderId: orders[0].payment.gatewayOrderId,
    state: 'ready',
  });
  if (!checkout) {
    return sendError(res, 409, 'Payment is confirmed, but its cart cleanup record is unavailable.');
  }
  if (checkout.cartItemIds?.length) {
    await Cart.updateOne(
      { user: orders[0].customer },
      { $pull: { items: { _id: { $in: checkout.cartItemIds } } } }
    );
  }
  return res.status(200).json({
    success: true,
    message: 'Payment verified and order placed successfully.',
    orders,
  });
};

export const verifyRazorpayPayment = async (req, res, next) => {
  try {
    const {
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
    } = req.body || {};
    const { keySecret } = validateRazorpayCredentials();
    if (!verifyCheckoutSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature, keySecret)) {
      return sendError(res, 400, 'Payment signature verification failed.');
    }

    const orders = await Order.find({
      customer: req.user._id,
      'payment.gatewayOrderId': razorpayOrderId,
      'payment.method': 'razorpay',
    });
    if (!orders.length) return sendError(res, 404, 'No MealMitra orders were found for this payment.');

    if (orders.every((order) => order.payment.status === 'paid' && order.payment.transactionId === razorpayPaymentId)) {
      return successfulResponse(res, orders);
    }
    if (orders.some((order) => order.payment.status === 'paid' && order.payment.transactionId !== razorpayPaymentId)) {
      return sendError(res, 409, 'A different payment has already been applied to this order.');
    }

    const razorpay = await getRazorpay();
    const payment = await razorpay.payments.fetch(razorpayPaymentId);
    const expectedAmount = Math.round(orders.reduce((sum, order) => sum + order.totalAmount, 0) * 100);
    if (
      payment.order_id !== razorpayOrderId ||
      payment.amount !== expectedAmount ||
      payment.currency !== 'INR' ||
      payment.status !== 'captured'
    ) return sendError(res, 400, 'Razorpay has not confirmed a captured payment for the expected order, amount and currency.');

    const eligibleIds = orders
      .filter((order) => ['pending', 'failed'].includes(order.payment.status))
      .map((order) => order._id);
    if (!eligibleIds.length) return sendError(res, 409, 'These orders are not eligible for payment confirmation.');

    await Order.updateMany(
      {
        _id: { $in: eligibleIds },
        customer: req.user._id,
        'payment.gatewayOrderId': razorpayOrderId,
        'payment.method': 'razorpay',
        'payment.status': { $in: ['pending', 'failed'] },
        $or: [
          { 'payment.transactionId': { $exists: false } },
          { 'payment.transactionId': null },
          { 'payment.transactionId': razorpayPaymentId },
        ],
      },
      { $set: { 'payment.status': 'paid', 'payment.transactionId': razorpayPaymentId, 'payment.paidAt': new Date() } }
    );

    const confirmedOrders = await Order.find({ customer: req.user._id, 'payment.gatewayOrderId': razorpayOrderId, 'payment.method': 'razorpay' });
    if (!confirmedOrders.length || confirmedOrders.some((order) => order.payment.status !== 'paid' || order.payment.transactionId !== razorpayPaymentId)) {
      return sendError(res, 409, 'Payment is captured but order confirmation is still being reconciled. Please retry verification.');
    }
    return successfulResponse(res, confirmedOrders);
  } catch (error) {
    next(error);
  }
};

// A failed attempt is not terminal: keep the local order retryable. The browser
// callback is informational; only a later captured API result can mark it paid.
export const markRazorpayPaymentFailed = async (req, res, next) => {
  try {
    const { razorpayOrderId, razorpayPaymentId } = req.body || {};
    if (typeof razorpayOrderId !== 'string' || typeof razorpayPaymentId !== 'string') {
      return sendError(res, 400, 'Razorpay order and payment IDs are required.');
    }
    const orders = await Order.find({
      customer: req.user._id,
      'payment.gatewayOrderId': razorpayOrderId,
      'payment.method': 'razorpay',
      'payment.status': { $in: ['pending', 'failed'] },
    });
    if (!orders.length) return sendError(res, 404, 'No retryable MealMitra orders were found for this payment.');
    const razorpay = await getRazorpay();
    const payment = await razorpay.payments.fetch(razorpayPaymentId);
    if (payment.order_id !== razorpayOrderId || payment.status !== 'failed') {
      return sendError(res, 400, 'Razorpay has not confirmed a failed attempt for this order.');
    }
    return res.status(200).json({ success: true, retryable: true, message: 'The payment attempt failed. You can retry payment.' });
  } catch (error) {
    next(error);
  }
};
