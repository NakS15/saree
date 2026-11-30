const crypto   = require('crypto');
const Cart     = require('../models/Cart.model');
const Product  = require('../models/Product.model');
const Wishlist = require('../models/Wishlist.model');
const Order    = require('../models/Order.model');
const Review   = require('../models/Review.model');
const User     = require('../models/User.model');
const sendEmail = require('../utils/sendEmail');
const logger   = require('../config/logger');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const BATCH = 100;           // per reminder type per run, to stay within email provider limits
const PRICE_DROP_MIN = 0.03; // ignore drops under 3%

const site = () => (process.env.SITE_URL || process.env.CLIENT_URL || '').replace(/\/$/, '');
const productLink = (p) => ({
  name: p.name, price: p.price, url: `${site()}/products/${p.slug}`,
  image: (p.images?.find((i) => i.isPrimary) || p.images?.[0])?.url,
});

// Signed per email address, so only links we send can switch reminders off
const reminderToken = (email) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET || 'dev').update(`reminders:${String(email).toLowerCase()}`).digest('hex');
const unsubscribeUrl = (email) =>
  `${site()}/unsubscribe?type=reminders&email=${encodeURIComponent(email)}&token=${reminderToken(email)}`;

// Only verified, active customers who haven't switched reminders off
const reachable = (u) => u && u.isActive && u.isEmailVerified && u.email && u.preferences?.reminders !== false;

async function abandonedCarts(now) {
  let sent = 0;
  const stages = [
    { remindersSent: 0, idleFor: HOUR, second: false },
    { remindersSent: 1, idleFor: DAY, second: true },
  ];
  for (const stage of stages) {
    const carts = await Cart.find({
      'items.0': { $exists: true },
      remindersSent: stage.remindersSent,
      updatedAt: { $lte: new Date(now - stage.idleFor), $gte: new Date(now - 7 * DAY) },
    }).limit(BATCH).populate('user', 'name email isActive isEmailVerified preferences').populate('items.product', 'name slug price images status stock');

    for (const cart of carts) {
      const items = cart.items.filter((i) => i.product?.status === 'active' && i.product.stock > 0).map((i) => productLink(i.product));
      // Mark first so a crash or retry never sends the same reminder twice
      await Cart.updateOne({ _id: cart._id }, { remindersSent: stage.remindersSent + 1, lastReminderAt: now }, { timestamps: false });
      if (!items.length || !reachable(cart.user)) continue;
      const ok = await sendEmail({
        to: cart.user.email, template: 'abandonedCart',
        data: { user: cart.user, items, cartUrl: `${site()}/cart`, unsubscribeUrl: unsubscribeUrl(cart.user.email), second: stage.second },
      });
      if (ok) sent += 1;
    }
  }
  return sent;
}

async function wishlistUsers(productId) {
  const lists = await Wishlist.find({ products: productId }).limit(BATCH).populate('user', 'name email isActive isEmailVerified preferences');
  return lists.map((l) => l.user).filter(reachable);
}

async function priceDrops() {
  let sent = 0;
  // Start tracking new products, and follow price rises without emailing anyone
  await Product.updateMany(
    { $or: [{ lastNotifiedPrice: { $exists: false } }, { lastNotifiedPrice: null }, { $expr: { $gt: ['$price', '$lastNotifiedPrice'] } }] },
    [{ $set: { lastNotifiedPrice: '$price' } }],
    { timestamps: false },
  );
  const dropped = await Product.find({
    status: 'active', stock: { $gt: 0 },
    $expr: { $lte: ['$price', { $multiply: ['$lastNotifiedPrice', 1 - PRICE_DROP_MIN] }] },
  }).limit(BATCH);

  for (const p of dropped) {
    const oldPrice = p.lastNotifiedPrice;
    await Product.updateOne({ _id: p._id }, { lastNotifiedPrice: p.price }, { timestamps: false });
    for (const user of await wishlistUsers(p._id)) {
      if (await sendEmail({ to: user.email, template: 'priceDrop', data: { user, product: productLink(p), oldPrice, unsubscribeUrl: unsubscribeUrl(user.email) } })) sent += 1;
    }
  }
  return sent;
}

async function backInStock(now) {
  let sent = 0;
  await Product.updateMany({ stock: { $lte: 0 }, outOfStockSince: null }, { outOfStockSince: now }, { timestamps: false });
  const restocked = await Product.find({ status: 'active', stock: { $gt: 0 }, outOfStockSince: { $ne: null } }).limit(BATCH);

  for (const p of restocked) {
    await Product.updateOne({ _id: p._id }, { $unset: { outOfStockSince: 1 } }, { timestamps: false });
    for (const user of await wishlistUsers(p._id)) {
      if (await sendEmail({ to: user.email, template: 'backInStock', data: { user, product: productLink(p), unsubscribeUrl: unsubscribeUrl(user.email) } })) sent += 1;
    }
  }
  return sent;
}

async function reviewRequests(now) {
  let sent = 0;
  const orders = await Order.find({
    status: 'delivered',
    'shipping.deliveredAt': { $lte: new Date(now - 3 * DAY), $gte: new Date(now - 30 * DAY) },
    reviewRequestedAt: null,
  }).limit(BATCH).populate('user', 'name email isActive isEmailVerified preferences').populate('items.product', 'name slug price images');

  for (const order of orders) {
    await Order.updateOne({ _id: order._id }, { reviewRequestedAt: now }, { timestamps: false });
    if (!reachable(order.user)) continue;
    const reviewed = new Set((await Review.find({ user: order.user._id, product: { $in: order.items.map((i) => i.product?._id) } }).select('product')).map((r) => String(r.product)));
    const items = order.items.filter((i) => i.product && !reviewed.has(String(i.product._id))).map((i) => productLink(i.product));
    if (!items.length) continue;
    if (await sendEmail({ to: order.user.email, template: 'reviewRequest', data: { user: order.user, order, items, unsubscribeUrl: unsubscribeUrl(order.user.email) } })) sent += 1;
  }
  return sent;
}

let running = false;
async function runReminders(now = new Date()) {
  if (running) return null;
  running = true;
  try {
    const result = {
      abandonedCart: await abandonedCarts(now),
      priceDrop: await priceDrops(),
      backInStock: await backInStock(now),
      reviewRequest: await reviewRequests(now),
    };
    if (Object.values(result).some(Boolean)) logger.info(`Reminder emails sent: ${JSON.stringify(result)}`);
    return result;
  } catch (err) {
    logger.error(`Reminder job failed: ${err.message}`);
    require('../config/errorTracking').reportError(err, { job: 'reminders' });
    return null;
  } finally {
    running = false;
  }
}

// Runs every 15 minutes in this process. If you ever run several backend instances, set DISABLE_JOBS=true on all but one.
function startReminderJob() {
  if (process.env.DISABLE_JOBS === 'true') return;
  setTimeout(() => runReminders(), 60 * 1000).unref();
  setInterval(() => runReminders(), 15 * 60 * 1000).unref();
  logger.info('Reminder email job scheduled (every 15 minutes)');
}

module.exports = { runReminders, startReminderJob, reminderToken };
