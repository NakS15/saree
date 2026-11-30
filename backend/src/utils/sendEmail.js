const nodemailer = require('nodemailer');
const logger     = require('../config/logger');
const { brand }  = require('../config/brand');

const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST,
  port:   parseInt(process.env.SMTP_PORT),
  secure: process.env.SMTP_PORT === '465',
  auth: {
    user: process.env.SMTP_EMAIL,
    pass: process.env.SMTP_PASSWORD,
  },
  // Fail fast instead of hanging when the mail port is blocked or the host is down
  connectionTimeout: 10000,
  greetingTimeout:   10000,
  socketTimeout:     20000,
});

// ─── Email templates ───
// Names, product titles and reasons come from users and sellers, so they are escaped before going into HTML
const esc = (s = '') => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const button = (href, label) => `<p style="text-align:center;margin:28px 0"><a href="${esc(href)}" style="background:#161311;color:#faf7f2;padding:13px 30px;text-decoration:none;letter-spacing:2px;font-size:13px">${label}</a></p>`;
const footer = (unsubscribeUrl) => (unsubscribeUrl ? `<p style="color:#9a948b;font-size:11px;margin-top:28px">You get these reminders because you have a ${brand()} account. <a href="${esc(unsubscribeUrl)}" style="color:#9a948b">Stop reminder emails</a>.</p>` : '');
const productRow = (p) => `
  <tr><td style="padding:8px 0;width:72px">${p.image ? `<img src="${esc(p.image)}" width="64" height="80" style="object-fit:cover;display:block" alt="">` : ''}</td>
  <td style="padding:8px 12px"><a href="${esc(p.url)}" style="color:#161311">${esc(p.name)}</a>${p.price ? `<br><span style="color:#6b655c">${inr(p.price)}</span>` : ''}</td></tr>`;
const simple = (heading, body) => `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#fff;border:1px solid #e7e1d8">
    <div style="background:#161311;padding:24px;text-align:center"><span style="color:#faf7f2;font-size:20px;letter-spacing:6px">${brand().toUpperCase()}</span></div>
    <div style="padding:28px;color:#403b34;line-height:1.6"><h2 style="margin-top:0">${heading}</h2>${body}</div>
  </div>`;

