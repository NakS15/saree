import { useEffect } from 'react';
import siteConfig from '../config/siteConfig';

const DEFAULT_TITLE = `${siteConfig.brand} | Heritage Weaves & Couture`;
const DEFAULT_DESC = 'Heritage weaves and designer sarees: Banarasi, Kanjivaram, handloom and contemporary couture drapes, released in limited collections.';
export const SITE_URL = (process.env.REACT_APP_SITE_URL || window.location.origin).replace(/\/$/, '');

const setTag = (selector, create, attr, value) => {
  let el = document.head.querySelector(selector);
  if (value == null || value === '') { el?.remove(); return; }
  if (!el) { el = create(); document.head.appendChild(el); }
  el.setAttribute(attr, value);
};
const meta = (key, value, byProperty = false) => setTag(
  `meta[${byProperty ? 'property' : 'name'}="${key}"]`,
  () => { const m = document.createElement('meta'); m.setAttribute(byProperty ? 'property' : 'name', key); return m; },
  'content', value,
);

// Sets the page title, description, share-preview tags and optional structured data for search engines
export default function useSEO({ title, description, image, path, jsonLd, noindex } = {}) {
  const ld = jsonLd ? JSON.stringify(jsonLd) : '';
  useEffect(() => {
    const fullTitle = title ? `${title} | ${siteConfig.brand}` : DEFAULT_TITLE;
    const desc = (description || DEFAULT_DESC).replace(/\s+/g, ' ').trim().slice(0, 160);
    const url = SITE_URL + (path ?? window.location.pathname);

    document.title = fullTitle;
    meta('description', desc);
    meta('robots', noindex ? 'noindex' : null);
    meta('og:title', fullTitle, true);
    meta('og:description', desc, true);
    meta('og:url', url, true);
    meta('og:image', image, true);
    meta('twitter:card', image ? 'summary_large_image' : 'summary');
    setTag('link[rel="canonical"]', () => { const l = document.createElement('link'); l.rel = 'canonical'; return l; }, 'href', url);

    let script = document.getElementById('ld-json');
    if (ld) {
      if (!script) { script = document.createElement('script'); script.type = 'application/ld+json'; script.id = 'ld-json'; document.head.appendChild(script); }
      script.textContent = ld;
    } else script?.remove();

    return () => {
      document.title = DEFAULT_TITLE;
      meta('description', DEFAULT_DESC);
      meta('robots', null);
      meta('og:image', null, true);
      document.getElementById('ld-json')?.remove();
    };
  }, [title, description, image, path, ld, noindex]);
}
