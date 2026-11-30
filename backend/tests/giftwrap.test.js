jest.mock('../src/utils/sendEmail', () => jest.fn().mockResolvedValue(true));

const sendEmail = require('../src/utils/sendEmail');
const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const Order = require('../src/models/Order.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(async () => { await reset(); sendEmail.mockClear(); });

const add = (token, body) => api().post('/api/v1/cart/add').set(auth(token)).send(body);

describe('gift wrap', () => {
  it('is priced by the server at ₹50 per saree and kept on its own cart line', async () => {
    const { products } = await createCatalog({ prices: [2000], stock: 3 });
    const token = await loginAs(await createUser());

    const wrapped = await add(token, { productId: products[0]._id, quantity: 2, giftWrap: true, giftMessage: 'Happy Diwali', giftWrapPrice: 1 });
    expect(wrapped.status).toBe(200);
    expect(wrapped.body.data.items[0]).toMatchObject({ giftWrap: true, giftMessage: 'Happy Diwali', giftWrapPrice: 50 });
    expect(wrapped.body.data.subtotal).toBe(2 * 2050);

    const plain = await add(token, { productId: products[0]._id });
    expect(plain.body.data.items).toHaveLength(2);
    expect(plain.body.data.subtotal).toBe(4100 + 2000);

    // The two lines share the same 3 pieces of stock
    expect((await add(token, { productId: products[0]._id, giftWrap: true, giftMessage: 'Happy Diwali' })).status).toBe(400);
  });

  it('goes into the order total and the seller is told to wrap it', async () => {
    const { products } = await createCatalog({ prices: [2000] });
    const buyer = await createUser();
    const token = await loginAs(buyer);
    const addressId = await addAddress(buyer);
    await add(token, { productId: products[0]._id, giftWrap: true, giftMessage: '<b>For Amma</b>' });

    const res = await api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId });
    expect(res.status).toBe(201);
    const order = await Order.findById(res.body.data._id);
    expect(order.items[0]).toMatchObject({ giftWrap: true, giftWrapPrice: 50, giftMessage: '<b>For Amma</b>' });
    expect(order.subtotal).toBe(2050);

    // The seller email is sent in the background after the reply
    await new Promise((r) => setTimeout(r, 300));
    const vendorMail = sendEmail.mock.calls.find(([m]) => m.template === 'vendorNewOrder');
    expect(vendorMail[0].data.items[0].giftWrap).toBe(true);
  });

  it('shows the price on the product page', async () => {
    const { products } = await createCatalog();
    const res = await api().get(`/api/v1/products/${products[0].slug}`);
    expect(res.body.giftWrapPrice).toBe(50);
  });
});
