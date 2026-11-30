require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Subscriber = require('../models/Subscriber.model');
const { unsubscribeToken } = require('../routes/newsletter.routes');

// Prints active newsletter subscribers as CSV, with a ready-made unsubscribe link for each.
// Usage: CLIENT_API_URL=https://your-backend/api/v1 npm run export-subscribers > subscribers.csv
(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const base = (process.env.CLIENT_API_URL || 'http://localhost:5000/api/v1').replace(/\/$/, '');
  const subs = await Subscriber.find({ isSubscribed: true }).sort('createdAt');
  console.log('email,subscribed_at,unsubscribe_link');
  subs.forEach((s) => console.log(`${s.email},${s.consentAt.toISOString()},${base}/newsletter/unsubscribe?email=${encodeURIComponent(s.email)}&token=${unsubscribeToken(s.email)}`));
  await mongoose.disconnect();
  process.exit(0);
})().catch((err) => { console.error(err.message); process.exit(1); });
