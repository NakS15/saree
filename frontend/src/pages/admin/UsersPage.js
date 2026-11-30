import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import { adminService } from '../../services';
import { formatDate } from '../../utils/helpers';

export default function UsersPage() {
  const [users, setUsers]     = useState([]);
  const [total, setTotal]     = useState(0);
  const [page, setPage]       = useState(1);
  const [role, setRole]       = useState('');
  const [search, setSearch]   = useState('');
  const [query, setQuery]     = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    adminService.getUsers({ page, limit: 20, role: role || undefined, search: query || undefined })
      .then((r) => { setUsers(r.data.data); setTotal(r.data.total); })
      .catch(() => toast.error('Could not load users'))
      .finally(() => setLoading(false));
  }, [page, role, query]);

  useEffect(() => { load(); }, [load]);

  const toggle = async (u) => {
    if (!window.confirm(`${u.isActive ? 'Suspend' : 'Reactivate'} ${u.email}?`)) return;
    try { await adminService.toggleUserStatus(u._id); load(); }
    catch { toast.error('Could not update the user'); }
  };

  return (
    <div className="space-y-5">
      <h1 className="font-serif text-3xl text-ink">Users <span className="text-gray-400 text-lg">({total})</span></h1>

      <form onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }} className="flex flex-wrap gap-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="input-field sm:w-72" />
        <select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className="input-field sm:w-44">
          <option value="">All roles</option>
          <option value="customer">Customers</option>
          <option value="vendor">Vendors</option>
          <option value="admin">Admins</option>
        </select>
        <button type="submit" className="btn-primary">Search</button>
      </form>

      <div className="bg-white border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>{['Name', 'Email', 'Role', 'Verified', 'Joined', 'Status', ''].map((h) => (
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
            ))}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">Loading...</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">No users found</td></tr>
            ) : users.map((u) => (
              <tr key={u._id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{u.name}</td>
                <td className="px-4 py-3 text-gray-600">{u.email}</td>
                <td className="px-4 py-3 capitalize">{u.role}</td>
                <td className="px-4 py-3">{u.isEmailVerified || u.isPhoneVerified ? 'Yes' : 'No'}</td>
                <td className="px-4 py-3 text-gray-500">{formatDate(u.createdAt)}</td>
                <td className="px-4 py-3"><span className={`badge ${u.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{u.isActive ? 'Active' : 'Suspended'}</span></td>
                <td className="px-4 py-3 text-right">
                  {u.role !== 'admin' && (
                    <button onClick={() => toggle(u)} className="link-underline">{u.isActive ? 'Suspend' : 'Reactivate'}</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {total > 20 && (
        <div className="flex items-center justify-center gap-4">
          <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="link-underline disabled:opacity-30">Previous</button>
          <span className="text-sm text-gray-500">Page {page} of {Math.ceil(total / 20)}</span>
          <button disabled={page >= Math.ceil(total / 20)} onClick={() => setPage((p) => p + 1)} className="link-underline disabled:opacity-30">Next</button>
        </div>
      )}
    </div>
  );
}