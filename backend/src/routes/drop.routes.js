const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Drop = require('../models/Drop.model');
const DropSignup = require('../models/DropSignup.model');
const Product = require('../models/Product.model');
const Vendor = require('../models/Vendor.model');
const { protect, authorize, optionalAuth } = require('../middleware/auth.middleware');
const ErrorResponse = require('../utils/errorResponse');
const pick = require('../utils/pick');
const { dropState, onWaitlist, launchDue } = require('../utils/drops');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CARD = 'name slug price compareAtPrice images rating numReviews stock attributes isFeatured isTrending status';
const EDITABLE = ['name', 'description', 'heroImage', 'launchAt', 'earlyAccessAt'];

const publicDrop = (d, extra = {}) => ({
  _id: d._id, name: d.name, slug: d.slug, description: d.description, heroImage: d.heroImage,
  launchAt: d.launchAt, earlyAccessAt: d.earlyAccessAt, state: dropState(d), ...extra,
});

// GET /drops: upcoming drops (soonest first) and past drops (newest first)
router.get('/', async (req, res) => {
  await launchDue();
  const now = new Date();
  const [upcoming, past] = await Promise.all([
    Drop.find({ launchedAt: null, launchAt: { $gt: now } }).sort('launchAt').limit(10).lean(),
    Drop.find({ launchedAt: { $ne: null } }).sort('-launchAt').limit(24).lean(),
  ]);
  const counts = await Product.aggregate([
    { $match: { drop: { $in: [...upcoming, ...past].map((d) => d._id) }, status: { $in: ['scheduled', 'active'] } } },
    { $group: { _id: '$drop', pieces: { $sum: 1 }, available: { $sum: { $cond: [{ $gt: ['$stock', 0] }, 1, 0] } }, image: { $first: { $arrayElemAt: ['$images.url', 0] } } } },
  ]);
  const byDrop = Object.fromEntries(counts.map((c) => [String(c._id), c]));
  const shape = (d, isPast) => publicDrop(d, {
    pieces: byDrop[String(d._id)]?.pieces || 0,
    ...(isPast && { soldOut: (byDrop[String(d._id)]?.available || 0) === 0, coverImage: d.heroImage || byDrop[String(d._id)]?.image }),
  });
  res.status(200).json({ success: true, serverTime: now, data: { upcoming: upcoming.map((d) => shape(d, false)), past: past.map((d) => shape(d, true)) } });
});

// ─── Designer's drop manager ─────────────────────────────────────────────────
const myVendor = async (req, next) => {
  const vendor = await Vendor.findOne({ user: req.user.id, status: 'active' });
  if (!vendor) next(new ErrorResponse('Active seller account required', 403));
  return vendor;
};
const findMine = (vendor, id) => (mongoose.isValidObjectId(id) ? Drop.findOne({ _id: id, vendor: vendor._id }) : null);

router.get('/manage/mine', protect, authorize('vendor'), async (req, res, next) => {
  const vendor = await myVendor(req, next); if (!vendor) return;
  const drops = await Drop.find({ vendor: vendor._id }).sort('-launchAt').lean();
  const ids = drops.map((d) => d._id);
  const [waitlists, pieces] = await Promise.all([
    DropSignup.aggregate([{ $match: { drop: { $in: ids } } }, { $group: { _id: '$drop', n: { $sum: 1 } } }]),
    Product.find({ drop: { $in: ids }, status: { $ne: 'archived' } }).select('_id drop').lean(),
  ]);
  const wl = Object.fromEntries(waitlists.map((w) => [String(w._id), w.n]));
  res.status(200).json({
    success: true,
    data: drops.map((d) => ({ ...publicDrop(d), launchedAt: d.launchedAt, waitlist: wl[String(d._id)] || 0, productIds: pieces.filter((p) => String(p.drop) === String(d._id)).map((p) => p._id) })),
  });
});

router.post('/manage', protect, authorize('vendor'), async (req, res, next) => {
  const vendor = await myVendor(req, next); if (!vendor) return;
  const data = pick(req.body, EDITABLE);
  if (!data.launchAt || new Date(data.launchAt) <= new Date()) return next(new ErrorResponse('Choose a launch time in the future', 400));
  const drop = await Drop.create({ ...data, vendor: vendor._id });
  res.status(201).json({ success: true, data: drop });
});

