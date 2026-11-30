// Runs before each test file. Keeps tests away from real data and from real services.
const uri = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/sareebazaar_test';
if (!/test/i.test(uri)) {
  throw new Error('Refusing to run tests against a database whose name does not contain "test"');
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  MONGO_URI: uri,
  JWT_SECRET: 'test_jwt_secret_test_jwt_secret_0123456789',
  JWT_REFRESH_SECRET: 'test_refresh_secret_test_refresh_0123456789',
  SESSION_SECRET: 'test_session_secret_test_session_0123456789',
  JWT_EXPIRE: '15m',
  JWT_REFRESH_EXPIRE: '7d',
  COOKIE_EXPIRE_DAYS: '7',
  CLIENT_URL: 'http://localhost:3000',
  MARKETPLACE: 'true', // most suites exercise the multi-seller flows; single-brand.test.js switches it off
  RATE_LIMIT_MAX: '100000',
  AUTH_RATE_LIMIT_MAX: '100000',
  SENSITIVE_RATE_LIMIT_MAX: '100000',
  RAZORPAY_KEY_ID: 'rzp_test_dummy',
  RAZORPAY_KEY_SECRET: 'test_key_secret',
  RAZORPAY_WEBHOOK_SECRET: 'test_webhook_secret',
  SMTP_EMAIL: '',
  TURNSTILE_SECRET_KEY: '',
  COD_NEW_ACCOUNT_LIMIT: '5000',
});
