/**
 * controllers/mealController.js
 *
 * Handles all meal-related HTTP requests for MealMitra.
 *
 * EXPORTED FUNCTIONS (one per route):
 *   getMeals            GET    /api/meals            — public: browse + filter + search
 *   getMealById         GET    /api/meals/:id         — public: single meal detail
 *   getMyMeals          GET    /api/meals/chef/my-meals — chef only: their own meals
 *   createMeal          POST   /api/meals             — chef only: add a new meal
 *   updateMeal          PUT    /api/meals/:id         — chef only: edit their meal
 *   toggleAvailability  PATCH  /api/meals/:id/availability — chef only: on/off toggle
 *   deleteMeal          DELETE /api/meals/:id         — chef only: soft-delete
 *
 * WHO CAN DO WHAT:
 *   Public (no login needed):  getMeals, getMealById
 *   Chef only:                 getMyMeals, createMeal, updateMeal,
 *                              toggleAvailability, deleteMeal
 *
 * OWNERSHIP RULE:
 *   For update, toggle and delete, the logged-in chef must OWN the meal.
 *   We compare meal.chef (ObjectId) with req.user._id.
 *   A chef cannot modify another chef's meal.
 */

import Meal from '../models/Meal.js';

// Public meal responses may include chef profile details, but must never
// include private application data such as the FSSAI licence number.
const PUBLIC_CHEF_FIELDS =
  'name chefProfile.kitchenName chefProfile.bio chefProfile.cuisineSpecialties chefProfile.serviceAreas chefProfile.averageRating chefProfile.totalRatings chefProfile.isVerified';

// ---------------------------------------------------------------------------
// Private helper: check that the logged-in chef owns this meal.
//
// MongoDB ObjectIds are objects, not plain strings, so we call .toString()
// on both before comparing them.
//
// Returns true if the chef owns the meal, false otherwise.
// ---------------------------------------------------------------------------
const isOwner = (meal, userId) => meal.chef.toString() === userId.toString();

