import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { orderService } from '../../services';
import { formatPrice, orderStatusConfig } from '../../utils/helpers';

const PERIODS = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '12 months']];

function Change({ value }) {
  if (value === null || value === undefined) return <span className="text-xs text-gray-400">no earlier data</span>;
  const up = value >= 0;
  return <span className={`text-xs font-medium ${up ? 'text-green-700' : 'text-red-600'}`}>{up ? '\u25b2' : '\u25bc'} {Math.abs(value)}% vs previous</span>;
}

function Card({ label, value, children }) {
  return (
    <div className="bg-white border border-gray-200 p-5">
      <p className="text-xs uppercase tracking-[0.18em] text-gray-500">{label}</p>
      <p className="font-serif text-3xl text-ink mt-2">{value}</p>
      <div className="mt-1 min-h-[1rem]">{children}</div>
    </div>
  );
}

export default function AnalyticsPage() {
  const [period, setPeriod] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let live = true;
    setData(null); setError(false);
    orderService.getAnalytics({ period })
      .then((r) => { if (live) setData(r.data.data); })
      .catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [period]);

  const s = data?.summary;
  const max = Math.max(1, ...(data?.chart || []).map((d) => d.revenue));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-ink">Analytics</h1>
          <p className="text-sm text-gray-500 mt-1">Sales from your own pieces, including gift wrap. Cancelled and returned orders are not counted.</p>
        </div>
        <div className="flex border border-gray-300" role="group" aria-label="Period">
          {PERIODS.map(([d, label]) => (
            <button key={d} onClick={() => setPeriod(d)}
              className={`px-4 py-2 text-xs uppercase tracking-[0.15em] ${period === d ? 'bg-ink text-ivory' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-red-600 text-sm">Could not load analytics. Please refresh.</p>}
      {!data && !error && <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[...Array(4)].map((_, i) => <div key={i} className="h-28 bg-white border border-gray-200 animate-pulse" />)}</div>}

      {s && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card label="Revenue" value={formatPrice(s.revenue)}><Change value={s.change.revenue} /></Card>
            <Card label="Orders" value={s.orders}><Change value={s.change.orders} /></Card>
            <Card label="Average order" value={formatPrice(s.avgOrderValue)}><span className="text-xs text-gray-500">{s.units} pieces sold</span></Card>
            <Card label="Return rate" value={`${s.returnRate}%`}><span className="text-xs text-gray-500">of delivered orders</span></Card>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card label="Waiting to ship" value={s.toShip}>{s.toShip > 0 && <Link to="/vendor/orders" className="text-xs underline">Go to orders</Link>}</Card>
            <Card label="Live pieces" value={`${s.activeProducts} / ${s.products}`} />
            <Card label="All-time revenue" value={formatPrice(s.lifetimeRevenue)} />
            <Card label="All-time orders" value={s.lifetimeOrders} />
          </div>

          <div className="bg-white border border-gray-200 p-6">
            <h2 className="font-medium text-ink mb-5">Revenue by {data.bucketDays === 7 ? 'week' : 'day'}</h2>
            {s.revenue === 0 ? <p className="text-sm text-gray-500">No sales in this period yet.</p> : (
              <div className="flex items-end gap-[2px] h-48" aria-label="Revenue chart">
                {data.chart.map((d) => (
                  <div key={d.date} className="flex-1 h-full flex items-end group relative">
                    <div className="w-full bg-primary-600 group-hover:bg-ink transition-colors" style={{ height: `${Math.max((d.revenue / max) * 100, d.revenue ? 2 : 0)}%` }} />
                    <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-ink text-ivory text-xs px-2 py-1 whitespace-nowrap hidden group-hover:block z-10">
                      {d.date}: {formatPrice(d.revenue)} ({d.orders} order{d.orders === 1 ? '' : 's'})
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-between text-xs text-gray-400 mt-2"><span>{data.chart[0]?.date}</span><span>{data.chart[data.chart.length - 1]?.date}</span></div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="bg-white border border-gray-200 p-6">
              <h2 className="font-medium text-ink mb-4">Best sellers</h2>
              {!data.topProducts.length ? <p className="text-sm text-gray-500">No sales in this period yet.</p> : (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs uppercase tracking-wider text-gray-500"><th className="pb-2">Piece</th><th className="pb-2 text-right">Sold</th><th className="pb-2 text-right">Revenue</th></tr></thead>
                  <tbody>{data.topProducts.map((p) => (
                    <tr key={p.product} className="border-t border-gray-100"><td className="py-2 pr-2">{p.name}</td><td className="py-2 text-right">{p.units}</td><td className="py-2 text-right">{formatPrice(p.revenue)}</td></tr>
                  ))}</tbody>
                </table>
              )}
            </div>

            <div className="bg-white border border-gray-200 p-6">
              <h2 className="font-medium text-ink mb-1">Most wished for</h2>
              <p className="text-xs text-gray-500 mb-4">Pieces customers saved to their wishlist; good candidates for restocks or the next drop.</p>
              {!data.mostWished.length ? <p className="text-sm text-gray-500">No wishlists yet.</p> : (
                <ul className="space-y-2 text-sm">{data.mostWished.map((p) => (
                  <li key={p.slug} className="flex justify-between gap-3"><span className="truncate">{p.name}{p.stock === 0 && <span className="ml-2 text-xs text-red-600">sold out</span>}</span><span className="text-gray-500 shrink-0">{p.count} saved</span></li>
                ))}</ul>
              )}
            </div>

            <div className="bg-white border border-gray-200 p-6">
              <h2 className="font-medium text-ink mb-4">Most viewed</h2>
              {!data.mostViewed.length ? <p className="text-sm text-gray-500">No views recorded yet.</p> : (
                <ul className="space-y-2 text-sm">{data.mostViewed.map((p) => (
                  <li key={p.slug} className="flex justify-between gap-3"><span className="truncate">{p.name}</span><span className="text-gray-500 shrink-0">{p.views} views</span></li>
                ))}</ul>
              )}
            </div>

            <div className="bg-white border border-gray-200 p-6">
              <h2 className="font-medium text-ink mb-4">Running low</h2>
              {!data.lowStock.length ? <p className="text-sm text-gray-500">Nothing is running low.</p> : (
                <ul className="space-y-2 text-sm">{data.lowStock.map((p) => (
                  <li key={p._id} className="flex justify-between gap-3"><span className="truncate">{p.name}</span><span className={`shrink-0 ${p.stock === 0 ? 'text-red-600' : 'text-gold-700'}`}>{p.stock === 0 ? 'Sold out' : `${p.stock} left`}</span></li>
                ))}</ul>
              )}
            </div>
          </div>

          {data.orderStats.length > 0 && (
            <div className="bg-white border border-gray-200 p-6">
              <h2 className="font-medium text-ink mb-4">Orders by status</h2>
              <div className="flex flex-wrap gap-3">
                {data.orderStats.map((o) => {
                  const cfg = orderStatusConfig[o._id] || { label: o._id, color: 'bg-gray-100 text-gray-700' };
                  return <span key={o._id} className={`badge ${cfg.color}`}>{cfg.label}: {o.count}</span>;
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
