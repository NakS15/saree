const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const Product = require('../src/models/Product.model');
const Order = require('../src/models/Order.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);

describe('public product listing', () => {
  it('never reveals unpublished products through filters', async () => {
    const { vendor, category } = await createCatalog();
    await Product.create({ vendor: vendor._id, category: category._id, name: 'Secret Draft', slug: 'secret-draft', description: 'x', price: 100, stock: 1, status: 'draft' });

    for (const query of ['status=draft', 'status[in]=draft,active', 'status[ne]=active']) {
      const res = await api().get(`/api/v1/products?${query}`);
      expect(res.status).toBe(200);
      expect(res.body.data.some((p) => p.name === 'Secret Draft')).toBe(false);
    }
  });

  it('does not expose seller KYC or bank data on the public storefront', async () => {
    const { vendor } = await createCatalog();
    vendor.kyc = { panNumber: 'ABCDE1234F', status: 'approved' };
    vendor.bankDetails = { ifscCode: 'HDFC0001234', upiId: 'secret@upi' };
    vendor.totalRevenue = 123456;
    await vendor.save();

    const res = await api().get(`/api/v1/vendors/${vendor.slug}`);
    expect(res.status).toBe(200);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/ABCDE1234F|HDFC0001234|secret@upi|123456|commissionRate/);
  });
});

describe('cart', () => {
  it('rejects negative, zero, fractional and oversized quantities', async () => {
    const { products } = await createCatalog();
    const buyer = await createUser();
    const token = await loginAs(buyer);

    for (const quantity of [-5, 0, 1.5, 11, '1e3']) {
      const res = await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity });
      expect(res.status).toBe(400);
    }
    const ok = await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 1 });
    expect(ok.status).toBe(200);

    const itemId = ok.body.data.items[0]._id;
    const neg = await api().put(`/api/v1/cart/${itemId}`).set(auth(token)).send({ quantity: 1.5 });
    expect(neg.status).toBe(400);
  });
});

describe('orders', () => {
  const makeOrder = async (buyer, products) => {
    const token = await loginAs(buyer);
    const addressId = await addAddress(buyer);
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 1 });
    const res = await api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId });
    expect(res.status).toBe(201);
    return { token, order: res.body.data };
  };

  it("stops another seller changing, shipping or tracking someone else's order", async () => {
    const { products, vendorUser } = await createCatalog();
    const buyer = await createUser();
    const { order } = await makeOrder(buyer, products);

    const otherSellerUser = await createUser({ role: 'vendor' });
    const Vendor = require('../src/models/Vendor.model');
    await Vendor.create({ user: otherSellerUser._id, businessName: 'Other Atelier', status: 'active' });
    const other = await loginAs(otherSellerUser);

    expect((await api().put(`/api/v1/orders/${order._id}/vendor-update`).set(auth(other)).send({ status: 'delivered' })).status).toBe(404);
    expect((await api().post(`/api/v1/orders/${order._id}/create-shipment`).set(auth(other))).status).toBe(404);
    expect((await api().get(`/api/v1/orders/${order._id}/track`).set(auth(other))).status).toBe(403);

    const owner = await loginAs(vendorUser);
    expect((await api().put(`/api/v1/orders/${order._id}/vendor-update`).set(auth(owner)).send({ status: 'refunded' })).status).toBe(400);
    expect((await api().put(`/api/v1/orders/${order._id}/vendor-update`).set(auth(owner)).send({ status: 'processing' })).status).toBe(200);
  });

  it('only shows a seller their own items', async () => {
    const { products, vendorUser, category } = await createCatalog();
    const Vendor = require('../src/models/Vendor.model');
    const otherUser = await createUser({ role: 'vendor' });
    const otherVendor = await Vendor.create({ user: otherUser._id, businessName: 'Other Atelier', status: 'active' });
    const otherProduct = await Product.create({ vendor: otherVendor._id, category: category._id, name: 'Other Saree', slug: 'other-saree', description: 'x', price: 1500, stock: 5, status: 'active' });

    const buyer = await createUser();
    const token = await loginAs(buyer);
    const addressId = await addAddress(buyer);
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 1 });
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: otherProduct._id, quantity: 1 });
    await api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId });

    const res = await api().get('/api/v1/orders/vendor/orders').set(auth(await loginAs(vendorUser)));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].items.map((i) => i.name)).toEqual(['Test Saree 1']);
  });

  it('turns returns into a request that an admin must approve', async () => {
    const { products, vendorUser } = await createCatalog();
    const buyer = await createUser();
    const { token, order } = await makeOrder(buyer, products);
    await api().put(`/api/v1/orders/${order._id}/vendor-update`).set(auth(await loginAs(vendorUser))).send({ status: 'delivered' });

    const ask = await api().post(`/api/v1/payments/refund/${order._id}`).set(auth(token)).send({ reason: 'Colour differs' });
    expect(ask.status).toBe(200);
    expect((await Order.findById(order._id)).status).toBe('return_requested');

    expect((await api().post(`/api/v1/payments/refund/${order._id}/approve`).set(auth(token))).status).toBe(403);

    const admin = await createUser({ role: 'admin' });
    const approve = await api().post(`/api/v1/payments/refund/${order._id}/approve`).set(auth(await loginAs(admin)));
    expect(approve.status).toBe(200);
    expect((await Order.findById(order._id)).status).toBe('returned'); // COD: nothing to refund online
  });

  it('refuses returns after the 7-day window', async () => {
    const { products, vendorUser } = await createCatalog();
    const buyer = await createUser();
    const { token, order } = await makeOrder(buyer, products);
    await api().put(`/api/v1/orders/${order._id}/vendor-update`).set(auth(await loginAs(vendorUser))).send({ status: 'delivered' });
    await Order.updateOne({ _id: order._id }, { 'shipping.deliveredAt': new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) });

    const res = await api().post(`/api/v1/payments/refund/${order._id}`).set(auth(token)).send({ reason: 'Too late' });
    expect(res.status).toBe(400);
  });
});

describe('misc hardening', () => {
  it('answers requests from unknown websites with 403', async () => {
    expect((await api().get('/api/v1/categories').set('Origin', 'https://evil.example')).status).toBe(403);
  });

  it('has no unauthenticated upload route', async () => {
    expect((await api().post('/api/v1/upload/test')).status).toBe(404);
  });

  it('gives the same forgot-password reply for known and unknown emails', async () => {
    const user = await createUser();
    const known = await api().post('/api/v1/auth/forgot-password').send({ email: user.email });
    const unknown = await api().post('/api/v1/auth/forgot-password').send({ email: 'nobody@example.com' });
    expect(known.status).toBe(unknown.status);
    expect(known.body).toEqual(unknown.body);
  });

  it('tolerates regex characters in the admin user search', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await api().get('/api/v1/admin/users').query({ search: '((([' }).set(auth(await loginAs(admin)));
    expect(res.status).toBe(200);
  });
});