// ---------------------------------------------------------------------------
// getMeals
//
// GET /api/meals
// Public — no login required.
//
// Supports these optional query parameters:
//   ?cuisine=South Indian
//   ?category=Lunch Thalis
//   ?dietType=veg
//   ?search=thali           (full-text search on name + description)
//   ?minPrice=50
//   ?maxPrice=200
//   ?limit=20               (max results, default 20, max 50)
//
// Only returns meals where isAvailable=true AND isActive=true —
// customers never see unavailable or soft-deleted meals.
// ---------------------------------------------------------------------------
export const getMeals = async (req, res, next) => {
  try {
    // ── 1. Build the MongoDB filter object from query parameters ─────────────
    // We always start with isAvailable + isActive so customers only see
    // meals that are live and not deleted.
    const filter = {
      isAvailable: true,
      isActive: true,
    };

    // Add optional filters only when the query param is actually provided.
    // This keeps queries fast — we only filter on what the user asked for.
    if (req.query.cuisine)  filter.cuisine  = req.query.cuisine;
    if (req.query.category) filter.category = req.query.category;
    if (req.query.dietType) filter.dietType = req.query.dietType;

    // Price range: build a $gte / $lte condition on the price field
    
      // Validate minimum price
      const minPrice = req.query.minPrice !== undefined
        ? Number(req.query.minPrice)
        : undefined;

      // Validate maximum price
      const maxPrice = req.query.maxPrice !== undefined
        ? Number(req.query.maxPrice)
        : undefined;

      if (
        (minPrice !== undefined && (!Number.isFinite(minPrice) || minPrice < 0)) ||
        (maxPrice !== undefined && (!Number.isFinite(maxPrice) || maxPrice < 0))
      ) {
        return res.status(400).json({
          success: false,
          message: 'Price filters must be valid non-negative numbers.',
        });
      }

      // Minimum price cannot exceed maximum price
      if (
        minPrice !== undefined &&
        maxPrice !== undefined &&
        minPrice > maxPrice
      ) {
        return res.status(400).json({
          success: false,
          message: 'Minimum price cannot exceed maximum price.',
        });
      }

      // Apply price filters
      if (minPrice !== undefined || maxPrice !== undefined) {
        filter.price = {};

        if (minPrice !== undefined) filter.price.$gte = minPrice;
        if (maxPrice !== undefined) filter.price.$lte = maxPrice;
      }

      // Validate result limit
      const requestedLimit = req.query.limit === undefined
        ? 20
        : Number(req.query.limit);

      if (!Number.isInteger(requestedLimit) || requestedLimit < 1) {
        return res.status(400).json({
          success: false,
          message: 'Limit must be a positive whole number.',
        });
      }

      // Never return more than 50 meals
      const limit = Math.min(requestedLimit, 50);


    // ── 2. Full-text search ──────────────────────────────────────────────────
    // The Meal model has a text index on (name, description).
    // $text: { $search: "..." } uses that index to find matching meals.
    // When a search term is provided we also score by relevance.
    if (req.query.search) {
      filter.$text = { $search: req.query.search.trim() };
    }

    // ── 3. Run the query ─────────────────────────────────────────────────────
    // .populate('chef', 'name chefProfile.kitchenName')
    //   → replaces the chef ObjectId with just the chef's name and kitchen name
    //   → customers see "by Meenakshi Iyer" on each meal card
    // .sort({ createdAt: -1 }) shows newest meals first
    // When a text search is active, we sort by relevance score instead
    const query = Meal.find(filter)
      .populate('chef', PUBLIC_CHEF_FIELDS)
      .limit(limit);

    // Sort by text score when searching, otherwise by newest first
    if (req.query.search) {
      query.sort({ score: { $meta: 'textScore' } });
    } else {
      query.sort({ createdAt: -1 });
    }

    const meals = await query;

    return res.status(200).json({
      success: true,
      count: meals.length,
      meals,
    });

  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// getMealById
//
// GET /api/meals/:id
// Public — no login required.
//
// Returns full details of a single meal.
// Also populates the chef's name and kitchen info so the detail page
// can show "Cooked by Meenakshi's Kitchen".
//
// Returns 404 if the meal does not exist or is soft-deleted.
// ---------------------------------------------------------------------------
export const getMealById = async (req, res, next) => {
  try {
    // Find the meal by its MongoDB _id
    // We also check isActive here — soft-deleted meals appear as 404
    const meal = await Meal.findOne({
      _id:      req.params.id,
      isActive: true,
    }).populate('chef', PUBLIC_CHEF_FIELDS);

    if (!meal) {
      return res.status(404).json({
        success: false,
        message: 'Meal not found.',
      });
    }

    return res.status(200).json({
      success: true,
      meal,
    });

  } catch (error) {
    // If req.params.id is not a valid ObjectId, Mongoose throws CastError
    if (error.name === 'CastError') {
      return res.status(404).json({
        success: false,
        message: 'Meal not found.',
      });
    }
    next(error);
  }
};

// ---------------------------------------------------------------------------
// getMyMeals
//
// GET /api/meals/chef/my-meals
// Protected — chef only (enforced in routes with protect + restrictTo('chef'))
//
// Returns ALL meals belonging to the logged-in chef — including unavailable
// and soft-deleted ones — so the chef can see and manage their full menu.
//
// This is intentionally different from getMeals (which hides inactive meals).
// ---------------------------------------------------------------------------
export const getMyMeals = async (req, res, next) => {
  try {
    // req.user was set by the protect middleware in Stage 4
    const meals = await Meal.find({ chef: req.user._id })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: meals.length,
      meals,
    });

  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// createMeal
//
// POST /api/meals
// Protected — chef only.
//
// Creates a new meal belonging to the logged-in chef.
//
// SECURITY: We always set chef = req.user._id in the controller.
// We never read a 'chef' field from req.body — a chef cannot create a meal
// on behalf of another chef.
// ---------------------------------------------------------------------------
export const createMeal = async (req, res, next) => {
  try {
    // ── 1. Read the allowed fields from the request body ─────────────────────
    // We destructure only the fields the Meal schema expects.
    // Any unknown fields in req.body are simply ignored.
    const {
      name,
      description,
      cuisine,
      category,
      dietType,
      ingredients,
      allergens,
      images,
      price,
      discountedPrice,
      portionSize,
      preparationTime,
      nutrition,
      availability,
    } = req.body;

    // ── 2. Basic presence check for required fields ──────────────────────────
    if (!name || !cuisine || !category || !dietType || !price) {
      return res.status(400).json({
        success: false,
        message: 'name, cuisine, category, dietType and price are required.',
      });
    }

    // ── 3. Create the meal document ──────────────────────────────────────────
    // chef is ALWAYS taken from req.user._id — never from req.body
    const meal = await Meal.create({
      chef: req.user._id,   // ← forced — cannot be overridden by the request
      name,
      description,
      cuisine,
      category,
      dietType,
      ingredients: ingredients || [],
      allergens:   allergens   || [],
      images:      images      || [],
      price,
      discountedPrice,
      portionSize,
      preparationTime,
      nutrition,
      availability,
    });

    return res.status(201).json({
      success: true,
      message: 'Meal created successfully.',
      meal,
    });

  } catch (error) {
    // Surface Mongoose validation errors (e.g. price < 1, cuisine not in enum)
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({
        success: false,
        message: messages[0],
      });
    }
    next(error);
  }
};

// ---------------------------------------------------------------------------
// updateMeal
//
// PUT /api/meals/:id
// Protected — chef only, and must own the meal.
//
// Updates allowed fields on a meal. Fields not included in the request
// body are left unchanged (we use $set via findByIdAndUpdate).
//
// SECURITY:
//   - Only the chef who created the meal can update it.
//   - The 'chef' field cannot be changed (we never pass it to the update).
// ---------------------------------------------------------------------------
export const updateMeal = async (req, res, next) => {
  try {
    // ── 1. Find the existing meal ────────────────────────────────────────────
    const meal = await Meal.findById(req.params.id);

    if (!meal || !meal.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Meal not found.',
      });
    }

    // ── 2. Ownership check ───────────────────────────────────────────────────
    if (!isOwner(meal, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You can only update your own meals.',
      });
    }

    // ── 3. Build an update object from only the allowed fields ───────────────
    // We explicitly pick fields rather than spreading req.body directly.
    // This prevents an attacker from changing the chef, isActive, ratings, etc.
    const allowedFields = [
      'name', 'description', 'cuisine', 'category', 'dietType',
      'ingredients', 'allergens', 'images', 'price', 'discountedPrice',
      'portionSize', 'preparationTime', 'nutrition', 'availability',
    ];

    const updateData = {};
    for (const field of allowedFields) {
      // Only include the field if it was actually sent in the request
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields provided to update.',
      });
    }

    // ── 4. Apply the update ──────────────────────────────────────────────────
    // new: true  → return the updated document (not the old one)
    // runValidators: true  → run Mongoose schema validation on the new values
    const updatedMeal = await Meal.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    return res.status(200).json({
      success: true,
      message: 'Meal updated successfully.',
      meal: updatedMeal,
    });

  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages[0] });
    }
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Meal not found.' });
    }
    next(error);
  }
};

