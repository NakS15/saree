const Product  = require('../models/Product.model');
const Order    = require('../models/Order.model');
const Cart     = require('../models/Cart.model');
const Wishlist = require('../models/Wishlist.model');
const User     = require('../models/User.model');

// How strongly each action says "I like this kind of saree"
const WEIGHT = { purchased: 5, cart: 3, wishlist: 3, viewed: 1 };
const CARD_FIELDS = 'name slug price compareAtPrice images rating numReviews vendor category attributes stock totalSales';

const add = (map, key, w) => { if (key) map.set(String(key), (map.get(String(key)) || 0) + w); };
const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
const maxOf = (map) => Math.max(1, ...map.values());

// Popular pieces, used for guests, new customers, and to top up a short list
async function popular(limit, excludeIds = []) {
  return Product.find({ status: 'active', stock: { $gt: 0 }, _id: { $nin: excludeIds } })
    .sort('-totalSales -rating -createdAt').limit(limit).select(CARD_FIELDS)
    .populate('vendor', 'businessName slug').populate('category', 'name slug');
}

async function recommendFor(userId, limit = 8) {
  if (!userId) return { personalized: false, data: await popular(limit) };

  const [orders, cart, wishlist, user] = await Promise.all([
    Order.find({ user: userId, status: { $ne: 'cancelled' } }).sort('-createdAt').limit(20).select('items.product'),
    Cart.findOne({ user: userId }).select('items.product'),
    Wishlist.findOne({ user: userId }).select('products'),
    User.findById(userId).select('recentlyViewed'),
  ]);

  const signal = new Map();
  const exclude = new Set();
  orders.forEach((o) => o.items.forEach((i) => { add(signal, i.product, WEIGHT.purchased); exclude.add(String(i.product)); }));
  cart?.items.forEach((i) => { add(signal, i.product, WEIGHT.cart); exclude.add(String(i.product)); });
  wishlist?.products.forEach((p) => { add(signal, p, WEIGHT.wishlist); exclude.add(String(p)); });
  // Recent views count more than older ones
  (user?.recentlyViewed || []).forEach((v, i) => add(signal, v.product, WEIGHT.viewed * (1 - i / 25)));

  const excludeIds = [...exclude];
  if (!signal.size) return { personalized: false, data: await popular(limit, excludeIds) };

  const seeds = await Product.find({ _id: { $in: [...signal.keys()] } }).select('category price attributes.fabric attributes.occasion').populate('category', 'name slug');
  const cats = new Map(), fabrics = new Map(), occasions = new Map(), catInfo = new Map();
  const prices = [];
  for (const s of seeds) {
    const w = signal.get(String(s._id)) || 0;
    if (s.category) { add(cats, s.category._id, w); catInfo.set(String(s.category._id), s.category); }
    add(fabrics, s.attributes?.fabric, w);
    (s.attributes?.occasion || []).forEach((o) => add(occasions, o, w));
    prices.push([s.price, w]);
  }
  if (!seeds.length) return { personalized: false, data: await popular(limit, excludeIds) };

  // Weighted median price: what this customer usually spends on one piece
  prices.sort((a, b) => a[0] - b[0]);
  const half = prices.reduce((s, [, w]) => s + w, 0) / 2;
  let acc = 0, typicalPrice = prices[0][0];
  for (const [p, w] of prices) { acc += w; if (acc >= half) { typicalPrice = p; break; } }

  const topCats = top(cats, 3), topFabrics = top(fabrics, 3), topOccasions = top(occasions, 3);
  const candidates = await Product.find({
    status: 'active', stock: { $gt: 0 }, _id: { $nin: excludeIds },
    $or: [
      { category: { $in: topCats } },
      ...(topFabrics.length ? [{ 'attributes.fabric': { $in: topFabrics } }] : []),
      ...(topOccasions.length ? [{ 'attributes.occasion': { $in: topOccasions } }] : []),
    ],
  }).limit(150).select(CARD_FIELDS).populate('vendor', 'businessName slug').populate('category', 'name slug');

  const [maxCat, maxFab, maxOcc] = [maxOf(cats), maxOf(fabrics), maxOf(occasions)];
  const score = (p) => {
    const ratio = p.price / typicalPrice;
    const priceFit = ratio >= 0.6 && ratio <= 1.6 ? 1 : ratio >= 0.4 && ratio <= 2.5 ? 0.4 : 0;
    const occ = (p.attributes?.occasion || []).reduce((s, o) => s + (occasions.get(o) || 0), 0) / maxOcc;
    return 3 * ((cats.get(String(p.category?._id)) || 0) / maxCat)
      + 2 * ((fabrics.get(p.attributes?.fabric) || 0) / maxFab)
      + Math.min(occ, 1.5)
      + priceFit
      + 0.5 * ((p.rating || 0) / 5)
      + 0.1 * Math.log10((p.totalSales || 0) + 1);
  };
  const ranked = candidates.map((p) => [p, score(p)]).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([p]) => p);

  if (ranked.length < limit) ranked.push(...await popular(limit - ranked.length, [...excludeIds, ...ranked.map((p) => p._id)]));

  const favourite = catInfo.get(topCats[0]);
  return {
    personalized: true,
    reason: favourite ? `Because you like ${favourite.name}` : 'Based on your taste',
    category: favourite ? { name: favourite.name, slug: favourite.slug } : null,
    data: ranked,
  };
}

// Keeps the latest 20 distinct products a signed-in customer opened
async function recordView(userId, productId) {
  await User.updateOne({ _id: userId }, { $pull: { recentlyViewed: { product: productId } } });
  await User.updateOne({ _id: userId }, { $push: { recentlyViewed: { $each: [{ product: productId, at: new Date() }], $position: 0, $slice: 20 } } });
}

module.exports = { recommendFor, recordView };
