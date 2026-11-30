const Vendor = require('../models/Vendor.model');
const User = require('../models/User.model');
const sendEmail = require('./sendEmail');
const { sendWhatsAppUpdate } = require('./sendWhatsApp');
const logger = require('../config/logger');

// Notifications never break the request that triggers them.
const safely = (label, fn) => fn().catch((err) => logger.error(`${label} failed: ${err.message}`));

exports.notifyVendorsOfOrder = (order) => safely('Vendor order notification', async () => {
  const vendorIds = [...new Set(order.items.map((i) => String(i.vendor)))];
  const vendors = await Vendor.find({ _id: { $in: vendorIds } }).populate('user', 'email name');
  await Promise.all(vendors.map((v) => {
    const to = v.businessEmail || v.user?.email;
    if (!to) return null;
    const items = order.items.filter((i) => String(i.vendor) === String(v._id));
    return sendEmail({ to, template: 'vendorNewOrder', data: { vendor: v, order, items } });
  }));
});

exports.notifyCustomer = (order, template, extra = {}) => safely(`Customer ${template} email`, async () => {
  const user = await User.findById(order.user).select('name email');
  // WhatsApp goes to the delivery phone, so it is sent even if the account has no email
  sendWhatsAppUpdate(template, { order, user });
  if (!user?.email) return;
  await sendEmail({ to: user.email, template, data: { order, user, ...extra } });
});
