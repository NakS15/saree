// Delivery charges; keep in step with freeShippingAbove / standardShipping / expressShipping in frontend/src/config/siteConfig.js
const FREE_SHIPPING_ABOVE = 4999;
const STANDARD_SHIPPING = 99;
const EXPRESS_SHIPPING = 199;

const shippingCharge = (subtotal, option) => {
  if (option === 'express') return EXPRESS_SHIPPING;
  return subtotal >= FREE_SHIPPING_ABOVE ? 0 : STANDARD_SHIPPING;
};

module.exports = { FREE_SHIPPING_ABOVE, STANDARD_SHIPPING, EXPRESS_SHIPPING, shippingCharge };
