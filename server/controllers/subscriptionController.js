
import Subscription from '../models/Subscription.js';
import Order from '../models/Order.js';

const validateAddress = (address) => {
  const requiredFields = [
    'fullName', 'phone', 'line1', 'city', 'state', 'pincode',
  ];

  if (!address) return false;

  return requiredFields.every(
    (field) => String(address[field] || '').trim()
  );
};

const validPlans = ['daily', 'weekly', 'monthly'];

const validSlots = [
  'Breakfast (7am–10am)',
  'Lunch (12pm–2pm)',
  'Evening Snack (4pm–6pm)',
  'Dinner (7pm–9pm)',
];

// 1. CREATE SUBSCRIPTION
export const createSubscription = async (req, res, next) => {
  try {
    const {
      plan,
      dietPreference = 'any',
      preferredSlots = [],
      preferredDays = [],
      budgetPerMeal,
      startDate,
      deliveryAddress,      
    } = req.body;

    if (
      !plan || !startDate || !deliveryAddress) {
      return res.status(400).json({
        success: false,
        message: 'Please provide the plan, start date, and delivery address.',
      });
    }

    if (!validPlans.includes(plan)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subscription plan.',
      });
    }

    if (!['any', 'veg', 'non-veg', 'vegan'].includes(dietPreference)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid food preference.',
      });
    }

    if (
      !Array.isArray(preferredSlots) ||
      !preferredSlots.every((slot) => validSlots.includes(slot))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid delivery slot preferences.',
      });
    }

    if (
      !Array.isArray(preferredDays) ||
      !preferredDays.every(
        (day) => Number.isInteger(day) && day >= 0 && day <= 6
      )
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid delivery day preferences.',
      });
    }


    if (!validateAddress(deliveryAddress)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a complete delivery address.',
      });
    }

    const parsedStartDate = new Date(startDate);

    if (Number.isNaN(parsedStartDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid subscription start date.',
      });
    }

    parsedStartDate.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (parsedStartDate < today) {
      return res.status(400).json({
        success: false,
        message: 'Subscription cannot start in the past.',
      });
    }

    let parsedBudget = null;

    if (budgetPerMeal !== '' && budgetPerMeal !== undefined && budgetPerMeal !== null) {
      parsedBudget = Number(budgetPerMeal);

      if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
        return res.status(400).json({
          success: false,
          message: 'Budget per meal must be a valid non-negative number.',
        });
      }
    }

    const durationDays = {
      daily: 1,
      weekly: 7,
      monthly: 30,
    }[plan];

    const endDate = new Date(parsedStartDate);
    endDate.setDate(endDate.getDate() + durationDays - 1);

    const subscription = await Subscription.create({
      customer: req.user._id,
      plan,
      dietPreference,
      preferredSlots,
      preferredDays,
      budgetPerMeal: parsedBudget,
      startDate: parsedStartDate,
      endDate,
      status: 'active',
      payment: {
        status: 'pending',
      },
      deliveryAddress: {
        fullName: deliveryAddress.fullName.trim(),
        phone: deliveryAddress.phone.trim(),
        line1: deliveryAddress.line1.trim(),
        line2: deliveryAddress.line2?.trim() || '',
        landmark: deliveryAddress.landmark?.trim() || '',
        city: deliveryAddress.city.trim(),
        state: deliveryAddress.state.trim(),
        pincode: deliveryAddress.pincode.trim(),
      },
    });

    res.status(201).json({
      success: true,
      message: 'Flexible meal subscription created successfully.',
      subscription,
    });
  } catch (error) {
    next(error);
  }
};

// 2. GET CUSTOMER SUBSCRIPTIONS
export const getMySubscriptions = async (req, res, next) => {
  try {
    const subscriptions = await Subscription.find({
      customer: req.user._id,
    }).populate('generatedOrders');

    res.status(200).json({
      success: true,
      count: subscriptions.length,
      subscriptions,
    });
  } catch (error) {
    next(error);
  }
};

// 3. GET SINGLE SUBSCRIPTION
export const getSubscriptionById = async (req, res, next) => {
  try {
    const subscription = await Subscription.findById(req.params.id)
      .populate('customer', 'name email phone')
      .populate('generatedOrders');

    if (!subscription) {
      return res.status(404).json({
        success: false,
        message: 'Subscription not found.',
      });
    }

    const isOwner =
      subscription.customer._id.toString() === req.user._id.toString();

    const isAssignedChef = subscription.generatedOrders.some(
      (order) => order.chef?.toString() === req.user._id.toString()
    );

    if (!isOwner && !isAssignedChef && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to view this subscription.',
      });
    }

    res.status(200).json({
      success: true,
      subscription,
    });
  } catch (error) {
    next(error);
  }
};

