require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const User     = require('../models/User.model');
const Vendor   = require('../models/Vendor.model');
const Product  = require('../models/Product.model');
const Cart     = require('../models/Cart.model');
const Order    = require('../models/Order.model');
const Review   = require('../models/Review.model');

// Removes only the accounts, vendor and products created by `npm run seed`. Keeps categories and everything else.
// Usage: CONFIRM=yes npm run remove-demo
const DEMO_EMAILS = ['admin@sareebazaar.com', 'vendor@sareebazaar.com', 'user@sareebazaar.com'];

(async () => {
  if (process.env.CONFIRM !== 'yes') {
    console.error('This deletes the demo users, the demo vendor and its products. Re-run with CONFIRM=yes to proceed.');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGO_URI);

  const users     = await User.find({ email: { $in: DEMO_EMAILS } }).select('_id');
  const userIds   = users.map((u) => u._id);
  const vendors   = await Vendor.find({ user: { $in: userIds } }).select('_id');
  const vendorIds = vendors.map((v) => v._id);
  const products  = await Product.find({ vendor: { $in: vendorIds } }).select('_id');
  const productIds = products.map((p) => p._id);

  const results = {
    reviews:  (await Review.deleteMany({ $or: [{ user: { $in: userIds } }, { product: { $in: productIds } }] })).deletedCount,
    carts:    (await Cart.deleteMany({ user: { $in: userIds } })).deletedCount,
    orders:   (await Order.deleteMany({ user: { $in: userIds } })).deletedCount,
    products: (await Product.deleteMany({ _id: { $in: productIds } })).deletedCount,
    vendors:  (await Vendor.deleteMany({ _id: { $in: vendorIds } })).deletedCount,
    users:    (await User.deleteMany({ _id: { $in: userIds } })).deletedCount,
  };
  console.log('Removed demo data:', results);
  await mongoose.disconnect();
  process.exit(0);
})().catch((err) => { console.error(err.message); process.exit(1); });
