import React from 'react';
import BrandMark from './BrandMark';
import siteConfig from '../../config/siteConfig';

// Unfilled siteConfig values look like "[support@yourdomain.com]"
const filled = (v) => v && !v.startsWith('[');

export default function MaintenancePage() {
  return (
    <main role="main" className="min-h-screen flex items-center justify-center bg-ethnic-cream px-6 text-center">
      <div className="max-w-md">
        <p className="font-serif text-2xl font-medium uppercase tracking-[0.3em] text-ink mb-10"><BrandMark /></p>
        <h1 className="font-serif text-4xl text-ink mb-4">We'll be back shortly</h1>
        <p className="text-gray-600 mb-8">
          We are making a few improvements to the shop. Your account, orders and cart are safe. Please check back in a little while.
        </p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary px-8">Try again</button>
        {(filled(siteConfig.supportEmail) || siteConfig.social?.instagram) && (
          <p className="text-sm text-gray-500 mt-8">
            {filled(siteConfig.supportEmail) && <>Need help with an order? <a href={`mailto:${siteConfig.supportEmail}`} className="underline">{siteConfig.supportEmail}</a></>}
            {siteConfig.social?.instagram && <> · <a href={siteConfig.social.instagram} target="_blank" rel="noopener noreferrer" className="underline">Instagram</a></>}
          </p>
        )}
      </div>
    </main>
  );
}
