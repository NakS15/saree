const ErrorResponse = require('../utils/errorResponse');

// Finishing services sellers offer on a saree. Prices are per piece and charged on top of the saree price.
const ADDONS = {
  fallPico:        { label: 'Fall & pico',      price: Number(process.env.ADDON_FALL_PICO_PRICE) || 149 },
  blouseStitching: { label: 'Blouse stitching', price: Number(process.env.ADDON_BLOUSE_PRICE) || 899 },
  giftWrap:        { label: 'Gift wrap',        price: Number(process.env.ADDON_GIFT_WRAP_PRICE) || 99 },
};
const BLOUSE_SIZES = ['32', '34', '36', '38', '40', '42', '44'];

// Validates what the shopper chose and prices it from the list above; never trusts a client-sent price
function priceAddons(input, product) {
  if (!input || typeof input !== 'object') return { addons: undefined, addonPrice: 0 };
  const addons = {};
  let addonPrice = 0;
  if (input.fallPico === true) { addons.fallPico = true; addonPrice += ADDONS.fallPico.price; }
  if (input.blouseStitching === true) {
    if (!product.attributes?.blousePieceIncluded) throw new ErrorResponse('Blouse stitching is only available for sarees that include a blouse piece', 400);
    const size = String(input.blouseSize || '');
    if (!BLOUSE_SIZES.includes(size)) throw new ErrorResponse('Please choose a blouse size', 400);
    Object.assign(addons, { blouseStitching: true, blouseSize: size, blouseNotes: String(input.blouseNotes || '').trim().slice(0, 200) });
    addonPrice += ADDONS.blouseStitching.price;
  }
  if (input.giftWrap === true) {
    Object.assign(addons, { giftWrap: true, giftMessage: String(input.giftMessage || '').trim().slice(0, 150) });
    addonPrice += ADDONS.giftWrap.price;
  }
  return { addons: Object.keys(addons).length ? addons : undefined, addonPrice };
}

// Two cart lines are the same only if the product, colour and finishing choices all match
const addonKey = (a = {}) => [a.fallPico ? 1 : 0, a.blouseStitching ? `${a.blouseSize}:${a.blouseNotes || ''}` : '', a.giftWrap ? a.giftMessage || '' : ''].join('|');

const addonSchemaFields = {
  fallPico: Boolean, blouseStitching: Boolean, blouseSize: String, blouseNotes: String, giftWrap: Boolean, giftMessage: String,
};

const lineTotal = (i) => (i.price + (i.addonPrice || 0)) * i.quantity;

module.exports = { ADDONS, BLOUSE_SIZES, priceAddons, addonKey, addonSchemaFields, lineTotal };
