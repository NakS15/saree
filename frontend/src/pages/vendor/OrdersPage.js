import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import { orderService, openInvoice } from '../../services';
import { formatDate, formatPrice, orderStatusConfig, unitPrice } from '../../utils/helpers';

const FILTERS = [['', 'All'], ['confirmed', 'To process'], ['processing', 'Processing'], ['shipped', 'Shipped'], ['out_for_delivery', 'Out for delivery'], ['delivered', 'Delivered']];

// What a seller can do next from each status
const NEXT = {
  confirmed:        { label: 'Start processing',  status: 'processing' },
  processing:       { label: 'Create shipment',   shipment: true },
  shipped:          { label: 'Out for delivery',  status: 'out_for_delivery' },
  out_for_delivery: { label: 'Mark delivered',    status: 'delivered' },
};

export default function VendorOrdersPage() {
  const [orders, setOrders]   = useState([]);
  const [total, setTotal]     = useState(0);
  const [page, setPage]       = useState(1);
  const [filter, setFilter]   = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy]       = useState('');

  const load = useCallback(() => {
    setLoading(true);
    orderService.getVendorOrders({ page, limit: 10, status: filter || undefined })
      .then((r) => { setOrders(r.data.data); setTotal(r.data.total); })
      .catch(() => toast.error('Could not load orders'))
      .finally(() => setLoading(false));
  }, [page, filter]);

  useEffect(() => { load(); }, [load]);

  const act = async (order) => {
    const next = NEXT[order.status];
    if (!next) return;
    setBusy(order._id);
    try {
      if (next.shipment) await orderService.createShipment(order._id);
      else await orderService.updateStatus(order._id, { status: next.status });
      toast.success('Order updated');
      load();
    } catch (err) { toast.error(err.response?.data?.message || 'Could not update the order'); }
    finally { setBusy(''); }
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

      {loading ? (
        <div className="space-y-3">{[...Array(3)].map((_, i) => <div key={i} className="h-32 bg-white animate-pulse" />)}</div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-gray-200 py-16 text-center text-gray-500">No orders yet</div>
      ) : orders.map((o) => {
        const cfg = orderStatusConfig[o.status] || { label: o.status, color: 'bg-gray-100 text-gray-700' };
        const next = NEXT[o.status];
        const mine = o.items.reduce((s, i) => s + unitPrice(i) * i.quantity, 0);
        return (
          <div key={o._id} className="bg-white border border-gray-200 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">#{o.orderNumber}</p>
                <p className="text-xs text-gray-400">{formatDate(o.createdAt)} / {o.paymentMethod?.toUpperCase()} / {o.paymentStatus}</p>
              </div>
              <span className={`badge ${cfg.color}`}>{cfg.label}</span>
            </div>

            <div className="mt-4 grid gap-6 md:grid-cols-3">
              <div className="md:col-span-2 space-y-3">
                {o.items.map((it, i) => (
                  <div key={i} className="flex gap-3 text-sm">
                    <img src={it.image || it.product?.images?.[0]?.url} alt="" className="w-12 h-16 object-cover bg-ethnic-silk" />
                    <div className="flex-1">
                      <p className="font-medium">{it.name}</p>
                      <p className="text-gray-500">{it.quantity} x {formatPrice(unitPrice(it))}{it.color ? ` / ${it.color}` : ''}</p>
                      {it.giftWrap && <p className="text-primary-700 text-xs font-medium">Gift wrap{it.giftMessage ? ` with note: “${it.giftMessage}”` : ''}</p>}
                    </div>
                  </div>
                ))}
                <p className="text-sm text-gray-600">Your items: <span className="font-medium text-ink">{formatPrice(mine)}</span></p>
              </div>
              <div className="text-sm text-gray-600">
                <p className="font-medium text-ink">{o.shippingAddress?.fullName}</p>
                <p>{o.shippingAddress?.addressLine1}</p>
                <p>{o.shippingAddress?.city}, {o.shippingAddress?.state} {o.shippingAddress?.pincode}</p>
                <p>{o.shippingAddress?.phone}</p>
                {o.shipping?.trackingNumber && <p className="mt-2">AWB: {o.shipping.trackingNumber}</p>}
                <button onClick={() => openInvoice(o._id).catch((e) => toast.error(e.message))} className="mt-2 text-xs underline">Invoice</button>
              </div>
            </div>

            {next && (
              <div className="mt-4">
                <button onClick={() => act(o)} disabled={busy === o._id} className="btn-primary !px-5 !py-3 disabled:opacity-50">{busy === o._id ? 'Working...' : next.label}</button>
              </div>
            )}
          </div>
        );
      })}

      {total > 10 && (
        <div className="flex items-center justify-center gap-4">
          <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="link-underline disabled:opacity-30">Previous</button>
          <span className="text-sm text-gray-500">Page {page} of {Math.ceil(total / 10)}</span>
          <button disabled={page >= Math.ceil(total / 10)} onClick={() => setPage((p) => p + 1)} className="link-underline disabled:opacity-30">Next</button>
        </div>
      )}
    </div>
  );
}