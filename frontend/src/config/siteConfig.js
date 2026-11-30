// Fill in the bracketed business details before launch; policy numbers below mirror what the backend enforces.
const siteConfig = {
  brand: process.env.REACT_APP_BRAND_NAME || 'SareeBazaar',
  // Off: a single designer's label (no seller sign-ups, seller names or storefronts). Set REACT_APP_MARKETPLACE=true
  // here and MARKETPLACE=true on the backend to reopen the multi-seller marketplace.
  marketplace: process.env.REACT_APP_MARKETPLACE === 'true',
  designerName: '[Designer name]',
  legalName: '[Registered business name]',
  supportEmail: '[support@yourdomain.com]',
  supportPhone: '[+91 00000 00000]',
  supportHours: '[Mon-Sat, 10:00 AM - 6:00 PM IST]',
  address: '[Registered business address]',
  gstin: '[GSTIN, if registered]',
  grievanceOfficer: { name: '[Name]', email: '[grievance@yourdomain.com]' },
  jurisdiction: '[City], India',

  // Add your profile URLs; links with an empty value are hidden from the footer.
  social: { instagram: '', facebook: '', pinterest: '', youtube: '' },

  returnWindowDays: 7,
  deliveryEstimate: '5-7 business days',
  freeShippingAbove: 999,
  standardShipping: 99,
  expressShipping: 199,
  codFee: 49,
  codFirstOrderLimit: 5000,
  gstPercent: 5,
  commissionPercent: 10,

  lastUpdated: 'November 2026',
};

export default siteConfig;
