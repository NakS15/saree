const crypto = require('crypto');
const User = require('../models/User.model');
const Order = require('../models/Order.model');
const PointsTransaction = require('../models/PointsTransaction.model');
const logger = require('../config/logger');

// 1 point = ₹1. Every number here can be changed with an environment variable.
const rules = () => ({
  enabled:         process.env.LOYALTY_ENABLED !== 'false',
  earnPercent:     Number(process.env.LOYALTY_EARN_PERCENT) || 2,
  maxRedeemPercent: Number(process.env.LOYALTY_MAX_REDEEM_PERCENT) || 20,
  friendPoints:    Number(process.env.REFERRAL_FRIEND_POINTS) || 200,
  referrerPoints:  Number(process.env.REFERRAL_REFERRER_POINTS) || 200,
});

const isDuplicate = (err) => err?.code === 11000;

// Records the entry first so a retry can never add the same points twice
async function addPoints(userId, points, type, { order, ref, note } = {}) {
  if (!points) return false;
  try {
    await PointsTransaction.create({ user: userId, points, type, order, ref, note });
  } catch (err) {
    if (isDuplicate(err)) return false;
    throw err;
  }
  await User.updateOne({ _id: userId }, { $inc: { points } });
  return true;
}

// Points the customer may use on this order: their balance, capped at a share of what they're paying for
function redeemable(balance, payableSubtotal) {
  const { enabled, maxRedeemPercent } = rules();
  if (!enabled) return 0;
  return Math.max(0, Math.min(balance || 0, Math.floor((payableSubtotal * maxRedeemPercent) / 100)));
}

// Takes points only if the balance still covers them, so two checkouts can't spend the same points.
// Returns { ok, entry } where entry is the history record to link to the order once it exists.
async function spendPoints(userId, points) {
  if (!points) return { ok: true };
  const r = await User.updateOne({ _id: userId, points: { $gte: points } }, { $inc: { points: -points } });
  if (!r.modifiedCount) return { ok: false };
  const entry = await PointsTransaction.create({ user: userId, points: -points, type: 'redeem', note: 'Used at checkout' });
  return { ok: true, entry: entry._id };
}

const linkToOrder = (entryId, order) => (entryId
  ? PointsTransaction.updateOne({ _id: entryId }, { order: order._id, note: `Used on order #${order.orderNumber}` })
  : null);

async function onDelivered(order) {
  const { enabled, earnPercent, referrerPoints } = rules();
  if (!enabled) return;
  const paidForGoods = Math.max(0, order.subtotal - (order.discount || 0) - (order.pointsDiscount || 0));
  const earned = Math.floor((paidForGoods * earnPercent) / 100);
  if (await addPoints(order.user, earned, 'earn', { order: order._id, note: `Order #${order.orderNumber}` })) {
    await Order.updateOne({ _id: order._id }, { pointsEarned: earned });
  }

  // The friend who referred this customer is rewarded once, when the first order arrives
  const customer = await User.findById(order.user).select('referredBy');
  if (customer?.referredBy) {
    await addPoints(customer.referredBy, referrerPoints, 'referral_bonus', { ref: customer._id, note: 'A friend you invited received their first order' });
  }
}

async function onCancelled(order) {
  if (order.pointsUsed) await addPoints(order.user, order.pointsUsed, 'refund', { order: order._id, note: `Order #${order.orderNumber} cancelled` });
}

async function onReturned(order) {
  if (order.pointsUsed) await addPoints(order.user, order.pointsUsed, 'refund', { order: order._id, note: `Order #${order.orderNumber} returned` });
  if (order.pointsEarned) {
    // Take back what this order earned, but never below zero if the points were already spent
    const user = await User.findById(order.user).select('points');
    const back = Math.min(order.pointsEarned, Math.max(0, user?.points || 0));
    if (back) await addPoints(order.user, -back, 'reversal', { order: order._id, note: `Order #${order.orderNumber} returned` });
  }
}

// Runs the hook without letting a points problem break the order flow
const safely = (label, fn) => fn().catch((e) => logger.error(`Loyalty ${label} failed: ${e.message}`));

async function referralCodeFor(user) {
  if (user.referralCode) return user.referralCode;
  for (let i = 0; i < 5; i++) {
    const code = crypto.randomBytes(4).toString('base64url').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
    if (code.length < 6) continue;
    const r = await User.updateOne({ _id: user._id, referralCode: { $exists: false } }, { referralCode: code }).catch((e) => (isDuplicate(e) ? null : Promise.reject(e)));
    if (r?.modifiedCount) return code;
    const fresh = await User.findById(user._id).select('referralCode');
    if (fresh.referralCode) return fresh.referralCode;
  }
  throw new Error('Could not create a referral code');
}

// Called at sign-up with the code from the invite link
async function applyReferral(newUser, code) {
  const { enabled, friendPoints } = rules();
  if (!enabled || !code || typeof code !== 'string') return;
  const referrer = await User.findOne({ referralCode: code.trim().toUpperCase() }).select('_id');
  if (!referrer || String(referrer._id) === String(newUser._id)) return;
  await User.updateOne({ _id: newUser._id, referredBy: { $exists: false } }, { referredBy: referrer._id });
  await addPoints(newUser._id, friendPoints, 'welcome', { ref: newUser._id, note: 'Welcome gift for joining through a friend' });
}

module.exports = {
  rules, addPoints, redeemable, spendPoints, linkToOrder, referralCodeFor, applyReferral,
  onDelivered: (o) => safely('delivered', () => onDelivered(o)),
  onCancelled: (o) => safely('cancelled', () => onCancelled(o)),
  onReturned: (o) => safely('returned', () => onReturned(o)),
};
