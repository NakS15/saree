jest.mock('../src/utils/sendEmail', () => jest.fn().mockResolvedValue(true));

const sendEmail = require('../src/utils/sendEmail');
const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog, addAddress } = require('./helpers');
const User = require('../src/models/User.model');
const Order = require('../src/models/Order.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(async () => { await reset(); sendEmail.mockClear(); });

// The 6-digit code the app emailed, captured from the mocked mailer
const lastCode = () => {
  const calls = sendEmail.mock.calls.filter(([m]) => m.template === 'emailVerification');
  return calls[calls.length - 1][0].data.code;
};

const registerUnverified = async () => {
  const email = `new${Date.now()}@example.com`;
  const res = await api().post('/api/v1/auth/register').send({ name: 'New Buyer', email, password: 'Password123!' });
  expect(res.status).toBe(201);
  return { email, token: res.body.accessToken, user: await User.findOne({ email }) };
};

describe('email verification before ordering', () => {
  it('blocks unverified accounts from COD and online payment', async () => {
    const { products } = await createCatalog();
    const { token } = await registerUnverified();
    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 1 });

    expect((await api().post('/api/v1/payments/cod').set(auth(token)).send({})).status).toBe(403);
    expect((await api().post('/api/v1/payments/razorpay/create-order').set(auth(token)).send({})).status).toBe(403);
  });

  it('sends a hashed code, cools down resends, locks after 5 wrong guesses, then verifies with a fresh code', async () => {
    const { token, user } = await registerUnverified();
    const first = lastCode();
    expect(first).toMatch(/^\d{6}$/);
    expect((await User.findById(user._id).select('+emailOTP')).emailOTP).not.toBe(first); // stored hashed

    expect((await api().post('/api/v1/auth/resend-verification').set(auth(token))).status).toBe(429);

    const wrong = first === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) expect((await api().post('/api/v1/auth/verify-email-code').set(auth(token)).send({ code: wrong })).status).toBe(400);
    expect((await api().post('/api/v1/auth/verify-email-code').set(auth(token)).send({ code: first })).status).toBe(400); // locked

    await User.updateOne({ _id: user._id }, { emailOTPExpire: new Date(Date.now() - 1000) });
    expect((await api().post('/api/v1/auth/resend-verification').set(auth(token))).status).toBe(200);
    const ok = await api().post('/api/v1/auth/verify-email-code').set(auth(token)).send({ code: lastCode() });
    expect(ok.status).toBe(200);
    expect((await User.findById(user._id)).isEmailVerified).toBe(true);
    expect((await api().post('/api/v1/auth/resend-verification').set(auth(token))).status).toBe(400); // already verified
  });
});

describe('Cash on Delivery limits', () => {
  it('caps first orders and allows one open COD order at a time', async () => {
    const { products } = await createCatalog({ prices: [2000, 9000] });
    const buyer = await createUser();
    const token = await loginAs(buyer);
    const addressId = await addAddress(buyer);

    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[1]._id, quantity: 1 });
    const big = await api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId });
    expect(big.status).toBe(400);
    expect(big.body.message).toMatch(/limited/i);
    await api().delete('/api/v1/cart').set(auth(token));

    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 1 });
    expect((await api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId })).status).toBe(201);

    await api().post('/api/v1/cart/add').set(auth(token)).send({ productId: products[0]._id, quantity: 1 });
    const second = await api().post('/api/v1/payments/cod').set(auth(token)).send({ shippingAddressId: addressId });
    expect(second.status).toBe(400);
    expect(second.body.message).toMatch(/in progress/i);
    expect(await Order.countDocuments()).toBe(1);
  });
});

describe('phone OTP', () => {
  it('stores codes hashed and locks after 5 wrong guesses', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development'; // only development returns the code in the response
    try {
      const user = await createUser();
      const phone = '9876543210';
      await User.updateOne({ _id: user._id }, { phone });

      const sent = await api().post('/api/v1/auth/send-otp').send({ phone });
      expect(sent.status).toBe(200);
      const otp = sent.body.devOTP;
      expect((await User.findById(user._id).select('+phoneOTP')).phoneOTP).not.toBe(otp);

      const wrong = otp === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) await api().post('/api/v1/auth/verify-otp').send({ phone, otp: wrong });
      expect((await api().post('/api/v1/auth/verify-otp').send({ phone, otp })).status).toBe(400);

      const again = await api().post('/api/v1/auth/send-otp').send({ phone });
      const ok = await api().post('/api/v1/auth/verify-otp').send({ phone, otp: again.body.devOTP });
      expect(ok.status).toBe(200);
      expect(ok.body.user.isPhoneVerified).toBe(true);
    } finally { process.env.NODE_ENV = previous; }
  });
});

describe('newsletter', () => {
  it('stores valid emails once, rejects bad ones and ignores bots', async () => {
    const Subscriber = require('../src/models/Subscriber.model');
    expect((await api().post('/api/v1/newsletter/subscribe').send({ email: 'Fan@Example.com' })).status).toBe(200);
    expect((await api().post('/api/v1/newsletter/subscribe').send({ email: 'fan@example.com' })).status).toBe(200);
    expect(await Subscriber.countDocuments({ email: 'fan@example.com' })).toBe(1);

    expect((await api().post('/api/v1/newsletter/subscribe').send({ email: 'not-an-email' })).status).toBe(400);

    await api().post('/api/v1/newsletter/subscribe').send({ email: 'bot@example.com', website: 'http://spam' });
    expect(await Subscriber.countDocuments({ email: 'bot@example.com' })).toBe(0);
  });

  it('only unsubscribes with a valid signed link', async () => {
    const Subscriber = require('../src/models/Subscriber.model');
    const { unsubscribeToken } = require('../src/routes/newsletter.routes');
    await api().post('/api/v1/newsletter/subscribe').send({ email: 'fan@example.com' });

    expect((await api().get('/api/v1/newsletter/unsubscribe').query({ email: 'fan@example.com', token: 'wrong' })).status).toBe(400);
    expect((await Subscriber.findOne({ email: 'fan@example.com' })).isSubscribed).toBe(true);

    const ok = await api().get('/api/v1/newsletter/unsubscribe').query({ email: 'fan@example.com', token: unsubscribeToken('fan@example.com') });
    expect(ok.status).toBe(200);
    expect((await Subscriber.findOne({ email: 'fan@example.com' })).isSubscribed).toBe(false);
  });
});
