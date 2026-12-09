import mongoose from 'mongoose';
import User from '../models/User.js';

const CUISINES = new Set([
  'South Indian',
  'North Indian',
  'Maharashtrian',
  'Bengali',
  'Gujarati',
  'Punjabi',
  'Rajasthani',
  'Kerala',
  'Goan',
  'Hyderabadi',
  'Continental',
  'Chinese',
  'Other',
]);

const text = (value) => (typeof value === 'string' ? value.trim() : '');

export const validateChefApplication = (body = {}) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
  const kitchenName = text(body.kitchenName);
  const bio = text(body.description ?? body.bio);
  const fssaiLicence = text(body.fssaiLicence);

  if (kitchenName.length < 2 || kitchenName.length > 100) {
    return { error: 'Kitchen name must be between 2 and 100 characters.' };
  }

  if (bio.length < 10 || bio.length > 500) {
    return { error: 'Kitchen description must be between 10 and 500 characters.' };
  }

  if (!/^\d{14}$/.test(fssaiLicence)) {
    return { error: 'FSSAI licence must be a 14-digit number.' };
  }

  if (
    !Array.isArray(body.cuisineSpecialties) ||
    body.cuisineSpecialties.length < 1 ||
    body.cuisineSpecialties.length > 5 ||
    !body.cuisineSpecialties.every(
      (cuisine) => typeof cuisine === 'string' && CUISINES.has(cuisine.trim())
    )
  ) {
    return { error: 'Please choose 1 to 5 valid cuisine specialties.' };
  }

  if (
    !Array.isArray(body.serviceAreas) ||
    body.serviceAreas.length < 1 ||
    body.serviceAreas.length > 10 ||
    !body.serviceAreas.every((area) => /^\d{6}$/.test(text(area)))
  ) {
    return { error: 'Please provide 1 to 10 service areas as 6-digit pincodes.' };
  }

  return {
    value: {
      kitchenName,
      bio,
      fssaiLicence,
      cuisineSpecialties: [...new Set(body.cuisineSpecialties.map((item) => item.trim()))],
      serviceAreas: [...new Set(body.serviceAreas.map((area) => text(area)))],
    },
  };
};

// Apply using the authenticated customer's account. The request body is never
// used to choose a user ID, and an atomic status filter prevents duplicate
// applications from racing each other.
export const submitChefApplication = async (req, res, next) => {
  try {
    if (req.user.role !== 'customer') {
      return res.status(403).json({
        success: false,
        message: 'Only customer accounts can apply to become chefs.',
      });
    }

    const validated = validateChefApplication(req.body);
    if (validated.error) {
      return res.status(400).json({ success: false, message: validated.error });
    }

    const now = new Date();
    const { value } = validated;
    const user = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        role: 'customer',
        isActive: true,
        'chefProfile.applicationStatus': { $nin: ['pending', 'approved'] },
      },
      {
        $set: {
          'chefProfile.kitchenName': value.kitchenName,
          'chefProfile.bio': value.bio,
          'chefProfile.fssaiLicence': value.fssaiLicence,
          'chefProfile.cuisineSpecialties': value.cuisineSpecialties,
          'chefProfile.serviceAreas': value.serviceAreas,
          'chefProfile.applicationStatus': 'pending',
          'chefProfile.appliedAt': now,
          'chefProfile.reviewedAt': null,
          'chefProfile.reviewNote': '',
          'chefProfile.isVerified': false,
          'chefProfile.isAcceptingOrders': false,
        },
      },
      { new: true, runValidators: true, projection: 'name chefProfile.kitchenName chefProfile.appliedAt' }
    );

    if (!user) {
      const current = await User.findById(req.user._id).select(
        'role isActive chefProfile.applicationStatus'
      );

      if (!current || current.role !== 'customer') {
        return res.status(403).json({
          success: false,
          message: 'Only customer accounts can apply to become chefs.',
        });
      }

      return res.status(409).json({
        success: false,
        message:
          current.chefProfile?.applicationStatus === 'approved'
            ? 'Your chef application has already been approved.'
            : 'You already have a pending chef application.',
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Chef application submitted successfully. An admin will review it soon.',
      application: {
        status: 'pending',
        kitchenName: user.chefProfile.kitchenName,
        appliedAt: user.chefProfile.appliedAt,
      },
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors)[0]?.message || 'Invalid application details.',
      });
    }
    return next(error);
  }
};

export const listChefApplications = async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : 'pending';
    if (!['pending', 'approved', 'rejected', 'all'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be pending, approved, rejected or all.',
      });
    }

    const filter =
      status === 'all'
        ? { 'chefProfile.applicationStatus': { $exists: true } }
        : { 'chefProfile.applicationStatus': status };

    const applications = await User.find(filter)
      .select(
        'name email phone isActive createdAt chefProfile.kitchenName chefProfile.bio chefProfile.fssaiLicence chefProfile.cuisineSpecialties chefProfile.serviceAreas chefProfile.applicationStatus chefProfile.appliedAt chefProfile.reviewedAt chefProfile.reviewNote chefProfile.isVerified chefProfile.isAcceptingOrders'
      )
      .sort({ 'chefProfile.appliedAt': 1 });

    return res.status(200).json({
      success: true,
      count: applications.length,
      applications,
    });
  } catch (error) {
    return next(error);
  }
};

const reviewApplication = (decision) => async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ success: false, message: 'Chef application not found.' });
    }

    const note = text(req.body?.note);
    if (note.length > 300 || (decision === 'rejected' && note.length < 3)) {
      return res.status(400).json({
        success: false,
        message:
          decision === 'rejected'
            ? 'Please provide a rejection reason between 3 and 300 characters.'
            : 'Note cannot exceed 300 characters.',
      });
    }

    const user = await User.findOneAndUpdate(
      {
        _id: id,
        role: 'customer',
        isActive: true,
        'chefProfile.applicationStatus': 'pending',
      },
      {
        $set: {
          'chefProfile.applicationStatus': decision,
          'chefProfile.reviewNote': note,
          'chefProfile.reviewedAt': new Date(),
          'chefProfile.isVerified': decision === 'approved',
          'chefProfile.isAcceptingOrders': decision === 'approved',
        },
      },
      {
        new: true,
        runValidators: true,
        projection:
          'name email phone role isActive chefProfile.kitchenName chefProfile.bio chefProfile.fssaiLicence chefProfile.cuisineSpecialties chefProfile.serviceAreas chefProfile.applicationStatus chefProfile.appliedAt chefProfile.reviewedAt chefProfile.reviewNote chefProfile.isVerified chefProfile.isAcceptingOrders',
      }
    );

    if (!user) {
      const existing = await User.findById(id).select(
        'role isActive chefProfile.applicationStatus'
      );
      if (!existing || !existing.chefProfile?.applicationStatus || existing.role !== 'customer') {
        return res.status(404).json({ success: false, message: 'Chef application not found.' });
      }
      return res.status(409).json({
        success: false,
        message: existing.isActive
          ? `This application is already ${existing.chefProfile.applicationStatus}.`
          : 'This account is deactivated. Reactivate it before reviewing the application.',
      });
    }

    return res.status(200).json({
      success: true,
      message:
        decision === 'approved'
          ? `${user.name} is now an approved chef.`
          : `${user.name}'s application was rejected.`,
      application: user,
    });
  } catch (error) {
    return next(error);
  }
};

export const approveChefApplication = reviewApplication('approved');
export const rejectChefApplication = reviewApplication('rejected');
