jest.mock('../src/utils/sendEmail', () => jest.fn().mockResolvedValue(true));

const axios = require('axios');
jest.spyOn(axios, 'post').mockResolvedValue({ data: {} });
const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const { toWhatsAppNumber } = require('../src/utils/sendWhatsApp');
const User = require('../src/models/User.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(async () => {
  await reset();
  axios.post.mockClear();
  Object.assign(process.env, { WHATSAPP_TOKEN: 'test-token', WHATSAPP_PHONE_NUMBER_ID: '123456' });
});
afterEach(() => { delete process.env.WHATSAPP_TOKEN; delete process.env.WHATSAPP_PHONE_NUMBER_ID; });

const settle = () => new Promise((r) => setTimeout(r, 300)); // messages go out in the background
const order = async (optIn) => {
  const { products, vendorUser } = await createCatalog({ prices: [2000] });
  const buyer = await createUser({ name: 'Meera Iyer' });
  const token = await loginAs(buyer);
  const addressId = await addAddress(buyer);
  await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id });
  const res = await api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId, ...(optIn !== undefined && { whatsappOptIn: optIn }) });
  expect(res.status).toBe(201);
  return { res, buyer, vendorToken: await loginAs(vendorUser) };
};

describe('WhatsApp order updates', () => {
  it('formats Indian mobile numbers and rejects others', () => {
    expect(toWhatsAppNumber('99999 99999')).toBe('919999999999');
    expect(toWhatsAppNumber('+91 98765-43210')).toBe('919876543210');
    expect(toWhatsAppNumber('09876543210')).toBe('919876543210');
    expect(toWhatsAppNumber('12345')).toBeNull();
  });

  it('sends confirmation, shipped and delivered messages when the customer opted in', async () => {
    const { res, buyer, vendorToken } = await order(true);
    await settle();
    expect(axios.post).toHaveBeenCalledTimes(1);
    const [url, body, opts] = axios.post.mock.calls[0];
    expect(url).toContain('/123456/messages');
    expect(opts.headers.Authorization).toBe('Bearer test-token');
    expect(body).toMatchObject({ to: '919999999999', type: 'template', template: { name: 'order_confirmed' } });
    expect(body.template.components[0].parameters.map((p) => p.text)).toEqual(['Meera', res.body.data.orderNumber, '₹2,149']);
    expect((await User.findById(buyer._id)).preferences.whatsapp).toBe(true);

    await api().put(`/api/v1/orders/${res.body.data._id}/vendor-update`).set(auth(vendorToken)).send({ status: 'shipped' });
    await api().put(`/api/v1/orders/${res.body.data._id}/vendor-update`).set(auth(vendorToken)).send({ status: 'delivered' });
    await settle();
    expect(axios.post.mock.calls.map(([, b]) => b.template.name)).toEqual(['order_confirmed', 'order_shipped', 'order_delivered']);
  });

  it('sends nothing without consent or without WhatsApp settings', async () => {
    await order(false);
    await settle();
    expect(axios.post).not.toHaveBeenCalled();

    delete process.env.WHATSAPP_TOKEN;
    await reset();
    await order(true);
    await settle();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it('never breaks the order if WhatsApp fails', async () => {
    axios.post.mockRejectedValueOnce(new Error('network down'));
    const { res } = await order(true);
    expect(res.body.data.whatsappOptIn).toBe(true);
  });

  it('works for online payments too, sending the confirmation once paid', async () => {
    const crypto = require('crypto');
    const Order = require('../src/models/Order.model');
    const PendingPayment = require('../src/models/PendingPayment.model');
    const { products } = await createCatalog({ prices: [2000] });
    const buyer = await createUser({ name: 'Asha Rao' });
    await addAddress(buyer);
    const pending = await PendingPayment.create({
      user: buyer._id, razorpayOrderId: 'order_wa1', amount: 210000,
      snapshot: {
        items: [{ product: products[0]._id, vendor: products[0].vendor, name: 'Test Saree 1', price: 2000, quantity: 1 }],
        subtotal: 2000, shippingCharge: 0, tax: 100, discount: 0, totalAmount: 2100, whatsappOptIn: true,
        shippingAddress: { fullName: 'Asha Rao', phone: '9876543210', addressLine1: 'x', city: 'Pune', state: 'MH', pincode: '411001' },
      },
    });
    const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_wa1', order_id: 'order_wa1', amount: 210000, status: 'captured' } } } });
    const sig = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex');
    expect((await api().post('/api/v1/payments/webhook/razorpay').set('Content-Type', 'application/json').set('x-razorpay-signature', sig).send(body)).status).toBe(200);
    await settle();
    const made = await Order.findOne({ 'payment.razorpayPaymentId': 'pay_wa1' });
    expect(made.whatsappOptIn).toBe(true);
    expect(axios.post.mock.calls.map(([, b]) => [b.to, b.template.name])).toEqual([['919876543210', 'order_confirmed']]);
    expect(pending).toBeTruthy();
  });
});
