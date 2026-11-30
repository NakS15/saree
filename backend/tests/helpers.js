const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const User = require('../src/models/User.model');
const Vendor = require('../src/models/Vendor.model');
const Category = require('../src/models/Category.model');
const Product = require('../src/models/Product.model');

exports.app = app;
exports.api = () => request(app);

exports.connect = () => mongoose.connect(process.env.MONGO_URI);
exports.disconnect = () => mongoose.disconnect();

// Safe: setup.js guarantees this is a test database
exports.reset = async () => {
  for (const model of Object.values(mongoose.models)) await model.deleteMany({});
};

let counter = 0;
exports.createUser = async ({ role = 'customer', verified = true, name = 'Test User', password = 'Password123!' } = {}) => {
  counter += 1;
  return User.create({
    name, email: `user${Date.now()}${counter}@example.com`, password, role,
    isEmailVerified: verified, isActive: true,
  });
};

exports.loginAs = async (user, password = 'Password123!') => {
  const res = await request(app).post('/api/v1/auth/login').send({ email: user.email, password });
  return res.body.accessToken;
};

exports.addAddress = async (user) => {
  const fresh = await User.findById(user._id);
  fresh.addresses.push({ fullName: 'Test Buyer', phone: '9999999999', addressLine1: '1 Test Lane', city: 'Pune', state: 'Maharashtra', pincode: '411001' });
  await fresh.save();
  return fresh.addresses[fresh.addresses.length - 1]._id.toString();
};

// An approved seller with one category and products to buy
exports.createCatalog = async ({ prices = [2000], stock = 10 } = {}) => {
  const category = await Category.create({ name: 'Silk Sarees', slug: 'silk-sarees' });
  const vendorUser = await exports.createUser({ role: 'vendor', name: 'Seller One' });
  const vendor = await Vendor.create({ user: vendorUser._id, businessName: 'Test Atelier', status: 'active', businessEmail: vendorUser.email });
  const products = [];
  for (const [i, price] of prices.entries()) {
    products.push(await Product.create({
      vendor: vendor._id, category: category._id, name: `Test Saree ${i + 1}`, slug: `test-saree-${i + 1}-${Date.now()}`,
      description: 'A test piece', price, stock, status: 'active', images: [{ url: 'https://example.com/a.jpg', isPrimary: true }],
      attributes: { fabric: 'Silk' },
    }));
  }
  return { category, vendorUser, vendor, products };
};

exports.auth = (token) => ({ Authorization: `Bearer ${token}` });
