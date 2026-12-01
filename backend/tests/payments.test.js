// Razorpay is replaced so tests never touch the network
const mockOrdersCreate = jest.fn();
const mockRefund = jest.fn();
jest.mock('razorpay', () => jest.fn().mockImplementation(() => ({
  orders: { create: (...a) => mockOrdersCreate(...a) },
  payments: { refund: (...a) => mockRefund(...a) },
})));
jest.mock('../src/utils/sendEmail', () => jest.fn().mockResolvedValue(true));

const crypto = require('crypto');
const sendEmail = require('../src/utils/sendEmail');
const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const Order = require('../src/models/Order.model');
const Product = require('../src/models/Product.model');
const Cart = require('../src/models/Cart.model');
const PendingPayment = require('../src/models/PendingPayment.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(async () => {
  await reset();
  sendEmail.mockClear();
  mockRefund.mockReset().mockResolvedValue({});
  mockOrdersCreate.mockReset().mockImplementation(async (o) => ({ id: `order_${crypto.randomBytes(5).toString('hex')}`, amount: o.amount, currency: 'INR' }));
});

const hmac = (secret, text) => crypto.createHmac('sha256', secret).update(text).digest('hex');

const webhook = (event, secret = process.env.RAZORPAY_WEBHOOK_SECRET) => {
  const body = JSON.stringify(event);
  return api().post('/api/v1/payments/webhook/razorpay').set('Content-Type', 'application/json').set('x-razorpay-signature', hmac(secret, body)).send(body);
};

const captured = (orderId, paymentId, amount) => ({
  event: 'payment.captured',
  payload: { payment: { entity: { id: paymentId, order_id: orderId, amount, status: 'captured' } } },
});

// A buyer who has started an online payment for one product
const startPayment = async ({ price = 2000, stock = 10 } = {}) => {
  const catalog = await createCatalog({ prices: [price], stock });
  const buyer = await createUser();
  const token = await loginAs(buyer);
  const addressId = await addAddress(buyer);
  await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: catalog.products[0]._id, quantity: 1 });
  const res = await api().post('/api/v1/payments/razorpay/create-order').set(auth(token)).send({ shippingAddressId: addressId });
  expect(res.status).toBe(200);
  return { ...catalog, buyer, token, orderId: res.body.data.orderId, amount: res.body.data.amount };
};

describe('starting a payment', () => {
  it('records what was priced so the order can be created later', async () => {
    const { orderId, amount, buyer } = await startPayment();
    expect(amount).toBe(219900); // 2000 + 5% GST + 99 shipping (complimentary only from 4999)
    const pending = await PendingPayment.findOne({ razorpayOrderId: orderId });
    expect(pending.status).toBe('created');
    expect(String(pending.user)).toBe(String(buyer._id));
    expect(pending.snapshot.items).toHaveLength(1);
    expect(pending.snapshot.totalAmount).toBe(2199);
  });

  it('gives complimentary shipping from 4999', async () => {
    const { amount } = await startPayment({ price: 4999 });
    expect(amount).toBe((4999 + 250) * 100); // 5% GST rounded, no shipping
  });
});

