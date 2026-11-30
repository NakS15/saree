const axios = require('axios');
const logger = require('../config/logger');

// Order updates through the WhatsApp Business Cloud API (Meta). Off until WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set.
// Each message uses a template you create and get approved in Meta's WhatsApp Manager (see README for the wording).
const TEMPLATES = {
  orderConfirmation: () => process.env.WHATSAPP_TEMPLATE_ORDER_CONFIRMED || 'order_confirmed',
  orderShipped:      () => process.env.WHATSAPP_TEMPLATE_ORDER_SHIPPED || 'order_shipped',
  orderDelivered:    () => process.env.WHATSAPP_TEMPLATE_ORDER_DELIVERED || 'order_delivered',
};

const available = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

// Indian mobile numbers to the international form WhatsApp expects (91XXXXXXXXXX)
function toWhatsAppNumber(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  if (/^0[6-9]\d{9}$/.test(digits)) return `91${digits.slice(1)}`;
  return null;
}

const inr = (n) => `\u20b9${Number(n || 0).toLocaleString('en-IN')}`;

// The values filled into each template's {{1}}, {{2}}, ... placeholders
function templateParams(kind, { order, user }) {
  const name = (user?.name || order.shippingAddress?.fullName || 'there').split(' ')[0];
  if (kind === 'orderConfirmation') return [name, order.orderNumber, inr(order.totalAmount)];
  if (kind === 'orderShipped') return [name, order.orderNumber, order.shipping?.trackingUrl || order.shipping?.trackingNumber || 'your order page'];
  if (kind === 'orderDelivered') return [name, order.orderNumber];
  return null;
}

// Never throws: a WhatsApp problem must not affect the order
async function sendWhatsAppUpdate(kind, { order, user }) {
  if (!available() || !order?.whatsappOptIn || !TEMPLATES[kind]) return false;
  const to = toWhatsAppNumber(order.shippingAddress?.phone);
  if (!to) return false;
  const params = templateParams(kind, { order, user });
  const url = `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || 'v20.0'}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  try {
    await axios.post(url, {
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: TEMPLATES[kind](),
        language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
        components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: String(p).slice(0, 500) })) }],
      },
    }, { headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` }, timeout: 10000 });
    logger.info(`WhatsApp ${kind} sent for order ${order.orderNumber}`);
    return true;
  } catch (err) {
    logger.error(`WhatsApp ${kind} failed for order ${order.orderNumber}: ${err.response?.data?.error?.message || err.message}`);
    return false;
  }
}

module.exports = { sendWhatsAppUpdate, toWhatsAppNumber, available };
