import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { dropService } from '../services';
import Countdown, { formatLaunch } from '../components/drops/Countdown';
import NotifyForm from '../components/drops/NotifyForm';
import ProductCard from '../components/product/ProductCard';
import { imgUrl } from '../utils/helpers';
import useSEO from '../utils/useSEO';

export default function DropPage() {
  const { slug } = useParams();
  const userId = useSelector((s) => s.auth.user?._id);
  const [drop, setDrop] = useState(null);
  const [missing, setMissing] = useState(false);
  const [offset, setOffset] = useState(0);

  const load = useCallback(() => {
    dropService.get(slug)
      .then((r) => { setDrop(r.data.data); setOffset(new Date(r.data.serverTime).getTime() - Date.now()); })
      .catch(() => setMissing(true));
  }, [slug]);
  useEffect(() => { load(); }, [load, userId]);

  useSEO(drop ? { title: drop.name, description: drop.description || `${drop.name}: a limited drop.`, image: drop.heroImage, path: `/drops/${drop.slug}` } : {});

  if (missing) return <div className="page-container py-24 text-center"><h1 className="font-serif text-4xl text-ink">Drop not found</h1><Link to="/drops" className="underline mt-6 inline-block">See all drops</Link></div>;
  if (!drop) return <div className="page-container py-16"><div className="h-72 bg-ethnic-silk animate-pulse" /></div>;

  const upcoming = drop.state !== 'live';
  const shopping = drop.products.length > 0;

  return (
    <div className="pb-16">
      <section className={upcoming ? 'bg-ink text-ivory woven' : 'bg-ethnic-silk'}>
        <div className="page-container py-14 md:py-20 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <p className={`eyebrow mb-4 ${upcoming ? '!text-gold-300' : ''}`}>
              {drop.state === 'live' ? 'Live now' : drop.state === 'early' && shopping ? 'Early access' : 'Coming soon'}
            </p>
            <h1 className={`font-serif font-light text-5xl md:text-6xl leading-tight ${upcoming ? '!text-ivory' : 'text-ink'}`}>{drop.name}</h1>
            {drop.description && <p className={`mt-5 max-w-md font-light ${upcoming ? 'text-ivory/70' : 'text-gray-600'}`}>{drop.description}</p>}

            {upcoming && (
              <>
                <p className="text-xs uppercase tracking-[0.2em] text-ivory/60 mt-6">{formatLaunch(drop.launchAt)}{drop.pieces ? ` \u00b7 ${drop.pieces} piece${drop.pieces === 1 ? '' : 's'}` : ''}</p>
                <Countdown target={drop.launchAt} offset={offset} onDone={load} className="mt-8 text-ivory" />
                {!shopping && <div className="mt-8"><NotifyForm slug={drop.slug} joined={drop.onWaitlist} dark onJoined={load} /></div>}
                {drop.earlyAccessAt && !shopping && (
                  <p className="text-xs text-ivory/60 mt-3">
                    {drop.state === 'early'
                      ? (userId ? 'Early access is open to people on the list.' : <>Early access is open to people on the list. <Link to={`/login?redirect=/drops/${drop.slug}`} className="underline">Sign in</Link> to shop.</>)
                      : `Everyone on the list can shop early, from ${formatLaunch(drop.earlyAccessAt)}.`}
                  </p>
                )}
                {shopping && <p className="text-sm text-gold-300 mt-6">You have early access. These pieces open to everyone when the countdown ends.</p>}
              </>
            )}
          </div>
          {drop.heroImage && <img src={imgUrl(drop.heroImage, 900)} alt={drop.name} className="w-full aspect-[4/5] object-cover" />}
        </div>
      </section>

      {shopping ? (
        <section className="page-container py-14">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 md:gap-x-8 gap-y-12">
            {drop.products.map((p) => <ProductCard key={p._id} product={p} />)}
          </div>
        </section>
      ) : !upcoming && (
        <p className="page-container py-14 text-gray-500">The pieces from this drop have all found homes.</p>
      )}
      <div className="page-container"><Link to="/drops" className="link-underline">All drops</Link></div>
    </div>
  );
}
