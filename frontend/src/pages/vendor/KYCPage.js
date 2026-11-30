import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { vendorService, uploadService } from '../../services';

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GST = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const STATUS = {
  not_submitted: ['Not submitted', 'bg-gray-100 text-gray-700'],
  submitted:     ['Under review', 'bg-yellow-100 text-yellow-700'],
  approved:      ['Approved', 'bg-green-100 text-green-700'],
  rejected:      ['Rejected', 'bg-red-100 text-red-700'],
};

export default function KYCPage() {
  const [vendor, setVendor]   = useState(null);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [uploading, setUploading] = useState('');
  const [form, setForm] = useState({ panNumber: '', gstNumber: '', panDocument: '', gstDocument: '', accountHolderName: '', accountNumber: '', ifscCode: '', bankName: '', upiId: '' });

  useEffect(() => {
    vendorService.getProfile().then((r) => {
      const v = r.data.data;
      setVendor(v);
      setForm((f) => ({
        ...f,
        panNumber: v.kyc?.panNumber || '', gstNumber: v.kyc?.gstNumber || '',
        panDocument: v.kyc?.panDocument || '', gstDocument: v.kyc?.gstDocument || '',
        accountHolderName: v.bankDetails?.accountHolderName || '', ifscCode: v.bankDetails?.ifscCode || '',
        bankName: v.bankDetails?.bankName || '', upiId: v.bankDetails?.upiId || '',
      }));
    }).catch(() => setMissing(true)).finally(() => setLoading(false));
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const uploadDoc = (key) => async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const data = new FormData();
    data.append('document', file);
    setUploading(key);
    try {
      const res = await uploadService.uploadKYCDoc(data);
      setForm((f) => ({ ...f, [key]: res.data.data.url }));
    } catch (err) { toast.error(err.response?.data?.message || 'Upload failed'); }
    finally { setUploading(''); e.target.value = ''; }
  };

  const submit = async (e) => {
    e.preventDefault();
    const pan = form.panNumber.trim().toUpperCase();
    const gst = form.gstNumber.trim().toUpperCase();
    const ifsc = form.ifscCode.trim().toUpperCase();
    if (!PAN.test(pan)) { toast.error('Enter a valid PAN, for example ABCDE1234F'); return; }
    if (gst && !GST.test(gst)) { toast.error('Enter a valid GSTIN or leave it blank'); return; }
    if (!form.panDocument) { toast.error('Upload a copy of your PAN card'); return; }
    if (!form.accountHolderName.trim() || !form.accountNumber.trim() || !IFSC.test(ifsc)) { toast.error('Enter your bank account holder name, account number and a valid IFSC'); return; }

    setSaving(true);
    try {
      await vendorService.updateProfile({
        bankDetails: {
          accountHolderName: form.accountHolderName.trim(), accountNumber: form.accountNumber.trim(),
          ifscCode: ifsc, bankName: form.bankName.trim() || undefined, upiId: form.upiId.trim() || undefined,
        },
      });
      const res = await vendorService.submitKYC({ panNumber: pan, gstNumber: gst || undefined, panDocument: form.panDocument, gstDocument: form.gstDocument || undefined });
      setVendor(res.data.data);
      setForm((f) => ({ ...f, accountNumber: '' }));
      toast.success('Submitted. We will review your details shortly.');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not submit'); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="h-64 bg-white animate-pulse" />;

  if (missing) return (
    <div className="max-w-xl">
      <h1 className="font-serif text-3xl text-ink mb-3">KYC verification</h1>
      <p className="text-gray-600 mb-6">Create your business profile first, then come back to submit your documents.</p>
      <Link to="/vendor/settings" className="btn-primary">Create business profile</Link>
    </div>
  );

  const [label, color] = STATUS[vendor.kyc?.status || 'not_submitted'];
  const field = 'text-xs uppercase tracking-wider text-gray-500';
  const locked = vendor.kyc?.status === 'submitted' || vendor.kyc?.status === 'approved';

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-8">
      <div>
        <h1 className="font-serif text-3xl text-ink">KYC verification</h1>
        <p className="mt-2 text-sm text-gray-600">We verify every seller before they can list products. Your documents are used only for verification and payouts.</p>
        <p className="mt-4 flex items-center gap-3 text-sm">Status <span className={`badge ${color}`}>{label}</span></p>
        {vendor.kyc?.status === 'rejected' && vendor.rejectionReason && <p className="mt-2 text-sm text-red-600">Reason: {vendor.rejectionReason}</p>}
        <p className="mt-2 text-sm text-gray-500">Account status: <span className="capitalize">{vendor.status}</span>. You can add products once your account is active.</p>
      </div>

      <fieldset disabled={locked} className="space-y-8 disabled:opacity-60">
        <section className="bg-white border border-gray-200 p-6 grid gap-5 md:grid-cols-2">
          <h2 className="font-serif text-xl text-ink md:col-span-2">Identity and tax</h2>
          <label className={field}>PAN number
            <input value={form.panNumber} onChange={set('panNumber')} maxLength={10} placeholder="ABCDE1234F" className="input-field mt-1 uppercase" />
          </label>
          <label className={field}>GSTIN (optional)
            <input value={form.gstNumber} onChange={set('gstNumber')} maxLength={15} className="input-field mt-1 uppercase" />
          </label>
          <label className={field}>PAN card copy
            <input type="file" accept="image/jpeg,image/png,application/pdf" onChange={uploadDoc('panDocument')} className="mt-1 block text-sm" />
            <span className="block mt-1 normal-case tracking-normal text-gray-500">{uploading === 'panDocument' ? 'Uploading...' : form.panDocument ? 'Uploaded' : 'JPG, PNG or PDF, up to 5 MB'}</span>
          </label>
          <label className={field}>GST certificate (optional)
            <input type="file" accept="image/jpeg,image/png,application/pdf" onChange={uploadDoc('gstDocument')} className="mt-1 block text-sm" />
            <span className="block mt-1 normal-case tracking-normal text-gray-500">{uploading === 'gstDocument' ? 'Uploading...' : form.gstDocument ? 'Uploaded' : ''}</span>
          </label>
        </section>

        <section className="bg-white border border-gray-200 p-6 grid gap-5 md:grid-cols-2">
          <h2 className="font-serif text-xl text-ink md:col-span-2">Bank account for payouts</h2>
          <label className={field}>Account holder name
            <input value={form.accountHolderName} onChange={set('accountHolderName')} className="input-field mt-1" />
          </label>
          <label className={field}>Account number
            <input value={form.accountNumber} onChange={set('accountNumber')} inputMode="numeric" autoComplete="off" placeholder={vendor.bankDetails?.ifscCode ? 'Re-enter to update' : ''} className="input-field mt-1" />
          </label>
          <label className={field}>IFSC code
            <input value={form.ifscCode} onChange={set('ifscCode')} maxLength={11} className="input-field mt-1 uppercase" />
          </label>
          <label className={field}>Bank name
            <input value={form.bankName} onChange={set('bankName')} className="input-field mt-1" />
          </label>
          <label className={`${field} md:col-span-2`}>UPI ID (optional)
            <input value={form.upiId} onChange={set('upiId')} className="input-field mt-1" />
          </label>
        </section>
      </fieldset>

      {!locked && <button type="submit" disabled={saving || Boolean(uploading)} className="btn-primary disabled:opacity-50">{saving ? 'Submitting...' : 'Submit for verification'}</button>}
    </form>
  );
}