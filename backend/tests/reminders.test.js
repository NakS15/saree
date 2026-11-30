jest.mock('../src/utils/sendEmail', () => jest.fn().mockResolvedValue(true));

const sendEmail = require('../src/utils/sendEmail');
const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog } = require('./helpers');
const { runReminders, reminderToken } = require('../src/jobs/reminders');
const Cart = require('../src/models/Cart.model');
const Product = require('../src/models/Product.model');
const Wishlist = require('../src/models/Wishlist.model');
const Order = require('../src/models/Order.model');
const Review = require('../src/models/Review.model');
const User = require('../src/models/User.model');

const HOUR = 60 * 60 * 1000;
const later = (ms) => new Date(Date.now() + ms);
const sent = (template) => sendEmail.mock.calls.filter(([m]) => m.template === template);

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(async () => { await reset(); sendEmail.mockClear(); });

describe('abandoned cart reminders', () => {
  it('sends one reminder after an hour and one after a day, and starts over when the cart changes', async () => {
    const { products } = await createCatalog({ prices: [1000, 2000] });
    const buyer = await createUser();
    const token = await loginAs(buyer);
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 1 });

    await runReminders(later(30 * 60 * 1000));
    expect(sent('abandonedCart')).toHaveLength(0);

    await runReminders(later(2 * HOUR));
    expect(sent('abandonedCart')).toHaveLength(1);
    expect(sent('abandonedCart')[0][0].data.second).toBe(false);
    expect(sent('abandonedCart')[0][0].data.unsubscribeUrl).toContain('type=reminders');
    await runReminders(later(3 * HOUR));
    expect(sent('abandonedCart')).toHaveLength(1);

    await runReminders(later(25 * HOUR));
    expect(sent('abandonedCart')).toHaveLength(2);
    expect(sent('abandonedCart')[1][0].data.second).toBe(true);
    await runReminders(later(50 * HOUR));
    expect(sent('abandonedCart')).toHaveLength(2);

    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[1]._id, quantity: 1 });
    expect((await Cart.findOne({ user: buyer._id })).remindersSent).toBe(0);
  });

  it('skips unverified customers and those who turned reminders off', async () => {
    const { products } = await createCatalog();
    const unverified = await createUser({ verified: false });
    const optedOut = await createUser();
    await User.updateOne({ _id: optedOut._id }, { 'preferences.reminders': false });
    for (const u of [unverified, optedOut]) await Cart.create({ user: u._id, items: [{ product: products[0]._id, quantity: 1, price: 2000 }] });

    await runReminders(later(2 * HOUR));
    expect(sent('abandonedCart')).toHaveLength(0);
  });
});

describe('wishlist alerts', () => {
  it('emails a price drop of 3% or more once, and ignores small changes', async () => {
    const { products } = await createCatalog({ prices: [10000] });
    const fan = await createUser();
    await Wishlist.create({ user: fan._id, products: [products[0]._id] });

    await runReminders();
    await Product.updateOne({ _id: products[0]._id }, { price: 9900 });
    await runReminders();
    expect(sent('priceDrop')).toHaveLength(0);

    await Product.updateOne({ _id: products[0]._id }, { price: 9000 });
    await runReminders();
    expect(sent('priceDrop')).toHaveLength(1);
    expect(sent('priceDrop')[0][0].data.oldPrice).toBe(10000);
    await runReminders();
    expect(sent('priceDrop')).toHaveLength(1);
  });

  it('emails when a wishlisted piece is back in stock', async () => {
    const { products } = await createCatalog({ stock: 0 });
    const fan = await createUser();
    await Wishlist.create({ user: fan._id, products: [products[0]._id] });

    await runReminders();
    expect(sent('backInStock')).toHaveLength(0);
    await Product.updateOne({ _id: products[0]._id }, { stock: 3 });
    await runReminders();
    expect(sent('backInStock')).toHaveLength(1);
    await runReminders();
    expect(sent('backInStock')).toHaveLength(1);
  });
});

describe('review requests', () => {
  it('asks once, 3 days after delivery, only for items not yet reviewed', async () => {
    const { products, vendor } = await createCatalog({ prices: [1000, 2000] });
    const buyer = await createUser();
    const order = await Order.create({
      user: buyer._id, orderNumber: `R-${Date.now()}`, paymentMethod: 'cod', subtotal: 3000, totalAmount: 3000, status: 'delivered',
      shipping: { deliveredAt: new Date(Date.now() - 4 * 24 * HOUR) },
      items: products.map((p, i) => ({ product: p._id, vendor: vendor._id, name: `Test Saree ${i + 1}`, price: p.price, quantity: 1 })),
    });
    await Review.create({ product: products[0]._id, user: buyer._id, rating: 5, comment: 'Lovely' });

    await runReminders();
    expect(sent('reviewRequest')).toHaveLength(1);
    expect(sent('reviewRequest')[0][0].data.items.map((i) => i.name)).toEqual(['Test Saree 2']);
    expect((await Order.findById(order._id)).reviewRequestedAt).toBeTruthy();
    await runReminders();
    expect(sent('reviewRequest')).toHaveLength(1);
  });
});

describe('opting out', () => {
  it('turns reminders off only with a valid signed link', async () => {
    const user = await createUser();
    expect((await api().post('/api/v1/newsletter/unsubscribe').send({ type: 'reminders', email: user.email, token: 'bad' })).status).toBe(400);
    const ok = await api().post('/api/v1/newsletter/unsubscribe').send({ type: 'reminders', email: user.email, token: reminderToken(user.email) });
    expect(ok.status).toBe(200);
    expect((await User.findById(user._id)).preferences.reminders).toBe(false);
  });

  it('updates one preference without resetting the others, and re-verifies a changed phone', async () => {
    const user = await createUser();
    await User.updateOne({ _id: user._id }, { 'preferences.language': 'hi', phone: '9876543210', isPhoneVerified: true });
    const token = await loginAs(user);

    await api().put('/api/v1/users/profile').set(auth(token)).send({ preferences: { reminders: false, evil: true } });
    let fresh = await User.findById(user._id);
    expect(fresh.preferences.reminders).toBe(false);
    expect(fresh.preferences.language).toBe('hi');
    expect(fresh.isPhoneVerified).toBe(true);

    await api().put('/api/v1/users/profile').set(auth(token)).send({ phone: '9123456780' });
    fresh = await User.findById(user._id);
    expect(fresh.isPhoneVerified).toBe(false);
  });
});
