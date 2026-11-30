import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { analyticsConfigured, getConsent, setConsent, CONSENT_EVENT } from '../../utils/analytics';

export default function CookieConsent() {
  const [open, setOpen] = useState(() => analyticsConfigured && !getConsent());

  useEffect(() => {
    const onChange = () => setOpen(analyticsConfigured && !getConsent());
    window.addEventListener(CONSENT_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_EVENT, onChange);
  }, []);

  if (!open) return null;
  return (
    <div role="dialog" aria-label="Cookie preferences" className="fixed inset-x-0 bottom-0 z-[60] bg-ink text-ivory/90 border-t border-gold-500/30">
      <div className="page-container py-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-6">
        <p className="text-sm flex-1">
          We use essential cookies to run the store. With your permission we also use analytics and advertising cookies to understand
          what shoppers like and improve the site. <Link to="/privacy" className="underline">Privacy policy</Link>.
        </p>
        <div className="flex gap-3 shrink-0">
          <button onClick={() => setConsent('denied')} className="border border-ivory/40 px-5 py-2.5 text-xs uppercase tracking-[0.2em] hover:border-ivory">Essential only</button>
          <button onClick={() => setConsent('granted')} className="bg-ivory text-ink px-5 py-2.5 text-xs uppercase tracking-[0.2em] hover:bg-gold-300">Accept all</button>
        </div>
      </div>
    </div>
  );
}
