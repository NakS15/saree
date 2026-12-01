jest.mock('../src/utils/sendEmail', () => jest.fn().mockResolvedValue(true));

const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const User = require('../src/models/User.model');
const Order = require('../src/models/Order.model');
const PointsTransaction = require('../src/models/PointsTransaction.model');

beforeAll(async () => { await connect(); await PointsTransaction.init(); await User.init(); });
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);

const balance = async (u) => (await User.findById(u._id)).points;
const codOrder = async (token, user, body = {}) => {
  const addressId = await addAddress(user);
  return api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId, ...body });
};
const deliver = (vendorToken, orderId) => api().put(`/api/v1/orders/${orderId}/vendor-update`).set(auth(vendorToken)).send({ status: 'delivered' });

describe('loyalty points', () => {
  it('earns 2% on delivery, and can be spent (up to 20% of the order) at checkout', async () => {
    const { products, vendorUser } = await createCatalog({ prices: [2000], stock: 10 });
    const vendorToken = await loginAs(vendorUser);
    const buyer = await createUser();
    const token = await loginAs(buyer);

    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 2 });
    const first = await codOrder(token, buyer);
    expect(first.status).toBe(201);
    expect((await deliver(vendorToken, first.body.data._id)).status).toBe(200);
    expect(await balance(buyer)).toBe(80); // 2% of 4000
    expect((await Order.findById(first.body.data._id)).pointsEarned).toBe(80);

    // Delivering again does not earn twice
    await deliver(vendorToken, first.body.data._id);
    expect(await balance(buyer)).toBe(80);

    await User.updateOne({ _id: buyer._id }, { points: 1000 });
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 1 });
    const second = await codOrder(token, buyer, { usePoints: true });
    expect(second.status).toBe(201);
    expect(second.body.data.pointsUsed).toBe(400); // 20% of 2000
    expect(second.body.data.totalAmount).toBe(2000 + 100 + 99 + 49 - 400); // + 5% tax + shipping + COD fee
    expect(await balance(buyer)).toBe(600);
    const spent = await PointsTransaction.findOne({ user: buyer._id, type: 'redeem' });
    expect(String(spent.order)).toBe(second.body.data._id);

    // Cancelling gives the points back
    await api().put(`/api/v1/orders/${second.body.data._id}/cancel`).set(auth(token)).send({});
    expect(await balance(buyer)).toBe(1000);
  });

  it('takes back earned points and refunds spent points when a return is approved', async () => {
    const { products, vendorUser } = await createCatalog({ prices: [3000] });
    const buyer = await createUser();
    const token = await loginAs(buyer);
    await User.updateOne({ _id: buyer._id }, { points: 100 });
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id });
    const res = await codOrder(token, buyer, { usePoints: true });
    expect(res.body.data.pointsUsed).toBe(100);
    await deliver(await loginAs(vendorUser), res.body.data._id);
    expect(await balance(buyer)).toBe(58); // 0 left + 2% of (3000 - 100)

    await api().post(`/api/v1/payments/refund/${res.body.data._id}`).set(auth(token)).send({ reason: 'Not as expected' });
    const admin = await createUser({ role: 'admin' });
    expect((await api().post(`/api/v1/payments/refund/${res.body.data._id}/approve`).set(auth(await loginAs(admin)))).status).toBe(200);
    expect(await balance(buyer)).toBe(100);
  });

  it('ignores a request to use points when there are none', async () => {
    const { products } = await createCatalog({ prices: [2000] });
    const buyer = await createUser();
    const token = await loginAs(buyer);
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id });
    const res = await codOrder(token, buyer, { usePoints: true });
    expect(res.status).toBe(201);
    expect(res.body.data.pointsUsed).toBe(0);
  });
});

describe('referrals', () => {
  it('gives the friend a welcome gift and the inviter a reward once the friend\u2019s first order arrives', async () => {
    const { products, vendorUser } = await createCatalog({ prices: [2000], stock: 10 });
    const vendorToken = await loginAs(vendorUser);
    const inviter = await createUser();
    const rewards = await api().get('/api/v1/users/rewards').set(auth(await loginAs(inviter)));
    const code = rewards.body.data.referralCode;
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    expect(rewards.body.data.referralLink).toContain(`/register?ref=${code}`);

    const reg = await api().post('/api/v1/auth/register').send({ name: 'Friend', email: 'friend@example.com', password: 'Password123!', ref: code.toLowerCase() });
    expect(reg.status).toBe(201);
    const friend = await User.findOne({ email: 'friend@example.com' });
    expect(String(friend.referredBy)).toBe(String(inviter._id));
    expect(friend.points).toBe(200);
    expect(await balance(inviter)).toBe(0);

    await User.updateOne({ _id: friend._id }, { isEmailVerified: true });
    const token = reg.body.accessToken;
    for (let i = 0; i < 2; i++) {
      await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id });
      const order = await codOrder(token, friend);
      expect(order.status).toBe(201);
      await deliver(vendorToken, order.body.data._id);
    }
    expect(await balance(inviter)).toBe(200); // rewarded once, not per order

    const after = await api().get('/api/v1/users/rewards').set(auth(await loginAs(inviter)));
    expect(after.body.data).toMatchObject({ points: 200, invited: 1, rewarded: 1 });
    expect(after.body.data.history[0].type).toBe('referral_bonus');
  });

  it('ignores unknown codes', async () => {
    const reg = await api().post('/api/v1/auth/register').send({ name: 'Xavier', email: 'x@example.com', password: 'Password123!', ref: 'NOPE00' });
    expect(reg.status).toBe(201);
    const u = await User.findOne({ email: 'x@example.com' });
    expect(u.points).toBe(0);
    expect(u.referredBy).toBeUndefined();
  });
});
