import React, { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Navbar from './Navbar';
import Footer from './Footer';
import CartDrawer from '../cart/CartDrawer';
import SearchOverlay from '../search/SearchOverlay';
import { fetchMe } from '../../features/auth/authSlice';
import { syncCartAfterSignIn } from '../../features/cart/cartSlice';
import { fetchWishlist } from '../../features/wishlist/wishlistSlice';

export default function Layout() {
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const { user } = useSelector((s) => s.auth);

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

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
    </div>
  );
}
