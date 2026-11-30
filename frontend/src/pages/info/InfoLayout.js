import React, { useEffect } from 'react';
import siteConfig from '../../config/siteConfig';

export function Section({ title, children }) {
  return (
    <section className="mb-10">
      {title && <h2 className="font-serif text-2xl md:text-3xl text-ink mb-4">{title}</h2>}
      <div className="space-y-4 text-gray-700 font-light leading-relaxed">{children}</div>
    </section>
  );
}

export function List({ items }) {
  return (
    <ul className="space-y-2">
      {items.map((t, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-2.5 h-px w-4 bg-gold-500 shrink-0" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export default function InfoLayout({ eyebrow, title, intro, updated = true, children }) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} | ${siteConfig.brand}`;
    window.scrollTo(0, 0);
    return () => { document.title = previous; };
  }, [title]);

  return (
    <div className="page-container py-14 md:py-20">
      <div className="max-w-3xl mx-auto">
        <p className="eyebrow mb-4">{eyebrow}</p>
        <h1 className="font-serif font-light text-4xl md:text-6xl text-ink leading-tight">{title}</h1>
        {intro && <p className="mt-6 text-lg text-gray-600 font-light leading-relaxed">{intro}</p>}
        {updated && <p className="mt-4 text-xs uppercase tracking-[0.2em] text-gray-400">Last updated {siteConfig.lastUpdated}</p>}
        <span className="block h-px w-12 bg-gold-500 my-10" />
        {children}
      </div>
    </div>
  );
}
