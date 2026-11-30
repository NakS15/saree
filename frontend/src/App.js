import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useDispatch, useSelector } from 'react-redux';

import Layout from './components/layout/Layout';
import AdminLayout from './components/layout/AdminLayout';
import VendorLayout from './components/layout/VendorLayout';
import LoadingScreen from './components/ui/LoadingScreen';
import ProtectedRoute from './components/auth/ProtectedRoute';
import siteConfig from './config/siteConfig';
import MaintenancePage from './components/ui/MaintenancePage';
import api, { MAINTENANCE_EVENT } from './services/api';
import { fetchMe } from './features/auth/authSlice';

// Lazy-loaded pages
const HomePage       = lazy(() => import('./pages/HomePage'));
const ProductsPage   = lazy(() => import('./pages/ProductsPage'));
const ProductDetail  = lazy(() => import('./pages/ProductDetailPage'));
const CartPage       = lazy(() => import('./pages/CartPage'));
const CheckoutPage   = lazy(() => import('./pages/CheckoutPage'));
const WishlistPage   = lazy(() => import('./pages/WishlistPage'));
const RewardsPage    = lazy(() => import('./pages/RewardsPage'));
const DropsPage      = lazy(() => import('./pages/DropsPage'));
const DropPage       = lazy(() => import('./pages/DropPage'));
const VendorDrops    = lazy(() => import('./pages/vendor/DropsPage'));
const UnsubscribePage = lazy(() => import('./pages/UnsubscribePage'));
const OrdersPage     = lazy(() => import('./pages/OrdersPage'));
const OrderDetail    = lazy(() => import('./pages/OrderDetailPage'));
const ProfilePage    = lazy(() => import('./pages/ProfilePage'));
const LoginPage      = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage   = lazy(() => import('./pages/auth/RegisterPage'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPassword  = lazy(() => import('./pages/auth/ResetPasswordPage'));
const VerifyEmail    = lazy(() => import('./pages/auth/VerifyEmailPage'));
const CategoryPage   = lazy(() => import('./pages/CategoryPage'));
const VendorStore    = lazy(() => import('./pages/VendorStorePage'));
const NotFound       = lazy(() => import('./pages/NotFoundPage'));

// Information pages
const info = (name) => lazy(() => import('./pages/InfoPages').then((m) => ({ default: m[name] })));
const AboutPage           = info('AboutPage');
const ContactPage         = info('ContactPage');
const ShippingPage        = info('ShippingPage');
const ReturnsPage         = info('ReturnsPage');
const FaqPage             = info('FaqPage');
const PrivacyPage         = info('PrivacyPage');
const TermsPage           = info('TermsPage');
const SellerGuidelinesPage = info('SellerGuidelinesPage');

// Vendor pages
const VendorDashboard  = lazy(() => import('./pages/vendor/DashboardPage'));
const VendorProducts   = lazy(() => import('./pages/vendor/ProductsPage'));
const VendorAddProduct = lazy(() => import('./pages/vendor/AddProductPage'));
const VendorOrders     = lazy(() => import('./pages/vendor/OrdersPage'));
const VendorAnalytics  = lazy(() => import('./pages/vendor/AnalyticsPage'));
const VendorKYC        = lazy(() => import('./pages/vendor/KYCPage'));
const VendorSettings   = lazy(() => import('./pages/vendor/SettingsPage'));

// Admin pages
const AdminDashboard = lazy(() => import('./pages/admin/DashboardPage'));
const AdminUsers     = lazy(() => import('./pages/admin/UsersPage'));
const AdminVendors   = lazy(() => import('./pages/admin/VendorsPage'));
const AdminProducts  = lazy(() => import('./pages/admin/ProductsPage'));
const AdminOrders    = lazy(() => import('./pages/admin/OrdersPage'));
const AdminCategories= lazy(() => import('./pages/admin/CategoriesPage'));
const AdminCoupons   = lazy(() => import('./pages/admin/CouponsPage'));

function App() {
  const dispatch = useDispatch();
  const { pathname } = useLocation();
  const { user, initialized } = useSelector((s) => s.auth);
  const [maintenance, setMaintenance] = useState(false);

  useEffect(() => {
    api.get('/site-status').then((r) => setMaintenance(r.data.maintenanceMode === true)).catch(() => {});
    const on = () => setMaintenance(true); // switched on while the visitor is browsing
    window.addEventListener(MAINTENANCE_EVENT, on);
    return () => window.removeEventListener(MAINTENANCE_EVENT, on);
  }, []);

  // The page below replaces the layout that normally restores the session, so restore it here to recognise admins
  const signedIn = Boolean(localStorage.getItem('accessToken'));
  useEffect(() => {
    if (maintenance && signedIn && !user && !initialized) dispatch(fetchMe());
  }, [maintenance, signedIn, user, initialized, dispatch]);

  // Admins keep using the whole site; /login stays open so they can sign in
  if (maintenance && user?.role !== 'admin' && !pathname.startsWith('/login')) {
    return signedIn && !initialized ? <LoadingScreen /> : <MaintenancePage />;
  }

  return (
    <Suspense fallback={<LoadingScreen />}>
      <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} newestOnTop closeOnClick pauseOnHover theme="light" />
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="products/:slug" element={<ProductDetail />} />
          <Route path="category/:slug" element={<CategoryPage />} />
          <Route path="vendor/:slug" element={siteConfig.marketplace ? <VendorStore /> : <Navigate to="/products" replace />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password/:token" element={<ResetPassword />} />
          <Route path="verify-email/:token" element={<VerifyEmail />} />

          <Route path="about" element={<AboutPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="shipping" element={<ShippingPage />} />
          <Route path="returns" element={<ReturnsPage />} />
          <Route path="faqs" element={<FaqPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="seller-guidelines" element={siteConfig.marketplace ? <SellerGuidelinesPage /> : <Navigate to="/about" replace />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="drops" element={<DropsPage />} />
          <Route path="drops/:slug" element={<DropPage />} />
          <Route path="unsubscribe" element={<UnsubscribePage />} />

          {/* Customer protected routes */}
          <Route element={<ProtectedRoute roles={['customer', 'vendor', 'admin']} />}>
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="wishlist" element={<WishlistPage />} />
            <Route path="rewards" element={<RewardsPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<OrderDetail />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Vendor routes */}
        <Route path="/vendor" element={<ProtectedRoute roles={['vendor']} />}>
          <Route element={<VendorLayout />}>
            <Route index element={<Navigate to="/vendor/dashboard" replace />} />
            <Route path="dashboard"   element={<VendorDashboard />} />
            <Route path="products"    element={<VendorProducts />} />
            <Route path="products/add" element={<VendorAddProduct />} />
            <Route path="products/edit/:id" element={<VendorAddProduct />} />
            <Route path="orders"      element={<VendorOrders />} />
            <Route path="analytics"   element={<VendorAnalytics />} />
            <Route path="drops"       element={<VendorDrops />} />
            <Route path="kyc"         element={<VendorKYC />} />
            <Route path="settings"    element={<VendorSettings />} />
          </Route>
        </Route>

        {/* Admin routes */}
        <Route path="/admin" element={<ProtectedRoute roles={['admin']} />}>
          <Route element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard"  element={<AdminDashboard />} />
            <Route path="users"      element={<AdminUsers />} />
            <Route path="vendors"    element={<AdminVendors />} />
            <Route path="products"   element={<AdminProducts />} />
            <Route path="orders"     element={<AdminOrders />} />
            <Route path="categories" element={<AdminCategories />} />
            <Route path="coupons"    element={<AdminCoupons />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

export default App;
