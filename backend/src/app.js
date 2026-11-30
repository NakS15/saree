require('dotenv').config();
require('express-async-errors');
const express        = require('express');
const mongoose       = require('mongoose');
const cors           = require('cors');
const helmet         = require('helmet');
const morgan         = require('morgan');
const cookieParser   = require('cookie-parser');
const compression    = require('compression');
const rateLimit      = require('express-rate-limit');
const mongoSanitize  = require('express-mongo-sanitize');
const xssClean       = require('xss-clean');
const hpp            = require('hpp');
const passport       = require('passport');
const session        = require('express-session');
const MemoryStore    = require('memorystore')(session);
const logger         = require('./config/logger');
const errorHandler   = require('./middleware/errorHandler');
const ErrorResponse  = require('./utils/errorResponse');

// Route imports
const authRoutes     = require('./routes/auth.routes');
const userRoutes     = require('./routes/user.routes');
const vendorRoutes   = require('./routes/vendor.routes');
const productRoutes  = require('./routes/product.routes');
const orderRoutes    = require('./routes/order.routes');
const paymentRoutes  = require('./routes/payment.routes');
const reviewRoutes   = require('./routes/review.routes');
const categoryRoutes = require('./routes/category.routes');
const cartRoutes     = require('./routes/cart.routes');
const wishlistRoutes = require('./routes/wishlist.routes');
const shippingRoutes = require('./routes/shipping.routes');
const uploadRoutes   = require('./routes/upload.routes');
const couponRoutes   = require('./routes/coupon.routes');
const adminRoutes    = require('./routes/admin.routes');
const newsletterRoutes = require('./routes/newsletter.routes');
const seoRoutes      = require('./routes/seo.routes');
const dropRoutes     = require('./routes/drop.routes');

const app = express();

const isProd = process.env.NODE_ENV === 'production';

// Refuse to run in production with missing or placeholder secrets.
if (isProd) {
  const required = ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'SESSION_SECRET'];
  const weak = required.filter((k) => !process.env[k] || process.env[k].length < 32 || /change_this|REPLACE_WITH/i.test(process.env[k]));
  if (weak.length) {
    logger.error(`Set strong values (32+ random characters) for: ${weak.join(', ')}`);
    process.exit(1);
  }
}

// Render and similar hosts sit behind one proxy; needed for real client IPs (rate limiting) and secure cookies.
if (isProd) app.set('trust proxy', 1);

// ─── Security Middleware ──────────────────────────────────────────────────────
app.use(helmet());
app.use(mongoSanitize());
app.use(xssClean());
app.use(hpp({ whitelist: ['sort', 'fields', 'fabric', 'occasion', 'colors'] }));

// ─── CORS (before rate limiting, so a 429 reaches the browser as a readable message) ───
app.use(cors({
  origin: (origin, cb) => {
    const allowed = [process.env.CLIENT_URL, !isProd && 'http://localhost:3000'].filter(Boolean);
    if (!origin || allowed.includes(origin)) return cb(null, true);
    cb(new ErrorResponse(`Origin not allowed: ${origin}`, 403));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ─── Rate Limiting ────────────────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max:      parseInt(process.env.RATE_LIMIT_MAX) || 1000, // one page view makes several API calls, and mobile networks share IPs
  message:  { success: false, message: 'Too many requests, please try again later.' },
  standardHeaders: true,
  legacyHeaders:   false,
});
app.use('/api/', limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX) || 20,
  message: { success: false, message: 'Too many auth attempts, please try again in 15 minutes.' },
});
app.use('/api/v1/auth/login',    authLimiter);
app.use('/api/v1/auth/register', authLimiter);

// OTP and password-reset endpoints can be brute-forced or abused for SMS/email spam; each gets its own counter
const sensitiveLimiter = () => rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.SENSITIVE_RATE_LIMIT_MAX) || 10,
  message: { success: false, message: 'Too many attempts, please try again later.' },
});
['send-otp', 'verify-otp', 'forgot-password', 'reset-password', 'resend-verification', 'verify-email-code', '2fa/verify', '2fa/disable'].forEach((p) => app.use(`/api/v1/auth/${p}`, sensitiveLimiter()));
app.use('/api/v1/newsletter/subscribe', sensitiveLimiter());
app.use('/api/v1/drops/:slug/notify', sensitiveLimiter());

// ─── Body Parsing ─────────────────────────────────────────────────────────────
app.use('/api/v1/payments/webhook/razorpay', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(compression());

// ─── Logging ──────────────────────────────────────────────────────────────────
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  if (process.env.NODE_ENV !== 'test') app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));
}

// ─── Passport / Session ───────────────────────────────────────────────────────
app.use(session({
  secret:            process.env.SESSION_SECRET || 'dev-only-session-secret',
  resave:            false,
  saveUninitialized: false,
  store:             new MemoryStore({ checkPeriod: 86400000 }),
  cookie:            { secure: isProd, httpOnly: true, sameSite: 'lax', maxAge: 24 * 60 * 60 * 1000 },
}));
app.use(passport.initialize());
app.use(passport.session());

// Only load Google OAuth if credentials are configured
if (
  process.env.GOOGLE_CLIENT_ID &&
  process.env.GOOGLE_CLIENT_ID !== 'REPLACE_WITH_YOUR_GOOGLE_CLIENT_ID'
) {
  require('./config/passport');
} else {
  logger.info('Google OAuth not configured — skipping passport strategy');
}

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// ─── Maintenance mode ─────────────────────────────────────────────────────────
const { maintenance, isMaintenanceMode } = require('./middleware/maintenance.middleware');
app.get(['/api/site-status', '/api/v1/site-status'], (req, res) => {
  res.set('Cache-Control', 'no-store').json({ maintenanceMode: isMaintenanceMode() });
});
app.use(maintenance);

app.use('/', seoRoutes);

// ─── Serve local uploads ──────────────────────────────────────────────────────
const path = require('path');
app.use('/uploads', express.static(path.join(__dirname, '../../uploads')));

// ─── API Routes ───────────────────────────────────────────────────────────────
const API = '/api/v1';
app.use(`${API}/auth`,       authRoutes);
app.use(`${API}/users`,      userRoutes);
app.use(`${API}/vendors`,    vendorRoutes);
app.use(`${API}/products`,   productRoutes);
app.use(`${API}/orders`,     orderRoutes);
app.use(`${API}/payments`,   paymentRoutes);
app.use(`${API}/reviews`,    reviewRoutes);
app.use(`${API}/categories`, categoryRoutes);
app.use(`${API}/cart`,       cartRoutes);
app.use(`${API}/wishlist`,   wishlistRoutes);
app.use(`${API}/shipping`,   shippingRoutes);
app.use(`${API}/upload`,     uploadRoutes);
app.use(`${API}/coupons`,    couponRoutes);
app.use(`${API}/admin`,      adminRoutes);
app.use(`${API}/newsletter`, newsletterRoutes);
app.use(`${API}/drops`,      dropRoutes);

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use('*', (req, res) => res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` }));

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use(errorHandler);

module.exports = app;