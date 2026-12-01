const crypto     = require('crypto');

const razorpayConfigured =
  process.env.RAZORPAY_KEY_ID &&
  process.env.RAZORPAY_KEY_ID !== 'REPLACE_WITH_YOUR_RAZORPAY_KEY_ID';

const Razorpay = razorpayConfigured ? require('razorpay') : null;
const Order      = require('../models/Order.model');
const Cart       = require('../models/Cart.model');
const Product    = require('../models/Product.model');
const User       = require('../models/User.model');
const Vendor     = require('../models/Vendor.model');
const Coupon     = require('../models/Coupon.model');
const PendingPayment = require('../models/PendingPayment.model');
const ErrorResponse = require('../utils/errorResponse');
const sendEmail     = require('../utils/sendEmail');
const { notifyVendorsOfOrder, notifyCustomer } = require('../utils/notify');
const logger        = require('../config/logger');
const { priceGiftWrap, lineTotal } = require('../config/giftWrap');
const { shippingCharge: shippingChargeFor } = require('../config/shipping');
const loyalty = require('../utils/loyalty');
const { canShop } = require('../utils/drops');
const { cleanAttribution, cleanAdMatch } = require('../utils/attribution');
const metaCapi = require('../utils/metaCapi');

const cartSubtotal = (items) => items.reduce((sum, i) => sum + lineTotal(i), 0);
// The checkout box starts the way the customer left it last time
const rememberWhatsAppChoice = (userId, choice) => (typeof choice === 'boolean'
  ? User.updateOne({ _id: userId }, { 'preferences.whatsapp': choice })
  : null);

const razorpay = razorpayConfigured
  ? new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
  : null;

const RETURN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const COD_FEE = 49;

// Razorpay errors carry their own HTTP status (even 401), which the app would mistake for an expired session
const viaRazorpay = async (call) => {
  try { return await call(); } catch (e) {
    logger.error(`Razorpay call failed: ${e?.error?.description || e?.message}`);
    throw new ErrorResponse('The payment provider could not process this. Please try again, or use Cash on Delivery.', 502);
  }
};
const COD_NEW_ACCOUNT_LIMIT = parseInt(process.env.COD_NEW_ACCOUNT_LIMIT) || 5000;
const OPEN_STATUSES = ['placed', 'confirmed', 'processing', 'shipped', 'out_for_delivery'];

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Atomically take stock so concurrent checkouts can't oversell; rolls back on failure.
const reserveStock = async (items) => {
  const taken = [];
  for (const it of items) {
    const r = await Product.updateOne(
      { _id: it.product, stock: { $gte: it.quantity } },
      { $inc: { stock: -it.quantity, totalSales: it.quantity } },
    );
    if (!r.modifiedCount) {
      for (const t of taken) await Product.updateOne({ _id: t.product }, { $inc: { stock: t.quantity, totalSales: -t.quantity } });
      throw new ErrorResponse(`${it.name} just went out of stock`, 409);
    }
    taken.push(it);
  }
};

// ─── Shared order builder ─────────────────────────────────────────────────────
const buildOrder = async (userId, { shippingAddressId, shippingOption, couponCode, usePoints }) => {
  const user = await User.findById(userId);
  const cart = await Cart.findOne({ user: userId }).populate('items.product');
  // Prices and stock always come from the live product, never from the cart snapshot.
  // Early-access shoppers may also buy pieces from a drop that hasn't launched yet.
  const live = [];
  for (const i of cart?.items || []) if (i.product && await canShop(i.product, user)) live.push(i);
  if (!live.length) throw new ErrorResponse('Cart is empty', 400);
  for (const i of live) {
    if (!Number.isInteger(i.quantity) || i.quantity < 1) throw new ErrorResponse('Invalid quantity in cart', 400);
    const wanted = live.filter((x) => String(x.product._id) === String(i.product._id)).reduce((s, x) => s + x.quantity, 0);
    if (i.product.stock < wanted) throw new ErrorResponse(`Insufficient stock for ${i.product.name}`, 409);
  }

  const address = user.addresses.id(shippingAddressId);
  if (!address) throw new ErrorResponse('Shipping address not found', 400);

  // Gift wrap is re-priced from the current price, like the sarees themselves
  const priced = live.map((i) => ({ item: i, gift: priceGiftWrap(i) }));
  const subtotal       = priced.reduce((s, { item, gift }) => s + (item.product.price + gift.giftWrapPrice) * item.quantity, 0);
  const shippingCharge = shippingChargeFor(subtotal, shippingOption);
  const tax            = Math.round(subtotal * 0.05);
  let   discount       = 0;
  let   couponDoc      = null;

  if (couponCode) {
    couponDoc = await Coupon.findOne({ code: String(couponCode).toUpperCase() });
    if (couponDoc) {
      const validity = couponDoc.isValid(userId, subtotal);
      if (validity.valid) {
        if (couponDoc.type === 'percentage') discount = Math.min((couponDoc.value / 100) * subtotal, couponDoc.maxDiscountAmount || Infinity);
        else if (couponDoc.type === 'fixed') discount = couponDoc.value;
        discount = Math.max(0, Math.min(Math.round(discount), subtotal));
      } else {
        couponDoc = null;
      }
    }
  }

  // Points are applied after the coupon, up to a share of the sarees' value
  const pointsUsed = usePoints === true ? loyalty.redeemable(user.points, subtotal - discount) : 0;
  const pointsDiscount = pointsUsed;

  const totalAmount = subtotal + shippingCharge + tax - discount - pointsDiscount;

  const items = priced.map(({ item, gift }) => ({
    product:  item.product._id,
    vendor:   item.product.vendor,
    name:     item.product.name,
    image:    item.product.images?.[0]?.url,
    price:    item.product.price,
    quantity: item.quantity,
    color:    item.color,
    ...gift,
  }));

  return { user, subtotal, address, shippingCharge, tax, discount, couponDoc, totalAmount, items, pointsUsed, pointsDiscount };
};

