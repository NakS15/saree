const crypto   = require('crypto');
const jwt      = require('jsonwebtoken');
const User     = require('../models/User.model');
const ErrorResponse = require('../utils/errorResponse');
const sendEmail     = require('../utils/sendEmail');
const logger        = require('../config/logger');
const { generateOTP, hashOTP, otpMatches, OTP_TTL_MS, OTP_MAX_ATTEMPTS, OTP_RESEND_COOLDOWN_MS } = require('../utils/otp');

// ─── Helpers ──────────────────────────────────────────────────────────────────
const signAccess   = (id) => jwt.sign({ id }, process.env.JWT_SECRET,         { expiresIn: process.env.JWT_EXPIRE });
const signRefresh  = (id) => jwt.sign({ id }, process.env.JWT_REFRESH_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRE });

// The site and API live on different domains in production (e.g. two onrender.com subdomains), which browsers treat as cross-site,
// so the refresh cookie needs SameSite=None; Secure there. Only the refresh endpoint reads it and CORS blocks other sites from reading its reply.
const isProd = process.env.NODE_ENV === 'production';
const refreshCookieBase = { httpOnly: true, secure: isProd, sameSite: isProd ? 'none' : 'strict' };

const sendTokens = async (user, statusCode, res) => {
  const accessToken  = signAccess(user._id);
  const refreshToken = signRefresh(user._id);

  user.refreshToken = refreshToken;
  await user.save({ validateBeforeSave: false });

  const cookieOpts = {
    ...refreshCookieBase,
    maxAge: parseInt(process.env.COOKIE_EXPIRE_DAYS) * 24 * 60 * 60 * 1000,
  };

  res
    .status(statusCode)
    .cookie('refreshToken', refreshToken, cookieOpts)
    .json({
      success: true,
      accessToken,
      user: {
        _id:             user._id,
        name:            user.name,
        email:           user.email,
        phone:           user.phone,
        role:            user.role,
        avatar:          user.avatar,
        isEmailVerified: user.isEmailVerified,
        isPhoneVerified: user.isPhoneVerified,
        twoFactorEnabled: user.twoFactorEnabled,
      },
    });
};

// Every way of signing in (password, phone code, password reset) goes through here.
// With two-factor on, the reply is a short-lived ticket that only /auth/2fa/verify accepts, not a session.
const signIn = async (user, res) => {
  if (!user.twoFactorEnabled) return sendTokens(user, 200, res);
  const tempToken = jwt.sign({ id: user._id, purpose: '2fa' }, process.env.JWT_SECRET, { expiresIn: '5m' });
  res.status(200).json({ success: true, twoFactorRequired: true, tempToken });
};

// ─── Register ─────────────────────────────────────────────────────────────────
exports.register = async (req, res, next) => {
  const { name, email, password, phone, role } = req.body;
  if (role === 'vendor' && process.env.MARKETPLACE !== 'true') return next(new ErrorResponse('Seller sign-ups are not open', 403));

  const existing = await User.findOne({ email });
  if (existing) return next(new ErrorResponse('Email already registered', 400));

  const user  = await User.create({ name, email, password, phone, role: role === 'vendor' ? 'vendor' : 'customer' });
  await require('../utils/loyalty').applyReferral(user, req.body.ref).catch((e) => logger.error(`Referral failed: ${e.message}`));
  const token = user.createEmailVerificationToken();
  const code  = generateOTP();
  user.emailOTP = hashOTP(code); user.emailOTPExpire = Date.now() + OTP_TTL_MS; user.emailOTPAttempts = 0;
  await user.save({ validateBeforeSave: false });

  const verifyUrl = `${process.env.CLIENT_URL}/verify-email/${token}`;
  // Not awaited: a slow or blocked mail server must not hang signup. The user can request a new code from checkout.
  sendEmail({ to: email, template: 'emailVerification', data: { name, verifyUrl, code } });

  await sendTokens(user, 201, res);
};

// ─── Login ────────────────────────────────────────────────────────────────────
exports.login = async (req, res, next) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.matchPassword(password)))
    return next(new ErrorResponse('Invalid email or password', 401));

  if (!user.isActive) return next(new ErrorResponse('Account has been suspended. Contact support.', 403));

  await signIn(user, res);
};

// ─── Logout ───────────────────────────────────────────────────────────────────
exports.logout = async (req, res) => {
  await User.findByIdAndUpdate(req.user.id, { refreshToken: null });
  res.clearCookie('refreshToken', refreshCookieBase).status(200).json({ success: true, message: 'Logged out' });
};

