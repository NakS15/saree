import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { userService } from '../services';
import { formatDate } from '../utils/helpers';
import useSEO from '../utils/useSEO';

const LABELS = {
  earn: 'Earned on an order', redeem: 'Used at checkout', refund: 'Returned to you', reversal: 'Taken back (return)',
  welcome: 'Welcome gift', referral_bonus: 'Friend reward', adjustment: 'Adjustment',
};

export default function RewardsPage() {
  useSEO({ title: 'My Rewards', noindex: true });
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    userService.getRewards().then((r) => setData(r.data.data)).catch(() => setError(true));
  }, []);

  if (error) return <div className="page-container py-20 text-center text-gray-500">Could not load your rewards. Please refresh.</div>;
  if (!data) return <div className="page-container py-20"><div className="h-40 bg-ethnic-silk animate-pulse max-w-3xl mx-auto" /></div>;

  const { points, referralLink, invited, rewarded, history, rules } = data;
  const shareText = `I shop my sarees here. Join with my link and get \u20b9${rules.friendPoints} off your first order: ${referralLink}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(referralLink); toast.success('Invite link copied'); }
    catch { toast.info(referralLink); }
  };

  return (
    <div className="page-container py-10 max-w-3xl">
      <p className="eyebrow mb-3">My Rewards</p>
      <h1 className="font-serif font-light text-4xl md:text-5xl text-ink">{points} points</h1>
      <p className="text-gray-600 mt-2">Worth ₹{points} off your next order. 1 point = ₹1.</p>

      <div className="grid md:grid-cols-2 gap-6 mt-10">
        <section className="border border-gray-200 bg-white p-6">
          <h2 className="font-medium text-ink mb-3">How points work</h2>
          <ul className="text-sm text-gray-600 space-y-2 list-disc pl-5">
            <li>Earn {rules.earnPercent}% back on every order once it is delivered.</li>
            <li>Use them at checkout for up to {rules.maxRedeemPercent}% off the sarees in your order.</li>
            <li>Points from an order are taken back if it is returned.</li>
          </ul>
        </section>

        <section className="border border-gray-200 bg-white p-6">
          <h2 className="font-medium text-ink mb-3">Invite a friend</h2>
          <p className="text-sm text-gray-600">
            They get {rules.friendPoints} points when they join with your link. You get {rules.referrerPoints} points when their first order is delivered.
          </p>
          <div className="flex mt-4">
            <input readOnly value={referralLink} className="input-field !rounded-none flex-1 text-xs" aria-label="Your invite link" onFocus={(e) => e.target.select()} />
            <button onClick={copy} className="btn-primary !rounded-none !px-4 text-xs">Copy</button>
          </div>
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 text-sm underline">Share on WhatsApp</a>
          <p className="text-xs text-gray-500 mt-3">{invited} friend{invited === 1 ? '' : 's'} joined, {rewarded} rewarded.</p>
        </section>
      </div>

      <section className="mt-10">
        <h2 className="font-medium text-ink mb-4">History</h2>
        {!history.length ? (
          <p className="text-sm text-gray-500">No points yet. <Link to="/products" className="underline">Start shopping</Link> to earn your first.</p>
        ) : (
          <ul className="divide-y divide-gray-200 border-y border-gray-200 bg-white">
            {history.map((h) => (
              <li key={h._id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <div>
                  <p className="text-ink">{LABELS[h.type] || h.type}</p>
                  <p className="text-xs text-gray-500">{h.note ? `${h.note} \u00b7 ` : ''}{formatDate(h.createdAt)}</p>
                </div>
                <span className={`font-medium ${h.points >= 0 ? 'text-green-700' : 'text-gray-700'}`}>{h.points >= 0 ? '+' : ''}{h.points}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
