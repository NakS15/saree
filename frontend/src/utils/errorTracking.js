// Error tracking with Sentry. Off unless REACT_APP_SENTRY_DSN is set at build time; the SDK is then loaded as a
// separate chunk, so the site does not download it otherwise. No cookies, IP addresses or form contents are sent.
let sentry = null;
const queued = [];

export const initErrorTracking = () => {
  const dsn = process.env.REACT_APP_SENTRY_DSN;
  if (!dsn) return;
  import('@sentry/react').then((Sentry) => {
    Sentry.init({
      dsn,
      environment: process.env.REACT_APP_SENTRY_ENVIRONMENT || process.env.NODE_ENV,
      release: process.env.REACT_APP_VERSION,
      sendDefaultPii: false,
      tracesSampleRate: 0,
      // Noise from browser extensions and old tabs after a deploy
      ignoreErrors: ['ResizeObserver loop', 'Non-Error promise rejection captured', /Loading (CSS )?chunk \d+ failed/],
      denyUrls: [/extensions\//i, /^chrome:\/\//i, /^moz-extension:\/\//i],
    });
    sentry = Sentry;
    queued.splice(0).forEach(([e, extra]) => Sentry.captureException(e, { extra }));
  }).catch(() => { /* blocked by an ad blocker: carry on without it */ });
};

export const reportError = (error, extra) => {
  if (!process.env.REACT_APP_SENTRY_DSN) return;
  if (sentry) sentry.captureException(error, { extra }); else if (queued.length < 10) queued.push([error, extra]);
};