// 4. PAUSE SUBSCRIPTION
export const pauseSubscription = async (req, res, next) => {
  try {
    const subscription = await Subscription.findOne({
      _id: req.params.id,
      customer: req.user._id,
    });

    if (!subscription) {
      return res.status(404).json({
        success: false,
        message: 'Subscription not found.',
      });
    }

    if (subscription.status !== 'active') {
      return res.status(400).json({
        success: false,
        message: 'Only active subscriptions can be paused.',
      });
    }

    if (req.body.resumeDate) {
      const resumeDate = new Date(req.body.resumeDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (
        Number.isNaN(resumeDate.getTime()) ||
        resumeDate <= today ||
        resumeDate > subscription.endDate
      ) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid future resume date within the subscription period.',
        });
      }

      subscription.resumeDate = resumeDate;
    }

    subscription.status = 'paused';
    await subscription.save();

    res.status(200).json({
      success: true,
      message: 'Subscription paused successfully.',
      subscription,
    });
  } catch (error) {
    next(error);
  }
};

// 5. RESUME SUBSCRIPTION
export const resumeSubscription = async (req, res, next) => {
  try {
    const subscription = await Subscription.findOne({
      _id: req.params.id,
      customer: req.user._id,
    });

    if (!subscription) {
      return res.status(404).json({
        success: false,
        message: 'Subscription not found.',
      });
    }

    if (subscription.status !== 'paused') {
      return res.status(400).json({
        success: false,
        message: 'Only paused subscriptions can be resumed.',
      });
    }

    if (subscription.endDate < new Date()) {
      subscription.status = 'expired';
      await subscription.save();

      return res.status(400).json({
        success: false,
        message: 'This subscription has expired.',
      });
    }

    subscription.status = 'active';
    subscription.resumeDate = undefined;

    await subscription.save();

    res.status(200).json({
      success: true,
      message: 'Subscription resumed successfully.',
      subscription,
    });
  } catch (error) {
    next(error);
  }
};

// 6. SKIP A DELIVERY DATE
export const skipDelivery = async (req, res, next) => {
  try {
    const subscription = await Subscription.findOne({
      _id: req.params.id,
      customer: req.user._id,
    });

    if (!subscription) {
      return res.status(404).json({
        success: false,
        message: 'Subscription not found.',
      });
    }

    if (subscription.status !== 'active') {
      return res.status(400).json({
        success: false,
        message: 'Only active subscriptions can skip deliveries.',
      });
    }

    if (!req.body.date) {
      return res.status(400).json({
        success: false,
        message: 'Please provide the delivery date to skip.',
      });
    }

    const skipDate = new Date(req.body.date);

    if (Number.isNaN(skipDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid delivery date.',
      });
    }

    skipDate.setHours(0, 0, 0, 0);

    const start = new Date(subscription.startDate);
    start.setHours(0, 0, 0, 0);

    const end = new Date(subscription.endDate);
    end.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (skipDate <= today || skipDate < start || skipDate > end) {
      return res.status(400).json({
        success: false,
        message: 'You can only skip a future delivery date within the subscription period.',
      });
    }

    if (subscription.isDatePaused(skipDate)) {
      return res.status(400).json({
        success: false,
        message: 'This delivery date has already been skipped.',
      });
    }

    subscription.pausedDates.push(skipDate);
    await subscription.save();

    res.status(200).json({
      success: true,
      message: 'Delivery skipped successfully.',
      subscription,
    });
  } catch (error) {
    next(error);
  }
};

// 7. CANCEL SUBSCRIPTION
export const cancelSubscription = async (req, res, next) => {
  try {
    const subscription = await Subscription.findOne({
      _id: req.params.id,
      customer: req.user._id,
    });

    if (!subscription) {
      return res.status(404).json({
        success: false,
        message: 'Subscription not found.',
      });
    }

    if (!['active', 'paused'].includes(subscription.status)) {
      return res.status(400).json({
        success: false,
        message: 'This subscription cannot be cancelled.',
      });
    }

    const reason = String(req.body.reason || '').trim();

    if (reason.length > 300) {
      return res.status(400).json({
        success: false,
        message: 'Cancellation reason cannot exceed 300 characters.',
      });
    }

    subscription.status = 'cancelled';
    subscription.cancellationReason = reason;
    subscription.cancelledAt = new Date();

    await subscription.save();

    res.status(200).json({
      success: true,
      message: 'Subscription cancelled successfully.',
      subscription,
    });
  } catch (error) {
    next(error);
  }
};

// 8. GET CHEF SUBSCRIPTIONS
// Shows subscriptions that have generated orders assigned to this chef.
export const getChefSubscriptions = async (req, res, next) => {
  try {
    const chefOrders = await Order.find({
      chef: req.user._id,
    }).select('_id');

    const orderIds = chefOrders.map((order) => order._id);

    const subscriptions = await Subscription.find({
      generatedOrders: { $in: orderIds },
    })
      .populate('customer', 'name email phone')
      .populate('generatedOrders');

    res.status(200).json({
      success: true,
      count: subscriptions.length,
      subscriptions,
    });
  } catch (error) {
    next(error);
  }
};
