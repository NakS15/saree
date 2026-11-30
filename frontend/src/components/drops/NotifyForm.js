import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { dropService } from '../../services';

// "Notify me when it drops"; signed-in shoppers join with one click
export default function NotifyForm({ slug, joined = false, dark = false, onJoined }) {
  const user = useSelector((s) => s.auth.user);
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState(''); // bot trap, hidden from people
  const [done, setDone] = useState(joined);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await dropService.notify(slug, user ? {} : { email, website });
      setDone(true);
      onJoined?.();
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not sign you up. Please try again.');
    } finally { setBusy(false); }
  };

  if (done) return <p className={`text-sm ${dark ? 'text-gold-300' : 'text-green-700'}`}>{'You\u2019re on the list. We\u2019ll email you the moment it drops.'}</p>;

  return (
    <form onSubmit={submit} className="flex flex-col sm:flex-row gap-2 max-w-md">
      {!user && (
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email"
          aria-label="Email for drop alerts" className={`input-field flex-1 !rounded-none ${dark ? '!bg-transparent !text-ivory !border-ivory/40 placeholder:text-ivory/50' : ''}`} />
      )}
      <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden="true" />
      <button type="submit" disabled={busy}
        className={`${dark ? 'bg-ivory text-ink hover:bg-gold-300' : 'btn-primary'} !rounded-none px-6 py-3 text-xs uppercase tracking-[0.2em] disabled:opacity-50`}>
        {busy ? 'Adding\u2026' : 'Notify me'}
      </button>
    </form>
  );
}
