const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth.middleware');
const { FREE_SHIPPING_ABOVE, shippingCharge } = require('../config/shipping');

// POST /shipping/calculate
router.post('/calculate', protect, async (req, res) => {
  const { pincode, weight = 500, subtotal = 0 } = req.body;

  // Basic rule-based calculation (replace with Shiprocket API if needed)
  const isFreeShipping = subtotal >= FREE_SHIPPING_ABOVE;
  const standard = shippingCharge(subtotal, 'standard');
  const express_ = shippingCharge(subtotal, 'express');

  res.status(200).json({
    success: true,
    data: {
      standard: { label: 'Standard Delivery', days: '5-7 business days', charge: standard },
      express: { label: 'Express Delivery', days: '2-3 business days', charge: express_ },
      freeShippingEligible: isFreeShipping,
    },
  });
});

module.exports = router;