// ─── POST /payments/razorpay/create-order ────────────────────────────────────
exports.createRazorpayOrder = async (req, res, next) => {
  if (!razorpay) return next(new ErrorResponse('Razorpay is not configured. Use COD for now.', 503));
  const { shippingAddressId, shippingOption, couponCode, usePoints } = req.body;
  const { totalAmount, items, subtotal, shippingCharge, tax, discount, couponDoc, address, pointsUsed, pointsDiscount } =
    await buildOrder(req.user.id, { shippingAddressId, shippingOption, couponCode, usePoints });

  const rzpOrder = await viaRazorpay(() => razorpay.orders.create({
    amount:   Math.round(totalAmount * 100), // paise
    currency: 'INR',
    receipt:  `rcpt_${Date.now()}`,
    notes:    { userId: req.user.id },
  }));

  // Remember exactly what was priced, so the order can be created even if the browser never reports back
  await PendingPayment.create({
    user: req.user.id,
    razorpayOrderId: rzpOrder.id,
    amount: rzpOrder.amount,
    snapshot: { items, subtotal, shippingCharge, tax, discount, pointsUsed, pointsDiscount, totalAmount, couponId: couponDoc?._id, shippingAddress: address.toObject(), whatsappOptIn: req.body.whatsappOptIn === true,
      attribution: cleanAttribution(req.body.attribution), adMatch: cleanAdMatch(req.body.adMatch, req) },
  });
  await rememberWhatsAppChoice(req.user.id, req.body.whatsappOptIn);

  res.status(200).json({
    success: true,
    data: {
      orderId:   rzpOrder.id,
      amount:    rzpOrder.amount,
      currency:  rzpOrder.currency,
      keyId:     process.env.RAZORPAY_KEY_ID,
      summary:   { subtotal, shippingCharge, tax, discount, pointsDiscount, totalAmount },
    },
  });
};

// ─── POST /payments/razorpay/verify ──────────────────────────────────────────
exports.verifyRazorpayPayment = async (req, res, next) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  if (!process.env.RAZORPAY_KEY_SECRET) return next(new ErrorResponse('Razorpay is not configured', 503));
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) return next(new ErrorResponse('Missing payment details', 400));

  // Verify signature
  const body = `${razorpay_order_id}|${razorpay_payment_id}`;
  const expectedSig = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(body).digest('hex');
  if (!safeEqual(expectedSig, razorpay_signature)) return next(new ErrorResponse('Payment verification failed', 400));

  const pending = await PendingPayment.findOne({ razorpayOrderId: razorpay_order_id });
  if (!pending || String(pending.user) !== req.user.id) return next(new ErrorResponse('Payment does not belong to this account', 403));

  const order = await finalizeRazorpayPayment(razorpay_order_id, razorpay_payment_id);
  res.status(201).json({ success: true, data: order });
};

