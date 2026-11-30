const { api, auth, connect, disconnect, reset, createUser, loginAs } = require('./helpers');
const totp = require('../src/utils/totp');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);

const login = (user) => api().post('/api/v1/auth/login').send({ email: user.email, password: 'Password123!' });
const STEP = 30 * 1000;

// Turns 2FA on for a user and returns the secret and recovery codes
const enable = async (user) => {
  const token = await loginAs(user);
  const setup = await api().post('/api/v1/auth/2fa/setup').set(auth(token));
  expect(setup.status).toBe(200);
  const { secret, qr } = setup.body.data;
  expect(qr).toMatch(/^data:image\/png;base64,/);
  const wrong = await api().post('/api/v1/auth/2fa/enable').set(auth(token)).send({ code: '000000' });
  expect(wrong.status).toBe(400);
  const ok = await api().post('/api/v1/auth/2fa/enable').set(auth(token)).send({ code: totp.codeAt(secret, totp.currentStep()) });
  expect(ok.status).toBe(200);
  return { token, secret, recoveryCodes: ok.body.data.recoveryCodes };
};

describe('TOTP', () => {
  it('matches the RFC 6238 reference code', () => {
    // RFC 6238 test secret "12345678901234567890" at T=59s gives 94287082 (8 digits); the 6-digit form is 287082
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    expect(totp.codeAt(secret, 1)).toBe('287082');
    expect(totp.verify(secret, '287082', -1, 59 * 1000)).toBe(1);
    expect(totp.verify(secret, '287082', 1, 59 * 1000)).toBeNull(); // already used
  });

  it('encrypts secrets', () => {
    const enc = totp.encrypt('ABC');
    expect(enc).not.toContain('ABC');
    expect(totp.decrypt(enc)).toBe('ABC');
  });
});

describe('Two-factor sign-in', () => {
  it('asks for a code after the password, and the half-way ticket is not a session', async () => {
    const admin = await createUser({ role: 'admin' });
    const { secret } = await enable(admin);

    const first = await login(admin);
    expect(first.body.twoFactorRequired).toBe(true);
    expect(first.body.accessToken).toBeUndefined();
    expect((await api().get('/api/v1/auth/me').set(auth(first.body.tempToken))).status).toBe(401);

    const bad = await api().post('/api/v1/auth/2fa/verify').send({ tempToken: first.body.tempToken, code: '123456' });
    expect(bad.status).toBe(401);
    // Next step's code, so it is not the one already used to enable
    const code = totp.codeAt(secret, totp.currentStep(Date.now() + STEP));
    const good = await api().post('/api/v1/auth/2fa/verify').send({ tempToken: first.body.tempToken, code });
    expect(good.status).toBe(200);
    expect(good.body.user.twoFactorEnabled).toBe(true);
    expect((await api().get('/api/v1/admin/analytics').set(auth(good.body.accessToken))).status).toBe(200);

    // The same code cannot be used again
    const again = await api().post('/api/v1/auth/2fa/verify').send({ tempToken: (await login(admin)).body.tempToken, code });
    expect(again.status).toBe(401);
  });

  it('accepts each recovery code once, and locks after repeated wrong codes', async () => {
    const user = await createUser({ role: 'vendor' });
    const { recoveryCodes } = await enable(user);
    expect(recoveryCodes).toHaveLength(8);

    const ticket = async () => (await login(user)).body.tempToken;
    expect((await api().post('/api/v1/auth/2fa/verify').send({ tempToken: await ticket(), code: recoveryCodes[0].toUpperCase() })).status).toBe(200);
    expect((await api().post('/api/v1/auth/2fa/verify').send({ tempToken: await ticket(), code: recoveryCodes[0] })).status).toBe(401);

    const t = await ticket();
    for (let i = 0; i < 4; i++) await api().post('/api/v1/auth/2fa/verify').send({ tempToken: t, code: '111111' });
    const locked = await api().post('/api/v1/auth/2fa/verify').send({ tempToken: t, code: recoveryCodes[1] });
    expect(locked.status).toBe(429);
  });

  it('turns off only with the password and a code', async () => {
    const user = await createUser();
    const { token, recoveryCodes } = await enable(user);
    expect((await api().post('/api/v1/auth/2fa/disable').set(auth(token)).send({ password: 'wrong', code: recoveryCodes[0] })).status).toBe(400);
    expect((await api().post('/api/v1/auth/2fa/disable').set(auth(token)).send({ password: 'Password123!', code: '000000' })).status).toBe(400);
    expect((await api().post('/api/v1/auth/2fa/disable').set(auth(token)).send({ password: 'Password123!', code: recoveryCodes[0] })).status).toBe(200);
    expect((await login(user)).body.accessToken).toBeDefined();
  });

  it('REQUIRE_2FA_ROLES keeps admin tools locked until 2FA is on', async () => {
    process.env.REQUIRE_2FA_ROLES = 'admin';
    try {
      const admin = await createUser({ role: 'admin' });
      const token = await loginAs(admin);
      const blocked = await api().get('/api/v1/admin/analytics').set(auth(token));
      expect(blocked.status).toBe(403);
      expect(blocked.body.message).toMatch(/two-factor/);
      await enable(admin);
      expect((await api().get('/api/v1/admin/analytics').set(auth(token))).status).toBe(200);
    } finally {
      delete process.env.REQUIRE_2FA_ROLES;
    }
  });
});
