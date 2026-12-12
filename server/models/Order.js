import mongoose from 'mongoose';

const { Schema } = mongoose;

// ---------------------------------------------------------------------------
// Sub-schema: snapshot of a single ordered item
// Stored as a snapshot so price/name changes after checkout don't affect history
// ---------------------------------------------------------------------------
const orderItemSchema = new Schema(
  {
    meal: {
      type: Schema.Types.ObjectId,
      ref: 'Meal',
      required: true,
    },
    // Snapshot fields — copied from Meal at order time
    mealName: { type: String, required: true, trim: true },
    mealImage: { type: String, trim: true },
    cuisine: { type: String, trim: true },
    dietType: {
      type: String,
      enum: ['veg', 'non-veg', 'vegan', 'jain'],
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
    },
    // Price per unit at checkout time
    unitPrice: {
      type: Number,
      required: true,
      min: [0, 'Unit price cannot be negative'],
    },
    deliveryDate: { type: Date, required: true },
    deliverySlot: {
      type: String,
      enum: [
        'Breakfast (7am–10am)',
        'Lunch (12pm–2pm)',
        'Evening Snack (4pm–6pm)',
        'Dinner (7pm–9pm)',
      ],
      required: true,
    },
    specialInstructions: { type: String, trim: true, maxlength: 200 },
  },
  { _id: true }
);

// ---------------------------------------------------------------------------
// Sub-schema: address snapshot embedded at checkout
// Stored as plain data so address edits never alter order history
// ---------------------------------------------------------------------------
const addressSnapshotSchema = new Schema(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    landmark: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
  },
  { _id: false }
);

// ---------------------------------------------------------------------------
// Sub-schema: payment details
// ---------------------------------------------------------------------------
const paymentSchema = new Schema(
  {
    method: {
      type: String,
      enum: ['cod', 'upi', 'card', 'netbanking', 'wallet', 'razorpay'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    // Gateway transaction / UTR reference (populated after payment)
    transactionId: { type: String, trim: true },
    // Razorpay order associated with this local order (online payments only).
    gatewayOrderId: { type: String, trim: true, index: true },
    paidAt: { type: Date },
  },
  { _id: false }
);

// ---------------------------------------------------------------------------
// Sub-schema: customer review for a delivered order
// ---------------------------------------------------------------------------
const reviewSchema = new Schema(
  {
    rating: {
      type: Number,
      required: true,
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating cannot exceed 5'],
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [500, 'Review cannot exceed 500 characters'],
    },
    reviewedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// ---------------------------------------------------------------------------
// Order schema
// ---------------------------------------------------------------------------

// Status progression:
// pending → confirmed → preparing → out_for_delivery → delivered
//         ↘ cancelled (from pending or confirmed only)
const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

const orderSchema = new Schema(
  {
    // Human-readable order reference  e.g. MM-20261129-0001
    orderNumber: {
      type: String,
      unique: true,
      trim: true,
    },
    customer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Order must have a customer'],
      index: true,
    },
    // Denormalised chef reference for fast chef-side queries
    // (all items in an order come from the same chef in this MVP)
    chef: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Order must have a chef'],
      index: true,
    },
    items: {
      type: [orderItemSchema],
      validate: {
        validator: (arr) => arr.length > 0,
        message: 'Order must contain at least one item',
      },
    },
    deliveryAddress: {
      type: addressSnapshotSchema,
      required: [true, 'Delivery address is required'],
    },
    payment: {
      type: paymentSchema,
      required: [true, 'Payment details are required'],
    },
    status: {
      type: String,
      enum: { values: ORDER_STATUSES, message: '{VALUE} is not a valid order status' },
      default: 'pending',
      index: true,
    },
    // Pricing breakdown
    subtotal: { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, default: 0, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    // Optional coupon that was applied
    couponCode: { type: String, trim: true, uppercase: true },
    // Timestamps for each status change (for tracking UI)
    statusHistory: [
      {
        status: { type: String, enum: ORDER_STATUSES },
        changedAt: { type: Date, default: Date.now },
        note: { type: String, trim: true },
        _id: false,
      },
    ],
    // Set when status becomes 'cancelled'
    cancellationReason: { type: String, trim: true, maxlength: 300 },
    // Linked subscription (if order was auto-generated from a subscription)
    subscription: {
      type: Schema.Types.ObjectId,
      ref: 'Subscription',
    },
    // Customer review (available after delivery)
    review: { type: reviewSchema },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ---------------------------------------------------------------------------
// Indexes
// ---------------------------------------------------------------------------
orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ chef: 1, status: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });

// ---------------------------------------------------------------------------
// Pre-validate hook: generate orderNumber if not set
// Uses a timestamp + random suffix — collision-safe for concurrent creates.
// (Sequential display numbers are computed at the API layer when needed.)
// ---------------------------------------------------------------------------
orderSchema.pre('validate', function (next) {
  if (this.isNew && !this.orderNumber) {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.floor(Math.random() * 90000) + 10000; // 5-digit random
    this.orderNumber = `MM-${datePart}-${random}`;
  }
  next();
});

// ---------------------------------------------------------------------------
// Pre-save hook: append to statusHistory whenever status changes
// ---------------------------------------------------------------------------
orderSchema.pre('save', function (next) {
  if (this.isModified('status')) {
    this.statusHistory.push({ status: this.status, changedAt: new Date() });
  }
  next();
});

const Order = mongoose.model('Order', orderSchema);

export default Order;