// Turns a paid Razorpay order into an Order exactly once. Used by the browser callback and the webhook.
async function finalizeRazorpayPayment(razorpayOrderId, razorpayPaymentId) {
  const claimed = await PendingPayment.findOneAndUpdate(
    { razorpayOrderId, status: 'created' },
    { status: 'processing' },
    { new: true },
  );

  if (!claimed) {
    const existing = await PendingPayment.findOne({ razorpayOrderId });
    if (!existing) throw new ErrorResponse('Unknown payment', 404);
    if (existing.status === 'completed') return Order.findById(existing.order);
    throw new ErrorResponse('This payment is still being processed. Please check your orders in a moment.', 409);
  }

  try {
    if (await Order.exists({ 'payment.razorpayPaymentId': razorpayPaymentId })) throw new ErrorResponse('Payment already used', 400);

    const s = claimed.snapshot;
    try {
      await reserveStock(s.items);
    } catch (err) {
      // Paid, but the item sold out in the meantime: refund automatically and flag it
      await PendingPayment.updateOne({ _id: claimed._id }, { status: 'failed', note: 'Out of stock after payment; refund attempted' });
      if (razorpay) await razorpay.payments.refund(razorpayPaymentId, { amount: claimed.amount }).catch((e) => logger.error(`Auto-refund failed for ${razorpayPaymentId}: ${e.message}`));
      throw new ErrorResponse(`${err.message}. Your payment will be refunded automatically.`, 409);
    }

    // The customer has already paid the reduced amount; if their points were spent elsewhere meanwhile, keep the order and flag it
    const spent = await loyalty.spendPoints(claimed.user, s.pointsUsed || 0);
    const pointsOk = spent.ok;
    if (!pointsOk) logger.warn(`Points no longer available for ${razorpayOrderId}; order kept, ${s.pointsUsed} points not deducted`);

    const order = await Order.create({
      user:            claimed.user,
      items:           s.items,
      shippingAddress: s.shippingAddress,
      subtotal:        s.subtotal,
      shippingCharge:  s.shippingCharge,
      tax:             s.tax,
      discount:        s.discount,
      pointsUsed:      pointsOk ? s.pointsUsed || 0 : 0,
      pointsDiscount:  s.pointsDiscount || 0,
      whatsappOptIn:   s.whatsappOptIn === true,
      attribution:     s.attribution,
      totalAmount:     s.totalAmount,
      ...(pointsOk ? {} : { notes: `Points discount of ₹${s.pointsDiscount} given but points were no longer available` }),
      paymentMethod:   'razorpay',
      paymentStatus:   'paid',
      status:          'confirmed',
      payment: { razorpayOrderId, razorpayPaymentId },
      statusHistory:   [{ status: 'placed' }, { status: 'confirmed', note: 'Payment received' }],
    });

    // Remove only what was bought, so items added since checkout stay in the cart
    const cart = await Cart.findOne({ user: claimed.user });
    if (cart) {
      const bought = new Set(s.items.map((i) => String(i.product)));
      cart.items = cart.items.filter((ci) => !bought.has(String(ci.product)));
      cart.subtotal = cartSubtotal(cart.items);
      if (!cart.items.length) { cart.couponCode = null; cart.couponDiscount = 0; }
      await cart.save();
    }
    if (s.couponId) await Coupon.updateOne({ _id: s.couponId }, { $inc: { usedCount: 1 }, $push: { usedBy: { user: claimed.user } } });

    claimed.status = 'completed';
    claimed.order  = order._id;
    const adMatch = s.adMatch;
    claimed.set('snapshot.adMatch', undefined);
    await claimed.save();
    await loyalty.linkToOrder(spent.entry, order);

    notifyCustomer(order, 'orderConfirmation');
    notifyVendorsOfOrder(order);
    if (adMatch) User.findById(claimed.user).select('email phone name').then((u) => metaCapi.sendPurchase(order, u, adMatch)).catch(() => {});
    return order;
  } catch (err) {
    // Let the webhook (or a retry) try again unless the payment was deliberately failed
    await PendingPayment.updateOne({ _id: claimed._id, status: 'processing' }, { status: 'created' });
    throw err;
  }
};

// ─── POST /payments/cod ───────────────────────────────────────────────────────
exports.createCODOrder = async (req, res, next) => {
  const { shippingAddressId, shippingOption, couponCode, usePoints } = req.body;
  const { user, subtotal, address, shippingCharge, tax, discount, couponDoc, totalAmount, items, pointsUsed, pointsDiscount } =
    await buildOrder(req.user.id, { shippingAddressId, shippingOption, couponCode, usePoints });

  // Cash on Delivery has no payment to back it, so new accounts get a cap and one open COD order at a time
  if (!(await Order.exists({ user: user._id, status: 'delivered' })) && totalAmount + COD_FEE > COD_NEW_ACCOUNT_LIMIT)
    return next(new ErrorResponse(`Cash on Delivery is limited to ₹${COD_NEW_ACCOUNT_LIMIT.toLocaleString('en-IN')} on your first order. Please pay online or reduce your order.`, 400));
  if (await Order.exists({ user: user._id, paymentMethod: 'cod', status: { $in: OPEN_STATUSES } }))
    return next(new ErrorResponse('You already have a Cash on Delivery order in progress. Please pay online or wait until it is delivered.', 400));

  await reserveStock(items);
  const spent = await loyalty.spendPoints(user._id, pointsUsed);
  if (!spent.ok) {
    for (const it of items) await Product.updateOne({ _id: it.product }, { $inc: { stock: it.quantity, totalSales: -it.quantity } });
    return next(new ErrorResponse('Your points balance changed. Please review your order and try again.', 409));
  }

  const order = await Order.create({
    user: user._id, items,
    shippingAddress: address.toObject(),
    subtotal,
    shippingCharge:  shippingCharge + COD_FEE, // COD fee
    tax,   discount, pointsUsed, pointsDiscount,
    whatsappOptIn:   req.body.whatsappOptIn === true,
    attribution:     cleanAttribution(req.body.attribution),
    totalAmount:     totalAmount + COD_FEE,
    paymentMethod:   'cod',
    paymentStatus:   'pending',
    status:          'confirmed',
    statusHistory:   [{ status: 'placed' }, { status: 'confirmed' }],
  });

  await Cart.findOneAndUpdate({ user: user._id }, { items: [], subtotal: 0, couponCode: null, couponDiscount: 0 });
  await loyalty.linkToOrder(spent.entry, order);
  await rememberWhatsAppChoice(user._id, req.body.whatsappOptIn);
  if (couponDoc) { couponDoc.usedCount++; couponDoc.usedBy.push({ user: user._id }); await couponDoc.save(); }

  notifyCustomer(order, 'orderConfirmation');
  notifyVendorsOfOrder(order);
  metaCapi.sendPurchase(order, user, cleanAdMatch(req.body.adMatch, req));

  res.status(201).json({ success: true, data: order });
};

