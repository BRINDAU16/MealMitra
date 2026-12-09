
/**
 * middleware/authMiddleware.js
 *
 * Protects routes using JWT authentication and account capabilities.
 *
 * Customer capability:
 *   - Browse and order meals
 *   - Manage cart and subscriptions
 *   - Review delivered orders
 *
 * Chef capability:
 *   - Manage own meals
 *   - Manage assigned orders
 *   - Access chef dashboard
 *
 * An approved chef has BOTH customer and chef capabilities.
 */

import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// ---------------------------------------------------------------------------
// Helper: Check whether a user has approved chef capabilities
// ---------------------------------------------------------------------------
export const isApprovedChef = (user) => {
  if (!user) return false;

  // Backward compatibility for existing verified chef accounts
  if (user.role === 'chef') {
    return user.chefProfile?.isVerified === true;
  }

  // New customers who have received admin approval
  return (
    user.role === 'customer' &&
    user.chefProfile?.applicationStatus === 'approved' &&
    user.chefProfile?.isVerified === true
  );
};

// ---------------------------------------------------------------------------
// Helper: Check customer capabilities
// ---------------------------------------------------------------------------
export const isCustomer = (user) => {
  if (!user) return false;

  return user.role === 'customer' || isApprovedChef(user);
};

// ---------------------------------------------------------------------------
// protect
// ---------------------------------------------------------------------------
export const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Access denied. Please log in to continue.',
      });
    }

    const token = authHeader.split(' ')[1];

    let decoded;

    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtError) {
      if (jwtError.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          message: 'Your session has expired. Please log in again.',
        });
      }

      return res.status(401).json({
        success: false,
        message: 'Invalid token. Please log in again.',
      });
    }

    // Fetch the latest user data from MongoDB
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The account associated with this token no longer exists.',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Please contact support.',
      });
    }

    req.user = user;

    next();
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// restrictTo
//
// Checks account capabilities instead of relying only on the role field.
//
// Examples:
//   restrictTo('admin')          -> admins only
//   restrictTo('customer')       -> customers and approved chefs
//   restrictTo('chef')           -> approved chefs only
//   restrictTo('chef', 'admin')  -> approved chefs or admins
// ---------------------------------------------------------------------------
export const restrictTo = (...allowedRoles) => {
  return (req, res, next) => {
    const user = req.user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Please log in to continue.',
      });
    }

    const hasAccess = allowedRoles.some((role) => {
      if (role === 'admin') {
        return user.role === 'admin';
      }

      if (role === 'customer') {
        return isCustomer(user);
      }

      if (role === 'chef') {
        return isApprovedChef(user);
      }

      return user.role === role;
    });

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: `Access denied. This action requires one of these roles: ${allowedRoles.join(', ')}.`,
      });
    }

    next();
  };
};
