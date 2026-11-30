import React, { useEffect, useState } from 'react';

const pad = (n) => String(n).padStart(2, '0');

// Counts down to `target`. `offset` corrects for the shopper's clock being wrong (server time minus local time).
export default function Countdown({ target, offset = 0, onDone, className = '' }) {
  const end = new Date(target).getTime();
  const [left, setLeft] = useState(() => end - (Date.now() + offset));

  useEffect(() => {
    const tick = () => {
      const ms = end - (Date.now() + offset);
      setLeft(ms);
      if (ms <= 0) { clearInterval(id); onDone?.(); }
    };
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [end, offset, onDone]);

  if (left <= 0) return <span className={className}>Dropping now…</span>;
  const s = Math.floor(left / 1000);
  const parts = [[Math.floor(s / 86400), 'days'], [Math.floor((s % 86400) / 3600), 'hrs'], [Math.floor((s % 3600) / 60), 'min'], [s % 60, 'sec']];
  return (
    <div className={`flex gap-4 md:gap-6 ${className}`} role="timer" aria-label="Time until launch">
      {parts.map(([v, label]) => (
        <div key={label} className="text-center">
          <span className="block font-serif text-4xl md:text-5xl tabular-nums">{pad(v)}</span>
          <span className="block text-[10px] uppercase tracking-[0.3em] opacity-70 mt-1">{label}</span>
        </div>
      ))}
    </div>
  );
}

export const formatLaunch = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' }) + ' IST';