// ─── POST /payments/webhook/razorpay ─────────────────────────────────────────
exports.razorpayWebhook = async (req, res) => {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) return res.status(503).send('Webhook not configured');
  const sig  = req.headers['x-razorpay-signature'];
  const body = req.body.toString();
  const expectedSig = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex');

  if (!safeEqual(sig, expectedSig)) { logger.warn('Invalid Razorpay webhook signature'); return res.status(400).send('Invalid signature'); }

  const event = JSON.parse(body);
  logger.info(`Razorpay webhook: ${event.event}`);

  // Safety net: if the customer paid but their browser never confirmed, create the order from here
  const payment = event.payload?.payment?.entity;
  if ((event.event === 'payment.captured' || event.event === 'order.paid') && payment?.order_id && payment.status === 'captured') {
    const pending = await PendingPayment.findOne({ razorpayOrderId: payment.order_id });
    if (pending && payment.amount === pending.amount) {
      try {
        await finalizeRazorpayPayment(payment.order_id, payment.id);
      } catch (err) {
        // 409 means another request is already finishing it; anything else asks Razorpay to retry
        if (err.statusCode !== 409) {
          logger.error(`Webhook could not finalize ${payment.order_id}: ${err.message}`);
          return res.status(500).json({ received: false });
        }
      }
    }
  }

  res.status(200).json({ received: true });
};

// ─── POST /payments/refund/:orderId ──────────────────────────────────────────
exports.requestRefund = async (req, res, next) => {
  const order = await Order.findOne({ _id: req.params.orderId, user: req.user.id });
  if (!order) return next(new ErrorResponse('Order not found', 404));
  if (order.status !== 'delivered') return next(new ErrorResponse('Only delivered orders can be returned', 400));

  const deliveredEntry = [...order.statusHistory].reverse().find((h) => h.status === 'delivered');
  const deliveredAt    = order.shipping?.deliveredAt || deliveredEntry?.timestamp;
  if (!deliveredAt || Date.now() - new Date(deliveredAt).getTime() > RETURN_WINDOW_MS)
    return next(new ErrorResponse('The 7-day return window has passed', 400));

  order.status       = 'return_requested';
  order.returnReason = String(req.body.reason || '').slice(0, 500);
  order.statusHistory.push({ status: 'return_requested', note: order.returnReason });
  await order.save();

  res.status(200).json({ success: true, message: 'Return requested. Refund is issued once the return is approved.' });
};

// ─── POST /payments/refund/:orderId/approve (admin) ─────────────────────────
exports.approveRefund = async (req, res, next) => {
  const order = await Order.findById(req.params.orderId);
  if (!order) return next(new ErrorResponse('Order not found', 404));
  if (order.status !== 'return_requested') return next(new ErrorResponse('No return has been requested for this order', 400));

  if (order.payment?.razorpayPaymentId) {
    if (!razorpay) return next(new ErrorResponse('Razorpay is not configured', 503));
    await viaRazorpay(() => razorpay.payments.refund(order.payment.razorpayPaymentId, { amount: Math.round(order.totalAmount * 100) }));
    order.paymentStatus = 'refunded';
  }

  order.status = order.paymentStatus === 'refunded' ? 'refunded' : 'returned';
  order.statusHistory.push({ status: order.status, note: 'Return approved', updatedBy: req.user.id });
  await order.save();
  await loyalty.onReturned(order);
  notifyCustomer(order, 'returnApproved');

  res.status(200).json({ success: true, message: 'Return approved' });
};
