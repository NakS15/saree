// Error tracking with Sentry. Off unless SENTRY_DSN is set; nothing else needs to know whether it is on.
// Only server errors (5xx) and crashes are reported. No cookies, auth headers, request bodies or IP addresses are sent.
let Sentry = null;

exports.initErrorTracking = () => {
  if (!process.env.SENTRY_DSN || Sentry) return;
  Sentry = require('@sentry/node');
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    release: process.env.RENDER_GIT_COMMIT, // set automatically on Render
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        if (event.request.headers) {
          for (const h of Object.keys(event.request.headers)) if (/authorization|cookie|x-razorpay-signature/i.test(h)) delete event.request.headers[h];
        }
      }
      return event;
    },
  });
};

exports.reportError = (err, context = {}) => {
  if (Sentry) Sentry.captureException(err, { extra: context });
};

// Gives queued reports a moment to send before the process exits
exports.flushErrors = () => (Sentry ? Sentry.flush(2000) : Promise.resolve());
