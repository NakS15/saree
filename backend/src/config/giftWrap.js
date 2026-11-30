// Gift wrapping, done by the seller before shipping. Price is per saree.
const GIFT_WRAP_PRICE = Number(process.env.GIFT_WRAP_PRICE) || 50;

// Never trusts a client-sent price; the message is trimmed and length-limited
const priceGiftWrap = (input) => (input?.giftWrap === true
  ? { giftWrap: true, giftMessage: String(input.giftMessage || '').trim().slice(0, 150), giftWrapPrice: GIFT_WRAP_PRICE }
  : { giftWrap: false, giftMessage: undefined, giftWrapPrice: 0 });

// Two cart lines are the same only if colour and gift wrap choices match too
const giftKey = (i) => (i?.giftWrap ? `gift:${i.giftMessage || ''}` : '');

const lineTotal = (i) => (i.price + (i.giftWrap ? i.giftWrapPrice || 0 : 0)) * i.quantity;

const giftWrapFields = { giftWrap: { type: Boolean, default: false }, giftMessage: String, giftWrapPrice: { type: Number, default: 0 } };

module.exports = { GIFT_WRAP_PRICE, priceGiftWrap, giftKey, lineTotal, giftWrapFields };
