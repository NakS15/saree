const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog } = require('./helpers');
const Vendor = require('../src/models/Vendor.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(async () => { await reset(); process.env.MARKETPLACE = 'false'; });
afterEach(() => { process.env.MARKETPLACE = 'true'; });

describe('single-brand mode (MARKETPLACE not "true")', () => {
  it('does not let anyone sign up as a seller', async () => {
    const res = await api().post('/api/v1/auth/register').send({ name: 'Someone', email: 'seller@example.com', password: 'Password123!', role: 'vendor' });
    expect(res.status).toBe(403);

    const shopper = await createUser();
    expect((await api().post('/api/v1/vendors/register').set(auth(await loginAs(shopper))).send({ businessName: 'Pop-up' })).status).toBe(403);
  });

  it("publishes the designer's new and edited pieces straight away", async () => {
    const { vendorUser, category } = await createCatalog();
    const token = await loginAs(vendorUser);
    const created = await api().post('/api/v1/products').set(auth(token)).send({
      name: 'Drop 01 Saree', category: category._id, description: 'Hand finished.', price: 12000, stock: 3,
      images: [{ url: 'https://example.com/d.jpg', isPrimary: true }],
    });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('active');

    const edited = await api().put(`/api/v1/products/${created.body.data._id}`).set(auth(token)).send({ price: 11000 });
    expect(edited.body.data.status).toBe('active');
  });

  it('leaves seller storefronts out of the sitemap', async () => {
    const { vendor } = await createCatalog();
    const res = await api().get('/sitemap.xml');
    expect(res.text).not.toContain(`/vendor/${vendor.slug}`);
    expect(res.text).not.toContain('/seller-guidelines');
    expect(await Vendor.countDocuments()).toBe(1);
  });
});
