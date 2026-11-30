const Product  = require('../models/Product.model');
const Category = require('../models/Category.model');

// Common alternative spellings shoppers type for saree names and fabrics
const VARIANTS = [
  ['kanjivaram', 'kanjeevaram', 'kanchipuram', 'kanchivaram', 'conjeevaram', 'kanjeevram', 'kanjivram'],
  ['banarasi', 'banarsi', 'benarasi', 'benarsi', 'varanasi', 'banaras'],
  ['paithani', 'paithni', 'paithan'],
  ['bandhani', 'bandhej', 'bandini', 'bandhini'],
  ['ikat', 'ikkat', 'pochampally', 'pochampalli'],
  ['georgette', 'georjet', 'jorjet', 'georget'],
  ['chiffon', 'shifon', 'chifon'],
  ['tussar', 'tussore', 'tasar', 'tussore'],
  ['chanderi', 'chanderi', 'chandheri'],
  ['patola', 'patolu'],
  ['jamdani', 'jamdhani'],
  ['organza', 'organja'],
  ['saree', 'sari', 'sarees', 'saris', 'sadi'],
];
const variantGroup = new Map();
VARIANTS.forEach((group) => group.forEach((w) => variantGroup.set(w, group)));

const normalise = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const tokens = (s) => normalise(s).split(/[^a-z0-9]+/).filter((t) => t.length >= 2);

// Optimal string alignment distance (Levenshtein plus swapped neighbouring letters)
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
const allowedTypos = (len) => (len <= 4 ? 1 : len <= 8 ? 2 : 3);

// Words that appear in live listings, refreshed every few minutes
let vocab = null;
let vocabAt = 0;
async function vocabulary() {
  if (vocab && Date.now() - vocabAt < 5 * 60 * 1000) return vocab;
  const [products, categories] = await Promise.all([
    Product.find({ status: 'active' }).select('name tags colors attributes.fabric attributes.workType attributes.occasion attributes.origin').lean(),
    Category.find({ isActive: true }).select('name').lean(),
  ]);
  const words = new Set();
  const add = (v) => tokens(Array.isArray(v) ? v.join(' ') : v).forEach((t) => words.add(t));
  products.forEach((p) => { add(p.name); add(p.tags); add(p.colors); add(p.attributes?.fabric); add(p.attributes?.workType); add(p.attributes?.occasion); add(p.attributes?.origin); });
  categories.forEach((c) => add(c.name));
  vocab = words;
  vocabAt = Date.now();
  return vocab;
}

// Turns what the shopper typed into words that exist in the catalogue.
// Returns the text to search for and, if anything was corrected, what to show as "Showing results for".
async function expandSearch(q) {
  const typed = tokens(q).slice(0, 8);
  if (!typed.length) return { text: String(q || ''), corrected: null };
  const words = await vocabulary();

  let changed = false;
  const search = new Set();
  const shown = [];
  for (const t of typed) {
    if (words.has(t)) { search.add(t); shown.push(t); continue; }

    const group = variantGroup.get(t);
    const known = group?.filter((w) => words.has(w)) || [];
    if (known.length) { known.forEach((w) => search.add(w)); shown.push(known[0]); changed = true; continue; }

    let best = null;
    let bestDist = Infinity;
    for (const w of words) {
      if (Math.abs(w.length - t.length) > allowedTypos(t.length)) continue;
      const dist = distance(t, w);
      if (dist < bestDist) { best = w; bestDist = dist; }
    }
    if (best && bestDist <= allowedTypos(t.length)) { search.add(best); shown.push(best); changed = true; continue; }

    const prefixed = t.length >= 3 && [...words].find((w) => w.startsWith(t));
    if (prefixed) { search.add(prefixed); shown.push(prefixed); changed = true; continue; }

    search.add(t);
    shown.push(t);
  }
  return { text: [...search].join(' '), corrected: changed ? shown.join(' ') : null };
}

module.exports = { expandSearch, distance };
