import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import ProductCard from './ProductCard';
import { productService } from '../../services';

// "Picked for you" row. With personalOnly, it stays hidden until there is something personal to show.
export default function RecommendedProducts({ title = 'Picked for You', limit = 4, personalOnly = false, className = '' }) {
  const userId = useSelector((s) => s.auth.user?._id);
  const cartSize = useSelector((s) => s.cart.items.length);
  const [rec, setRec] = useState(null);

  useEffect(() => {
    let live = true;
    productService.getRecommended(limit)
      .then((r) => { if (live) setRec(r.data); })
      .catch(() => { if (live) setRec(null); });
    return () => { live = false; };
  }, [userId, cartSize, limit]);

  if (!rec?.data?.length || (personalOnly && !rec.personalized)) return null;

  return (
    <section className={className}>
      <div className="text-center mb-12">
        <p className="eyebrow mb-3">{rec.personalized ? rec.reason : 'Customer favourites'}</p>
        <h2 className="font-serif font-light text-4xl md:text-5xl text-ink">{title}</h2>
        <span className="block h-px w-12 bg-gold-500 mx-auto mt-6" />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 md:gap-x-8 gap-y-12">
        {rec.data.map((p) => <ProductCard key={p._id} product={p} />)}
      </div>
      {rec.category && (
        <div className="text-center mt-12">
          <Link to={`/category/${rec.category.slug}`} className="link-underline">More {rec.category.name}</Link>
        </div>
      )}
    </section>
  );
}
