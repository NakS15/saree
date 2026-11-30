import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dropService } from '../services';
import Countdown, { formatLaunch } from '../components/drops/Countdown';
import NotifyForm from '../components/drops/NotifyForm';
import { imgUrl } from '../utils/helpers';
import useSEO from '../utils/useSEO';

export default function DropsPage() {
  useSEO({ title: 'Drops', description: 'Limited collections released at set times. See what is coming next and get notified the moment it drops.' });
  const [data, setData] = useState(null);
  const [offset, setOffset] = useState(0);

  const load = useCallback(() => {
    dropService.list().then((r) => { setData(r.data.data); setOffset(new Date(r.data.serverTime).getTime() - Date.now()); }).catch(() => setData({ upcoming: [], past: [] }));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!data) return <div className="page-container py-16"><div className="h-72 bg-ethnic-silk animate-pulse" /></div>;
  const [next, ...later] = data.upcoming;

  return (
    <div className="pb-16">
      {next ? (
        <section className="bg-ink text-ivory woven">
          <div className="page-container py-16 md:py-24 grid md:grid-cols-2 gap-10 items-center">
            <div>
              <p className="eyebrow !text-gold-300 mb-4">Next drop</p>
              <h1 className="font-serif font-light text-5xl md:text-6xl !text-ivory leading-tight">{next.name}</h1>
              {next.description && <p className="text-ivory/70 mt-5 max-w-md font-light">{next.description}</p>}
              <p className="text-xs uppercase tracking-[0.2em] text-ivory/60 mt-6">{formatLaunch(next.launchAt)}{next.pieces ? ` \u00b7 ${next.pieces} piece${next.pieces === 1 ? '' : 's'}` : ''}</p>
              <Countdown target={next.launchAt} offset={offset} onDone={load} className="mt-8 text-ivory" />
              <div className="mt-8"><NotifyForm slug={next.slug} dark /></div>
              {next.earlyAccessAt && <p className="text-xs text-ivory/60 mt-3">Everyone on the list can shop early, from {formatLaunch(next.earlyAccessAt)}.</p>}
              <Link to={`/drops/${next.slug}`} className="inline-block mt-6 text-xs uppercase tracking-[0.2em] underline underline-offset-4">View the drop</Link>
            </div>
            {next.heroImage && <img src={imgUrl(next.heroImage, 900)} alt={next.name} className="w-full aspect-[4/5] object-cover" />}
          </div>
        </section>
      ) : (
        <section className="page-container py-16 text-center">
          <p className="eyebrow mb-3">Drops</p>
          <h1 className="font-serif font-light text-5xl text-ink">The next drop is on its way</h1>
          <p className="text-gray-500 mt-4">Join the newsletter at the bottom of the page to hear first.</p>
        </section>
      )}

      {later.length > 0 && (
        <section className="page-container py-14">
          <h2 className="font-serif text-3xl text-ink mb-6">Coming later</h2>
          <div className="grid md:grid-cols-2 gap-6">
            {later.map((d) => (
              <Link key={d._id} to={`/drops/${d.slug}`} className="border border-gray-200 bg-white p-6 hover:border-ink transition-colors">
                <p className="eyebrow mb-2">{formatLaunch(d.launchAt)}</p>
                <h3 className="font-serif text-2xl text-ink">{d.name}</h3>
                {d.description && <p className="text-sm text-gray-600 mt-2 line-clamp-2">{d.description}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}

      {data.past.length > 0 && (
        <section className="page-container py-14">
          <h2 className="font-serif text-3xl text-ink mb-6">Past drops</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {data.past.map((d) => (
              <Link key={d._id} to={`/drops/${d.slug}`} className="group">
                <div className="relative aspect-[3/4] bg-ethnic-silk overflow-hidden">
                  {d.coverImage && <img src={imgUrl(d.coverImage, 480)} alt={d.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700" />}
                  {d.soldOut && <span className="absolute top-3 left-3 bg-ink text-ivory text-[10px] uppercase tracking-[0.2em] px-2 py-1">Sold out</span>}
                </div>
                <p className="font-serif text-xl text-ink mt-3">{d.name}</p>
                <p className="text-xs text-gray-500">{new Date(d.launchAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} · {d.pieces} piece{d.pieces === 1 ? '' : 's'}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
