import mongoose from 'mongoose';

const { Schema } = mongoose;

const paymentCheckoutSchema = new Schema(
  {
    // Deterministic customer-scoped identifier uses MongoDB's built-in unique
    // _id index, so concurrency protection does not depend on autoIndex.
    _id: { type: String, required: true },
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    idempotencyKey: { type: String, required: true, maxlength: 128 },
    payloadHash: { type: String, required: true, match: /^[a-f\d]{64}$/ },
    state: { type: String, enum: ['creating', 'ready', 'failed'], default: 'creating', required: true },
    cartItemIds: [{ type: String, required: true }],
    orderIds: [{ type: Schema.Types.ObjectId, ref: 'Order' }],
    gatewayOrderId: { type: String, trim: true },
    receipt: { type: String, trim: true, maxlength: 40 },
    amount: { type: Number, min: 100 },
    currency: { type: String, enum: ['INR'] },
    keyId: { type: String, trim: true },
    gatewayRequestStarted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const PaymentCheckout = mongoose.model('PaymentCheckout', paymentCheckoutSchema);

export default PaymentCheckout;
