const express  = require('express');
const rateLimit = require('express-rate-limit');
const Product  = require('../models/Product.model');
const Category = require('../models/Category.model');
const Vendor   = require('../models/Vendor.model');
const Drop     = require('../models/Drop.model');
const { brand } = require('../config/brand');

const router = express.Router();
// Applied per route: this router is mounted at '/', so router.use() would also count every API request
const limit = rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false });

// Public storefront address (SITE_URL when you move to your own domain)
const site = () => (process.env.SITE_URL || process.env.CLIENT_URL || '').replace(/\/$/, '');
const esc = (s = '') => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
const plain = (s = '', max = 300) => String(s).replace(/\s+/g, ' ').trim().slice(0, max);
const image = (p) => (p.images?.find((i) => i.isPrimary) || p.images?.[0])?.url;

const STATIC_PAGES = ['/', '/products', '/drops', '/about', '/contact', '/shipping', '/returns', '/faqs', '/privacy', '/terms', '/seller-guidelines'];

// GET /sitemap.xml
router.get('/sitemap.xml', limit, async (req, res) => {
  const marketplace = process.env.MARKETPLACE === 'true';
  const [products, categories, vendors, drops] = await Promise.all([
    Product.find({ status: 'active' }).select('slug updatedAt').sort('-updatedAt').limit(45000).lean(),
    Category.find({ isActive: true }).select('slug updatedAt').lean(),
    marketplace ? Vendor.find({ status: 'active' }).select('slug updatedAt').lean() : [],
    Drop.find().select('slug updatedAt').lean(),
  ]);
  const url = (path, lastmod) => `<url><loc>${esc(site() + path)}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ''}</url>`;
  const body = [
    ...STATIC_PAGES.filter((p) => marketplace || p !== '/seller-guidelines').map((p) => url(p)),
    ...categories.map((c) => url(`/category/${c.slug}`, c.updatedAt)),
    ...drops.map((d) => url(`/drops/${d.slug}`, d.updatedAt)),
    ...vendors.map((v) => url(`/vendor/${v.slug}`, v.updatedAt)),
    ...products.map((p) => url(`/products/${p.slug}`, p.updatedAt)),
  ].join('');
  res.set('Cache-Control', 'public, max-age=3600').type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`);
});

// GET /feeds/google-merchant.xml: product feed for free listings in Google Shopping
router.get('/feeds/google-merchant.xml', limit, async (req, res) => {
  const products = await Product.find({ status: 'active' }).populate('vendor', 'businessName').limit(10000).lean();
  const items = products.filter(image).map((p) => `
    <item>
      <g:id>${esc(p._id)}</g:id>
      <g:title>${esc(plain(p.name, 150))}</g:title>
      <g:description>${esc(plain(p.description, 5000))}</g:description>
      <g:link>${esc(`${site()}/products/${p.slug}`)}</g:link>
      <g:image_link>${esc(image(p))}</g:image_link>
      <g:availability>${p.stock > 0 ? 'in_stock' : 'out_of_stock'}</g:availability>
      <g:price>${(p.compareAtPrice > p.price ? p.compareAtPrice : p.price).toFixed(2)} INR</g:price>
      ${p.compareAtPrice > p.price ? `<g:sale_price>${p.price.toFixed(2)} INR</g:sale_price>` : ''}
      <g:brand>${esc(p.vendor?.businessName || brand())}</g:brand>
      <g:condition>new</g:condition>
      <g:identifier_exists>no</g:identifier_exists>
      <g:google_product_category>Apparel &amp; Accessories &gt; Clothing &gt; Traditional &amp; Ceremonial Clothing &gt; Saris &amp; Lehengas</g:google_product_category>
      ${p.colors?.[0] ? `<g:color>${esc(p.colors[0])}</g:color>` : ''}
      ${p.attributes?.fabric ? `<g:material>${esc(p.attributes.fabric)}</g:material>` : ''}
      <g:gender>female</g:gender>
      <g:age_group>adult</g:age_group>
    </item>`).join('');
  res.set('Cache-Control', 'public, max-age=3600').type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${esc(brand())}</title><link>${esc(site())}</link><description>${esc(brand())} products</description>${items}</channel></rss>`);
});

// GET /share/p/:slug: link previews for WhatsApp, Instagram and Facebook, which don't run the site's JavaScript.
// People who open it are sent straight on to the product page.
router.get('/share/p/:slug', limit, async (req, res) => {
  const p = await Product.findOne({ slug: String(req.params.slug), status: 'active' }).select('name slug description shortDescription price images').lean();
  const target = p ? `${site()}/products/${p.slug}` : `${site()}/products`;
  const title = p ? `${p.name} | ${brand()}` : brand();
  const desc = p ? plain(p.shortDescription || p.description, 200) : 'Heritage weaves and designer sarees.';
  res.set('Cache-Control', 'public, max-age=600').type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(target)}">
<meta property="og:type" content="product"><meta property="og:site_name" content="${esc(brand())}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(target)}">${p && image(p) ? `<meta property="og:image" content="${esc(image(p))}">` : ''}
${p ? `<meta property="product:price:amount" content="${p.price}"><meta property="product:price:currency" content="INR">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${esc(target)}">
</head><body><p><a href="${esc(target)}">${esc(title)}</a></p></body></html>`);
});

module.exports = router;
