const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog } = require('./helpers');
const Order = require('../src/models/Order.model');
const Vendor = require('../src/models/Vendor.model');
const Wishlist = require('../src/models/Wishlist.model');
const Product = require('../src/models/Product.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);

const DAY = 24 * 60 * 60 * 1000;

describe('seller analytics', () => {
  it("counts only the seller's own lines, includes gift wrap, and leaves out cancelled orders", async () => {
    const { products, vendor, vendorUser } = await createCatalog({ prices: [2000, 5000], stock: 1 });
    const otherUser = await createUser({ role: 'vendor' });
    const other = await Vendor.create({ user: otherUser._id, businessName: 'Other', status: 'active' });
    const buyer = await createUser();
    let n = 0;
    const order = (items, extra = {}) => Order.create({
      user: buyer._id, orderNumber: `A${++n}`, paymentMethod: 'cod', subtotal: 1, totalAmount: 99999, items, ...extra,
    });

    // This period: one mixed order (her saree with gift wrap + another seller's), one cancelled order
    await order([
      { product: products[0]._id, vendor: vendor._id, name: 'Test Saree 1', price: 2000, quantity: 2, giftWrap: true, giftWrapPrice: 50 },
      { product: products[1]._id, vendor: other._id, name: 'Not hers', price: 9999, quantity: 1 },
    ]);
    await order([{ product: products[1]._id, vendor: vendor._id, name: 'Test Saree 2', price: 5000, quantity: 1 }], { status: 'cancelled' });
    // Previous period: one order, for the comparison
    const old = await order([{ product: products[1]._id, vendor: vendor._id, name: 'Test Saree 2', price: 5000, quantity: 1 }]);
    await Order.collection.updateOne({ _id: old._id }, { $set: { createdAt: new Date(Date.now() - 40 * DAY) } });

    await Product.updateOne({ _id: products[0]._id }, { stock: 0, views: 12 });
    await Wishlist.create({ user: buyer._id, products: [products[0]._id] });

    const res = await api().get('/api/v1/orders/vendor/analytics?period=30').set(auth(await loginAs(vendorUser)));
    expect(res.status).toBe(200);
    const { summary, topProducts, lowStock, mostWished, mostViewed, chart } = res.body.data;

    expect(summary.revenue).toBe(2 * 2050);
    expect(summary.orders).toBe(1);
    expect(summary.units).toBe(2);
    expect(summary.change.revenue).toBe(Math.round(((4100 - 5000) / 5000) * 100));
    expect(summary.lifetimeRevenue).toBe(4100 + 5000);
    expect(summary.lifetimeOrders).toBe(2);
    expect(summary.toShip).toBe(2); // includes the older unshipped order
    expect(topProducts[0]).toMatchObject({ name: 'Test Saree 1', units: 2, revenue: 4100 });
    expect(lowStock.map((p) => p.name)).toContain('Test Saree 1');
    expect(mostWished[0]).toMatchObject({ name: 'Test Saree 1', count: 1 });
    expect(mostViewed[0]).toMatchObject({ name: 'Test Saree 1', views: 12 });
    expect(chart).toHaveLength(30);
    expect(chart.reduce((s, d) => s + d.revenue, 0)).toBe(4100);
  });

  it('is only for sellers', async () => {
    const res = await api().get('/api/v1/orders/vendor/analytics').set(auth(await loginAs(await createUser())));
    expect(res.status).toBe(403);
  });
});
