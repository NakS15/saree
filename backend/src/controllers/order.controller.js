const Order      = require('../models/Order.model');
const Cart       = require('../models/Cart.model');
const Product    = require('../models/Product.model');
const Vendor     = require('../models/Vendor.model');
const ErrorResponse   = require('../utils/errorResponse');
const sendEmail       = require('../utils/sendEmail');
const { notifyCustomer } = require('../utils/notify');
const shiprocket      = require('../utils/shiprocket');
const loyalty         = require('../utils/loyalty');
const { invoiceHtml } = require('../utils/invoice');
const { formatPrice } = require('../utils/helpers') || { formatPrice: (n) => `₹${n}` };

// ─── GET /orders/my-orders ────────────────────────────────────────────────────
exports.getMyOrders = async (req, res) => {
  const page  = parseInt(req.query.page)  || 1;
  const limit = parseInt(req.query.limit) || 10;
  const filter = { user: req.user.id };
  if (req.query.status) filter.status = req.query.status;

  const orders = await Order.find(filter)
    .sort('-createdAt').skip((page-1)*limit).limit(limit)
    .populate('items.product', 'name slug images');
  const total = await Order.countDocuments(filter);

  res.status(200).json({ success: true, data: orders, total, totalPages: Math.ceil(total/limit) });
};

// ─── GET /orders/:id ──────────────────────────────────────────────────────────
exports.getOrder = async (req, res, next) => {
  const order = await Order.findById(req.params.id)
    .populate('user',           'name email phone')
    .populate('items.product',  'name slug images attributes');

  if (!order) return next(new ErrorResponse('Order not found', 404));
  if (order.user._id.toString() !== req.user.id && req.user.role !== 'admin')
    return next(new ErrorResponse('Not authorized', 403));

  res.status(200).json({ success: true, data: order });
};

// ─── GET /orders/:id/invoice ───
// Printable GST tax invoice (HTML; the browser saves it as PDF). For the customer, an admin, or the seller of the items.
exports.getInvoice = async (req, res, next) => {
  const order = await Order.findById(req.params.id).populate('items.product', 'attributes');
  if (!order) return next(new ErrorResponse('Order not found', 404));
  let allowed = String(order.user) === req.user.id || req.user.role === 'admin';
  if (!allowed && req.user.role === 'vendor') {
    const vendor = await Vendor.findOne({ user: req.user.id }).select('_id');
    allowed = Boolean(vendor) && order.items.some((i) => String(i.vendor) === String(vendor._id));
  }
  if (!allowed) return next(new ErrorResponse('Not authorized', 403));
  // Orders placed before invoices existed get their number the first time one is opened
  if (!order.invoiceNumber) { await order.assignInvoiceNumber(); await order.save({ validateBeforeSave: false }); }
  res.set('Cache-Control', 'private, no-store').type('html').send(invoiceHtml(order));
};

// ─── PUT /orders/:id/cancel ───────────────────────────────────────────────────
exports.cancelOrder = async (req, res, next) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user.id });
  if (!order) return next(new ErrorResponse('Order not found', 404));
  if (!['placed','confirmed'].includes(order.status))
    return next(new ErrorResponse('Order cannot be cancelled at this stage', 400));

  order.status = 'cancelled';
  order.statusHistory.push({ status: 'cancelled', note: req.body.reason || 'Cancelled by customer' });

  // Restore stock
  for (const item of order.items) {
    await Product.findByIdAndUpdate(item.product, { $inc: { stock: item.quantity } });
  }
  await order.save();
  await loyalty.onCancelled(order);

  await sendEmail({ to: req.user.email, template: 'orderCancelled', data: { order } }).catch(() => {});
  res.status(200).json({ success: true, data: order });
};

// ─── GET /orders/vendor/orders ────────────────────────────────────────────────
exports.getVendorOrders = async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  if (!vendor) return res.status(200).json({ success: true, data: [], total: 0 });

  const page   = parseInt(req.query.page)  || 1;
  const limit  = parseInt(req.query.limit) || 10;
  const filter = { 'items.vendor': vendor._id };
  if (req.query.status) filter.status = req.query.status;

  const orders = await Order.find(filter)
    .sort('-createdAt').skip((page-1)*limit).limit(limit)
    .populate('user', 'name email phone')
    .populate('items.product', 'name images');
  const total = await Order.countDocuments(filter);

  // A vendor only sees their own line items, not other sellers' products
  const mine = orders.map((o) => {
    const obj = o.toObject();
    obj.items = obj.items.filter((i) => String(i.vendor) === String(vendor._id));
    return obj;
  });

  res.status(200).json({ success: true, data: mine, total, totalPages: Math.ceil(total/limit) });
}; 

