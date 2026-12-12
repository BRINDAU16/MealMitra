
import Order from '../models/Order.js';
import Cart from '../models/Cart.js';
import Meal from '../models/Meal.js';
import User from '../models/User.js';
import { isApprovedChef } from '../middleware/authMiddleware.js';

// Place an order using the logged-in customer's cart

export const placeOrder = async (req, res, next) => {
  try {
    const { deliveryAddress, paymentMethod } = req.body;

    if (!deliveryAddress || !paymentMethod) {
      return res.status(400).json({
        success: false,
        message: 'Delivery address and payment method are required',
      });
    }

    const requiredAddressFields = [
      'fullName', 'phone', 'line1', 'city', 'state', 'pincode',
    ];

    for (const field of requiredAddressFields) {
      if (!String(deliveryAddress[field] || '').trim()) {
        return res.status(400).json({
          success: false,
          message: `${field} is required in delivery address`,
        });
      }
    }

    // Online payments must use the dedicated server-verified Razorpay flow.
    // This endpoint is intentionally COD-only so a client cannot submit an
    // unpaid placeholder payment method and create a fulfillable order.
    if (paymentMethod !== 'cod') {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment method',
      });
    }

    const cart = await Cart.findOne({ user: req.user._id })
      .populate('items.meal');

    if (!cart || cart.items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Your cart is empty',
      });
    }

    const chefId = cart.items[0].meal?.chef?.toString();

    if (!chefId || cart.items.some(
      (item) => !item.meal || item.meal.chef.toString() !== chefId
    )) {
      return res.status(400).json({
        success: false,
        message: 'Please place separate orders for meals from different chefs',
      });
    }

    const chef = await User.findOne({ _id: chefId, isActive: true });

    if (!isApprovedChef(chef) || chef.chefProfile?.isAcceptingOrders === false) {
      return res.status(400).json({
        success: false,
        message: 'This chef is currently not accepting orders',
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
          message: `${item.meal.name} is currently unavailable`,
        });
      }

      const deliveryDate = new Date(item.deliveryDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (Number.isNaN(deliveryDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: `Invalid delivery date for ${meal.name}`,
        });
      }

      if (deliveryDate < today) {
        return res.status(400).json({
          success: false,
          message: `Delivery date for ${meal.name} is in the past`,
        });
      }

      if (
        meal.availability?.days?.length &&
        !meal.availability.days.includes(deliveryDate.getDay())
      ) {
        return res.status(400).json({
          success: false,
          message: `${meal.name} is not available on the selected day`,
        });
      }

      if (!meal.availability?.slots?.includes(item.deliverySlot)) {
        return res.status(400).json({
          success: false,
          message: `Selected delivery slot for ${meal.name} is unavailable`,
        });
      }

      // Ask the customer to review the cart if the meal price has changed.
      if (Number(item.priceAtAdd) !== Number(meal.effectivePrice)) {
        return res.status(409).json({
          success: false,
          message: `The price of ${meal.name} has changed. Please update your cart before placing the order.`,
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

    // Group cart items by delivery date.
    const itemsByDate = new Map();

    for (const item of orderItems) {
      const dateKey = new Date(item.deliveryDate)
        .toISOString()
        .split('T')[0];

      if (!itemsByDate.has(dateKey)) {
        itemsByDate.set(dateKey, []);
      }

      itemsByDate.get(dateKey).push(item);
    }

    // Create one separate order for each delivery date.
    const orderDocuments = Array.from(itemsByDate.values()).map(
      (items) => {
        const subtotal = items.reduce(
          (sum, item) => sum + item.unitPrice * item.quantity,
          0
        );

        const deliveryFee = 0;
        const discount = 0;

        return {
          customer: req.user._id,
          chef: chefId,
          items,
          deliveryAddress,
          payment: {
            method: paymentMethod,
            status: 'pending',
          },
          subtotal,
          deliveryFee,
          discount,
          totalAmount: subtotal + deliveryFee - discount,
        };
      }
    );

    const orders = await Order.create(orderDocuments);

    // Clear the cart only after all orders have been created.
    cart.items = [];
    cart.appliedCoupon = undefined;
    await cart.save();

    res.status(201).json({
      success: true,
      message: 'Orders placed successfully',
      count: orders.length,
      orders,
    });
  } catch (error) {
    next(error);
  }
};


// Get all orders belonging to the logged-in customer
export const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ customer: req.user._id })
      .populate('chef', 'name email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    next(error);
  }
};

// Get a single order by ID
export const getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('customer', 'name email phone')
      .populate('chef', 'name email');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    const isOwner = order.customer._id.toString() === req.user._id.toString();
    const isChef = order.chef._id.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isChef && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to view this order',
      });
    }

    res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    next(error);
  }
};

