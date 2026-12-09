import express from 'express';
import { protect, restrictTo } from '../middleware/authMiddleware.js';
import {
  submitChefApplication,
  listChefApplications,
  approveChefApplication,
  rejectChefApplication,
} from '../controllers/chefApplicationController.js';

export const publicChefRoutes = express.Router();
publicChefRoutes.post('/apply', protect, restrictTo('customer'), submitChefApplication);

export const adminChefRoutes = express.Router();
adminChefRoutes.use(protect, restrictTo('admin'));
adminChefRoutes.get('/', listChefApplications);
adminChefRoutes.patch('/:id/approve', approveChefApplication);
adminChefRoutes.patch('/:id/reject', rejectChefApplication);