const templates = {
  emailVerification: ({ name, verifyUrl, code }) => ({
    subject: `Verify your ${brand()} account`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 20px rgba(0,0,0,0.08)">
        <div style="background:linear-gradient(135deg,#c41e3a,#8b1a2e);padding:32px;text-align:center">
          <h1 style="color:#fff;margin:0;font-size:28px">${brand()}</h1>
        </div>
        <div style="padding:32px">
          <h2 style="color:#1f2937">Hello ${esc(name)}! 👋</h2>
          <p style="color:#6b7280;line-height:1.6">Please verify your email address to start shopping.</p>
          <div style="text-align:center;margin:32px 0">
            <a href="${verifyUrl}" style="background:#c41e3a;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:16px">Verify Email</a>
          </div>
          ${code ? `<p style="color:#6b7280;text-align:center">Or enter this code at checkout:</p><p style="text-align:center;font-size:30px;letter-spacing:8px;font-weight:bold;color:#1f2937;margin:8px 0">${code}</p>` : ''}
          <p style="color:#9ca3af;font-size:12px">The code is valid for 10 minutes and the link for 24 hours. If you didn't create an account, ignore this email.</p>
        </div>
      </div>`,
  }),

  passwordReset: ({ name, resetUrl }) => ({
    subject: `Reset your ${brand()} password`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 20px rgba(0,0,0,0.08)">
        <div style="background:linear-gradient(135deg,#c41e3a,#8b1a2e);padding:32px;text-align:center">
          <h1 style="color:#fff;margin:0">${brand()}</h1>
        </div>
        <div style="padding:32px">
          <h2 style="color:#1f2937">Hi ${esc(name)},</h2>
          <p style="color:#6b7280">We received a request to reset your password.</p>
          <div style="text-align:center;margin:32px 0">
            <a href="${resetUrl}" style="background:#c41e3a;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold">Reset Password</a>
          </div>
          <p style="color:#9ca3af;font-size:12px">Link expires in 1 hour. If you didn't request this, please ignore.</p>
        </div>
      </div>`,
  }),

  orderConfirmation: ({ order, user }) => ({
    subject: `🎉 Order Confirmed — #${order.orderNumber}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden">
        <div style="background:linear-gradient(135deg,#c41e3a,#8b1a2e);padding:32px;text-align:center">
          <h1 style="color:#fff;margin:0">${brand()}</h1>
          <p style="color:rgba(255,255,255,0.8);margin:8px 0 0">Order Confirmation</p>
        </div>
        <div style="padding:32px">
          <h2 style="color:#1f2937">Thank you, ${esc(user.name)}! 🎊</h2>
          <p style="color:#6b7280">Your order <strong>#${order.orderNumber}</strong> has been confirmed.</p>
          <div style="background:#fef3c7;border:1px solid #fde68a;border-radius:8px;padding:16px;margin:16px 0">
            <p style="margin:0;color:#92400e;font-weight:bold">Order Total: ₹${order.totalAmount.toLocaleString('en-IN')}</p>
          </div>
          <p style="color:#6b7280;font-size:14px">Estimated delivery: 5–7 business days.</p>
        </div>
      </div>`,
  }),

  orderCancelled: ({ order }) => ({
    subject: `❌ Order Cancelled — #${order.orderNumber}`,
    html: `<p>Your order #${order.orderNumber} has been cancelled. A refund will be processed in 5–7 business days if applicable.</p>`,
  }),

  vendorNewOrder: ({ vendor, order, items }) => ({
    subject: `New order #${order.orderNumber} on ${brand()}`,
    html: simple(`Hello ${esc(vendor.businessName)}`, `
      <p>You have a new order <strong>#${order.orderNumber}</strong>.</p>
      <ul>${items.map((i) => `<li>${esc(i.name)} &times; ${i.quantity}${i.giftWrap ? `<br><small>Gift wrap${i.giftMessage ? `, note: "${esc(i.giftMessage)}"` : ''}</small>` : ''}</li>`).join('')}</ul>
      <p>Please sign in to your seller dashboard to process and ship it promptly.</p>`),
  }),

  orderShipped: ({ order, user }) => ({
    subject: `Your order #${order.orderNumber} has shipped`,
    html: simple(`Hello ${esc(user.name)}`, `
      <p>Your order <strong>#${order.orderNumber}</strong> is on its way.</p>
      ${order.shipping?.trackingNumber ? `<p>Tracking number: <strong>${esc(order.shipping.trackingNumber)}</strong></p>` : ''}
      ${order.shipping?.trackingUrl ? `<p><a href="${esc(order.shipping.trackingUrl)}">Track your package</a></p>` : ''}`),
  }),

  orderDelivered: ({ order, user }) => ({
    subject: `Your order #${order.orderNumber} has been delivered`,
    html: simple(`Hello ${esc(user.name)}`, `
      <p>Your order <strong>#${order.orderNumber}</strong> has been delivered. We hope you love it.</p>
      <p>If something is not right, you can request a return from the order page within 7 days of delivery.</p>`),
  }),

  returnApproved: ({ order, user }) => ({
    subject: `Your return for order #${order.orderNumber} is approved`,
    html: simple(`Hello ${esc(user.name)}`, `
      <p>We have approved the return for order <strong>#${order.orderNumber}</strong>.</p>
      <p>${order.paymentStatus === 'refunded' ? 'Your payment is being refunded to the original payment method; banks usually take 5-7 business days.' : 'We will contact you to arrange your refund.'}</p>`),
  }),

  vendorReview: ({ vendor, action, reason }) => ({
    subject: `Your ${brand()} vendor application has been ${action}d`,
    html: `<p>Dear ${esc(vendor.businessName)},</p><p>Your vendor application has been <strong>${action}d</strong>.${reason ? `<br/>Reason: ${esc(reason)}` : ''}</p>`,
  }),

  abandonedCart: ({ user, items, cartUrl, unsubscribeUrl, second }) => ({
    subject: second ? 'Still thinking it over? Your sarees are waiting' : 'You left something beautiful in your cart',
    html: simple(`Hello ${esc(user.name)}`, `
      <p>${second ? 'The pieces in your cart are still available, but many are one of a kind and may not stay for long.' : 'You left these in your cart. They are saved for you whenever you are ready.'}</p>
      <table style="width:100%;border-collapse:collapse">${items.map(productRow).join('')}</table>
      ${button(cartUrl, 'RETURN TO CART')}${footer(unsubscribeUrl)}`),
  }),

  priceDrop: ({ user, product, oldPrice, unsubscribeUrl }) => ({
    subject: `Price drop: ${product.name} is now ${inr(product.price)}`,
    html: simple(`Good news, ${esc(user.name)}`, `
      <p>A piece on your wishlist is now <strong>${inr(product.price)}</strong> (was ${inr(oldPrice)}).</p>
      <table style="width:100%;border-collapse:collapse">${productRow(product)}</table>
      ${button(product.url, 'VIEW THE PIECE')}${footer(unsubscribeUrl)}`),
  }),

  backInStock: ({ user, product, unsubscribeUrl }) => ({
    subject: `Back in stock: ${product.name}`,
    html: simple(`Hello ${esc(user.name)}`, `
      <p>A piece on your wishlist is available again. Handwoven pieces sell quickly, so you may want to act soon.</p>
      <table style="width:100%;border-collapse:collapse">${productRow(product)}</table>
      ${button(product.url, 'VIEW THE PIECE')}${footer(unsubscribeUrl)}`),
  }),

  dropEarlyAccess: ({ drop, url }) => ({
    subject: `Early access: ${drop.name} is open for you`,
    html: simple(`Early access to ${esc(drop.name)}`, `
      <p>You’re on the list, so you can shop <strong>${esc(drop.name)}</strong> before everyone else.</p>
      <p>Sign in with this email address to see the pieces. It opens to everyone on ${new Date(drop.launchAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST.</p>
      ${button(url, 'SHOP EARLY')}`),
  }),

  dropLive: ({ drop, url }) => ({
    subject: `${drop.name} is live`,
    html: simple(`${esc(drop.name)} is here`, `
      <p>The drop you asked about is now live. Pieces are made in small numbers and may not come back once they sell out.</p>
      ${drop.heroImage ? `<p><img src="${esc(drop.heroImage)}" alt="" style="width:100%;max-width:540px"></p>` : ''}
      ${button(url, 'SHOP THE DROP')}`),
  }),

  reviewRequest: ({ user, order, items, unsubscribeUrl }) => ({
    subject: `How are you enjoying your order #${order.orderNumber}?`,
    html: simple(`Hello ${esc(user.name)}`, `
      <p>We hope you love your new saree. A short review helps other shoppers and the weavers who made it.</p>
      <table style="width:100%;border-collapse:collapse">${items.map(productRow).join('')}</table>
      ${button(items[0].url, 'WRITE A REVIEW')}${footer(unsubscribeUrl)}`),
  }),
};