// Get orders assigned to the logged-in chef
export const getChefOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({
      chef: req.user._id,
      $or: [
        { 'payment.method': { $ne: 'razorpay' } },
        { 'payment.method': 'razorpay', 'payment.status': 'paid' },
      ],
    })
      .populate('customer', 'name email phone')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    next(error);
  }
};

// Update order status (chef/admin)
export const updateOrderStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    const validStatuses = [
      'confirmed',
      'preparing',
      'out_for_delivery',
      'delivered',
    ];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order status',
      });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    if (
      req.user.role !== 'admin' &&
      order.chef.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to update this order',
      });
    }

    const allowedTransitions = {
      pending: ['confirmed'],
      confirmed: ['preparing'],
      preparing: ['out_for_delivery'],
      out_for_delivery: ['delivered'],
    };

    if (!allowedTransitions[order.status]?.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot change order status from ${order.status} to ${status}`,
      });
    }

    if (order.payment?.method === 'razorpay' && order.payment.status !== 'paid') {
      return res.status(409).json({
        success: false,
        message: 'Online orders can only be confirmed after payment is captured.',
      });
    }

    // Guard the transition against concurrent status/payment changes.
    const updateFilter = {
      _id: order._id,
      status: order.status,
      $or: [
        { 'payment.method': { $ne: 'razorpay' } },
        { 'payment.method': 'razorpay', 'payment.status': 'paid' },
      ],
    };
    const updatedOrder = await Order.findOneAndUpdate(
      updateFilter,
      {
        $set: { status },
        $push: { statusHistory: { status, changedAt: new Date() } },
      },
      { new: true, runValidators: true }
    );

    if (!updatedOrder) {
      return res.status(409).json({
        success: false,
        message: 'Order status or payment changed. Refresh and try again.',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Order status updated successfully',
      order: updatedOrder,
    });
  } catch (error) {
    next(error);
  }
};

// Cancel an order (customer)
export const cancelOrder = async (req, res, next) => {
  try {
    const order = await Order.findOne({
      _id: req.params.id,
      customer: req.user._id,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found',
      });
    }

    if (order.payment?.method === 'razorpay' && order.payment.status === 'paid') {
      return res.status(409).json({
        success: false,
        message: 'Paid online orders require refund handling before cancellation. Please contact support.',
      });
    }

    if (!['pending', 'confirmed'].includes(order.status)) {
      return res.status(400).json({
        success: false,
        message: 'This order can no longer be cancelled',
      });
    }

    order.status = 'cancelled';
    order.cancellationReason = req.body.reason || 'Cancelled by customer';
    await order.save();

    res.status(200).json({
      success: true,
      message: 'Order cancelled successfully',
      order,
    });
  } catch (error) {
    next(error);
  }
};


// Submit a review for a delivered order
export const submitOrderReview = async (req, res, next) => {
  try {
    const { rating, comment = '' } = req.body;

    const numericRating = Number(rating);

    if (
      !Number.isInteger(numericRating) ||
      numericRating < 1 ||
      numericRating > 5
    ) {
      return res.status(400).json({
        success: false,
        message: 'Rating must be a whole number between 1 and 5',
      });
    }

    if (typeof comment !== 'string' || comment.trim().length > 500) {
      return res.status(400).json({
        success: false,
        message: 'Review comment cannot exceed 500 characters',
      });
    }

    const order = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        customer: req.user._id,
        status: 'delivered',
        review: { $exists: false },
      },
      {
        $set: {
          review: {
            rating: numericRating,
            comment: comment.trim(),
            reviewedAt: new Date(),
          },
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!order) {
      const existingOrder = await Order.findOne({
        _id: req.params.id,
        customer: req.user._id,
      });

      if (!existingOrder) {
        return res.status(404).json({
          success: false,
          message: 'Order not found',
        });
      }

      if (existingOrder.status !== 'delivered') {
        return res.status(400).json({
          success: false,
          message: 'You can review an order only after it is delivered',
        });
      }

      return res.status(400).json({
        success: false,
        message: 'You have already reviewed this order',
      });
    }

    res.status(201).json({
      success: true,
      message: 'Review submitted successfully',
      order,
    });
  } catch (error) {
    next(error);
  }
};


// Get genuine customer reviews for the homepage
export const getPublicReviews = async (req, res, next) => {
  try {
    const orders = await Order.find({
      status: 'delivered',
      'review.rating': { $exists: true },
      'review.comment': { $nin: ['', null] },
    })
      .populate('customer', 'name')
      .select('review customer items.mealName')
      .sort({ 'review.reviewedAt': -1 })
      .limit(6);

    const reviews = orders.map((order) => ({
      _id: order._id,
      name: order.customer?.name || 'MealMitra Customer',
      rating: order.review.rating,
      comment: order.review.comment,
      reviewedAt: order.review.reviewedAt,
      mealName: order.items?.[0]?.mealName || 'Homemade meal',
    }));

    res.status(200).json({
      success: true,
      count: reviews.length,
      reviews,
    });
  } catch (error) {
    next(error);
  }
};
