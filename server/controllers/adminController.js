import User from '../models/User.js';
import Meal from '../models/Meal.js';
import Order from '../models/Order.js';
import Subscription from '../models/Subscription.js';

// Dashboard counts and recent activity for the admin.
export const getAdminSummary = async (req, res, next) => {
  try {
    const [
      customers,
      chefs,
      meals,
      orders,
      subscriptions,
      pendingChefs,
      recentOrders,
    ] = await Promise.all([
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'chef' }),
      Meal.countDocuments({ isActive: true }),
      Order.countDocuments(),
      Subscription.countDocuments(),
      User.countDocuments({ role: 'chef', 'chefProfile.isVerified': false }),
      Order.find()
        .populate('customer', 'name')
        .populate('chef', 'name')
        .sort({ createdAt: -1 })
        .limit(5),
    ]);

    res.json({
      success: true,
      summary: { customers, chefs, meals, orders, subscriptions, pendingChefs },
      recentOrders,
    });
  } catch (error) {
    next(error);
  }
};

// List users without returning password or private authentication fields.
export const getAdminUsers = async (req, res, next) => {
  try {
    const filter = {};
    if (['customer', 'chef', 'admin'].includes(req.query.role)) {
      filter.role = req.query.role;
    }

    const users = await User.find(filter)
      .select('name email phone role isActive chefProfile.isVerified createdAt')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: users.length, users });
  } catch (error) {
    next(error);
  }
};

// Admin can enable or disable customer and chef accounts.
export const updateUserStatus = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user || !['customer', 'chef'].includes(user.role)) {
      return res.status(404).json({ success: false, message: 'Customer or chef not found.' });
    }

    user.isActive = !user.isActive;
    await user.save();

    res.json({
      success: true,
      message: user.isActive ? 'Account activated.' : 'Account deactivated.',
      user: { _id: user._id, name: user.name, isActive: user.isActive },
    });
  } catch (error) {
    next(error);
  }
};

// Verify or unverify a chef.
export const updateChefVerification = async (req, res, next) => {
  try {
    const chef = await User.findOne({ _id: req.params.id, role: 'chef' });

    if (!chef) {
      return res.status(404).json({ success: false, message: 'Chef not found.' });
    }

    chef.chefProfile = chef.chefProfile || {};
    chef.chefProfile.isVerified = !chef.chefProfile.isVerified;
    await chef.save();

    res.json({
      success: true,
      message: chef.chefProfile.isVerified ? 'Chef verified.' : 'Chef verification removed.',
      chef: { _id: chef._id, name: chef.name, isVerified: chef.chefProfile.isVerified },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminOrders = async (req, res, next) => {
  try {
    const orders = await Order.find()
      .populate('customer', 'name email')
      .populate('chef', 'name email')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ success: true, count: orders.length, orders });
  } catch (error) {
    next(error);
  }
};

export const getAdminSubscriptions = async (req, res, next) => {
  try {
    const subscriptions = await Subscription.find()
      .populate('customer', 'name email')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ success: true, count: subscriptions.length, subscriptions });
  } catch (error) {
    next(error);
  }
};
