require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const User = require('../models/User.model');
const Vendor = require('../models/Vendor.model');

// Creates (or updates) the in-house designer's seller account, ready to list products.
// Usage: DESIGNER_EMAIL=... DESIGNER_PASSWORD='...' DESIGNER_NAME='Her Name' BRAND_NAME='Label Name' npm run create-designer
(async () => {
  const email    = String(process.env.DESIGNER_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.DESIGNER_PASSWORD || '');
  const name     = process.env.DESIGNER_NAME || 'Designer';
  const brand    = process.env.BRAND_NAME || name;

  if (!/^\S+@\S+\.\S+$/.test(email)) { console.error('Set DESIGNER_EMAIL to a valid email address.'); process.exit(1); }
  if (password.length < 12 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    console.error('DESIGNER_PASSWORD must be at least 12 characters and contain letters and numbers.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);

  let user = await User.findOne({ email });
  if (user?.role === 'admin') { console.error('That email is an admin account; use a separate email for the designer.'); process.exit(1); }
  if (!user) user = new User({ name, email });
  Object.assign(user, { password, role: 'vendor', isEmailVerified: true, isActive: true }); // password hashed on save
  await user.save();

  let vendor = await Vendor.findOne({ user: user._id });
  if (!vendor) vendor = new Vendor({ user: user._id, businessName: brand, businessEmail: email });
  vendor.status = 'active';
  vendor.kyc = { ...(vendor.kyc?.toObject?.() || {}), status: 'approved' };
  await vendor.save();

  console.log(`Designer account ready: ${email} (label "${vendor.businessName}"). Sign in and use the seller dashboard to add pieces.`);
  await mongoose.disconnect();
  process.exit(0);
})().catch((err) => { console.error(err.message); process.exit(1); });
