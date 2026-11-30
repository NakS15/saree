// ─── Price formatting ─────────────────────────────────────────────────────────
export const formatPrice = (amount) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0);

// Price of one piece including gift wrap, if chosen
export const unitPrice = (item) => (item.price || 0) + (item.giftWrap ? item.giftWrapPrice || 0 : 0);
export const giftKey = (i) => (i?.giftWrap ? `gift:${i.giftMessage || ''}` : '');

// ─── Image sizing ───
// Asks the image host for a copy no wider than `width` in WebP/AVIF, so lists and thumbnails don't download full photos
export const imgUrl = (url, width) => {
  if (!url || !width) return url;
  if (url.includes('res.cloudinary.com') && url.includes('/upload/') && !/\/upload\/[^/]*(w_|f_auto)/.test(url)) {
    return url.replace('/upload/', `/upload/f_auto,q_auto,c_limit,w_${width}/`);
  }
  if (url.includes('images.unsplash.com')) {
    const u = new URL(url);
    u.searchParams.set('w', width); u.searchParams.set('auto', 'format'); u.searchParams.set('q', '75');
    return u.toString();
  }
  return url;
};

// srcSet for 1x/2x screens
export const imgSrcSet = (url, width) => (url ? `${imgUrl(url, width)} 1x, ${imgUrl(url, width * 2)} 2x` : undefined);

export const discountPercent = (price, compareAtPrice) => {
  if (!compareAtPrice || compareAtPrice <= price) return 0;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
};

// ─── Date formatting ──────────────────────────────────────────────────────────
export const formatDate = (dateStr) => {
  if (!dateStr) return '';
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(dateStr));
};

export const formatDateTime = (dateStr) => {
  if (!dateStr) return '';
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(dateStr));
};

// ─── Query string builder ─────────────────────────────────────────────────────
export const buildQueryString = (params) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === '' || v === null || v === undefined) return;
    if (Array.isArray(v)) { v.forEach((val) => query.append(k, val)); }
    else query.set(k, v);
  });
  return query.toString();
};

// ─── Order status config ──────────────────────────────────────────────────────
export const orderStatusConfig = {
  placed:            { label: 'Order Placed',        color: 'bg-blue-100 text-blue-700' },
  confirmed:         { label: 'Confirmed',            color: 'bg-indigo-100 text-indigo-700' },
  processing:        { label: 'Processing',           color: 'bg-yellow-100 text-yellow-700' },
  shipped:           { label: 'Shipped',              color: 'bg-orange-100 text-orange-700' },
  out_for_delivery:  { label: 'Out for Delivery',     color: 'bg-purple-100 text-purple-700' },
  delivered:         { label: 'Delivered',            color: 'bg-green-100 text-green-700' },
  cancelled:         { label: 'Cancelled',            color: 'bg-red-100 text-red-700' },
  return_requested:  { label: 'Return Requested',     color: 'bg-pink-100 text-pink-700' },
  returned:          { label: 'Returned',             color: 'bg-gray-100 text-gray-700' },
  refunded:          { label: 'Refunded',             color: 'bg-teal-100 text-teal-700' },
};

export const paymentStatusConfig = {
  pending:  { label: 'Payment Pending', color: 'bg-yellow-100 text-yellow-700' },
  paid:     { label: 'Paid',            color: 'bg-green-100 text-green-700' },
  failed:   { label: 'Payment Failed',  color: 'bg-red-100 text-red-700' },
  refunded: { label: 'Refunded',        color: 'bg-teal-100 text-teal-700' },
};

// ─── Load Razorpay SDK ────────────────────────────────────────────────────────
export const loadRazorpay = () =>
  new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script  = document.createElement('script');
    script.src    = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror= () => resolve(false);
    document.body.appendChild(script);
  });

// ─── Truncate text ────────────────────────────────────────────────────────────
export const truncate = (str, n = 80) => str?.length > n ? `${str.slice(0, n)}…` : str;

// ─── Debounce ─────────────────────────────────────────────────────────────────
export const debounce = (fn, delay = 300) => {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
};
