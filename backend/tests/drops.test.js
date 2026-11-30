jest.mock('../src/utils/sendEmail', () => jest.fn().mockResolvedValue(true));

const sendEmail = require('../src/utils/sendEmail');
const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const Product = require('../src/models/Product.model');
const Drop = require('../src/models/Drop.model');
const { runDropJob } = require('../src/utils/drops');

beforeAll(async () => { await connect(); await require('../src/models/DropSignup.model').init(); });
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(async () => { await reset(); sendEmail.mockClear(); });

const HOUR = 60 * 60 * 1000;
const sent = (t) => sendEmail.mock.calls.filter(([m]) => m.template === t).map(([m]) => m.to);

// The designer creates a drop for tomorrow and puts one piece in it
async function setup({ earlyAccess = false } = {}) {
  const catalog = await createCatalog({ prices: [12000, 3000], stock: 3 });
  const designer = await loginAs(catalog.vendorUser);
  const created = await api().post('/api/v1/drops/manage').set(auth(designer)).send({
    name: 'Monsoon Drop', description: 'Six pieces in indigo.', launchAt: new Date(Date.now() + 24 * HOUR).toISOString(),
    ...(earlyAccess && { earlyAccessAt: new Date(Date.now() + 23 * HOUR).toISOString() }),
  });
  expect(created.status).toBe(201);
  const drop = created.body.data;
  const assigned = await api().put(`/api/v1/drops/manage/${drop._id}/products`).set(auth(designer)).send({ productIds: [catalog.products[0]._id] });
  expect(assigned.body.data.productIds).toHaveLength(1);
  return { ...catalog, designer, drop, piece: catalog.products[0] };
}

describe('drops', () => {
  it('hides pieces until launch, then publishes them and emails the waitlist once', async () => {
    const { drop, piece } = await setup();
    expect((await Product.findById(piece._id)).status).toBe('scheduled');

    // Hidden everywhere a shopper could find it
    const list = await api().get('/api/v1/products?limit=50');
    expect(list.body.data.map((p) => p.slug)).not.toContain(piece.slug);
    expect((await api().get(`/api/v1/products/${piece.slug}`)).status).toBe(404);
    const shopper = await createUser();
    const token = await loginAs(shopper);
    expect((await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: piece._id })).status).toBe(400);

    // The drop page shows the countdown, not the pieces
    const page = await api().get(`/api/v1/drops/${drop.slug}`);
    expect(page.body.data).toMatchObject({ state: 'upcoming', pieces: 1, products: [] });
    expect((await api().get('/api/v1/drops')).body.data.upcoming[0].name).toBe('Monsoon Drop');

    // Waitlist: signed-in and by email, no duplicates, bad emails refused
    expect((await api().post(`/api/v1/drops/${drop.slug}/notify`).set(auth(token)).send({})).status).toBe(200);
    expect((await api().post(`/api/v1/drops/${drop.slug}/notify`).send({ email: 'Fan@Example.com' })).status).toBe(200);
    expect((await api().post(`/api/v1/drops/${drop.slug}/notify`).send({ email: 'fan@example.com' })).status).toBe(200);
    expect((await api().post(`/api/v1/drops/${drop.slug}/notify`).send({ email: 'nope' })).status).toBe(400);

    // Launch time passes
    await runDropJob(new Date(Date.now() + 25 * HOUR));
    expect((await Product.findById(piece._id)).status).toBe('active');
    expect((await Drop.findById(drop._id)).launchedAt).toBeTruthy();
    expect(sent('dropLive').sort()).toEqual(['fan@example.com', shopper.email].sort());
    await runDropJob(new Date(Date.now() + 26 * HOUR));
    expect(sent('dropLive')).toHaveLength(2);

    const live = await api().get(`/api/v1/drops/${drop.slug}`);
    expect(live.body.data.state).toBe('live');
    expect(live.body.data.products.map((p) => p.slug)).toEqual([piece.slug]);
    expect((await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: piece._id })).status).toBe(200);
  });

  it('lets waitlisted, signed-in customers shop during early access, and nobody else', async () => {
    const { drop, piece } = await setup({ earlyAccess: true });
    const insider = await createUser();
    const insiderToken = await loginAs(insider);
    await api().post(`/api/v1/drops/${drop.slug}/notify`).set(auth(insiderToken)).send({});
    const outsiderToken = await loginAs(await createUser());

    await Drop.updateOne({ _id: drop._id }, { earlyAccessAt: new Date(Date.now() - 1000) }); // early access has opened
    await runDropJob();
    expect(sent('dropEarlyAccess')).toEqual([insider.email]);
    expect((await Product.findById(piece._id)).status).toBe('scheduled');

    expect((await api().get(`/api/v1/drops/${drop.slug}`).set(auth(insiderToken))).body.data.products).toHaveLength(1);
    expect((await api().get(`/api/v1/drops/${drop.slug}`).set(auth(outsiderToken))).body.data.products).toHaveLength(0);
    expect((await api().get(`/api/v1/products/${piece.slug}`).set(auth(outsiderToken))).status).toBe(404);
    expect((await api().post('/api/v1/cart/add').set(auth(outsiderToken)).send({ productId: piece._id })).status).toBe(400);

    expect((await api().get(`/api/v1/products/${piece.slug}`).set(auth(insiderToken))).status).toBe(200);
    expect((await api().post('/api/v1/cart/add').set(auth(insiderToken)).send({ productId: piece._id })).status).toBe(200);
    const addressId = await addAddress(insider);
    const order = await api().post('/api/v1/payments/razorpay/create-order').set(auth(insiderToken)).send({ shippingAddressId: addressId });
    // Gets past the cart checks to the payment provider, which isn't reachable in tests (502); an outsider gets "Cart is empty" (400)
    expect(order.status).toBe(502);
  });

  it('only the designer manages her drops, and launch times must be in the future', async () => {
    const { drop, designer } = await setup();
    const shopperToken = await loginAs(await createUser());
    expect((await api().post('/api/v1/drops/manage').set(auth(shopperToken)).send({ name: 'X drop', launchAt: new Date(Date.now() + HOUR) })).status).toBe(403);
    expect((await api().post('/api/v1/drops/manage').set(auth(designer)).send({ name: 'Past', launchAt: new Date(Date.now() - HOUR) })).status).toBe(400);

    const mine = await api().get('/api/v1/drops/manage/mine').set(auth(designer));
    expect(mine.body.data[0]).toMatchObject({ name: 'Monsoon Drop', waitlist: 0 });
    expect(mine.body.data[0].productIds).toHaveLength(1);

    // Cancelling an upcoming drop publishes its pieces as normal
    expect((await api().delete(`/api/v1/drops/manage/${drop._id}`).set(auth(designer))).status).toBe(200);
    expect(await Product.countDocuments({ status: 'scheduled' })).toBe(0);
  });
});
