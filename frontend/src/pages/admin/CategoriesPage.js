import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import { adminService } from '../../services';

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [form, setForm]             = useState({ name: '', description: '', parent: '', order: 0 });
  const [saving, setSaving]         = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    adminService.getCategories()
      .then((r) => setCategories(r.data.data))
      .catch(() => toast.error('Could not load categories'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const nameOf = (id) => categories.find((c) => c._id === id)?.name || '';

  const create = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      await adminService.createCategory({
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        parent: form.parent || undefined,
        order: Number(form.order) || 0,
      });
      toast.success('Category created');
      setForm({ name: '', description: '', parent: '', order: 0 });
      load();
    } catch (err) { toast.error(err.response?.data?.message || 'Could not create the category'); }
    finally { setSaving(false); }
  };

  const toggleActive = async (c) => {
    try { await adminService.updateCategory(c._id, { isActive: !c.isActive }); load(); }
    catch { toast.error('Could not update the category'); }
  };

  const remove = async (c) => {
    if (!window.confirm(`Delete "${c.name}"? Products in it will lose their category.`)) return;
    try { await adminService.deleteCategory(c._id); load(); }
    catch { toast.error('Could not delete the category'); }
  };

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl text-ink">Categories</h1>

      <form onSubmit={create} className="bg-white border border-gray-200 p-5 grid gap-4 md:grid-cols-5 items-end">
        <label className="md:col-span-2 text-xs uppercase tracking-wider text-gray-500">Name
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field mt-1" required />
        </label>
        <label className="text-xs uppercase tracking-wider text-gray-500">Parent
          <select value={form.parent} onChange={(e) => setForm({ ...form, parent: e.target.value })} className="input-field mt-1">
            <option value="">None (top level)</option>
            {categories.filter((c) => !c.parent).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
        </label>
        <label className="text-xs uppercase tracking-wider text-gray-500">Order
          <input type="number" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} className="input-field mt-1" />
        </label>
        <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">{saving ? 'Saving...' : 'Add category'}</button>
      </form>

      <div className="bg-white border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>{['Name', 'Slug', 'Parent', 'Order', 'Status', ''].map((h) => (
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
            ))}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-gray-400">Loading...</td></tr>
            ) : categories.map((c) => (
              <tr key={c._id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{c.name}</td>
                <td className="px-4 py-3 text-gray-500">{c.slug}</td>
                <td className="px-4 py-3 text-gray-500">{nameOf(c.parent) || '-'}</td>
                <td className="px-4 py-3">{c.order}</td>
                <td className="px-4 py-3"><span className={`badge ${c.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{c.isActive ? 'Visible' : 'Hidden'}</span></td>
                <td className="px-4 py-3 text-right space-x-4">
                  <button onClick={() => toggleActive(c)} className="link-underline">{c.isActive ? 'Hide' : 'Show'}</button>
                  <button onClick={() => remove(c)} className="link-underline !text-red-600">Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}