// ─── PUT /orders/:id/vendor-update ───────────────────────────────────────────
const VENDOR_STATUSES = ['processing', 'shipped', 'out_for_delivery', 'delivered'];
const FINAL_STATUSES  = ['cancelled', 'returned', 'refunded'];

const findVendorOrder = async (orderId, userId) => {
  const vendor = await Vendor.findOne({ user: userId });
  if (!vendor) return {};
  const order = await Order.findOne({ _id: orderId, 'items.vendor': vendor._id });
  return { vendor, order };
};

exports.updateOrderStatus = async (req, res, next) => {
  const { status, note } = req.body;
  if (!VENDOR_STATUSES.includes(status)) return next(new ErrorResponse('Invalid status', 400));

  const { order } = await findVendorOrder(req.params.id, req.user.id);
  if (!order) return next(new ErrorResponse('Order not found', 404));
  if (FINAL_STATUSES.includes(order.status)) return next(new ErrorResponse('Order can no longer be updated', 400));

  order.status = status;
  if (status === 'delivered') order.set('shipping.deliveredAt', new Date());
  order.statusHistory.push({ status, note, updatedBy: req.user.id });
  await order.save();

  if (status === 'delivered') { notifyCustomer(order, 'orderDelivered'); await loyalty.onDelivered(order); }
  if (status === 'shipped') notifyCustomer(order, 'orderShipped');

  res.status(200).json({ success: true, data: order });
};

// ─── POST /orders/:id/create-shipment ────────────────────────────────────────
exports.createShipment = async (req, res, next) => {
  const { vendor, order: owned } = await findVendorOrder(req.params.id, req.user.id);
  if (!owned) return next(new ErrorResponse('Order or vendor not found', 404));
  const order = await Order.findById(owned._id).populate('user', 'email name');

  try {
    const result = await shiprocket.createOrder(order, vendor);
    order.shipping = {
      shiprocketOrderId: result.order_id,
      shipmentId:        result.shipment_id,
      awbCode:           result.awb_code,
      trackingNumber:    result.awb_code,
      trackingUrl:       `https://www.shiprocket.in/shipment-tracking/?awb=${result.awb_code}`,
    };
    order.status = 'shipped';
    order.statusHistory.push({ status: 'shipped', note: `AWB: ${result.awb_code}` });
    await order.save();
    notifyCustomer(order, 'orderShipped');
    res.status(200).json({ success: true, data: order });
  } catch (err) {
    return next(new ErrorResponse(`Shiprocket error: ${err.message}`, 500));
  }
};

// ─── GET /orders/:id/track ────────────────────────────────────────────────────
exports.trackOrder = async (req, res, next) => {
  const order = await Order.findById(req.params.id);
  if (!order) return next(new ErrorResponse('Order not found', 404));
  if (order.user.toString() !== req.user.id && req.user.role !== 'admin')
    return next(new ErrorResponse('Not authorized', 403));
  if (!order.shipping?.awbCode) return res.status(200).json({ success: true, data: { status: order.status } });

  const tracking = await shiprocket.trackOrder(order.shipping.awbCode);
  res.status(200).json({ success: true, data: tracking });
};