describe('the webhook recovers payments the browser never confirmed', () => {
  it('creates the order once, even if Razorpay and the browser both report it', async () => {
    const { orderId, amount, token, products } = await startPayment();

    const first = await webhook(captured(orderId, 'pay_1', amount));
    expect(first.status).toBe(200);
    const order = await Order.findOne({ 'payment.razorpayPaymentId': 'pay_1' });
    expect(order).toBeTruthy();
    expect(order.paymentStatus).toBe('paid');
    expect((await Product.findById(products[0]._id)).stock).toBe(9);
    expect((await Cart.findOne({})).items).toHaveLength(0);
    expect(sendEmail.mock.calls.map(([m]) => m.template)).toEqual(expect.arrayContaining(['orderConfirmation', 'vendorNewOrder']));

    // Razorpay retries, and the browser finally reports in: still one order, stock taken once
    expect((await webhook(captured(orderId, 'pay_1', amount))).status).toBe(200);
    const signature = hmac(process.env.RAZORPAY_KEY_SECRET, `${orderId}|pay_1`);
    const verify = await api().post('/api/v1/payments/razorpay/verify').set(auth(token)).send({ razorpay_order_id: orderId, razorpay_payment_id: 'pay_1', razorpay_signature: signature });
    expect(verify.status).toBe(201);
    expect(verify.body.data._id).toBe(String(order._id));
    expect(await Order.countDocuments()).toBe(1);
    expect((await Product.findById(products[0]._id)).stock).toBe(9);
  });

  it('rejects bad signatures and ignores payments for a different amount', async () => {
    const { orderId, amount } = await startPayment();

    expect((await webhook(captured(orderId, 'pay_2', amount), 'wrong_secret')).status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);

    expect((await webhook(captured(orderId, 'pay_2', amount - 100))).status).toBe(200);
    expect(await Order.countDocuments()).toBe(0);
    expect((await PendingPayment.findOne({ razorpayOrderId: orderId })).status).toBe('created');
  });

  it('refunds automatically when the item sold out before the payment completed', async () => {
    const { orderId, amount, products } = await startPayment();
    await Product.updateOne({ _id: products[0]._id }, { stock: 0 });

    const res = await webhook(captured(orderId, 'pay_3', amount));
    expect(res.status).toBe(200);
    expect(await Order.countDocuments()).toBe(0);
    expect((await PendingPayment.findOne({ razorpayOrderId: orderId })).status).toBe('failed');
    expect(mockRefund).toHaveBeenCalledWith('pay_3', { amount });
  });
});

describe('browser confirmation', () => {
  it('deducts loyalty points only once the payment is confirmed', async () => {
    const User = require('../src/models/User.model');
    const catalog = await createCatalog({ prices: [2000] });
    const buyer = await createUser();
    await User.updateOne({ _id: buyer._id }, { points: 300 });
    const token = await loginAs(buyer);
    const addressId = await addAddress(buyer);
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: catalog.products[0]._id, quantity: 1 });
    const start = await api().post('/api/v1/payments/razorpay/create-order').set(auth(token)).send({ shippingAddressId: addressId, usePoints: true });
    expect(start.body.data.amount).toBe((2000 + 100 + 99 - 300) * 100);
    expect((await User.findById(buyer._id)).points).toBe(300); // nothing taken before paying

    await webhook(captured(start.body.data.orderId, 'pay_pts', start.body.data.amount));
    const order = await Order.findOne({ 'payment.razorpayPaymentId': 'pay_pts' });
    expect(order.pointsUsed).toBe(300);
    expect((await User.findById(buyer._id)).points).toBe(0);
  });

  it('works on its own and refuses other accounts and forged signatures', async () => {
    const { orderId, token } = await startPayment();
    const good = hmac(process.env.RAZORPAY_KEY_SECRET, `${orderId}|pay_4`);

    expect((await api().post('/api/v1/payments/razorpay/verify').set(auth(token)).send({ razorpay_order_id: orderId, razorpay_payment_id: 'pay_4', razorpay_signature: 'forged' })).status).toBe(400);

    const stranger = await createUser();
    expect((await api().post('/api/v1/payments/razorpay/verify').set(auth(await loginAs(stranger))).send({ razorpay_order_id: orderId, razorpay_payment_id: 'pay_4', razorpay_signature: good })).status).toBe(403);

    const ok = await api().post('/api/v1/payments/razorpay/verify').set(auth(token)).send({ razorpay_order_id: orderId, razorpay_payment_id: 'pay_4', razorpay_signature: good });
    expect(ok.status).toBe(201);
    expect(await Order.countDocuments()).toBe(1);
  });

  it('prices the order as it was when payment started, not what the cart holds now', async () => {
    const { orderId, amount, token, products } = await startPayment();
    // Changing the cart after paying cannot inflate or change what was bought
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 3 });

    const signature = hmac(process.env.RAZORPAY_KEY_SECRET, `${orderId}|pay_5`);
    const res = await api().post('/api/v1/payments/razorpay/verify').set(auth(token)).send({ razorpay_order_id: orderId, razorpay_payment_id: 'pay_5', razorpay_signature: signature });
    expect(res.status).toBe(201);
    expect(res.body.data.items[0].quantity).toBe(1);
    expect(res.body.data.totalAmount * 100).toBe(amount);
  });
});
