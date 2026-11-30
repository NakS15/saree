const mockOrdersCreate = jest.fn();
jest.mock('razorpay', () => jest.fn().mockImplementation(() => ({
  orders: { create: (...a) => mockOrdersCreate(...a) },
  payments: { refund: jest.fn() },
})));
jest.mock('../src/utils/sendEmail', () => jest.fn().mockResolvedValue(true));

const crypto = require('crypto');
const axios = require('axios');
const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const Order = require('../src/models/Order.model');
const PendingPayment = require('../src/models/PendingPayment.model');

const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: {} });
const capiCalls = () => post.mock.calls.filter(([url]) => url.includes('graph.facebook.com') && url.includes('/events'));

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(async () => {
  await reset();
  products = null;
  post.mockClear();
  mockOrdersCreate.mockReset().mockImplementation(async (o) => ({ id: `order_${crypto.randomBytes(5).toString('hex')}`, amount: o.amount, currency: 'INR' }));
  Object.assign(process.env, { META_PIXEL_ID: '1234567890', META_CAPI_TOKEN: 'test-token' });
});
afterEach(() => { delete process.env.META_PIXEL_ID; delete process.env.META_CAPI_TOKEN; });

const attribution = { source: 'Instagram', medium: 'paid_social', campaign: 'diwali-drop<script>', landingPage: '/drops/diwali', junk: 'x' };
const adMatch = { consent: true, fbp: 'fb.1.1700000000000.123456789', fbc: 'fb.1.1700000000000.AbCdEf', evil: 'x' };

let products;
const shopper = async () => {
  products = products || (await createCatalog({ prices: [2000], stock: 20 })).products;
  const buyer = await createUser();
  const token = await loginAs(buyer);
  const addressId = await addAddress(buyer);
  await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 1 });
  return { buyer, token, addressId };
};

describe('campaign source and Meta purchase events', () => {
  it('saves where a COD order came from and reports it to Meta with hashed details only', async () => {
    const { buyer, token, addressId } = await shopper();
    const res = await api().post('/api/v1/payments/cod').set(auth(token)).set('User-Agent', 'TestBrowser/1.0')
      .send({ shippingAddressId: addressId, attribution, adMatch });
    expect(res.status).toBe(201);

    const order = await Order.findById(res.body.data._id).lean();
    expect(order.attribution).toEqual({ source: 'instagram', medium: 'paid_social', campaign: 'diwali-dropscript', landingPage: '/drops/diwali' });

    expect(capiCalls()).toHaveLength(1);
    const [url, body, opts] = capiCalls()[0];
    expect(url).toContain('/1234567890/events');
    expect(opts.params.access_token).toBe('test-token');
    const [event] = body.data;
    expect(event.event_name).toBe('Purchase');
    expect(event.event_id).toBe(`purchase_${order._id}`);
    expect(event.custom_data).toMatchObject({ currency: 'INR', value: order.totalAmount, order_id: order.orderNumber });
    expect(event.user_data.em).toEqual([crypto.createHash('sha256').update(buyer.email.toLowerCase()).digest('hex')]);
    expect(event.user_data).toMatchObject({ fbp: adMatch.fbp, fbc: adMatch.fbc, client_user_agent: 'TestBrowser/1.0' });
    expect(JSON.stringify(body)).not.toContain(buyer.email);
  });

  it('sends nothing to Meta without ad-cookie consent or without the token', async () => {
    const a = await shopper();
    await api().post('/api/v1/payments/cod').set(auth(a.token)).send({ shippingAddressId: a.addressId, attribution, adMatch: { ...adMatch, consent: false } });
    delete process.env.META_CAPI_TOKEN;
    const b = await shopper();
    await api().post('/api/v1/payments/cod').set(auth(b.token)).send({ shippingAddressId: b.addressId, adMatch });
    expect(capiCalls()).toHaveLength(0);
  });

  it('carries source and ad data through an online payment, then deletes the ad data', async () => {
    const { token, addressId } = await shopper();
    const start = await api().post('/api/v1/payments/razorpay/create-order').set(auth(token)).send({ shippingAddressId: addressId, attribution, adMatch });
    const { orderId } = start.body.data;
    const signature = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|pay_ad1`).digest('hex');
    const done = await api().post('/api/v1/payments/razorpay/verify').set(auth(token)).send({ razorpay_order_id: orderId, razorpay_payment_id: 'pay_ad1', razorpay_signature: signature });
    expect(done.status).toBe(201);
    expect(done.body.data.attribution.source).toBe('instagram');

    await new Promise((r) => setTimeout(r, 200)); // the Meta report is sent in the background
    expect(capiCalls()).toHaveLength(1);
    const pending = await PendingPayment.findOne({ razorpayOrderId: orderId }).lean();
    expect(pending.snapshot.adMatch).toBeUndefined();
    expect(pending.snapshot.attribution.source).toBe('instagram');
  });

  it('shows sales by source on the admin dashboard', async () => {
    const a = await shopper();
    await api().post('/api/v1/payments/cod').set(auth(a.token)).send({ shippingAddressId: a.addressId, attribution });
    const b = await shopper();
    await api().post('/api/v1/payments/cod').set(auth(b.token)).send({ shippingAddressId: b.addressId });

    const admin = await loginAs(await createUser({ role: 'admin' }));
    const res = await api().get('/api/v1/admin/analytics').set(auth(admin));
    const rows = res.body.data.salesBySource.map((r) => [r._id.source, r.orders]);
    expect(rows).toEqual(expect.arrayContaining([['instagram', 1], ['direct', 1]]));
  });
});