// ─── Refresh Token ────────────────────────────────────────────────────────────
exports.refreshToken = async (req, res, next) => {
  const token = req.cookies?.refreshToken || req.body.refreshToken;
  if (!token) return next(new ErrorResponse('No refresh token', 401));

  const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
  const user    = await User.findOne({ _id: decoded.id, refreshToken: token });
  if (!user) return next(new ErrorResponse('Invalid refresh token', 401));

  const accessToken = signAccess(user._id);
  res.status(200).json({ success: true, accessToken });
};

// ─── Verify Email ─────────────────────────────────────────────────────────────
exports.verifyEmail = async (req, res, next) => {
  const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');
  const user   = await User.findOne({ emailVerificationToken: hashed, emailVerificationExpire: { $gt: Date.now() } });
  if (!user) return next(new ErrorResponse('Invalid or expired verification link', 400));

  user.isEmailVerified       = true;
  user.emailVerificationToken   = undefined;
  user.emailVerificationExpire  = undefined;
  user.emailOTP = undefined; user.emailOTPExpire = undefined;
  await user.save({ validateBeforeSave: false });

  res.status(200).json({ success: true, message: 'Email verified successfully' });
};

// ─── Resend verification (link + code) ──────────────────────────────────────────────────
exports.resendVerification = async (req, res, next) => {
  const user = await User.findById(req.user.id).select('+emailOTPExpire');
  if (user.isEmailVerified) return next(new ErrorResponse('Your email is already verified', 400));

  // emailOTPExpire - TTL = when the last code was sent
  const lastSent = user.emailOTPExpire ? user.emailOTPExpire.getTime() - OTP_TTL_MS : 0;
  if (Date.now() - lastSent < OTP_RESEND_COOLDOWN_MS)
    return next(new ErrorResponse('Please wait a minute before requesting another code', 429));

  const token = user.createEmailVerificationToken();
  const code  = generateOTP();
  user.emailOTP = hashOTP(code); user.emailOTPExpire = Date.now() + OTP_TTL_MS; user.emailOTPAttempts = 0;
  await user.save({ validateBeforeSave: false });

  const verifyUrl = `${process.env.CLIENT_URL}/verify-email/${token}`;
  const sent = await sendEmail({ to: user.email, template: 'emailVerification', data: { name: user.name, verifyUrl, code } });
  if (!sent) return next(new ErrorResponse('We could not send the email right now. Please try again shortly.', 503));

  res.status(200).json({
    success: true,
    message: 'Verification email sent',
    ...(process.env.NODE_ENV === 'development' && { devCode: code }),
  });
};

// ─── Verify email with the 6-digit code ──────────────────────────────────────
exports.verifyEmailCode = async (req, res, next) => {
  const user = await User.findById(req.user.id).select('+emailOTP +emailOTPExpire +emailOTPAttempts');
  if (user.isEmailVerified) return res.status(200).json({ success: true, message: 'Email already verified' });

  const invalid = () => next(new ErrorResponse('Invalid or expired code', 400));
  if (!user.emailOTP || !user.emailOTPExpire || user.emailOTPExpire < Date.now() || user.emailOTPAttempts >= OTP_MAX_ATTEMPTS) return invalid();

  if (!otpMatches(user.emailOTP, req.body.code)) {
    user.emailOTPAttempts += 1;
    await user.save({ validateBeforeSave: false });
    return invalid();
  }

  user.isEmailVerified = true;
  user.emailOTP = undefined; user.emailOTPExpire = undefined; user.emailOTPAttempts = 0;
  user.emailVerificationToken = undefined; user.emailVerificationExpire = undefined;
  await user.save({ validateBeforeSave: false });

  res.status(200).json({ success: true, message: 'Email verified successfully' });
};