// ---------------------------------------------------------------------------
// toggleAvailability
//
// PATCH /api/meals/:id/availability
// Protected — chef only, must own the meal.
//
// Flips the isAvailable flag between true and false.
// A chef uses this to temporarily stop taking orders for a meal
// without deleting it (e.g. taking Sunday off).
//
// This is PATCH (partial update) not PUT (full replacement) because
// we are changing only one field.
// ---------------------------------------------------------------------------
export const toggleAvailability = async (req, res, next) => {
  try {
    // ── 1. Find the meal ─────────────────────────────────────────────────────
    const meal = await Meal.findById(req.params.id);

    if (!meal || !meal.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Meal not found.',
      });
    }

    // ── 2. Ownership check ───────────────────────────────────────────────────
    if (!isOwner(meal, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You can only update your own meals.',
      });
    }

    // ── 3. Flip the flag ─────────────────────────────────────────────────────
    // ! operator: true → false, false → true
    meal.isAvailable = !meal.isAvailable;
    await meal.save();

    return res.status(200).json({
      success: true,
      message: `Meal is now ${meal.isAvailable ? 'available' : 'unavailable'}.`,
      isAvailable: meal.isAvailable,
      meal,
    });

  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Meal not found.' });
    }
    next(error);
  }
};

// ---------------------------------------------------------------------------
// deleteMeal
//
// DELETE /api/meals/:id
// Protected — chef only, must own the meal.
//
// SOFT DELETE: sets isActive = false instead of removing the document.
//
// WHY SOFT DELETE?
//   Past orders reference this meal's _id. If we hard-deleted the document,
//   those order records would have a dangling reference with no data behind it.
//   By keeping the document and setting isActive = false:
//   - The meal disappears from customer browse results.
//   - Existing order history still has valid, readable meal data.
//   - The chef can see it in getMyMeals (which shows all meals including inactive).
// ---------------------------------------------------------------------------

export const deleteMeal = async (req, res, next) => {
  try {
    const meal = await Meal.findById(req.params.id);

    if (!meal) {
      return res.status(404).json({
        success: false,
        message: 'Meal not found.',
      });
    }

    // Verify ownership even if the meal is already inactive.
    if (!isOwner(meal, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own meals.',
      });
    }

    // Soft delete only if it hasn't already been deleted.
    if (meal.isActive) {
      meal.isActive = false;
      await meal.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Meal removed from your menu. Order history is preserved.',
    });

  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(404).json({
        success: false,
        message: 'Meal not found.',
      });
    }

    next(error);
  }
};
