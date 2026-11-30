const Product   = require('../models/Product.model');
const Vendor    = require('../models/Vendor.model');
const APIFeatures = require('../utils/apiFeatures');
const ErrorResponse = require('../utils/errorResponse');
const pick = require('../utils/pick');
const { cloudinary } = require('../config/cloudinary');
const { recommendFor, recordView } = require('../utils/recommendations');
const { GIFT_WRAP_PRICE } = require('../config/giftWrap');
const { expandSearch } = require('../utils/fuzzySearch');
const { canShop } = require('../utils/drops');
const logger = require('../config/logger');

const VENDOR_EDITABLE = [
  'name', 'description', 'shortDescription', 'price', 'compareAtPrice', 'images', 'colors',
  'stock', 'sku', 'attributes', 'tags', 'category', 'metaTitle', 'metaDescription',
];

// ─── GET /products ────────────────────────────────────────────────────────────
exports.getProducts = async (req, res) => {
  const search = req.query.q ? await expandSearch(req.query.q) : null;
  const features = new APIFeatures(
    Product.find({ status: 'active' })
      .populate('vendor',   'businessName slug logo rating')
      .populate('category', 'name slug'),
    search ? { ...req.query, q: search.text } : req.query
  ).filter().sort().paginate();

  const products    = await features.query;
  const total       = await Product.countDocuments({ ...features.filterQuery, status: 'active' });
  const totalPages  = Math.ceil(total / (req.query.limit || 12));

  res.status(200).json({ success: true, total, totalPages, data: products, ...(search?.corrected && { searchedFor: search.corrected }) });
};

// ─── GET /products/:slug ──────────────────────────────────────────────────────
exports.getProduct = async (req, res, next) => {
  const product = await Product.findOne({ slug: req.params.slug, status: { $in: ['active', 'scheduled'] } })
    .populate('vendor',   'businessName slug logo rating totalOrders returnPolicy')
    .populate('category', 'name slug')
    .populate('drop', 'name slug launchAt earlyAccessAt launchedAt');

  // Pieces in an upcoming drop are only visible to early-access shoppers until launch
  if (!product || !(await canShop(product, req.user))) return next(new ErrorResponse('Product not found', 404));

  // Increment view count
  product.views = (product.views || 0) + 1;
  await product.save({ validateBeforeSave: false });
  if (req.user) recordView(req.user._id, product._id).catch((e) => logger.warn(`recordView failed: ${e.message}`));

  // Related products
  const related = await Product.find({
    _id:      { $ne: product._id },
    category: product.category?._id,
    status:   'active',
  }).limit(8).select('name slug price compareAtPrice images rating numReviews vendor attributes');

  res.status(200).json({ success: true, data: product, related, giftWrapPrice: GIFT_WRAP_PRICE });
};

// ─── GET /products/recommended ───
exports.getRecommended = async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 8, 1), 24);
  const result = await recommendFor(req.user?._id, limit);
  res.status(200).json({ success: true, ...result });
};

// ─── GET /products/featured ───────────────────────────────────────────────────
exports.getFeatured = async (req, res) => {
  const products = await Product.find({ isFeatured: true, status: 'active' })
    .limit(12).populate('vendor', 'businessName slug').sort('-createdAt');
  res.status(200).json({ success: true, data: products });
};

// ─── GET /products/trending ───────────────────────────────────────────────────
exports.getTrending = async (req, res) => {
  const products = await Product.find({ isTrending: true, status: 'active' })
    .limit(12).populate('vendor', 'businessName slug').sort('-totalSales');
  res.status(200).json({ success: true, data: products });
};

// ─── GET /products/search/autocomplete ───────────────────────────────────────
exports.searchAutocomplete = async (req, res) => {
  const { q } = req.query;
  if (!q || q.length < 2) return res.status(200).json({ success: true, data: [] });
  const search = await expandSearch(String(q));

  const products = await Product.find(
    { $text: { $search: search.text }, status: 'active' },
    { score: { $meta: 'textScore' }, name: 1, slug: 1, price: 1, images: 1 }
  ).sort({ score: { $meta: 'textScore' } }).limit(8);

  res.status(200).json({ success: true, data: products, ...(search.corrected && { searchedFor: search.corrected }) });
};

// ─── GET /products/vendor/my-products ────────────────────────────────────────
exports.getMyProducts = async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  if (!vendor) return res.status(200).json({ success: true, data: [], total: 0 });

  const page   = parseInt(req.query.page)  || 1;
  const limit  = parseInt(req.query.limit) || 10;
  const filter = { vendor: vendor._id };
  if (req.query.status) filter.status = req.query.status;

  const products   = await Product.find(filter).skip((page-1)*limit).limit(limit).sort('-createdAt');
  const total      = await Product.countDocuments(filter);

  res.status(200).json({ success: true, data: products, total, totalPages: Math.ceil(total/limit) });
};

// ─── POST /products ───────────────────────────────────────────────────────────
exports.createProduct = async (req, res, next) => {
  const vendor = await Vendor.findOne({ user: req.user.id, status: 'active' });
  if (!vendor) return next(new ErrorResponse('Active vendor account required to list products', 403));

  // Outside marketplace mode the only seller is the in-house designer, so her pieces publish immediately
  const status = process.env.MARKETPLACE === 'true' ? 'pending_approval' : 'active';
  const product = await Product.create({ ...pick(req.body, VENDOR_EDITABLE), vendor: vendor._id, status });
  res.status(201).json({ success: true, data: product });
};

// ─── PUT /products/:id ────────────────────────────────────────────────────────
exports.updateProduct = async (req, res, next) => {
  const vendor  = await Vendor.findOne({ user: req.user.id });
  let product   = await Product.findOne({ _id: req.params.id, vendor: vendor?._id });
  if (!product) return next(new ErrorResponse('Product not found', 404));

  const update = pick(req.body, VENDOR_EDITABLE);
  // Re-submit for approval if anything customers see or pay for changed
  if (process.env.MARKETPLACE === 'true' && ['price', 'images', 'name', 'description'].some((k) => k in update)) update.status = 'pending_approval';

  product = await Product.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
  res.status(200).json({ success: true, data: product });
};

// ─── DELETE /products/:id ─────────────────────────────────────────────────────
exports.deleteProduct = async (req, res, next) => {
  const vendor  = await Vendor.findOne({ user: req.user.id });
  const product = await Product.findOne({ _id: req.params.id, vendor: vendor?._id });
  if (!product) return next(new ErrorResponse('Product not found', 404));

  product.status = 'archived';
  await product.save();
  res.status(200).json({ success: true, message: 'Product archived' });
};
