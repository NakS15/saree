import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { dropService, productService, uploadService } from '../../services';
import { formatLaunch } from '../../components/drops/Countdown';
import { formatPrice, imgUrl } from '../../utils/helpers';

// <input type="datetime-local"> works in the browser's local time; the server stores UTC
const toInput = (d) => (d ? new Date(new Date(d).getTime() - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
const fromInput = (v) => (v ? new Date(v).toISOString() : '');
const EMPTY = { name: '', description: '', heroImage: '', launchAt: '', earlyAccessAt: '' };

const stateLabel = (d) => (d.launchedAt || new Date(d.launchAt) <= new Date() ? 'Launched' : d.earlyAccessAt && new Date(d.earlyAccessAt) <= new Date() ? 'Early access' : 'Upcoming');

export default function VendorDropsPage() {
  const [drops, setDrops] = useState(null);
  const [products, setProducts] = useState([]);
  const [editing, setEditing] = useState(null); // null = list, {} = new, drop = edit
  const [form, setForm] = useState(EMPTY);
  const [picked, setPicked] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = () => dropService.mine().then((r) => setDrops(r.data.data)).catch(() => setDrops([]));
  useEffect(() => {
    load();
    productService.getMyProducts({ limit: 100 }).then((r) => setProducts(r.data.data.filter((p) => p.status !== 'archived'))).catch(() => {});
  }, []);

  const open = (d) => {
    setEditing(d || {});
    setForm(d ? { name: d.name, description: d.description || '', heroImage: d.heroImage || '', launchAt: toInput(d.launchAt), earlyAccessAt: toInput(d.earlyAccessAt) } : EMPTY);
    setPicked((d?.productIds || []).map(String));
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('images', file);
    try { const r = await uploadService.uploadImages(fd); setForm((f) => ({ ...f, heroImage: r.data.data[0].url })); }
    catch (err) { toast.error(err.response?.data?.message || 'Upload failed'); }
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { name: form.name, description: form.description, heroImage: form.heroImage, launchAt: fromInput(form.launchAt), earlyAccessAt: fromInput(form.earlyAccessAt) || null };
      const res = editing._id ? await dropService.update(editing._id, body) : await dropService.create(body);
      const id = res.data.data._id;
      const set = await dropService.setProducts(id, picked);
      if (set.data.data.skipped) toast.info(`${set.data.data.skipped} piece(s) could not be added (already in another drop).`);
      toast.success('Drop saved');
      setEditing(null);
      load();
      productService.getMyProducts({ limit: 100 }).then((r) => setProducts(r.data.data.filter((p) => p.status !== 'archived')));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the drop');
    } finally { setSaving(false); }
  };

  const remove = async (d) => {
    if (!window.confirm(`Cancel "${d.name}"? Its pieces will be published straight away.`)) return;
    try { await dropService.remove(d._id); toast.success('Drop cancelled'); load(); }
    catch (err) { toast.error(err.response?.data?.message || 'Could not cancel'); }
  };

  if (editing) {
    const launched = Boolean(editing.launchedAt);
    const available = products.filter((p) => !p.drop || String(p.drop) === String(editing._id));
    return (
      <form onSubmit={save} className="space-y-6 max-w-3xl">
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-3xl text-ink">{editing._id ? 'Edit drop' : 'New drop'}</h1>
          <button type="button" onClick={() => setEditing(null)} className="text-sm underline">Back</button>
        </div>
        <div className="bg-white border border-gray-200 p-6 space-y-4">
          <label className="block text-sm">Name<input required maxLength={120} className="input-field mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Monsoon Indigo" /></label>
          <label className="block text-sm">Story<textarea rows={4} maxLength={2000} className="input-field mt-1" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What inspired this collection, how it was made" /></label>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block text-sm">Launch date and time
              <input type="datetime-local" required disabled={launched} className="input-field mt-1" value={form.launchAt} onChange={(e) => setForm({ ...form, launchAt: e.target.value })} />
            </label>
            <label className="block text-sm">Early access from (optional)
              <input type="datetime-local" disabled={launched} className="input-field mt-1" value={form.earlyAccessAt} onChange={(e) => setForm({ ...form, earlyAccessAt: e.target.value })} />
              <span className="block text-xs text-gray-500 mt-1">People on the waitlist can shop from this time.</span>
            </label>
          </div>
          <div className="text-sm">
            Cover image
            <div className="flex items-center gap-4 mt-1">
              {form.heroImage && <img src={imgUrl(form.heroImage, 160)} alt="" className="w-20 h-24 object-cover bg-ethnic-silk" />}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 p-6">
          <h2 className="font-medium text-ink">Pieces in this drop</h2>
          <p className="text-xs text-gray-500 mt-1 mb-4">{launched ? 'This drop has launched; changes only affect the archive.' : 'Ticked pieces stay hidden until the launch, then go live automatically. Add the pieces first under Products.'}</p>
          {!available.length ? <p className="text-sm text-gray-500">No pieces yet. <Link to="/vendor/products/add" className="underline">Add a piece</Link>.</p> : (
            <ul className="divide-y divide-gray-100">
              {available.map((p) => (
                <li key={p._id}>
                  <label className="flex items-center gap-3 py-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={picked.includes(String(p._id))}
                      onChange={(e) => setPicked((s) => (e.target.checked ? [...s, String(p._id)] : s.filter((x) => x !== String(p._id))))} />
                    {p.images?.[0]?.url && <img src={imgUrl(p.images[0].url, 80)} alt="" className="w-10 h-12 object-cover" />}
                    <span className="flex-1">{p.name}</span>
                    <span className="text-gray-500">{formatPrice(p.price)} · {p.stock} in stock</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="submit" disabled={saving} className="btn-primary px-8 disabled:opacity-50">{saving ? 'Saving…' : 'Save drop'}</button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-ink">Drops</h1>
          <p className="text-sm text-gray-500 mt-1">Release a collection at a set time, with a countdown and a waitlist.</p>
        </div>
        <button onClick={() => open(null)} className="btn-primary">+ New drop</button>
      </div>
      {!drops ? <div className="h-32 bg-white border border-gray-200 animate-pulse" /> : !drops.length ? (
        <p className="text-sm text-gray-500">No drops yet.</p>
      ) : (
        <div className="space-y-3">
          {drops.map((d) => (
            <div key={d._id} className="bg-white border border-gray-200 p-5 flex flex-wrap items-center gap-4">
              <div className="flex-1 min-w-[200px]">
                <p className="font-medium text-ink">{d.name} <span className="ml-2 badge bg-gray-100 text-gray-700 text-xs">{stateLabel(d)}</span></p>
                <p className="text-xs text-gray-500 mt-1">{formatLaunch(d.launchAt)} · {d.productIds.length} piece{d.productIds.length === 1 ? '' : 's'} · {d.waitlist} on the waitlist</p>
              </div>
              <Link to={`/drops/${d.slug}`} className="text-sm underline">View</Link>
              <button onClick={() => open(d)} className="text-sm underline">Edit</button>
              {!d.launchedAt && <button onClick={() => remove(d)} className="text-sm text-red-600 underline">Cancel</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
