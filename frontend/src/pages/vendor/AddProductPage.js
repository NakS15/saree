import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { categoryService, productService, uploadService } from '../../services';

const EMPTY = {
  name: '', category: '', description: '', price: '', compareAtPrice: '', stock: '',
  colors: '', fabric: '', workType: '', occasion: '', length: '5.5', origin: '', careInstructions: '',
  blousePieceIncluded: true,
};

const csv = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

export default function AddProductPage() {
  const { id }     = useParams();
  const navigate   = useNavigate();
  const [form, setForm]             = useState(EMPTY);
  const [images, setImages]         = useState([]);
  const [categories, setCategories] = useState([]);
  const [uploading, setUploading]   = useState(false);
  const [saving, setSaving]         = useState(false);
  const [loading, setLoading]       = useState(Boolean(id));

  useEffect(() => {
    categoryService.getAll().then((r) => setCategories(r.data.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    productService.getMyProducts({ limit: 100 }).then((r) => {
      const p = r.data.data.find((x) => x._id === id);
      if (!p) { toast.error('Product not found'); navigate('/vendor/products'); return; }
      setForm({
        name: p.name || '', category: p.category?._id || p.category || '', description: p.description || '',
        price: p.price ?? '', compareAtPrice: p.compareAtPrice ?? '', stock: p.stock ?? '',
        colors: (p.colors || []).join(', '),
        fabric: p.attributes?.fabric || '', workType: p.attributes?.workType || '',
        occasion: (p.attributes?.occasion || []).join(', '), length: p.attributes?.length ?? '',
        origin: p.attributes?.origin || '', careInstructions: p.attributes?.careInstructions || '',
        blousePieceIncluded: Boolean(p.attributes?.blousePieceIncluded),
      });
      setImages(p.images || []);
    }).catch(() => toast.error('Could not load the product')).finally(() => setLoading(false));
  }, [id, navigate]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const upload = async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    if (images.length + files.length > 10) { toast.error('You can add up to 10 photos'); return; }
    const data = new FormData();
    files.forEach((f) => data.append('images', f));
    setUploading(true);
    try {
      const res = await uploadService.uploadImages(data);
      setImages((prev) => [...prev, ...res.data.data]);
    } catch (err) { toast.error(err.response?.data?.message || 'Upload failed'); }
    finally { setUploading(false); e.target.value = ''; }
  };

  const move = (i, dir) => setImages((prev) => {
    const next = [...prev]; const j = i + dir;
    if (j < 0 || j >= next.length) return prev;
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!images.length) { toast.error('Add at least one photo'); return; }
    if (Number(form.compareAtPrice) && Number(form.compareAtPrice) < Number(form.price)) { toast.error('The original price must be higher than the selling price'); return; }

    const payload = {
      name: form.name.trim(),
      category: form.category || undefined,
      description: form.description.trim(),
      price: Number(form.price),
      compareAtPrice: form.compareAtPrice === '' ? undefined : Number(form.compareAtPrice),
      stock: Number(form.stock),
      colors: csv(form.colors),
      images: images.map((im, i) => ({ url: im.url, publicId: im.publicId, alt: im.alt || form.name, isPrimary: i === 0 })),
      attributes: {
        fabric: form.fabric.trim() || undefined,
        workType: form.workType.trim() || undefined,
        occasion: csv(form.occasion),
        length: form.length === '' ? undefined : Number(form.length),
        origin: form.origin.trim() || undefined,
        careInstructions: form.careInstructions.trim() || undefined,
        blousePieceIncluded: form.blousePieceIncluded,
      },
    };

    setSaving(true);
    try {
      if (id) await productService.update(id, payload); else await productService.create(payload);
      toast.success('Saved. Your product will go live once our team approves it.');
      navigate('/vendor/products');
    } catch (err) { toast.error(err.response?.data?.message || 'Could not save the product'); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="h-64 bg-white animate-pulse" />;

  const field = 'text-xs uppercase tracking-wider text-gray-500';

  return (
    <form onSubmit={submit} className="max-w-4xl space-y-8">
      <div>
        <Link to="/vendor/products" className="link-underline">Back to products</Link>
        <h1 className="font-serif text-3xl text-ink mt-4">{id ? 'Edit product' : 'Add a new product'}</h1>
        <p className="text-sm text-gray-500 mt-1">Changes to the name, description, price or photos are reviewed again before going live.</p>
      </div>

      <section className="bg-white border border-gray-200 p-6 grid gap-5 md:grid-cols-2">
        <label className={`${field} md:col-span-2`}>Product name
          <input value={form.name} onChange={set('name')} className="input-field mt-1" required maxLength={200} />
        </label>
        <label className={field}>Category
          <select value={form.category} onChange={set('category')} className="input-field mt-1" required>
            <option value="">Select a category</option>
            {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </label>
        <label className={field}>Stock
          <input type="number" min="0" step="1" value={form.stock} onChange={set('stock')} className="input-field mt-1" required />
        </label>
        <label className={field}>Selling price (INR)
          <input type="number" min="1" step="1" value={form.price} onChange={set('price')} className="input-field mt-1" required />
        </label>
        <label className={field}>Original price (optional)
          <input type="number" min="0" step="1" value={form.compareAtPrice} onChange={set('compareAtPrice')} className="input-field mt-1" />
        </label>
        <label className={`${field} md:col-span-2`}>Description
          <textarea value={form.description} onChange={set('description')} rows={5} maxLength={5000} className="input-field mt-1" required />
        </label>
      </section>

      <section className="bg-white border border-gray-200 p-6 space-y-4">
        <h2 className="font-serif text-xl text-ink">Photos</h2>
        <p className="text-sm text-gray-500">Up to 10 photos, 5 MB each. The first photo is the main image.</p>
        <div className="flex flex-wrap gap-4">
          {images.map((im, i) => (
            <div key={im.url} className="w-28">
              <div className="relative aspect-[3/4] bg-ethnic-silk overflow-hidden">
                <img src={im.url} alt="" className="w-full h-full object-cover" />
                {i === 0 && <span className="absolute top-0 left-0 badge bg-ink text-ivory">Main</span>}
              </div>
              <div className="flex justify-between text-xs mt-1">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="disabled:opacity-30">Left</button>
                <button type="button" onClick={() => setImages(images.filter((_, k) => k !== i))} className="text-red-600">Remove</button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === images.length - 1} className="disabled:opacity-30">Right</button>
              </div>
            </div>
          ))}
          {images.length < 10 && (
            <label className="w-28 aspect-[3/4] border border-dashed border-gray-300 flex items-center justify-center text-center text-xs text-gray-500 cursor-pointer hover:border-ink">
              {uploading ? 'Uploading...' : 'Add photos'}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={upload} className="hidden" disabled={uploading} />
            </label>
          )}
        </div>
      </section>

      <section className="bg-white border border-gray-200 p-6 grid gap-5 md:grid-cols-2">
        <h2 className="font-serif text-xl text-ink md:col-span-2">Details</h2>
        <label className={field}>Fabric
          <input value={form.fabric} onChange={set('fabric')} placeholder="Silk, Cotton, Georgette" className="input-field mt-1" />
        </label>
        <label className={field}>Work or weave
          <input value={form.workType} onChange={set('workType')} placeholder="Zari, Handloom, Embroidery" className="input-field mt-1" />
        </label>
        <label className={field}>Colours (comma separated)
          <input value={form.colors} onChange={set('colors')} placeholder="Red, Maroon" className="input-field mt-1" />
        </label>
        <label className={field}>Occasions (comma separated)
          <input value={form.occasion} onChange={set('occasion')} placeholder="Wedding, Festival" className="input-field mt-1" />
        </label>
        <label className={field}>Length (metres)
          <input type="number" step="0.1" min="0" value={form.length} onChange={set('length')} className="input-field mt-1" />
        </label>
        <label className={field}>Origin
          <input value={form.origin} onChange={set('origin')} placeholder="Varanasi" className="input-field mt-1" />
        </label>
        <label className={`${field} md:col-span-2`}>Care instructions
          <input value={form.careInstructions} onChange={set('careInstructions')} placeholder="Dry clean only" className="input-field mt-1" />
        </label>
        <label className="flex items-center gap-3 text-sm md:col-span-2">
          <input type="checkbox" checked={form.blousePieceIncluded} onChange={set('blousePieceIncluded')} />
          Blouse piece included
        </label>
      </section>

      <div className="flex gap-4">
        <button type="submit" disabled={saving || uploading} className="btn-primary disabled:opacity-50">{saving ? 'Saving...' : id ? 'Save changes' : 'Submit for review'}</button>
        <Link to="/vendor/products" className="btn-secondary">Cancel</Link>
      </div>
    </form>
  );
}