// ─── Send Phone OTP ───────────────────────────────────────────────────────────
exports.sendPhoneOTP = async (req, res, next) => {
  const { phone } = req.body;
  if (!phone || typeof phone !== 'string') return next(new ErrorResponse('Phone number required', 400));

  const sendSMS = require('../utils/sendSMS');
  if (process.env.NODE_ENV !== 'development' && !sendSMS.available) return next(new ErrorResponse('Phone sign-in is not available right now', 503));

  const otp     = generateOTP();
  const expires = Date.now() + OTP_TTL_MS;

  let user = await User.findOne({ phone });
  if (!user) {
    user = await User.create({ phone, name: 'User', password: crypto.randomBytes(20).toString('hex'), phoneOTP: hashOTP(otp), phoneOTPExpire: expires, phoneOTPAttempts: 0 });
  } else {
    user.phoneOTP = hashOTP(otp); user.phoneOTPExpire = expires; user.phoneOTPAttempts = 0;
    await user.save({ validateBeforeSave: false });
  }

  if (process.env.NODE_ENV === 'development') {
    logger.info(`OTP for ${phone}: ${otp}`);
    return res.status(200).json({ success: true, message: 'OTP sent', devOTP: otp });
  }

  await sendSMS({ to: phone, message: `Your ${require('../config/brand').brand()} OTP is ${otp}. Valid for 10 minutes. Do not share.` });
  res.status(200).json({ success: true, message: 'OTP sent' });
};

// ─── Verify OTP ───────────────────────────────────────────────────────────────
exports.verifyOTP = async (req, res, next) => {
  const { phone, otp } = req.body;
  const user = await User.findOne({ phone: String(phone || '') }).select('+phoneOTP +phoneOTPExpire +phoneOTPAttempts');
  const invalid = () => next(new ErrorResponse('Invalid or expired OTP', 400));
  if (!user || !user.phoneOTP || !user.phoneOTPExpire || user.phoneOTPExpire < Date.now() || user.phoneOTPAttempts >= OTP_MAX_ATTEMPTS) return invalid();

  if (!otpMatches(user.phoneOTP, otp)) {
    user.phoneOTPAttempts += 1;
    await user.save({ validateBeforeSave: false });
    return invalid();
  }

  user.isPhoneVerified = true; user.phoneOTP = undefined; user.phoneOTPExpire = undefined; user.phoneOTPAttempts = 0;
  await user.save({ validateBeforeSave: false });
  await signIn(user, res);
};

// ─── Forgot Password ──────────────────────────────────────────────────────────
exports.forgotPassword = async (req, res, next) => {
  const sameReply = { success: true, message: 'If that email exists, a reset link has been sent.' };
  const user = await User.findOne({ email: req.body.email });
  if (!user) return res.status(200).json(sameReply);

  const token    = user.createPasswordResetToken();
  await user.save({ validateBeforeSave: false });

  const resetUrl = `${process.env.CLIENT_URL}/reset-password/${token}`;
  // Not awaited, so response time doesn't reveal whether the email has an account
  sendEmail({ to: user.email, template: 'passwordReset', data: { name: user.name, resetUrl } }).catch((e) => logger.error(`Reset email failed: ${e.message}`));

  res.status(200).json(sameReply);
};

// ─── Reset Password ───────────────────────────────────────────────────────────
exports.resetPassword = async (req, res, next) => {
  const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');
  const user   = await User.findOne({ passwordResetToken: hashed, passwordResetExpire: { $gt: Date.now() } });
  if (!user) return next(new ErrorResponse('Invalid or expired reset token', 400));

  user.password            = req.body.password;
  user.passwordResetToken  = undefined;
  user.passwordResetExpire = undefined;
  await user.save();

  await signIn(user, res);
};

// ─── Two-factor sign-in ───────────────────────────────────────────────────────
const totp = require('../utils/totp');
const TWO_FA_FIELDS = '+twoFactorSecret +twoFactorPending +twoFactorRecovery +twoFactorLastStep +twoFactorAttempts +twoFactorLockedUntil';
const TWO_FA_MAX_ATTEMPTS = 5;

// Accepts a current authenticator code or an unused recovery code. Records the use so neither works twice.
const checkSecondFactor = (user, code) => {
  const step = totp.verify(totp.decrypt(user.twoFactorSecret), code, user.twoFactorLastStep ?? -1);
  if (step !== null) { user.twoFactorLastStep = step; return true; }
  const hashed = totp.hashRecovery(code);
  const idx = String(code || '').length >= 10 ? (user.twoFactorRecovery || []).indexOf(hashed) : -1;
  if (idx === -1) return false;
  user.twoFactorRecovery.splice(idx, 1);
  return true;
};

