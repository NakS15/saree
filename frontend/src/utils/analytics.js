// Google Analytics 4, Google Ads and Meta Pixel, loaded only after the visitor accepts cookies and only when their IDs are set.
const GA_ID = process.env.REACT_APP_GA_ID;
const ADS_ID = process.env.REACT_APP_GOOGLE_ADS_ID; // AW-...
const ADS_PURCHASE_LABEL = process.env.REACT_APP_GOOGLE_ADS_PURCHASE_LABEL;
const PIXEL_ID = process.env.REACT_APP_META_PIXEL_ID;
const CONSENT_KEY = 'cookieConsent';
export const CONSENT_EVENT = 'cookie-consent-changed';

export const analyticsConfigured = Boolean(GA_ID || ADS_ID || PIXEL_ID);
export const getConsent = () => localStorage.getItem(CONSENT_KEY); // 'granted' | 'denied' | null

let loaded = false;

function load() {
  if (loaded || !analyticsConfigured) return;
  loaded = true;
  if (GA_ID || ADS_ID) {
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID || ADS_ID)}`;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); }; // eslint-disable-line prefer-rest-params
    window.gtag('js', new Date());
    if (GA_ID) window.gtag('config', GA_ID, { send_page_view: false });
    if (ADS_ID) window.gtag('config', ADS_ID);
  }
  if (PIXEL_ID) {
    /* eslint-disable */
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', PIXEL_ID);
  }
}

export function setConsent(value) {
  localStorage.setItem(CONSENT_KEY, value);
  if (value === 'granted') { load(); trackPageView(window.location.pathname); }
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

// Lets visitors change their mind from the footer
export function resetConsent() {
  localStorage.removeItem(CONSENT_KEY);
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

if (getConsent() === 'granted') load();

const META_EVENTS = { view_item: 'ViewContent', add_to_cart: 'AddToCart', begin_checkout: 'InitiateCheckout', purchase: 'Purchase' };

export function track(event, { event_id: eventId, ...params } = {}) {
  if (!loaded) return;
  if (GA_ID && window.gtag) window.gtag('event', event, params);
  if (event === 'purchase' && ADS_ID && ADS_PURCHASE_LABEL && window.gtag) {
    window.gtag('event', 'conversion', {
      send_to: `${ADS_ID}/${ADS_PURCHASE_LABEL}`, value: params.value, currency: params.currency || 'INR', transaction_id: params.transaction_id,
    });
  }
  if (PIXEL_ID && window.fbq && META_EVENTS[event]) {
    // eventID matches the server's Conversions API event, so Meta counts the order once
    window.fbq('track', META_EVENTS[event], {
      value: params.value, currency: params.currency || 'INR',
      content_ids: (params.items || []).map((i) => i.item_id), content_type: 'product',
    }, eventId ? { eventID: eventId } : undefined);
  }
}

export function trackPageView(path) {
  if (!loaded) return;
  if (GA_ID && window.gtag) window.gtag('event', 'page_view', { page_path: path, page_location: window.location.href, page_title: document.title });
  if (PIXEL_ID && window.fbq) window.fbq('track', 'PageView');
}

// GA4 item format, built from a product or a cart/order line
export const gaItem = (p, quantity = 1) => ({
  item_id: String(p.product?._id || p.product || p._id),
  item_name: p.product?.name || p.name,
  price: (p.price || 0) + (p.giftWrap ? p.giftWrapPrice || 0 : 0),
  quantity,
});
