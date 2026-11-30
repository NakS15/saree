const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog } = require('./helpers');
const Category = require('../src/models/Category.model');
const Product  = require('../src/models/Product.model');
const Order    = require('../src/models/Order.model');
const Wishlist = require('../src/models/Wishlist.model');
const User     = require('../src/models/User.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);

// Silk pieces from createCatalog plus a separate cotton range
const shop = async () => {
  const catalog = await createCatalog({ prices: [2000, 2500, 3000, 2200] });
  const cotton = await Category.create({ name: 'Cotton Sarees', slug: 'cotton-sarees' });
  const make = (name, extra = {}) => Product.create({
    vendor: catalog.vendor._id, category: cotton._id, name, slug: `${name.toLowerCase().replace(/ /g, '-')}-${Date.now()}`,
    description: 'x', price: 2100, stock: 5, status: 'active', totalSales: 500, rating: 5,
    images: [{ url: 'https://example.com/c.jpg', isPrimary: true }], attributes: { fabric: 'Cotton' }, ...extra,
  });
  const cottons = [await make('Cotton One'), await make('Cotton Two')];
  return { ...catalog, cotton, cottons };
};

const recommended = (token) => api().get('/api/v1/products/recommended?limit=4').set(token ? auth(token) : {});

describe('product suggestions', () => {
  it('shows popular pieces to guests and new customers', async () => {
    const { cottons } = await shop();
    const guest = await recommended();
    expect(guest.status).toBe(200);
    expect(guest.body.personalized).toBe(false);
    expect(cottons.map((c) => String(c._id))).toContain(guest.body.data[0]._id); // best sellers first

    const fresh = await recommended(await loginAs(await createUser()));
    expect(fresh.body.personalized).toBe(false);
  });

  it('suggests more of what a customer bought, skipping what they already have', async () => {
    const { products, vendor } = await shop();
    const buyer = await createUser();
    await Order.create({
      user: buyer._id, orderNumber: `T-${Date.now()}`, paymentMethod: 'cod', subtotal: 2000, totalAmount: 2000,
      items: [{ product: products[0]._id, vendor: vendor._id, name: 'Test Saree 1', price: 2000, quantity: 1 }],
    });
    await Wishlist.create({ user: buyer._id, products: [products[1]._id] });
    await Product.updateOne({ _id: products[3]._id }, { stock: 0 });

    const res = await recommended(await loginAs(buyer));
    expect(res.body.personalized).toBe(true);
    expect(res.body.reason).toBe('Because you like Silk Sarees');
    expect(res.body.category.slug).toBe('silk-sarees');

    const ids = res.body.data.map((p) => p._id);
    // The only silk piece not bought, wishlisted or sold out comes first, even though cotton sells more
    expect(ids[0]).toBe(String(products[2]._id));
    expect(ids).not.toContain(String(products[0]._id));
    expect(ids).not.toContain(String(products[1]._id));
    expect(ids).not.toContain(String(products[3]._id));
  });

  it('learns from products a customer opens, keeping only the latest 20', async () => {
    const { cottons, products } = await shop();
    const viewer = await createUser();
    const token = await loginAs(viewer);

    await api().get(`/api/v1/products/${cottons[1].slug}`).set(auth(token));
    const res = await recommended(token);
    expect(res.body.personalized).toBe(true);
    expect(res.body.reason).toBe('Because you like Cotton Sarees');
    expect(res.body.data[0]._id).toBe(String(cottons[0]._id));

    const extra = [];
    for (let i = 0; i < 22; i++) extra.push({ product: products[i % products.length]._id, at: new Date() });
    await User.updateOne({ _id: viewer._id }, { recentlyViewed: extra.slice(0, 19) });
    await api().get(`/api/v1/products/${products[0].slug}`).set(auth(token));
    await api().get(`/api/v1/products/${cottons[0].slug}`).set(auth(token));
    const stored = (await User.findById(viewer._id).select('+recentlyViewed')).recentlyViewed;
    expect(stored.length).toBeLessThanOrEqual(20);
    expect(String(stored[0].product)).toBe(String(cottons[0]._id));
  });

  it('does not reveal viewing history through the profile endpoint', async () => {
    const { products } = await shop();
    const user = await createUser();
    const token = await loginAs(user);
    await api().get(`/api/v1/products/${products[0].slug}`).set(auth(token));
    const me = await api().get('/api/v1/auth/me').set(auth(token));
    expect(me.body.data.recentlyViewed).toBeUndefined();
  });
});
