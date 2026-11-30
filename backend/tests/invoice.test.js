const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const Order = require('../src/models/Order.model');
const { inWords, hsnFor } = require('../src/utils/invoice');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);

const placeOrder = async (buyer, products, qty = 1) => {
  const token = await loginAs(buyer);
  const addressId = await addAddress(buyer); // address in Maharashtra
  await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: qty, giftWrap: true, giftMessage: '<b>hi</b>' });
  const res = await api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId });
  expect(res.status).toBe(201);
  return { token, order: res.body.data };
};

describe('GST invoices', () => {
  it('numbers invoices consecutively per financial year, and order numbers never repeat', async () => {
    const { products } = await createCatalog({ prices: [1500], stock: 20 });
    const buyers = await Promise.all([1, 2, 3].map(() => createUser()));
    const orders = [];
    for (const b of buyers) orders.push((await placeOrder(b, products)).order);
    const fy = (() => { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; })();
    expect(orders.map((o) => o.invoiceNumber)).toEqual([1, 2, 3].map((n) => `INV/${fy}/0000${n}`));
    expect(new Set(orders.map((o) => o.orderNumber)).size).toBe(3);
  });

  it('continues order numbers after the highest existing one, even if some orders were deleted', async () => {
    await Order.collection.insertMany([{ orderNumber: 'SB000007' }, { orderNumber: 'SB000050' }]); // 2 orders, highest 50
    const { products } = await createCatalog({ prices: [1500] });
    const { order } = await placeOrder(await createUser(), products);
    expect(order.orderNumber).toBe('SB000051');
  });

  it('shows CGST and SGST for same-state delivery and IGST otherwise, with escaped text', async () => {
    const { products, vendorUser } = await createCatalog({ prices: [2000] });
    await Order.db.model('Product').updateOne({ _id: products[0]._id }, { 'attributes.fabric': 'Cotton' });
    const buyer = await createUser();
    const { token, order } = await placeOrder(buyer, products, 2);

    process.env.BUSINESS_STATE = 'Maharashtra';
    process.env.BUSINESS_GSTIN = '27ABCDE1234F1Z5';
    const res = await api().get(`/api/v1/orders/${order._id}/invoice`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
    expect(res.text).toContain(order.invoiceNumber);
    expect(res.text).toContain('27ABCDE1234F1Z5');
    expect(res.text).toContain('CGST 2.5%');
    expect(res.text).toContain('>5208<'); // cotton
    expect(res.text).toContain('4,100.00'); // 2 x (2000 + 50 gift wrap)
    expect(res.text).not.toContain('<b>hi</b>');

    process.env.BUSINESS_STATE = 'Karnataka';
    const other = await api().get(`/api/v1/orders/${order._id}/invoice`).set(auth(token));
    expect(other.text).toContain('IGST 5%');
    expect(other.text).not.toContain('CGST');

    // The seller can open it too; another shopper cannot
    expect((await api().get(`/api/v1/orders/${order._id}/invoice`).set(auth(await loginAs(vendorUser)))).status).toBe(200);
    expect((await api().get(`/api/v1/orders/${order._id}/invoice`).set(auth(await loginAs(await createUser())))).status).toBe(403);
    delete process.env.BUSINESS_STATE; delete process.env.BUSINESS_GSTIN;
  });

  it('writes amounts in Indian words and picks HSN from the fabric', () => {
    expect(inWords(4354)).toBe('Four Thousand Three Hundred Fifty Four Rupees Only');
    expect(inWords(1250000)).toBe('Twelve Lakh Fifty Thousand Rupees Only');
    expect(hsnFor({ name: 'Banarasi Bridal' })).toBe('5007');
    expect(hsnFor({ product: { attributes: { fabric: 'Georgette' } }, name: 'x' })).toBe('5407');
  });
});
