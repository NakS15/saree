// Where a shopper came from (campaign link tags or the referring site), sent by the browser at checkout.
// Stored on the order for "sales by source". No personal data here; ad-matching data is handled separately (adMatch).
const FIELDS = ['source', 'medium', 'campaign', 'content', 'term', 'referrer', 'landingPage'];
const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) : undefined);

exports.cleanAttribution = (raw) => {
  if (!raw || typeof raw !== 'object') return undefined;
  const out = {};
  for (const f of FIELDS) {
    const v = clean(raw[f], f === 'landingPage' ? 200 : 100);
    if (v) out[f] = f === 'source' || f === 'medium' ? v.toLowerCase() : v;
  }
  return Object.keys(out).length ? out : undefined;
};

// Only for shoppers who accepted ad cookies: the Meta browser IDs plus IP and browser, used once to match the purchase to an ad
const FB_ID = /^fb\.\d\.\d{10,13}\.[\w.-]{1,250}$/;
exports.cleanAdMatch = (raw, req) => {
  if (!raw || raw.consent !== true) return undefined;
  return {
    fbp: FB_ID.test(raw.fbp || '') ? raw.fbp : undefined,
    fbc: FB_ID.test(raw.fbc || '') ? raw.fbc : undefined,
    ip: req.ip,
    userAgent: String(req.get('user-agent') || '').slice(0, 400),
  };
};
