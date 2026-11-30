const mongoose = require('mongoose');

// "Notify me when it drops" sign-ups
const dropSignupSchema = new mongoose.Schema({
  drop:  { type: mongoose.Schema.Types.ObjectId, ref: 'Drop', required: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  user:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  notifiedEarly:  Date,
  notifiedLaunch: Date,
}, { timestamps: true });

dropSignupSchema.index({ drop: 1, email: 1 }, { unique: true });
dropSignupSchema.index({ drop: 1, notifiedLaunch: 1 });

module.exports = mongoose.model('DropSignup', dropSignupSchema);
