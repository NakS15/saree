const mongoose = require('mongoose');
const { giftWrapFields } = require('../config/giftWrap');

const itemSchema = new mongoose.Schema({
  product:  { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  vendor:   { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
  name:     String,
  image:    String,
  price:    Number,
  quantity: Number,
  color:    String,
  ...giftWrapFields,
}, { _id: false });

// A Razorpay payment that has been started. Lets the webhook create the order if the customer's browser never reports back.
const pendingPaymentSchema = new mongoose.Schema({
  user:            { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  razorpayOrderId: { type: String, required: true, unique: true },
  amount:          { type: Number, required: true }, // paise
  status:          { type: String, enum: ['created', 'processing', 'completed', 'failed'], default: 'created' },
  order:           { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  note:            String,

  snapshot: {
    items:          [itemSchema],
    subtotal:       Number,
    shippingCharge: Number,
    tax:            Number,
    discount:       Number,
    pointsUsed:     Number,
    pointsDiscount: Number,
    whatsappOptIn:  Boolean,
    totalAmount:    Number,
    couponId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon' },
    shippingAddress: mongoose.Schema.Types.Mixed,
    attribution:    mongoose.Schema.Types.Mixed,
    adMatch:        mongoose.Schema.Types.Mixed, // removed once the order is created
  },
}, { timestamps: true });

pendingPaymentSchema.index({ user: 1, createdAt: -1 });
// Abandoned checkouts hold a delivery address, so they are dropped after 30 days; completed and failed ones are kept as a record
pendingPaymentSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60, partialFilterExpression: { status: 'created' } });

module.exports = mongoose.model('PendingPayment', pendingPaymentSchema);
