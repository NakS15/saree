const mongoose = require('mongoose');

const subscriberSchema = new mongoose.Schema({
  email:          { type: String, required: true, unique: true, lowercase: true, trim: true },
  isSubscribed:   { type: Boolean, default: true },
  consentAt:      { type: Date, default: Date.now },
  unsubscribedAt: Date,
  source:         { type: String, default: 'footer' },
}, { timestamps: true });

module.exports = mongoose.model('Subscriber', subscriberSchema);