// POST /auth/2fa/verify  { tempToken, code }: second step of signing in
exports.verifyTwoFactor = async (req, res, next) => {
  const invalid = () => next(new ErrorResponse('That code did not work. Check the time on your phone, or use a recovery code.', 401));
  let decoded;
  try { decoded = jwt.verify(String(req.body.tempToken || ''), process.env.JWT_SECRET); } catch { decoded = null; }
  if (!decoded || decoded.purpose !== '2fa') return next(new ErrorResponse('Sign-in expired. Please enter your password again.', 401));

  const user = await User.findById(decoded.id).select(TWO_FA_FIELDS);
  if (!user || !user.isActive || !user.twoFactorEnabled) return invalid();
  if (user.twoFactorLockedUntil > Date.now()) return next(new ErrorResponse('Too many wrong codes. Try again in 15 minutes.', 429));

  if (!checkSecondFactor(user, req.body.code)) {
    user.twoFactorAttempts = (user.twoFactorAttempts || 0) + 1;
    if (user.twoFactorAttempts >= TWO_FA_MAX_ATTEMPTS) { user.twoFactorLockedUntil = Date.now() + 15 * 60 * 1000; user.twoFactorAttempts = 0; }
    await user.save({ validateBeforeSave: false });
    return invalid();
  }
  user.twoFactorAttempts = 0; user.twoFactorLockedUntil = undefined;
  if ((user.twoFactorRecovery || []).length <= 2) logger.warn(`User ${user._id} has ${user.twoFactorRecovery.length} 2FA recovery codes left`);
  await sendTokens(user, 200, res); // saves the user, including the used step / recovery code
};

// POST /auth/2fa/setup: makes a new secret and returns it with a QR code; not active until confirmed
exports.setupTwoFactor = async (req, res, next) => {
  const user = await User.findById(req.user.id).select(TWO_FA_FIELDS);
  if (user.twoFactorEnabled) return next(new ErrorResponse('Two-factor sign-in is already on', 400));
  const secret = totp.generateSecret();
  user.twoFactorPending = totp.encrypt(secret);
  await user.save({ validateBeforeSave: false });

  const otpauthUrl = totp.otpauthUrl({ secret, account: user.email || user.phone || String(user._id), issuer: require('../config/brand').brand() });
  let qr = null;
  try { qr = await require('qrcode').toDataURL(otpauthUrl, { margin: 1, width: 220 }); } catch { /* the secret can be typed in instead */ }
  res.status(200).json({ success: true, data: { secret, otpauthUrl, qr } });
};

// POST /auth/2fa/enable  { code }: confirms the app is set up; returns recovery codes, shown only this once
exports.enableTwoFactor = async (req, res, next) => {
  const user = await User.findById(req.user.id).select(TWO_FA_FIELDS);
  if (user.twoFactorEnabled) return next(new ErrorResponse('Two-factor sign-in is already on', 400));
  if (!user.twoFactorPending) return next(new ErrorResponse('Start the setup first', 400));
  const secret = totp.decrypt(user.twoFactorPending);
  const step = totp.verify(secret, req.body.code);
  if (step === null) return next(new ErrorResponse('That code did not work. Check the time on your phone and try the newest code.', 400));

  const recoveryCodes = totp.newRecoveryCodes();
  Object.assign(user, {
    twoFactorEnabled: true, twoFactorSecret: user.twoFactorPending, twoFactorPending: undefined,
    twoFactorLastStep: step, twoFactorRecovery: recoveryCodes.map(totp.hashRecovery), twoFactorAttempts: 0,
  });
  await user.save({ validateBeforeSave: false });
  logger.info(`2FA enabled for user ${user._id}`);
  res.status(200).json({ success: true, data: { recoveryCodes } });
};

// POST /auth/2fa/disable  { password, code }: needs both, so a session left open on a shared computer cannot turn it off
exports.disableTwoFactor = async (req, res, next) => {
  const user = await User.findById(req.user.id).select(`+password ${TWO_FA_FIELDS}`);
  if (!user.twoFactorEnabled) return next(new ErrorResponse('Two-factor sign-in is not on', 400));
  if (!(await user.matchPassword(String(req.body.password || '')))) return next(new ErrorResponse('Wrong password', 400));
  if (!checkSecondFactor(user, req.body.code)) return next(new ErrorResponse('That code did not work', 400));
  Object.assign(user, { twoFactorEnabled: false, twoFactorSecret: undefined, twoFactorRecovery: undefined, twoFactorLastStep: undefined });
  await user.save({ validateBeforeSave: false });
  logger.info(`2FA disabled for user ${user._id}`);
  res.status(200).json({ success: true, message: 'Two-factor sign-in turned off' });
};

// ─── Get Me ───────────────────────────────────────────────────────────────────
exports.getMe = async (req, res) => {
  const user = await User.findById(req.user.id).select('-password -refreshToken');
  res.status(200).json({ success: true, data: user });
};
