const mongoose = require('mongoose');

// Every change to a customer's points balance, newest first in the Rewards page
const pointsTransactionSchema = new mongoose.Schema({
  user:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  points: { type: Number, required: true }, // positive = added, negative = spent or taken back
  type:   { type: String, enum: ['earn', 'redeem', 'refund', 'reversal', 'welcome', 'referral_bonus', 'adjustment'], required: true },
  order:  { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  ref:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // the friend, for referral entries
  note:   String,
}, { timestamps: true });

pointsTransactionSchema.index({ user: 1, createdAt: -1 });
// Each order earns, spends, refunds and reverses at most once; each friend is rewarded once
pointsTransactionSchema.index({ order: 1, type: 1 }, { unique: true, partialFilterExpression: { order: { $exists: true } } });
pointsTransactionSchema.index({ ref: 1, type: 1 }, { unique: true, partialFilterExpression: { ref: { $exists: true } } });

module.exports = mongoose.model('PointsTransaction', pointsTransactionSchema);
