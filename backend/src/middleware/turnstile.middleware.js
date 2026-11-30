const ErrorResponse = require('../utils/errorResponse');

// Verifies a Cloudflare Turnstile token. Does nothing unless TURNSTILE_SECRET_KEY is set, so it can be switched on later.
module.exports = async (req, res, next) => {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return next();

  const token = req.body?.turnstileToken;
  if (!token) return next(new ErrorResponse('Please complete the security check', 400));

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: String(token), remoteip: req.ip }),
    });
    const result = await response.json();
    if (!result.success) return next(new ErrorResponse('Security check failed. Please try again.', 400));
  } catch {
    return next(new ErrorResponse('Could not complete the security check. Please try again.', 503));
  }
  next();
};
