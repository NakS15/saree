const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const Subscriber = require('../models/Subscriber.model');
const ErrorResponse = require('../utils/errorResponse');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Signed so only someone holding a link we generated can unsubscribe an address.
const unsubscribeToken = (email) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET || 'dev').update(email.toLowerCase()).digest('hex');

// POST /newsletter/subscribe
router.post('/subscribe', async (req, res, next) => {
  // Hidden field that real visitors leave empty; bots fill it in
  if (req.body.website) return res.status(200).json({ success: true, message: 'Thank you for subscribing.' });

  const email = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return next(new ErrorResponse('Please enter a valid email address', 400));

  await Subscriber.findOneAndUpdate(
    { email },
    { $set: { isSubscribed: true, consentAt: new Date() }, $unset: { unsubscribedAt: 1 } },
    { upsert: true },
  );
  res.status(200).json({ success: true, message: 'Thank you for subscribing.' });
});

// GET /newsletter/unsubscribe?email=...&token=...
router.get('/unsubscribe', async (req, res) => {
  const email = String(req.query.email || '').toLowerCase();
  const token = String(req.query.token || '');
  const expected = unsubscribeToken(email);
  const valid = token.length === expected.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  if (valid) await Subscriber.updateOne({ email }, { isSubscribed: false, unsubscribedAt: new Date() });
  res.status(valid ? 200 : 400).type('html').send(
    `<p style="font-family:Arial,sans-serif;text-align:center;margin-top:15vh">${valid ? 'You have been unsubscribed.' : 'This unsubscribe link is not valid.'}</p>`,
  );
});

module.exports = router;
module.exports.unsubscribeToken = unsubscribeToken;
