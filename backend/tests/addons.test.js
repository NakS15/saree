jest.mock('../src/utils/sendEmail', () => jest.fn().mockResolvedValue(true));

const sendEmail = require('../src/utils/sendEmail');
const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const Product = require('../src/models/Product.model');
const Order = require('../src/models/Order.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(async () => { await reset(); sendEmail.mockClear(); });

const add = (token, body) => api().post('/api/v1/cart/add').set(auth(token)).send(body);

describe('saree finishing add-ons', () => {
  it('prices add-ons on the server and keeps different choices on separate cart lines', async () => {
    const { products } = await createCatalog({ prices: [2000], stock: 2 });
    const token = await loginAs(await createUser());

    const first = await add(token, { productId: products[0]._id, addons: { fallPico: true, giftWrap: true, giftMessage: 'Happy Diwali', addonPrice: 1 } });
    expect(first.status).toBe(200);
    expect(first.body.data.items[0].addonPrice).toBe(149 + 99);
    expect(first.body.data.subtotal).toBe(2000 + 248);

    const plain = await add(token, { productId: products[0]._id });
    expect(plain.body.data.items).toHaveLength(2);
    expect(plain.body.data.subtotal).toBe(2248 + 2000);

    // Both lines share the same 2 pieces of stock
    expect((await add(token, { productId: products[0]._id, addons: { fallPico: true } })).status).toBe(400);
  });

  it('only offers blouse stitching when a blouse piece is included, with a valid size', async () => {
    const { products } = await createCatalog({ prices: [2000, 3000] });
    await Product.updateOne({ _id: products[1]._id }, { 'attributes.blousePieceIncluded': true });
    const token = await loginAs(await createUser());

    expect((await add(token, { productId: products[0]._id, addons: { blouseStitching: true, blouseSize: '36' } })).status).toBe(400);
    expect((await add(token, { productId: products[1]._id, addons: { blouseStitching: true, blouseSize: '99' } })).status).toBe(400);
    const ok = await add(token, { productId: products[1]._id, addons: { blouseStitching: true, blouseSize: '36', blouseNotes: 'Sleeveless' } });
    expect(ok.status).toBe(200);
    expect(ok.body.data.items[0].addons).toMatchObject({ blouseStitching: true, blouseSize: '36', blouseNotes: 'Sleeveless' });
    expect(ok.body.data.items[0].addonPrice).toBe(899);
  });

  it('carries add-ons into the order total and tells the seller what to prepare', async () => {
    const { products } = await createCatalog({ prices: [2000] });
    const buyer = await createUser();
    const token = await loginAs(buyer);
    const addressId = await addAddress(buyer);
    await add(token, { productId: products[0]._id, quantity: 2, addons: { fallPico: true } });

    const res = await api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId });
    expect(res.status).toBe(201);
    const order = await Order.findById(res.body.data._id);
    expect(order.items[0].addons.fallPico).toBe(true);
    expect(order.items[0].addonPrice).toBe(149);
    expect(order.subtotal).toBe(2 * (2000 + 149));

    // The seller email is sent in the background after the reply
    await new Promise((r) => setTimeout(r, 300));
    const vendorMail = sendEmail.mock.calls.find(([m]) => m.template === 'vendorNewOrder');
    expect(vendorMail[0].data.items[0].addons.fallPico).toBe(true);
  });
});