router.put('/manage/:id', protect, authorize('vendor'), async (req, res, next) => {
  const vendor = await myVendor(req, next); if (!vendor) return;
  const drop = await findMine(vendor, req.params.id);
  if (!drop) return next(new ErrorResponse('Drop not found', 404));
  const data = pick(req.body, EDITABLE);
  if (drop.launchedAt) { delete data.launchAt; delete data.earlyAccessAt; } // past drops keep their dates
  else if (data.launchAt && new Date(data.launchAt) <= new Date()) return next(new ErrorResponse('Choose a launch time in the future', 400));
  if (data.earlyAccessAt === '' || data.earlyAccessAt === null) { drop.earlyAccessAt = undefined; delete data.earlyAccessAt; }
  Object.assign(drop, data);
  await drop.save();
  res.status(200).json({ success: true, data: drop });
});

// PUT /drops/manage/:id/products { productIds }: the pieces in this drop
router.put('/manage/:id/products', protect, authorize('vendor'), async (req, res, next) => {
  const vendor = await myVendor(req, next); if (!vendor) return;
  const drop = await findMine(vendor, req.params.id);
  if (!drop) return next(new ErrorResponse('Drop not found', 404));
  const ids = (Array.isArray(req.body.productIds) ? req.body.productIds : []).filter((id) => mongoose.isValidObjectId(id)).slice(0, 200);

  // In marketplace mode only approved pieces can be scheduled, so a drop can't skip the review
  const allowed = process.env.MARKETPLACE === 'true' ? ['active', 'scheduled'] : ['active', 'draft', 'scheduled'];
  const chosen = await Product.find({ _id: { $in: ids }, vendor: vendor._id, status: { $in: allowed }, $or: [{ drop: null }, { drop: drop._id }] }).select('_id');
  const chosenIds = chosen.map((p) => p._id);
  const launched = Boolean(drop.launchedAt);

  // Pieces taken out of an upcoming drop are published as normal
  await Product.updateMany({ drop: drop._id, _id: { $nin: chosenIds } }, { $unset: { drop: 1 }, ...(launched ? {} : { status: 'active' }) });
  await Product.updateMany({ _id: { $in: chosenIds } }, { drop: drop._id, ...(launched ? {} : { status: 'scheduled' }) });
  res.status(200).json({ success: true, data: { productIds: chosenIds, skipped: ids.length - chosenIds.length } });
});

router.delete('/manage/:id', protect, authorize('vendor'), async (req, res, next) => {
  const vendor = await myVendor(req, next); if (!vendor) return;
  const drop = await findMine(vendor, req.params.id);
  if (!drop) return next(new ErrorResponse('Drop not found', 404));
  if (drop.launchedAt) return next(new ErrorResponse('A drop that has launched stays in the archive', 400));
  await Product.updateMany({ drop: drop._id }, { $unset: { drop: 1 }, status: 'active' });
  await DropSignup.deleteMany({ drop: drop._id });
  await drop.deleteOne();
  res.status(200).json({ success: true });
});

// ─── Public drop page ────────────────────────────────────────────────────────
router.get('/:slug', optionalAuth, async (req, res, next) => {
  await launchDue();
  const drop = await Drop.findOne({ slug: String(req.params.slug) });
  if (!drop) return next(new ErrorResponse('Drop not found', 404));
  const state = dropState(drop);
  const waitlisted = await onWaitlist(drop, req.user);
  const canSee = state === 'live' || (state === 'early' && waitlisted);
  const [products, pieces] = await Promise.all([
    canSee ? Product.find({ drop: drop._id, status: { $in: ['active', 'scheduled'] } }).select(CARD).sort('-createdAt').lean() : [],
    Product.countDocuments({ drop: drop._id, status: { $in: ['active', 'scheduled'] } }),
  ]);
  res.status(200).json({ success: true, serverTime: new Date(), data: { ...publicDrop(drop), pieces, onWaitlist: waitlisted, products } });
});

// POST /drops/:slug/notify { email }: join the waitlist
router.post('/:slug/notify', optionalAuth, async (req, res, next) => {
  if (req.body.website) return res.status(200).json({ success: true, message: 'You\u2019re on the list.' }); // bot trap
  const drop = await Drop.findOne({ slug: String(req.params.slug) });
  if (!drop) return next(new ErrorResponse('Drop not found', 404));
  const email = String(req.user?.email || req.body.email || '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return next(new ErrorResponse('Please enter a valid email address', 400));
  await DropSignup.updateOne({ drop: drop._id, email }, { $setOnInsert: { drop: drop._id, email, user: req.user?._id } }, { upsert: true });
  res.status(200).json({ success: true, message: dropState(drop) === 'live' ? 'This drop is live now.' : 'You\u2019re on the list. We\u2019ll email you when it drops.' });
});

module.exports = router;
