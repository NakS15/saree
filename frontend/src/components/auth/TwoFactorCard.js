import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import api from '../../services/api';
import { updateUser } from '../../features/auth/authSlice';

// Two-factor sign-in with an authenticator app: set up (scan, confirm a code, save recovery codes) or turn off.
export default function TwoFactorCard() {
  const dispatch = useDispatch();
  const enabled = useSelector((s) => s.auth.user?.twoFactorEnabled);
  const [setup, setSetup] = useState(null);           // { secret, qr }
  const [recovery, setRecovery] = useState(null);     // shown once after enabling
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const call = async (fn) => {
    setBusy(true);
    try { await fn(); } catch (err) { toast.error(err.response?.data?.message || 'Something went wrong'); } finally { setBusy(false); }
  };

  const start = () => call(async () => { setSetup((await api.post('/auth/2fa/setup')).data.data); setCode(''); });
  const confirm = (e) => { e.preventDefault(); call(async () => {
    const res = await api.post('/auth/2fa/enable', { code: code.trim() });
    setRecovery(res.data.data.recoveryCodes); setSetup(null); setCode('');
    dispatch(updateUser({ twoFactorEnabled: true }));
  }); };
  const turnOff = (e) => { e.preventDefault(); call(async () => {
    await api.post('/auth/2fa/disable', { password, code: code.trim() });
    setPassword(''); setCode(''); dispatch(updateUser({ twoFactorEnabled: false }));
    toast.success('Two-factor sign-in turned off');
  }); };

  return (
    <div className="card p-6 mt-6">
      <h2 className="font-semibold text-gray-800 mb-1">Two-factor sign-in</h2>
      <p className="text-sm text-gray-500 mb-5">
        {enabled ? 'On. After your password, we ask for a code from your authenticator app.'
          : 'Ask for a code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…) after your password. Strongly recommended for shop and admin accounts.'}
      </p>

      {recovery && (
        <div className="border border-amber-300 bg-amber-50 rounded-lg p-4 mb-5">
          <p className="text-sm font-semibold text-gray-800 mb-2">Save these recovery codes now</p>
          <p className="text-xs text-gray-600 mb-3">Each one signs you in once if you lose your phone. They will not be shown again.</p>
          <pre className="font-mono text-sm mb-3">{recovery.join('\n')}</pre>
          <div className="flex gap-3">
            <button type="button" className="btn-outline text-sm px-4 py-2" onClick={() => navigator.clipboard?.writeText(recovery.join('\n')).then(() => toast.success('Copied'))}>Copy</button>
            <button type="button" className="btn-primary text-sm px-4 py-2" onClick={() => setRecovery(null)}>I have saved them</button>
          </div>
        </div>
      )}

      {!enabled && !setup && <button type="button" onClick={start} disabled={busy} className="btn-primary px-6">Set up</button>}

      {!enabled && setup && (
        <form onSubmit={confirm} className="space-y-4">
          <p className="text-sm text-gray-700">1. In your authenticator app, add an account and scan this code:</p>
          {setup.qr && <img src={setup.qr} alt="QR code for your authenticator app" width={180} height={180} className="border border-gray-200 rounded" />}
          <p className="text-xs text-gray-500">Can't scan? Enter this key instead: <span className="font-mono break-all select-all">{setup.secret}</span></p>
          <label className="block text-sm text-gray-700">2. Type the 6-digit code the app shows:
            <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code"
              className="input-field mt-1.5 tracking-widest text-center text-lg max-w-[12rem]" placeholder="123456" />
          </label>
          <div className="flex gap-3">
            <button type="submit" disabled={busy || code.length !== 6} className="btn-primary px-6">Turn on</button>
            <button type="button" onClick={() => setSetup(null)} className="text-sm text-gray-500">Cancel</button>
          </div>
        </form>
      )}

      {enabled && !recovery && (
        <form onSubmit={turnOff} className="space-y-3 max-w-sm">
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" aria-label="Password" className="input-field" required />
          <input value={code} onChange={(e) => setCode(e.target.value.slice(0, 11))} placeholder="Authenticator or recovery code" aria-label="Authenticator or recovery code" className="input-field" required />
          <button type="submit" disabled={busy} className="btn-outline px-6">Turn off</button>
        </form>
      )}
    </div>
  );
}
