import React, { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Navbar from './Navbar';
import Footer from './Footer';
import CartDrawer from '../cart/CartDrawer';
import SearchOverlay from '../search/SearchOverlay';
import { fetchMe } from '../../features/auth/authSlice';
import { syncCartAfterSignIn } from '../../features/cart/cartSlice';
import { trackPageView } from '../../utils/analytics';
import CookieConsent from './CookieConsent';
import { fetchWishlist } from '../../features/wishlist/wishlistSlice';

export default function Layout() {
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const { user } = useSelector((s) => s.auth);

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  // Remember an invite code from a shared link (?ref=CODE) for up to 30 days, until the visitor signs up
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref && /^[A-Za-z0-9]{4,12}$/.test(ref)) localStorage.setItem('referral', JSON.stringify({ code: ref, at: Date.now() }));
  }, [pathname]);
  // Small delay so the page has set its title before the view is recorded
  useEffect(() => { const t = setTimeout(() => trackPageView(pathname), 500); return () => clearTimeout(t); }, [pathname]);

  useEffect(() => {
    if (localStorage.getItem('accessToken')) dispatch(fetchMe());
  }, [dispatch]);

  // Also runs after signing in through the form, which doesn't reload the page
  useEffect(() => {
    if (user?._id) {
      dispatch(syncCartAfterSignIn());
      dispatch(fetchWishlist());
    }
  }, [user?._id, dispatch]);

  return (
    <div className="min-h-screen flex flex-col bg-ivory">
      <Navbar />
      <SearchOverlay />
      <CartDrawer />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <CookieConsent />
    </div>
  );
}
