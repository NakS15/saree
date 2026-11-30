const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog } = require('./helpers');
const Product = require('../src/models/Product.model');
const Cart = require('../src/models/Cart.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);

describe('merging a signed-out cart at sign-in', () => {
  it('adds items, caps quantities to stock and the 10-per-item limit, and skips unavailable ones', async () => {
    const { products } = await createCatalog({ prices: [1000, 2000, 3000], stock: 4 });
    await Product.updateOne({ _id: products[2]._id }, { status: 'draft' });
    const buyer = await createUser();
    const token = await loginAs(buyer);
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 2 });

    const res = await api().post('/api/v1/cart/merge').set(auth(token)).send({ items: [
      { productId: products[0]._id, quantity: 3 },    // 2 + 3 capped to stock 4
      { productId: products[1]._id, quantity: 1 },
      { productId: products[2]._id, quantity: 1 },    // not for sale
      { productId: 'not-an-id', quantity: 1 },
      { productId: products[1]._id, quantity: -5 },
      { productId: products[1]._id, quantity: 1.5 },
    ] });
    expect(res.status).toBe(200);
    expect(res.body.skipped).toEqual(['Test Saree 3']);

    const cart = await Cart.findOne({ user: buyer._id });
    const qty = Object.fromEntries(cart.items.map((i) => [String(i.product), i.quantity]));
    expect(qty[String(products[0]._id)]).toBe(4);
    expect(qty[String(products[1]._id)]).toBe(1);
    expect(cart.items).toHaveLength(2);
    expect(cart.subtotal).toBe(4 * 1000 + 2000);
  });

  it('needs a signed-in user and an array', async () => {
    expect((await api().post('/api/v1/cart/merge').send({ items: [] })).status).toBe(401);
    const token = await loginAs(await createUser());
    expect((await api().post('/api/v1/cart/merge').set(auth(token)).send({ items: 'x' })).status).toBe(400);
  });
});
