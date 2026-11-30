import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../../services/api';
import { toast } from 'react-toastify';
import { track, gaItem } from '../../utils/analytics';
import { unitPrice, giftKey } from '../../utils/helpers';

const trackAdd = (product, quantity, gift) => {
  if (!product) return;
  const item = gaItem({ ...product, ...gift }, quantity);
  track('add_to_cart', { currency: 'INR', value: item.price * quantity, items: [item] });
};

// Signed-out shoppers keep their cart in this browser; it is merged into their account when they sign in
const GUEST_KEY = 'guestCart';
const MAX_QTY = 10;
const loadGuest = () => { try { return JSON.parse(localStorage.getItem(GUEST_KEY)) || []; } catch { return []; } };
const saveGuest = (items) => localStorage.setItem(GUEST_KEY, JSON.stringify(items));
const guestCart = (items) => ({ items, subtotal: items.reduce((s, i) => s + unitPrice(i) * i.quantity, 0) });
const isGuest = (getState) => !getState().auth.user;

export const fetchCart = createAsyncThunk('cart/fetchCart', async (_, { getState }) => {
  if (isGuest(getState)) return guestCart(loadGuest());
  const res = await api.get('/cart');
  return res.data.data;
});

// After sign-in: merge any signed-out cart, then load the account's cart
export const syncCartAfterSignIn = createAsyncThunk('cart/syncAfterSignIn', async () => {
  const guestItems = loadGuest();
  if (!guestItems.length) return (await api.get('/cart')).data.data;
  const res = await api.post('/cart/merge', {
    items: guestItems.map((i) => ({ productId: i.product._id, quantity: i.quantity, color: i.color, giftWrap: !!i.giftWrap, giftMessage: i.giftMessage })),
  });
  localStorage.removeItem(GUEST_KEY);
  if (res.data.skipped?.length) toast.info(`${res.data.skipped.join(', ')} is no longer available and was removed from your cart.`);
  return res.data.data;
});

export const addToCart = createAsyncThunk('cart/addToCart', async ({ productId, quantity = 1, color, product, giftWrap = false, giftMessage, giftWrapPrice = 0 }, { getState, rejectWithValue }) => {
  const gift = giftWrap ? { giftWrap: true, giftMessage: (giftMessage || '').trim().slice(0, 150), giftWrapPrice } : { giftWrap: false };
  if (isGuest(getState)) {
    if (!product) return rejectWithValue('Please sign in to add this item');
    const items = loadGuest();
    const idx = items.findIndex((i) => i.product._id === productId && i.color === color && giftKey(i) === giftKey(gift));
    const qty = (idx > -1 ? items[idx].quantity : 0) + quantity;
    const inCart = items.filter((i) => i.product._id === productId).reduce((s, i) => s + i.quantity, 0) + quantity;
    if (qty > MAX_QTY || (typeof product.stock === 'number' && inCart > product.stock)) return rejectWithValue('Not enough stock for that quantity');
    if (idx > -1) items[idx].quantity = qty;
    else items.push({
      _id: `guest-${Date.now()}`, quantity, price: product.price, color, ...gift,
      product: { _id: product._id, name: product.name, slug: product.slug, price: product.price, stock: product.stock, images: product.images?.slice(0, 1), attributes: { fabric: product.attributes?.fabric } },
    });
    saveGuest(items);
    toast.success('Added to cart!');
    trackAdd(product, quantity, gift);
    return guestCart(items);
  }
  try {
    const res = await api.post('/cart/add', { productId, quantity, color, giftWrap: gift.giftWrap, giftMessage: gift.giftMessage });
    toast.success('Added to cart!');
    trackAdd(product, quantity, gift);
    return res.data.data;
  } catch (err) {
    return rejectWithValue(err.response?.data?.message || 'Failed to add to cart');
  }
});

export const removeFromCart = createAsyncThunk('cart/removeFromCart', async (itemId, { getState }) => {
  if (isGuest(getState)) {
    const items = loadGuest().filter((i) => i._id !== itemId);
    saveGuest(items);
    return guestCart(items);
  }
  const res = await api.delete(`/cart/${itemId}`);
  return res.data.data;
});

export const updateCartItem = createAsyncThunk('cart/updateCartItem', async ({ itemId, quantity }, { getState, rejectWithValue }) => {
  if (isGuest(getState)) {
    let items = loadGuest();
    const item = items.find((i) => i._id === itemId);
    if (item && (quantity > MAX_QTY || (typeof item.product.stock === 'number' && quantity > item.product.stock))) {
      toast.error('Not enough stock for that quantity');
      return rejectWithValue('stock');
    }
    items = quantity <= 0 ? items.filter((i) => i._id !== itemId) : items.map((i) => (i._id === itemId ? { ...i, quantity } : i));
    saveGuest(items);
    return guestCart(items);
  }
  const res = await api.put(`/cart/${itemId}`, { quantity });
  return res.data.data;
});

export const applyCoupon = createAsyncThunk('cart/applyCoupon', async (code, { getState, rejectWithValue }) => {
  if (isGuest(getState)) {
    toast.info('Please sign in to apply a coupon');
    return rejectWithValue('sign-in');
  }
  try {
    const res = await api.post('/cart/apply-coupon', { code });
    toast.success(`Coupon ${code} applied! Saving ₹${res.data.data.discount}`);
    return res.data.data;
  } catch (err) {
    toast.error(err.response?.data?.message || 'Invalid coupon');
    return rejectWithValue(err.response?.data?.message);
  }
});

export const resetCart = createAsyncThunk('cart/resetCart', async (_, { getState }) => {
  if (isGuest(getState)) { localStorage.removeItem(GUEST_KEY); return; }
  await api.delete('/cart');
});

const initialGuest = guestCart(loadGuest());

const cartSlice = createSlice({
  name: 'cart',
  initialState: {
    items:          initialGuest.items,
    subtotal:       initialGuest.subtotal,
    couponCode:     null,
    couponDiscount: 0,
    loading:        false,
    loaded:         false,
  },
  reducers: {},
  extraReducers: (builder) => {
    const setCart = (state, action) => {
      if (!action.payload) return;
      state.loaded   = true;
      state.items    = action.payload.items    || [];
      state.subtotal = action.payload.subtotal || 0;
      state.couponCode     = action.payload.couponCode     || null;
      state.couponDiscount = action.payload.couponDiscount || 0;
    };
    builder
      .addCase(fetchCart.fulfilled,           setCart)
      .addCase(fetchCart.rejected,            (state) => { state.loaded = true; })
      .addCase(syncCartAfterSignIn.fulfilled, setCart)
      .addCase(syncCartAfterSignIn.rejected,  (state) => { state.loaded = true; })
      .addCase(addToCart.fulfilled,      setCart)
      .addCase(removeFromCart.fulfilled, setCart)
      .addCase(updateCartItem.fulfilled, setCart)
      .addCase(applyCoupon.fulfilled, (state, action) => {
        state.couponCode     = action.payload.code;
        state.couponDiscount = action.payload.discount;
      })
      .addCase(resetCart.fulfilled, (state) => {
        state.items = []; state.subtotal = 0;
        state.couponCode = null; state.couponDiscount = 0;
      })
      .addCase('auth/logout/fulfilled', (state) => {
        state.items = []; state.subtotal = 0;
        state.couponCode = null; state.couponDiscount = 0; state.loaded = false;
      });
  },
});

export const selectCartItems    = (state) => state.cart.items;
export const selectCartSubtotal = (state) => state.cart.subtotal;
export const selectCartCount    = (state) => state.cart.items.reduce((s, i) => s + i.quantity, 0);

export default cartSlice.reducer;
