const crypto = require('crypto');
const axios = require('axios');
const logger = require('../config/logger');

// Meta Conversions API: reports each purchase from the server, so ad results still count sales when the browser
// Pixel is blocked. Off unless META_PIXEL_ID and META_CAPI_TOKEN are set, and only for shoppers who accepted ad cookies.
// The event_id matches the browser Pixel's eventID, so Meta counts each order once.
const sha = (v) => (v ? crypto.createHash('sha256').update(String(v).trim().toLowerCase()).digest('hex') : undefined);
const phoneDigits = (p) => {
  const d = String(p || '').replace(/\D/g, '');
  return d.length === 10 ? `91${d}` : d || undefined;
};

exports.enabled = () => Boolean(process.env.META_PIXEL_ID && process.env.META_CAPI_TOKEN);

exports.buildPurchaseEvent = (order, user, adMatch) => {
  const addr = order.shippingAddress || {};
  const [first, ...rest] = String(addr.fullName || user?.name || '').trim().split(/\s+/);
  const userData = {
    em: user?.email ? [sha(user.email)] : undefined,
    ph: [sha(phoneDigits(addr.phone || user?.phone))].filter(Boolean),
    fn: first ? [sha(first)] : undefined,
    ln: rest.length ? [sha(rest.join(' '))] : undefined,
    ct: addr.city ? [sha(String(addr.city).replace(/\s/g, ''))] : undefined,
    zp: addr.pincode ? [sha(addr.pincode)] : undefined,
    country: [sha('in')],
    external_id: [sha(String(order.user))],
    client_ip_address: adMatch.ip,
    client_user_agent: adMatch.userAgent,
    fbp: adMatch.fbp,
    fbc: adMatch.fbc,
  };
  const site = (process.env.SITE_URL || process.env.CLIENT_URL || '').replace(/\/$/, '');
  return {
    event_name: 'Purchase',
    event_time: Math.floor(new Date(order.createdAt || Date.now()).getTime() / 1000),
    event_id: `purchase_${order._id}`,
    action_source: 'website',
    event_source_url: `${site}/checkout`,
    user_data: JSON.parse(JSON.stringify(userData)),
    custom_data: {
      currency: 'INR',
      value: order.totalAmount,
      order_id: order.orderNumber,
      content_type: 'product',
      content_ids: order.items.map((i) => String(i.product)),
      num_items: order.items.reduce((s, i) => s + i.quantity, 0),
    },
  };
};

// Fire and forget: an ad report must never hold up or break an order
exports.sendPurchase = (order, user, adMatch) => {
  if (!exports.enabled() || !adMatch) return Promise.resolve();
  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(process.env.META_PIXEL_ID)}/events`;
  const body = {
    data: [exports.buildPurchaseEvent(order, user, adMatch)],
    ...(process.env.META_CAPI_TEST_CODE && { test_event_code: process.env.META_CAPI_TEST_CODE }),
  };
  return axios.post(url, body, { params: { access_token: process.env.META_CAPI_TOKEN }, timeout: 8000 })
    .catch((e) => logger.warn(`Meta Conversions API failed for ${order.orderNumber}: ${e.response?.data?.error?.message || e.message}`));
};
