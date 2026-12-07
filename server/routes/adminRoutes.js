import express from 'express';
import {
  getAdminSummary,
  getAdminUsers,
  updateUserStatus,
  updateChefVerification,
  getAdminOrders,
  getAdminSubscriptions,
} from '../controllers/adminController.js';
import { protect, restrictTo } from '../middleware/authMiddleware.js';

const router = express.Router();

// Every admin endpoint requires a valid login and the admin role.
router.use(protect, restrictTo('admin'));

router.get('/summary', getAdminSummary);
router.get('/users', getAdminUsers);
router.patch('/users/:id/status', updateUserStatus);
router.patch('/chefs/:id/verification', updateChefVerification);
router.get('/orders', getAdminOrders);
router.get('/subscriptions', getAdminSubscriptions);

export default router;
