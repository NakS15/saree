import { getConsent } from './analytics';

// Remembers which campaign link or website brought the visitor (for "sales by source" in admin), for 30 days.
// A later campaign click replaces it; typing the address directly or browsing within the site does not.
const KEY = 'attribution';
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia)\./;
const SOCIAL = /(^|\.)(instagram|facebook|fb|t|x|twitter|pinterest|youtube|linkedin|whatsapp|threads)\.(com|co|me|net)$/;

export function captureAttribution() {
  try {
    const q = new URLSearchParams(window.location.search);
    const landingPage = window.location.pathname;
    let found = null;
    if (q.get('utm_source')) {
      found = { source: q.get('utm_source'), medium: q.get('utm_medium'), campaign: q.get('utm_campaign'), content: q.get('utm_content'), term: q.get('utm_term') };
    } else if (q.get('gclid')) {
      found = { source: 'google', medium: 'cpc' };
    } else if (q.get('fbclid')) {
      found = { source: 'facebook', medium: 'social' };
    } else if (document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (host && host !== window.location.hostname.replace(/^www\./, '')) {
        found = { source: host, medium: SEARCH.test(host) ? 'organic' : SOCIAL.test(host) ? 'social' : 'referral', referrer: host };
      }
    }
    if (!found) return;
    const clean = Object.fromEntries(Object.entries({ ...found, landingPage }).filter(([, v]) => v).map(([k, v]) => [k, String(v).slice(0, 100)]));
    localStorage.setItem(KEY, JSON.stringify({ ...clean, at: Date.now() }));
  } catch { /* storage blocked or bad referrer: skip */ }
}

export function getAttribution() {
  try {
    const { at, ...rest } = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
    return at && Date.now() - at < MAX_AGE ? rest : undefined;
  } catch { return undefined; }
}

// Lets the server report the purchase to Meta too, only for visitors who accepted ad cookies
const cookie = (name) => document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
export function adMatchData() {
  if (getConsent() !== 'granted' || !process.env.REACT_APP_META_PIXEL_ID) return undefined;
  return { consent: true, fbp: cookie('_fbp'), fbc: cookie('_fbc') };
}
