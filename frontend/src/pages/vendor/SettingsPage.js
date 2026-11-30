import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { vendorService } from '../../services';

const EMPTY = {
  businessName: '', businessEmail: '', businessPhone: '', businessDescription: '',
  addressLine1: '', city: '', state: '', pincode: '', returnPolicy: '', shippingPolicy: '',
};

export default function SettingsPage() {
  const [form, setForm]       = useState(EMPTY);
  const [exists, setExists]   = useState(false);
  const [vendor, setVendor]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);

  const fill = (v) => setForm({
    businessName: v.businessName || '', businessEmail: v.businessEmail || '', businessPhone: v.businessPhone || '',
    businessDescription: v.businessDescription || '', addressLine1: v.businessAddress?.addressLine1 || '',
    city: v.businessAddress?.city || '', state: v.businessAddress?.state || '', pincode: v.businessAddress?.pincode || '',
    returnPolicy: v.returnPolicy || '', shippingPolicy: v.shippingPolicy || '',
  });

  useEffect(() => {
    vendorService.getProfile().then((r) => { setVendor(r.data.data); fill(r.data.data); setExists(true); })
      .catch(() => setExists(false)).finally(() => setLoading(false));
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const payload = {
      businessName: form.businessName.trim(),
      businessEmail: form.businessEmail.trim() || undefined,
      businessPhone: form.businessPhone.trim() || undefined,
      businessDescription: form.businessDescription.trim() || undefined,
      businessAddress: { addressLine1: form.addressLine1.trim(), city: form.city.trim(), state: form.state.trim(), pincode: form.pincode.trim() },
      returnPolicy: form.returnPolicy.trim() || undefined,
      shippingPolicy: form.shippingPolicy.trim() || undefined,
    };
    setSaving(true);
    try {
      const res = exists ? await vendorService.updateProfile(payload) : await vendorService.register(payload);
      setVendor(res.data.data); setExists(true);
      toast.success(exists ? 'Settings saved' : 'Business profile created. Next, submit your KYC documents.');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not save'); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="h-64 bg-white animate-pulse" />;

  const field = 'text-xs uppercase tracking-wider text-gray-500';

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-8">
      <div>
        <h1 className="font-serif text-3xl text-ink">{exists ? 'Business settings' : 'Create your business profile'}</h1>
        {!exists && <p className="mt-2 text-sm text-gray-600">Tell us about your business. After this, submit your KYC documents so we can approve your account.</p>}
        {vendor && <p className="mt-2 text-sm text-gray-500">Account status: <span className="capitalize">{vendor.status}</span></p>}
      </div>

      <section className="bg-white border border-gray-200 p-6 grid gap-5 md:grid-cols-2">
        <label className={`${field} md:col-span-2`}>Business name
          <input value={form.businessName} onChange={set('businessName')} className="input-field mt-1" required />
        </label>
        <label className={field}>Business email
          <input type="email" value={form.businessEmail} onChange={set('businessEmail')} className="input-field mt-1" />
        </label>
        <label className={field}>Business phone
          <input value={form.businessPhone} onChange={set('businessPhone')} className="input-field mt-1" />
        </label>
        <label className={`${field} md:col-span-2`}>About your business
          <textarea value={form.businessDescription} onChange={set('businessDescription')} rows={4} className="input-field mt-1" />
        </label>
      </section>

      <section className="bg-white border border-gray-200 p-6 grid gap-5 md:grid-cols-2">
        <h2 className="font-serif text-xl text-ink md:col-span-2">Address</h2>
        <label className={`${field} md:col-span-2`}>Address
          <input value={form.addressLine1} onChange={set('addressLine1')} className="input-field mt-1" required />
        </label>
        <label className={field}>City
          <input value={form.city} onChange={set('city')} className="input-field mt-1" required />
        </label>
        <label className={field}>State
          <input value={form.state} onChange={set('state')} className="input-field mt-1" required />
        </label>
        <label className={field}>PIN code
          <input value={form.pincode} onChange={set('pincode')} maxLength={6} inputMode="numeric" className="input-field mt-1" required />
        </label>
      </section>

      {exists && (
        <section className="bg-white border border-gray-200 p-6 grid gap-5">
          <h2 className="font-serif text-xl text-ink">Policies</h2>
          <label className={field}>Return policy
            <textarea value={form.returnPolicy} onChange={set('returnPolicy')} rows={3} className="input-field mt-1" />
          </label>
          <label className={field}>Shipping policy
            <textarea value={form.shippingPolicy} onChange={set('shippingPolicy')} rows={3} className="input-field mt-1" />
          </label>
        </section>
      )}

      <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">{saving ? 'Saving...' : exists ? 'Save settings' : 'Create profile'}</button>
    </form>
  );
}