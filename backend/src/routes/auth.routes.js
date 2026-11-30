const express  = require('express');
const router   = express.Router();
const ctrl     = require('../controllers/auth.controller');
const { protect } = require('../middleware/auth.middleware');
const { body }    = require('express-validator');
const { validate } = require('../middleware/validate.middleware');
const verifyTurnstile = require('../middleware/turnstile.middleware');

const loginRules = [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
];
const registerRules = [
  body('name').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
];

router.post('/register',        verifyTurnstile, registerRules, validate, ctrl.register);
router.post('/login',           verifyTurnstile, loginRules,    validate, ctrl.login);
router.post('/logout',          protect,               ctrl.logout);
router.post('/refresh-token',                          ctrl.refreshToken);
router.get ('/verify-email/:token',                    ctrl.verifyEmail);
router.post('/resend-verification', protect,            ctrl.resendVerification);
router.post('/verify-email-code',   protect,            ctrl.verifyEmailCode);
router.post('/send-otp',        verifyTurnstile,        ctrl.sendPhoneOTP);
router.post('/verify-otp',                             ctrl.verifyOTP);
router.post('/forgot-password', verifyTurnstile,        ctrl.forgotPassword);
router.put ('/reset-password/:token',                  ctrl.resetPassword);
router.get ('/me',              protect,               ctrl.getMe);

router.post('/2fa/verify',                             ctrl.verifyTwoFactor);
router.post('/2fa/setup',       protect,               ctrl.setupTwoFactor);
router.post('/2fa/enable',      protect,               ctrl.enableTwoFactor);
router.post('/2fa/disable',     protect,               ctrl.disableTwoFactor);

module.exports = router;
