const { api, auth, connect, disconnect, reset, createUser, loginAs } = require('./helpers');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);
afterEach(() => { delete process.env.MAINTENANCE_MODE; });

describe('maintenance mode', () => {
  it('is off by default', async () => {
    const status = await api().get('/api/site-status');
    expect(status.body).toEqual({ maintenanceMode: false });
    expect((await api().get('/api/v1/products')).status).toBe(200);
  });

  it('closes public routes with 503 but keeps status, health, sign-in and webhooks open', async () => {
    const customer = await createUser();
    const admin = await createUser({ role: 'admin' });
    const customerToken = await loginAs(customer);
    process.env.MAINTENANCE_MODE = 'true';

    expect((await api().get('/api/site-status')).body).toEqual({ maintenanceMode: true });
    expect((await api().get('/api/v1/site-status')).body).toEqual({ maintenanceMode: true });
    expect((await api().get('/health')).status).toBe(200);

    const blocked = await api().get('/api/v1/products');
    expect(blocked.status).toBe(503);
    expect(blocked.headers['retry-after']).toBe('3600');
    expect(blocked.body.maintenance).toBe(true);
    expect((await api().get('/sitemap.xml')).status).toBe(503);
    expect((await api().get('/api/v1/cart').set(auth(customerToken))).status).toBe(503);

    // Admin can still sign in and use the whole site
    const adminToken = await loginAs(admin);
    expect(adminToken).toBeTruthy();
    expect((await api().get('/api/v1/products').set(auth(adminToken))).status).toBe(200);
    expect((await api().get('/api/v1/admin/analytics').set(auth(adminToken))).status).toBe(200);

    // The payment webhook still reaches its handler (which rejects this unsigned call itself)
    const hook = await api().post('/api/v1/payments/webhook/razorpay').set('Content-Type', 'application/json').send('{}');
    expect(hook.status).not.toBe(503);
  });
});
