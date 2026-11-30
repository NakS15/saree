import React from 'react';
import siteConfig from '../../config/siteConfig';

// Two-tone wordmark: a name like "SareeBazaar" shows its second word in the accent colour; other names show plainly
export default function BrandMark({ accentClass = 'text-gold-600' }) {
  const m = siteConfig.brand.match(/^(.+?)([A-Z][^A-Z]*)$/);
  if (!m || !m[1]) return <>{siteConfig.brand}</>;
  return <>{m[1]}<span className={accentClass}>{m[2]}</span></>;
}