// ─── Main send function ───────────────────────────────────────────────────────
// Resolves true when the email was sent (or, outside production, logged); false when it could not be delivered.
const sendEmail = async ({ to, template, data, subject, html }) => {
  // Without SMTP configured, log the email in development; in production report failure
  if (!process.env.SMTP_EMAIL || /^your_/.test(process.env.SMTP_EMAIL)) {
    logger.warn(`[EMAIL NOT SENT - SMTP not configured] To: ${to} | Template: ${template || 'custom'}`);
    if (process.env.NODE_ENV === 'production') return false;
    if (data?.verifyUrl)  logger.info(`  Verify URL:  ${data.verifyUrl}`);
    if (data?.resetUrl)   logger.info(`  Reset URL:   ${data.resetUrl}`);
    if (data?.code)       logger.info(`  Code:        ${data.code}`);
    return true;
  }
  try {
    let emailSubject = subject;
    let emailHtml    = html;

    if (template && templates[template]) {
      const tpl    = templates[template](data);
      emailSubject = tpl.subject;
      emailHtml    = tpl.html;
    }

    await transporter.sendMail({
      from:    `"${process.env.FROM_NAME}" <${process.env.FROM_EMAIL}>`,
      to,
      subject: emailSubject,
      html:    emailHtml,
    });

    logger.info(`Email sent: ${template || 'custom'} → ${to}`);
    return true;
  } catch (err) {
    logger.error(`Email send failed to ${to}: ${err.message}`);
    // Don't throw — email failure should not break the request; callers that care check the result
    return false;
  }
};

module.exports = sendEmail;
