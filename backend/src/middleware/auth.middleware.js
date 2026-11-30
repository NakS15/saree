const jwt = require('jsonwebtoken');
const User = require('../models/User.model');
const ErrorResponse = require('../utils/errorResponse');

// ─── Protect (require valid access token) ────────────────────────────────────
exports.protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies?.accessToken) {
    token = req.cookies.accessToken;
  }

  if (!token) return next(new ErrorResponse('Not authenticated', 401));

  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  if (decoded.purpose) return next(new ErrorResponse('Not authenticated', 401)); // e.g. a half-finished two-factor sign-in
  const user = await User.findById(decoded.id).select('-password -refreshToken');
  if (!user) return next(new ErrorResponse('User not found', 401));
  if (!user.isActive) return next(new ErrorResponse('Account suspended', 403));

  req.user = user;
  next();
};

// ─── Authorize (require specific role(s)) ────────────────────────────────────
exports.authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) {
    return next(new ErrorResponse(`Role '${req.user?.role}' is not authorized for this action`, 403));
  }
  // REQUIRE_2FA_ROLES=admin (or admin,vendor) keeps those tools locked until the account has two-factor sign-in on
  const mustHave2FA = (process.env.REQUIRE_2FA_ROLES || '').split(',').map((r) => r.trim()).includes(req.user.role);
  if (mustHave2FA && !req.user.twoFactorEnabled) {
    return next(new ErrorResponse('Turn on two-factor sign-in (Profile → Security) to use these tools', 403));
  }
  next();
};

// ─── Require a verified email or phone (use before taking an order) ────────────────────
exports.requireVerified = (req, res, next) => {
  if (req.user?.isEmailVerified || req.user?.isPhoneVerified) return next();
  next(new ErrorResponse('Please verify your email before placing an order', 403));
};

// ─── Optional auth (attaches user if token present, doesn't fail if absent) ──
exports.optionalAuth = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization?.startsWith('Bearer ')) token = req.headers.authorization.split(' ')[1];
    else if (req.cookies?.accessToken) token = req.cookies.accessToken;

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded.purpose) req.user = await User.findById(decoded.id).select('-password');
    }
  } catch { /* ignore */ }
  next();
};
