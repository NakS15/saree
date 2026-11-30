const mongoose = require('mongoose');
const { addonSchemaFields } = require('../config/addons');

const cartItemSchema = new mongoose.Schema({
  product:  { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, min: 1, default: 1 },
  price:    { type: Number, required: true },
  color:    String,
  addons:     addonSchemaFields,
  addonPrice: { type: Number, default: 0 },
}, { timestamps: true });

const cartSchema = new mongoose.Schema({
  user:           { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  items:          [cartItemSchema],
  subtotal:       { type: Number, default: 0 },
  couponCode:     String,
  couponDiscount: { type: Number, default: 0 },
  remindersSent:  { type: Number, default: 0 },
  lastReminderAt: Date,
}, { timestamps: true });

// A changed cart starts the abandoned-cart reminders over
cartSchema.pre('save', function (next) {
  if (this.isModified('items')) this.remindersSent = 0;
  next();
});

module.exports = mongoose.model('Cart', cartSchema);