// ─── GET /orders/vendor/analytics ────────────────────────────────────────────
// Everything is worked out from the seller's own order lines (saree price + gift wrap); cancelled and returned orders don't count.
exports.getVendorAnalytics = async (req, res) => {
  const Product = require('../models/Product.model');
  const Wishlist = require('../models/Wishlist.model');
  const vendor = await Vendor.findOne({ user: req.user.id });
  if (!vendor) return res.status(200).json({ success: true, data: {} });

  const DAY = 24 * 60 * 60 * 1000;
  const days = [7, 30, 90, 365].includes(parseInt(req.query.period)) ? parseInt(req.query.period) : 30;
  const now = Date.now();
  const since = new Date(now - days * DAY);
  const prevSince = new Date(now - 2 * days * DAY);
  const NOT_COUNTED = ['cancelled', 'returned', 'refunded'];
  const vid = String(vendor._id);
  const lineTotal = (i) => (i.price + (i.giftWrap ? i.giftWrapPrice || 0 : 0)) * i.quantity;
  const mine = (o) => o.items.filter((i) => String(i.vendor) === vid);

  const [recent, lifetime, statusCounts, toShip, productCount, activeCount, lowStock, mostViewed, wished] = await Promise.all([
    Order.find({ 'items.vendor': vendor._id, createdAt: { $gte: prevSince } }).select('items status createdAt').lean(),
    Order.aggregate([
      { $match: { 'items.vendor': vendor._id, status: { $nin: NOT_COUNTED } } },
      { $unwind: '$items' },
      { $match: { 'items.vendor': vendor._id } },
      { $group: {
        _id: null,
        revenue: { $sum: { $multiply: [{ $add: ['$items.price', { $cond: ['$items.giftWrap', { $ifNull: ['$items.giftWrapPrice', 0] }, 0] }] }, '$items.quantity'] } },
        orders: { $addToSet: '$_id' },
      } },
    ]),
    Order.aggregate([
      { $match: { 'items.vendor': vendor._id, createdAt: { $gte: since } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Order.countDocuments({ 'items.vendor': vendor._id, status: { $in: ['placed', 'confirmed', 'processing'] } }),
    Product.countDocuments({ vendor: vendor._id, status: { $ne: 'archived' } }),
    Product.countDocuments({ vendor: vendor._id, status: 'active' }),
    Product.find({ vendor: vendor._id, status: 'active', stock: { $lte: 2 } }).select('name slug stock').sort('stock').limit(10).lean(),
    Product.find({ vendor: vendor._id, status: 'active', views: { $gt: 0 } }).select('name slug views images').sort('-views').limit(5).lean(),
    Product.find({ vendor: vendor._id, status: { $ne: 'archived' } }).select('_id').lean()
      .then((ps) => Wishlist.aggregate([
        { $unwind: '$products' },
        { $match: { products: { $in: ps.map((p) => p._id) } } },
        { $group: { _id: '$products', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'product' } },
      ])),
  ]);

  // Period totals, compared with the period before
  const totals = (from, to) => {
    const orders = recent.filter((o) => o.createdAt >= from && o.createdAt < to && !NOT_COUNTED.includes(o.status));
    const revenue = orders.reduce((s, o) => s + mine(o).reduce((t, i) => t + lineTotal(i), 0), 0);
    const units = orders.reduce((s, o) => s + mine(o).reduce((t, i) => t + i.quantity, 0), 0);
    return { revenue, orders: orders.length, units, avgOrderValue: orders.length ? Math.round(revenue / orders.length) : 0 };
  };
  const current = totals(since, new Date(now + 1));
  const previous = totals(prevSince, since);

  // One bar per day (or per week for longer periods)
  const bucketDays = days > 90 ? 7 : 1;
  const buckets = [];
  for (let t = since.getTime(); t < now; t += bucketDays * DAY) buckets.push({ start: t, revenue: 0, orders: 0 });
  recent.filter((o) => o.createdAt >= since && !NOT_COUNTED.includes(o.status)).forEach((o) => {
    const b = buckets[Math.min(buckets.length - 1, Math.floor((o.createdAt - since) / (bucketDays * DAY)))];
    b.revenue += mine(o).reduce((t, i) => t + lineTotal(i), 0);
    b.orders += 1;
  });

  // Best sellers in the period
  const sold = new Map();
  recent.filter((o) => o.createdAt >= since && !NOT_COUNTED.includes(o.status)).forEach((o) => mine(o).forEach((i) => {
    const k = String(i.product);
    const row = sold.get(k) || { product: i.product, name: i.name, image: i.image, units: 0, revenue: 0 };
    row.units += i.quantity; row.revenue += lineTotal(i);
    sold.set(k, row);
  }));
  const topProducts = [...sold.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  const statusMap = Object.fromEntries(statusCounts.map((s) => [s._id, s.count]));
  const returned = (statusMap.returned || 0) + (statusMap.return_requested || 0) + (statusMap.refunded || 0);
  const delivered = (statusMap.delivered || 0) + returned;

  res.status(200).json({
    success: true,
    data: {
      period: days,
      summary: {
        ...current,
        change: {
          revenue: previous.revenue ? Math.round(((current.revenue - previous.revenue) / previous.revenue) * 100) : null,
          orders: previous.orders ? Math.round(((current.orders - previous.orders) / previous.orders) * 100) : null,
        },
        returnRate: delivered ? Math.round((returned / delivered) * 100) : 0,
        toShip,
        lifetimeRevenue: lifetime[0]?.revenue || 0,
        lifetimeOrders: lifetime[0]?.orders.length || 0,
        products: productCount,
        activeProducts: activeCount,
      },
      chart: buckets.map((b) => ({ date: new Date(b.start).toISOString().slice(0, 10), revenue: b.revenue, orders: b.orders })),
      bucketDays,
      topProducts,
      mostWished: wished.map((w) => ({ name: w.product[0]?.name, slug: w.product[0]?.slug, stock: w.product[0]?.stock, count: w.count })),
      mostViewed: mostViewed.map((p) => ({ name: p.name, slug: p.slug, views: p.views })),
      lowStock,
      orderStats: statusCounts,
      // Kept for the dashboard cards
      vendor: { totalRevenue: lifetime[0]?.revenue || 0, totalOrders: lifetime[0]?.orders.length || 0, totalProducts: productCount, toShip },
      revenueStats: buckets.slice(-14).map((b) => ({ _id: new Date(b.start).toISOString().slice(0, 10), revenue: b.revenue, orders: b.orders })),
    },
  });
};
