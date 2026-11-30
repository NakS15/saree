const express  = require('express');
const router   = express.Router();
const User     = require('../models/User.model');
const { protect } = require('../middleware/auth.middleware');
const ErrorResponse = require('../utils/errorResponse');

// GET /users/profile
router.get('/profile', protect, async (req, res) => {
  const user = await User.findById(req.user.id).select('-password -refreshToken');
  res.status(200).json({ success: true, data: user });
});

// PUT /users/profile
router.put('/profile', protect, async (req, res) => {
  const allowed = ['name', 'phone', 'avatar'];
  const update  = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
  // Set individual preferences so changing one doesn't reset the others
  const prefs = req.body.preferences && typeof req.body.preferences === 'object' ? req.body.preferences : {};
  for (const k of ['newsletter', 'smsAlerts', 'reminders', 'whatsapp']) if (typeof prefs[k] === 'boolean') update[`preferences.${k}`] = prefs[k];
  if (['en', 'hi'].includes(prefs.language)) update['preferences.language'] = prefs.language;
  // A new phone number has to be verified again
  if (update.phone !== undefined && update.phone !== req.user.phone) update.isPhoneVerified = false;
  const user    = await User.findByIdAndUpdate(req.user.id, update, { new: true, runValidators: true }).select('-password');
  res.status(200).json({ success: true, data: user });
});

// PUT /users/change-password
router.put('/change-password', protect, async (req, res, next) => {
  const user = await User.findById(req.user.id).select('+password');
  if (!(await user.matchPassword(req.body.currentPassword)))
    return next(new ErrorResponse('Current password is incorrect', 401));
  user.password = req.body.newPassword;
  user.refreshToken = undefined; // sign out other sessions
  await user.save();
  res.status(200).json({ success: true, message: 'Password updated' });
});

// GET /users/addresses
router.get('/addresses', protect, async (req, res) => {
  const user = await User.findById(req.user.id).select('addresses');
  res.status(200).json({ success: true, data: user.addresses });
});

// POST /users/addresses
router.post('/addresses', protect, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (req.body.isDefault) user.addresses.forEach((a) => (a.isDefault = false));
  user.addresses.push(req.body);
  await user.save();
  res.status(201).json({ success: true, data: user.addresses });
});

// DELETE /users/addresses/:addrId
router.delete('/addresses/:addrId', protect, async (req, res) => {
  const user = await User.findById(req.user.id);
  user.addresses.pull({ _id: req.params.addrId });
  await user.save();
  res.status(200).json({ success: true, data: user.addresses });
});

// GET /users/rewards: points balance, invite link and history
router.get('/rewards', protect, async (req, res) => {
  const loyalty = require('../utils/loyalty');
  const PointsTransaction = require('../models/PointsTransaction.model');
  const user = await User.findById(req.user.id).select('points referralCode');
  const code = await loyalty.referralCodeFor(user);
  const [history, invited, rewarded] = await Promise.all([
    PointsTransaction.find({ user: user._id }).sort('-createdAt').limit(50).select('points type note createdAt').lean(),
    User.countDocuments({ referredBy: user._id }),
    PointsTransaction.countDocuments({ user: user._id, type: 'referral_bonus' }),
  ]);
  const site = (process.env.SITE_URL || process.env.CLIENT_URL || '').replace(/\/$/, '');
  res.status(200).json({
    success: true,
    data: { points: user.points || 0, referralCode: code, referralLink: `${site}/register?ref=${code}`, invited, rewarded, history, rules: loyalty.rules() },
  });
});

module.exports = router;
