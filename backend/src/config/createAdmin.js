require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const User = require('../models/User.model');

// Usage: ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='...' [ADMIN_NAME='Your Name'] npm run create-admin
(async () => {
  const email    = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  const name     = process.env.ADMIN_NAME || 'Administrator';

  if (!/^\S+@\S+\.\S+$/.test(email)) { console.error('Set ADMIN_EMAIL to a valid email address.'); process.exit(1); }
  if (password.length < 12 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    console.error('ADMIN_PASSWORD must be at least 12 characters and contain letters and numbers.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);

  let user = await User.findOne({ email });
  if (user) {
    user.role = 'admin';
    user.password = password; // hashed by the model's pre-save hook
  } else {
    user = new User({ name, email, password, role: 'admin' });
  }
  user.isEmailVerified = true;
  user.isActive = true;
  await user.save();

  console.log(`Admin account ready: ${email}`);
  await mongoose.disconnect();
  process.exit(0);
})().catch((err) => { console.error(err.message); process.exit(1); });
