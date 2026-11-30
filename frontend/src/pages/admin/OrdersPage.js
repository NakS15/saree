import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import api from '../../services/api';
import { adminService } from '../../services';
import { formatDate, formatPrice, orderStatusConfig } from '../../utils/helpers';

const FILTERS = [['', 'All'], ['return_requested', 'Return requests'], ['confirmed', 'Confirmed'], ['processing', 'Processing'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled'], ['refunded', 'Refunded']];

export default function AdminOrdersPage() {
  const [orders, setOrders]   = useState([]);
  const [total, setTotal]     = useState(0);
  const [page, setPage]       = useState(1);
  const [filter, setFilter]   = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    adminService.getAllOrders({ page, limit: 20, status: filter || undefined })
      .then((r) => { setOrders(r.data.data); setTotal(r.data.total); })
      .catch(() => toast.error('Could not load orders'))
      .finally(() => setLoading(false));
  }, [page, filter]);

  useEffect(() => { load(); }, [load]);

  const approveReturn = async (order) => {
    if (!window.confirm(`Approve the return for order #${order.orderNumber}? ${order.paymentStatus === 'paid' ? 'The payment will be refunded.' : 'No online payment will be refunded.'}`)) return;
    try {
      await api.post(`/payments/refund/${order._id}/approve`);
      toast.success('Return approved');
      load();
    } catch (err) { toast.error(err.response?.data?.message || 'Could not approve'); }
  };

  return (
    <div className="space-y-5">
      <h1 className="font-serif text-3xl text-ink">Orders <span className="text-gray-400 text-lg">({total})</span></h1>

      <div className="flex gap-2 overflow-x-auto scrollbar-hide">
        {FILTERS.map(([v, l]) => (
          <button key={v} onClick={() => { setFilter(v); setPage(1); }}
            className={`px-4 py-2 text-xs uppercase tracking-[0.16em] whitespace-nowrap border ${filter === v ? 'bg-ink text-ivory border-ink' : 'border-gray-300 text-gray-600 hover:border-ink'}`}>
            {l}
          </button>
        ))}
      </div>

      <div className="bg-white border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>{['Order', 'Customer', 'Date', 'Total', 'Payment', 'Status', ''].map((h) => (
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
            ))}</tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">Loading...</td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">No orders</td></tr>
            ) : orders.map((o) => {
              const cfg = orderStatusConfig[o.status] || { label: o.status, color: 'bg-gray-100 text-gray-700' };
              return (
                <tr key={o._id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium">#{o.orderNumber}</td>
                  <td className="px-4 py-3"><p>{o.user?.name}</p><p className="text-xs text-gray-400">{o.user?.email}</p></td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(o.createdAt)}</td>
                  <td className="px-4 py-3 font-medium">{formatPrice(o.totalAmount)}</td>
                  <td className="px-4 py-3 text-gray-600">{o.paymentMethod?.toUpperCase()} / {o.paymentStatus}</td>
                  <td className="px-4 py-3"><span className={`badge ${cfg.color}`}>{cfg.label}</span></td>
                  <td className="px-4 py-3 text-right">
                    {o.status === 'return_requested' && (
                      <button onClick={() => approveReturn(o)} className="btn-primary !px-4 !py-2">Approve return</button>
                    )}
                  </td>
                </tr>
              );
            })}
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