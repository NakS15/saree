# 🪡 SareeBazaar — Full-Stack Multi-Vendor E-Commerce Platform

<div align="center">

[![React](https://img.shields.io/badge/React-18-black?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v3-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Razorpay](https://img.shields.io/badge/Payments-Razorpay-0C2451?style=for-the-badge&logo=razorpay&logoColor=white)](https://razorpay.com/)

<p align="center">
  <strong>A full-stack, multi-vendor marketplace for sarees: buyers browse, compare, and purchase; sellers manage their own storefronts — with real payments, auth, and order management.</strong>
</p>

<p align="center">
  Built by <strong><a href="https://github.com/NakS15">Nakul Bukkawar</a></strong>.
</p>

</div>

---

## ✦ Overview

**SareeBazaar** is a side project modeled on a real multi-vendor marketplace:
sellers (vendors) list products in their own storefront, buyers browse,
search, and filter across categories, and checkout flows through a real
payment gateway with email/SMS order confirmations. It's a monorepo with a
separate Express/MongoDB API and a React single-page frontend.

---

## ✦ Key Features

### 1. 🔐 Authentication & Accounts
- JWT access + refresh token auth, with Google OAuth (Passport) as an
  alternative sign-in.
- Role-based access: **customer**, **vendor**, and **admin**, each with their
  own dashboards and permissions.

### 2. 🏬 Multi-Vendor Marketplace
- Vendors get their own storefront page, manage their own product catalog,
  and fulfil their own orders.
- Admins oversee vendors, products, and platform-wide order activity.

### 3. 🛍️ Shopping Experience
- Product catalog with categories, search, cart, and wishlist.
- Product image zoom (`react-image-magnify`) and carousels (`Swiper`) on
  product detail pages.
- Coupons and discount codes applied at checkout.

### 4. 💳 Real Payments & Orders
- Checkout integrated with **Razorpay**, including webhook-based payment
  confirmation (`payment.captured` / `payment.failed`).
- Order history, order detail tracking, and shipping handling.

### 5. ⭐ Reviews & Notifications
- Product reviews and ratings.
- Transactional email (Nodemailer) and SMS (Twilio) for order and account
  events.

### 6. 🌍 Internationalization
- Multi-language UI via `i18next` / `react-i18next` with automatic browser
  language detection.

### 7. 🛡️ Production-Minded Backend Hardening
- `helmet`, `express-rate-limit`, `express-mongo-sanitize`, `xss-clean`, and
  `hpp` guard the API against common web vulnerabilities.
- Structured logging via `winston`, async error handling via
  `express-async-errors`.

---

## ✦ Tech Stack

| Domain | Technology | Description |
|---|---|---|
| **Frontend** | React 18, Redux Toolkit, React Router | SPA with centralized state and client-side routing |
| **Styling** | Tailwind CSS 3 | Utility-first styling with forms/typography/aspect-ratio plugins |
| **Forms & Validation** | React Hook Form + Zod | Type-safe form validation |
| **Motion** | Framer Motion | UI transitions and micro-interactions |
| **Backend** | Node.js, Express | REST API (`/api/v1`) |
| **Database** | MongoDB + Mongoose | Document models for users, vendors, products, orders, etc. |
| **Auth** | JWT + Passport (Google OAuth) | Access/refresh tokens, social login |
| **Payments** | Razorpay | Checkout + webhook-based payment confirmation |
| **Media** | Cloudinary + Multer | Product image uploads and storage |
| **Notifications** | Nodemailer + Twilio | Transactional email and SMS |
| **i18n** | i18next / react-i18next | Multi-language frontend |

---

## ✦ Project Structure

```bash
saree/
├── backend/
│   ├── src/
│   │   ├── routes/          # auth, product, cart, order, payment, vendor, admin, ...
│   │   ├── controllers/     # Request handlers per domain
│   │   ├── models/          # Mongoose schemas (User, Product, Order, Vendor, ...)
│   │   ├── middleware/      # Auth guard, validation, error handling
│   │   └── config/          # DB, Cloudinary, Passport, logger, seeder
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── pages/           # Route-level pages (admin/, vendor/, auth/, ...)
│   │   ├── features/        # Redux slices (auth, cart, products, wishlist, ui)
│   │   ├── i18n/            # Language configuration
│   │   └── components/
│   └── package.json
└── package.json
```

---

## ✦ Getting Started Locally

### Prerequisites
- Node.js 18+
- A MongoDB instance (local or [MongoDB Atlas](https://cloud.mongodb.com) free tier)

```bash
# Clone the repository
git clone https://github.com/NakS15/saree.git
cd saree

# Backend
cd backend
npm install
cp .env.example .env   # fill in Mongo URI, JWT secrets, etc. (see below)
npm run dev

# Frontend (in a separate terminal)
cd frontend
npm install
cp .env.example .env.local
npm start
```

The frontend runs at `http://localhost:3000` and proxies API calls to the
backend at `http://localhost:5000`.

### Seed demo data

```bash
cd backend
npm run seed
```

This creates demo accounts you can log in with immediately:

| Role | Email | Password |
|---|---|---|
| Admin | admin@sareebazaar.com | Admin@1234 |
| Vendor | vendor@sareebazaar.com | Vendor@1234 |
| Customer | user@sareebazaar.com | User@1234 |

---

## ✦ Environment Variables

The backend needs a `backend/.env` (see `backend/.env.example` for the full,
annotated list):

```bash
MONGO_URI=
JWT_SECRET=
JWT_REFRESH_SECRET=
CLIENT_URL=http://localhost:3000

# Optional but required for the related features to work:
SMTP_EMAIL=            # order/account emails
CLOUDINARY_CLOUD_NAME= # product image uploads
RAZORPAY_KEY_ID=       # checkout payments
```

The frontend needs a `frontend/.env.local`:

```bash
REACT_APP_API_URL=http://localhost:5000/api/v1
REACT_APP_RAZORPAY_KEY_ID=
```

---

## ✦ Deployment

- **Database**: [MongoDB Atlas](https://cloud.mongodb.com) free M0 cluster.
- **Backend**: any Node host (e.g. [Render](https://render.com)) — root
  directory `backend`, build `npm install`, start `npm start`.
- **Frontend**: any static host (e.g. [Vercel](https://vercel.com)) — root
  directory `frontend`, build `npm run build`, output `build`.
- Set `CLIENT_URL` on the backend to the deployed frontend URL for CORS, and
  configure the Razorpay webhook to point at
  `<backend-url>/api/v1/payments/webhook/razorpay`.

---

## ✦ Connect & Socials

- **GitHub**: [@NakS15](https://github.com/NakS15)
- **LinkedIn**: [in/nakul-bukkawar](https://www.linkedin.com/in/nakul-bukkawar-115a89204/)
- **Email**: [nakulbukkawar07@gmail.com](mailto:nakulbukkawar07@gmail.com)


---

## 📁 Project Structure
```
saree/
├── backend/
│   └── src/
│       ├── app.js          # Express app (all middleware + routes)
│       ├── server.js       # Entry point
│       ├── config/         # cloudinary, passport, logger, seeder
│       ├── controllers/    # auth, product, order, payment, admin
│       ├── middleware/     # auth, errorHandler, validator
│       ├── models/         # User, Vendor, Product, Order, Cart, Wishlist, Review, Category, Coupon
│       ├── routes/         # 11 route files
│       └── utils/          # sendEmail, sendSMS, shiprocket, apiFeatures
└── frontend/
    └── src/
        ├── components/     # Navbar, Footer, CartDrawer, ProductCard, ...
        ├── features/       # Redux slices (auth, cart, wishlist, ui, products)
        ├── pages/          # All page components
        ├── services/       # API service functions
        ├── store/          # Redux store
        ├── utils/          # helpers (formatPrice, formatDate, loadRazorpay)
        └── i18n/           # English + Hindi translations
```


---

## 📋 What's Done vs What's Left

### ✅ Already Written (Code Complete)
- Full Express REST API (auth, products, orders, payments, cart, wishlist, reviews, admin, vendor)
- All Mongoose models (User, Vendor, Product, Order, Cart, Wishlist, Review, Category, Coupon)
- Full React frontend (all pages, Redux, routing, Tailwind UI)
- JWT auth + refresh tokens + Google OAuth + Phone OTP flows
- Razorpay + COD payment controllers
- Shiprocket shipping integration
- Cloudinary image upload (with local disk fallback)
- Admin + Vendor dashboards
- i18n (English + Hindi)

### ⏳ What YOU Need to Provide (External Services)
| Service | Required? | Cost | Where to Sign Up |
|---|---|---|---|
| MongoDB Atlas | ✅ Yes (for prod) | Free tier available | atlas.mongodb.com |
| Cloudinary | For images | Free tier (25GB) | cloudinary.com |
| Razorpay | For online payments | Free (pay per txn) | razorpay.com |
| Gmail App Password | For emails | Free | myaccount.google.com |
| Twilio | For OTP SMS | Pay per SMS | twilio.com |
| Shiprocket | For shipping | Free to start | shiprocket.in |
| Render / Railway | For hosting backend | Free tier available | render.com |
| Vercel / Netlify | For hosting frontend | Free | vercel.com |

---

## 🚀 Phase-by-Phase Plan

---

### PHASE 1 — Run Locally (Right Now, FREE, ~30 mins)
*No external accounts needed. Just MongoDB locally.*

**1. Install MongoDB locally**
```bash
# macOS
brew tap mongodb/brew && brew install mongodb-community && brew services start mongodb-community
# Windows: download installer from mongodb.com/try/download/community
```

**2. Copy env and fill ONLY these 3 fields**
```bash
cd /Users/bti-000793/Downloads/saree/backend
cp .env.example .env
```
Open `backend/.env` — the JWT secrets already have placeholder values that work locally. You only need to verify:
```
NODE_ENV=development
PORT=5000
MONGO_URI=mongodb://localhost:27017/sareebazaar   ← works as-is with local MongoDB
```
Everything else (Cloudinary, Razorpay, etc.) is optional for Phase 1.

**3. Install and run**
```bash
# Terminal 1 — Backend
cd backend
npm install
npm run seed     # creates admin/vendor/customer accounts + sample products
npm run dev      # → http://localhost:5000

# Terminal 2 — Frontend
cd frontend
npm install
npm start        # → http://localhost:3000
```

**4. Test it works**
- Open http://localhost:3000
- Login: `admin@sareebazaar.com` / `Admin@1234`
- Browse products, add to cart — COD checkout works without Razorpay

---

### PHASE 2 — Add Images (FREE, ~15 mins)
*So product images can be uploaded and stored*

1. Sign up at **cloudinary.com** (free, no credit card)
2. Go to Dashboard → copy `Cloud Name`, `API Key`, `API Secret`
3. Add to `backend/.env`:
```
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```
4. Restart backend — image uploads now go to cloud instead of local disk

---

### PHASE 3 — Add Email (FREE with Gmail, ~10 mins)
*So order confirmations, password resets work*

1. Go to **myaccount.google.com** → Security → 2-Step Verification → App Passwords
2. Generate an App Password (select "Mail")
3. Add to `backend/.env`:
```
SMTP_EMAIL=your_gmail@gmail.com
SMTP_PASSWORD=xxxx xxxx xxxx xxxx    ← the 16-char app password (no spaces)
FROM_EMAIL=your_gmail@gmail.com
FROM_NAME=SareeBazaar
```

---

### PHASE 4 — Add Razorpay (FREE account, ~20 mins)
*For real UPI/card payments. Test mode is free.*

1. Sign up at **razorpay.com** (free, use test mode first)
2. Go to Settings → API Keys → Generate Test Key
3. Add to `backend/.env`:
```
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxx
RAZORPAY_WEBHOOK_SECRET=any_random_string_you_choose
```
4. Add to `frontend/.env.local` (create this file):
```
REACT_APP_API_URL=http://localhost:5000/api/v1
REACT_APP_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
```
> ⚠️ Test mode uses test cards. Switch to Live keys only when ready to accept real money.

---

### PHASE 5 — Deploy to the Internet (~1 hour)

#### 5a. Deploy Backend to Render (free tier)
1. Push code to GitHub
2. Go to **render.com** → New → Web Service → connect your repo
3. Set:
   - Root directory: `backend`
   - Build command: `npm install`
   - Start command: `npm start`
4. Add all your `.env` variables in Render's Environment tab
5. Your API will be at: `https://your-app.onrender.com`

#### 5b. Deploy Frontend to Vercel (free)
1. Go to **vercel.com** → New Project → import your repo
2. Set:
   - Root directory: `frontend`
   - Build command: `npm run build`
3. Add environment variable:
   - `REACT_APP_API_URL` = `https://your-app.onrender.com/api/v1`
4. Your site will be at: `https://your-app.vercel.app`

#### 5c. Switch MongoDB to Atlas (free 512MB)
1. Sign up at **atlas.mongodb.com**
2. Create free M0 cluster → Connect → copy connection string
3. Update `MONGO_URI` in Render environment variables

---

### PHASE 6 — Optional Add-Ons (When You Need Them)

| Feature | Service | When to add |
|---|---|---|
| SMS / OTP login | Twilio | When you want phone login |
| Shipping labels | Shiprocket | When you start fulfilling orders |
| Google login | Google Cloud Console | Nice-to-have social login |
| Custom domain | Any registrar | When going live publicly |
| Razorpay Live Mode | Razorpay KYC | When accepting real money |

---

## 🔑 Default Seeded Accounts
| Role | Email | Password |
|---|---|---|
| Admin | admin@sareebazaar.com | Admin@1234 |
| Vendor | vendor@sareebazaar.com | Vendor@1234 |
| Customer | user@sareebazaar.com | User@1234 |


A production-ready Indian saree marketplace with multi-vendor support, Razorpay payments, and admin panel.

---

## 🚀 Quick Start

### Prerequisites
- Node.js ≥ 18
- MongoDB (local or Atlas)
- npm or yarn

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env       # then fill in your values
npm run seed               # seed sample data
npm run dev                # starts on http://localhost:5000
```

### 2. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env.local # then fill in your values
npm start                  # starts on http://localhost:3000
```

---

## 🔑 Default Seeded Accounts

| Role     | Email                       | Password     |
|----------|-----------------------------|--------------|
| Admin    | admin@sareebazaar.com       | Admin@1234   |
| Vendor   | vendor@sareebazaar.com      | Vendor@1234  |
| Customer | user@sareebazaar.com        | User@1234    |

---

## 🔧 Environment Variables to Fill In

### Backend (`backend/.env`)
| Variable | Where to get it |
|---|---|
| `MONGO_URI` | [MongoDB Atlas](https://cloud.mongodb.com) or local |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | Any random 32+ char string |
| `CLOUDINARY_*` | [cloudinary.com](https://cloudinary.com) → Dashboard |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | [razorpay.com](https://razorpay.com) → Settings → API Keys |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay Dashboard → Webhooks |
| `SMTP_*` | Gmail → Settings → App Passwords |
| `TWILIO_*` | [twilio.com](https://twilio.com) → Console (optional) |
| `SHIPROCKET_*` | [shiprocket.in](https://shiprocket.in) → API (optional) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | [console.cloud.google.com](https://console.cloud.google.com) (optional) |

### Frontend (`frontend/.env.local`)
| Variable | Value |
|---|---|
| `REACT_APP_API_URL` | `http://localhost:5000/api/v1` |
| `REACT_APP_RAZORPAY_KEY_ID` | Same as backend `RAZORPAY_KEY_ID` |

---

## 📁 Project Structure

```
saree/
├── backend/
│   └── src/
│       ├── app.js              # Express app
│       ├── server.js           # Entry point
│       ├── config/             # DB, Cloudinary, Passport, Logger, Seeder
│       ├── controllers/        # Auth, Product, Order, Payment, Admin, ...
│       ├── middleware/         # Auth, Error handler, Validator
│       ├── models/             # User, Vendor, Product, Order, Cart, ...
│       ├── routes/             # All route files
│       └── utils/              # sendEmail, sendSMS, apiFeatures, shiprocket
└── frontend/
    └── src/
        ├── components/         # Layout, Product, UI components
        ├── features/           # Redux slices (auth, cart, wishlist, ui)
        ├── pages/              # All page components
        ├── services/           # API service functions
        ├── store/              # Redux store
        ├── utils/              # Helpers
        └── i18n/               # English + Hindi translations
```

---

## ✨ Features

- 🛍️ Multi-vendor marketplace
- 💳 Razorpay (UPI, Cards, Net Banking) + Cash on Delivery
- 📦 Shiprocket shipping integration
- 🔐 JWT auth with refresh tokens + Google OAuth + Phone OTP
- 🌐 i18n (English + Hindi)
- 📊 Vendor & Admin dashboards with analytics
- ⭐ Reviews with verified purchase badge
- 🏷️ Coupons with usage limits
- 📷 Cloudinary image upload
- 🔍 Full-text search with autocomplete

---

## 🚀 Launch Checklist

Work through these in order. Tick each box as you go. The code for items marked
*(built)* already exists; the rest needs you, an external account, or more work.

### A. Business basics
- [ ] Fill in your business details in `frontend/src/config/siteConfig.js` (legal name, support email/phone, address, GSTIN, grievance officer, jurisdiction). Until then the info pages show `[bracketed]` placeholders.
- [ ] Read all info pages (About, Contact, Shipping, Returns, FAQ, Privacy, Terms, Seller guidelines) and correct anything that does not match how you actually operate. *(built)*
- [ ] Have a lawyer review Privacy and Terms before launch.
- [ ] Register the business and GST (if required). Indian e-commerce rules require the policies above plus contact details and a grievance officer.

### B. Accounts and data
- [ ] **SPA rewrite on the Render frontend (critical)**: Render dashboard > frontend Static Site > **Redirects/Rewrites** > add a rule with Source `/*`, Destination `/index.html`, Action **Rewrite**. Without it every page except `/` shows a bare "Not Found" on reload or a shared link. Check with `curl -I https://<frontend>/wishlist` (expect 200).
- [ ] Push the latest commit so the live site has the info pages and seller/admin screens (`git push origin main`).
- [ ] Create your real admin (see "Operations cheat sheet" below). *(built: `npm run create-admin`)*
- [ ] Sign in as that admin on the live site; check Orders, Users, Categories and Vendors load.
- [ ] Remove the demo accounts, demo vendor and sample products. *(built: `npm run remove-demo`)*
- [ ] **Create the designer's account** (single-brand mode, see cheat sheet). She signs in and adds pieces from the seller dashboard; they go live immediately. *(built: `npm run create-designer`)*
- [ ] Put the designer's name and story in `siteConfig.designerName` and the About page (`frontend/src/pages/InfoPages.js`), and consider renaming the brand from "SareeBazaar" (`siteConfig.brand`, `frontend/public/index.html`).
- [ ] Rotate the MongoDB Atlas database password and update `MONGO_URI` in Render. Do this any time the password has been pasted anywhere.
- [ ] Delete any local files holding passwords (`~/render-backend-env.txt`, `~/atlas-seed-output.txt`).
- [ ] Create a MongoDB user with only `readWrite` on the `sareebazaar` database instead of `atlasAdmin`.

### C. Services
- [ ] **Email**: set `SMTP_HOST`, `SMTP_PORT`, `SMTP_EMAIL`, `SMTP_PASSWORD`, `FROM_NAME`, `FROM_EMAIL` on Render. Use a sending service on your own domain with SPF and DKIM. Without email, new customers cannot verify and cannot check out. Test by registering a new account.
- [ ] **Razorpay**: complete KYC, switch to live mode, set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` on Render and `REACT_APP_RAZORPAY_KEY_ID` on the frontend, register the webhook URL, then make a small real payment and refund it.
- [ ] **Shiprocket**: add live `SHIPROCKET_*` credentials and ship one real test order from the seller orders screen.
- [ ] **Cloudinary**: confirm photo upload works from the seller product form (not yet tested against live keys).
- [ ] Optional: paid SMS OTP (MSG91 or similar; India needs DLT registration) if you want phone verification.
- [ ] **Razorpay webhook (needed for payment recovery)**: in the Razorpay dashboard add `https://<backend>/api/v1/payments/webhook/razorpay`, subscribe to `payment.captured` and `order.paid`, and use the same secret as `RAZORPAY_WEBHOOK_SECRET`. Without it, a customer who pays and then closes the tab will not get an order. *(built: the order is created from the webhook, and the payment is auto-refunded if the item sold out meanwhile)*
- [ ] **Bot protection (optional)**: create a free Cloudflare Turnstile widget, then set `REACT_APP_TURNSTILE_SITE_KEY` (frontend, rebuild) and `TURNSTILE_SECRET_KEY` (backend). Login, register and forgot-password check it automatically when both are set. *(built)*
- [ ] Set your real social links in `siteConfig.social` (`frontend/src/config/siteConfig.js`); icons without a URL stay hidden in the footer. *(built)*
- [ ] Newsletter sign-ups are stored in the database. Export them with `npm run export-subscribers` (in `backend/`) for your mailing tool, and make sure every campaign includes an unsubscribe link (the app serves `/api/v1/newsletter/unsubscribe?email=...&token=...`; the token is an HMAC, so generate it with the app's helper). *(built)*
- [ ] If sellers uploaded KYC documents before this version, ask them to upload again: documents are now stored privately in the database and only the seller and admins can open them (Admin > Vendors). *(built)*

### D. Test like real users (on a phone and a desktop)
- [ ] Customer: register, verify email, browse, search, filter, add to cart, apply coupon, pay online, pay by COD, track, request a return.
- [ ] Seller: register as vendor, create the business profile, submit KYC, add a product with photos.
- [ ] Admin: approve the vendor, approve the product, approve a return.
- [ ] Check every page, including the info pages and the seller form, on a phone.

### E. Money and operations
- [ ] **Vendor payouts are not built.** Only needed when the marketplace is switched on (`MARKETPLACE=true`). Decide how sellers get paid (Razorpay Route or manual transfers) before onboarding other sellers. Commission is 10% (`siteConfig.commissionPercent`, `PLATFORM_COMMISSION_PERCENT`).
- [ ] Upgrade Render to a paid backend instance (the free one sleeps for ~1 minute when idle).
- [ ] Upgrade Atlas to a paid cluster with automated backups (the free M0 cluster pauses after ~60 days of inactivity, which already caused one outage).
- [ ] Add an uptime monitor (e.g. UptimeRobot) pointing at `<backend>/health`. Error tracking is built: add the Sentry keys (see "Error tracking" under G).
- [ ] Decide the Cash on Delivery limit for first orders (`COD_NEW_ACCOUNT_LIMIT`, default ₹5,000).
- [ ] **GST and seller compliance (CA / lawyer)**: GST TCS and income-tax TDS on marketplace sales, a signed seller agreement (commission, returns liability, KYC consent), and a CA review of the GST invoices (see "GST invoices" under G).
- [ ] **Returns logistics**: decide who arranges reverse pickup, who inspects returned items, and when refunds are released. The app only records the request and the admin approval.
- [ ] **High-value orders and fraud**: set a policy for expensive sarees (insurance, signature on delivery, address checks, manual review above some amount).
- [ ] **Staging**: create a second Render service and Atlas database for testing changes before they reach customers.
- [ ] **Backups**: after upgrading Atlas, do a restore drill once (restore a backup into a scratch cluster and check it).
- [ ] **Admin 2FA**: turn on two-factor sign-in for the Render, Atlas, Cloudflare, Razorpay, GitHub and email accounts. For the shop's own admin and designer logins, see "Two-factor sign-in" under G.
- [ ] **Soft launch**: invite 10 to 20 friends and 2 or 3 sellers first and watch orders, emails and errors for a week before announcing publicly.

### F. Domain, Cloudflare and search
- [ ] Buy a domain.
- [ ] Add the domain to a free Cloudflare account and change the registrar's nameservers to Cloudflare's.
- [ ] Add DNS records for the frontend (and optionally `api.` for the backend) pointing at the Render addresses, proxy (orange cloud) on. Set SSL/TLS to **Full (strict)**.
- [ ] Add the custom domains inside Render for each service.
- [ ] Add a Cloudflare rule to **bypass cache for `/api/*`**.
- [ ] Update `CLIENT_URL` (backend) and `REACT_APP_API_URL` (frontend, must end in `/api/v1`), then redeploy both. The frontend value is baked in at build time, so it needs a rebuild.
- [ ] If the API is proxied through Cloudflare there are two proxy hops: change `app.set('trust proxy', 1)` in `backend/src/app.js` to the right hop count, or the rate limiter will treat all visitors as one IP.
- [ ] **Sitemap rewrite on the Render frontend**: in the same Redirects/Rewrites screen add, *above* the `/*` rule, Source `/sitemap.xml` → Destination `https://<backend>/sitemap.xml`, Action **Rewrite**. Check that `https://<frontend>/sitemap.xml` shows XML. If Render refuses an external destination, instead submit `https://<backend>/sitemap.xml` in Search Console and change the `Sitemap:` line in `frontend/public/robots.txt`. *(built: the backend generates the sitemap from live products, categories and sellers)*
- [ ] Add a `sitemap.xml` (generated from categories and products) and reference it in `frontend/public/robots.txt`. *(built; update the domain in robots.txt when you move to your own domain)*
- [ ] Per-page titles, descriptions, share images and product structured data (price, stock, rating). *(built: `frontend/src/utils/useSEO.js`. Google renders the JavaScript; if you later need search engines other than Google/Bing, consider pre-rendering)*
- [ ] Set up **Google Merchant Center** for free Google Shopping listings: add the feed URL `https://<backend>/feeds/google-merchant.xml` (scheduled fetch, daily), fill in your shipping and returns policies, and fix any item warnings it reports. *(built: the feed)*
- [ ] Set up **Google Search Console** (add the domain, verify with a DNS record, submit the sitemap) and **Bing Webmaster Tools** (import from Search Console).

### G. After launch
- [ ] **Analytics**: create a Google Analytics 4 property and/or a Meta Pixel, then set `REACT_APP_GA_ID` (e.g. `G-XXXXXXX`) and/or `REACT_APP_META_PIXEL_ID` on the frontend and rebuild. A cookie banner appears automatically and nothing loads until the visitor accepts. Page views, product views, add to cart, checkout and purchases are tracked. *(built)*
- [ ] **Advertising (when you want to promote; everything is built and stays off until the IDs are set)**:
  1. **Google Ads conversions**: in Google Ads > Goals > Conversions > New > Website > add manually, category *Purchase*, value *use different values*, count *Every*. Under *Tag setup > Install the tag yourself* note the ID `AW-XXXXXXXXX` and the conversion label. Set `REACT_APP_GOOGLE_ADS_ID` and `REACT_APP_GOOGLE_ADS_PURCHASE_LABEL` on the frontend and rebuild. Link Google Ads to Merchant Center (Merchant Center > Settings > Linked accounts) to run Shopping ads from the same feed.
  2. **Meta Pixel and Conversions API**: in Meta Events Manager create a Pixel (`REACT_APP_META_PIXEL_ID` on the frontend). Then Settings > Conversions API > *Generate access token*, and on the backend set `META_PIXEL_ID` (same number) and `META_CAPI_TOKEN`. Purchases are then also reported from the server (hashed email/phone, only for visitors who accepted cookies) and matched to the browser event, so each order counts once. To check, set `META_CAPI_TEST_CODE` from Events Manager > Test events, place a test order, then remove it.
  3. **Meta catalogue for product ads**: Commerce Manager > Catalogue > Data sources > Data feed > Scheduled feed > `https://<backend>/feeds/google-merchant.xml` (daily). Connect the catalogue to the Pixel so Advantage+ catalogue ads can show people the sarees they looked at.
  4. **Tag every link you share** so Admin > Dashboard > *Sales by Source* shows what sells: add `?utm_source=instagram&utm_medium=social&utm_campaign=diwali-drop` (use `paid_social` for ads, `whatsapp`, `influencer`, `email` etc. as the medium, and a campaign name per promotion). Untagged visits from Google, Instagram and other sites are recognised automatically; typed-in visits show as *direct*. *(built)*
- [ ] **Reminder emails** run every 15 minutes inside the backend: abandoned cart (after 1 hour and 1 day), wishlist price drops (3% or more) and restocks, and a review request 3 days after delivery. They need working SMTP and a backend that doesn't sleep (paid Render instance). Customers can switch them off from any reminder or their profile. If you ever run more than one backend instance, set `DISABLE_JOBS=true` on all but one. *(built)*
- [ ] **Gift wrap**: shoppers can add gift wrap (₹50 per saree, `GIFT_WRAP_PRICE`) with an optional note. Sellers see "Gift wrap" and the note on their orders and new-order email; agree with them on wrapping material and who keeps the fee. *(built)*
- [ ] **Drops**: the designer creates a drop in Seller dashboard > Drops (name, story, cover image, launch time, optional early access) and ticks the pieces in it. Those pieces stay hidden until launch and go live automatically (checked every 30 seconds). Shoppers see a countdown on /drops and the home page and can join the waitlist; everyone on it is emailed at launch, and at early access if set. Needs SMTP for the emails and a backend that doesn't sleep (paid Render) so launches happen on time. *(built)*
- [ ] **Loyalty points and referrals**: 2% back on delivered orders, points can pay up to 20% of the sarees in an order, invited friends get 200 points and the inviter gets 200 when the friend's first order is delivered (1 point = ₹1). Change with `LOYALTY_EARN_PERCENT`, `LOYALTY_MAX_REDEEM_PERCENT`, `REFERRAL_FRIEND_POINTS`, `REFERRAL_REFERRER_POINTS`, or switch off with `LOYALTY_ENABLED=false`. Points are a cost to you: check the numbers with your CA and mention them in the Terms. *(built)*
- [ ] **WhatsApp order updates** (optional, needs a WhatsApp Business account):
  1. In Meta Business Suite create a WhatsApp Business account and add a phone number that is not already on WhatsApp.
  2. In WhatsApp Manager > Message templates create three **Utility** templates in English, then wait for approval:
     - `order_confirmed`: "Hi {{1}}, thank you for your order {{2}} of {{3}}. We will message you when it ships."
     - `order_shipped`: "Hi {{1}}, your order {{2}} is on its way. Track it here: {{3}}"
     - `order_delivered`: "Hi {{1}}, your order {{2}} has been delivered. We hope you love it."
  3. In Meta for Developers > your app > WhatsApp > API setup, note the **Phone number ID** and create a **permanent access token** (System user in Business settings).
  4. On the backend set `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` (template names can be changed with `WHATSAPP_TEMPLATE_ORDER_CONFIRMED`, `..._SHIPPED`, `..._DELIVERED`). On the frontend set `REACT_APP_WHATSAPP=true` and rebuild; the opt-in box then appears at checkout. Messages only go to customers who tick it. *(built)*
- [ ] **Guest cart**: shoppers can add to cart without an account; it merges into their account when they sign in at checkout. *(built)*
- [ ] **GST invoices**: every order gets a tax invoice number (`INV/2026-27/00001`, consecutive per financial year, April to March). Customers download it from the order page, the designer from Seller > Orders; it opens as a printable page (Print / Save as PDF). Set `BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_STATE` (e.g. `Maharashtra`) and `BUSINESS_GSTIN` on the backend; same-state deliveries show CGST + SGST, others IGST. **Ask your CA to check** the GST rate (`GST_RATE`, default 5), the HSN codes (silk 5007, cotton 5208, synthetics 5407, otherwise `DEFAULT_HSN`), and how discounts, points, gift wrap and shipping are taxed. Credit notes for returns are not built: issue them by hand for now. *(built)*
- [ ] **Two-factor sign-in**: in Profile > Security, the admin and the designer should turn on two-factor sign-in with an authenticator app (Google/Microsoft Authenticator, 1Password) and keep the 8 recovery codes somewhere safe. To make it compulsory for admin tools set `REQUIRE_2FA_ROLES=admin` (or `admin,vendor`) on the backend, *after* turning it on for those accounts. Optionally set `TWO_FACTOR_KEY` (32+ random characters) so authenticator secrets are encrypted with their own key; changing it later switches off everyone's 2FA. *(built)*
- [ ] **Error tracking (Sentry, free plan)**: create a project at sentry.io (platform: Node.js for the backend, React for the site; one project each or one shared), copy the DSN, set `SENTRY_DSN` on the backend and `REACT_APP_SENTRY_DSN` on the frontend (then *Clear build cache & deploy*). Server errors, crashes, failed background jobs and site crashes are reported, without cookies, passwords or form contents. In Sentry > Alerts, turn on email alerts for new issues. *(built)*
- [ ] **Browser walkthrough in CI**: every push runs `e2e/walkthrough.js` in Chrome against a freshly seeded database (guest, shopper, mobile, designer, admin, two-factor, drops). If it fails, open the run in GitHub > Actions and download *walkthrough-screenshots*. *(built)*
- [ ] Update react-router, i18next and zod when a safe upgrade window exists (advisories are low-exposure).

---

## 🧭 Operations Cheat Sheet

**Never paste database passwords, API keys or secrets into chats, screenshots or commits.**
Use a hidden prompt so they stay out of shell history. These examples are for macOS `zsh`.

**Create the real admin** (password: 12+ characters, letters and numbers):

```bash
cd backend
read -s "PW?Admin password: " && echo
ADMIN_EMAIL='you@yourdomain.com' ADMIN_PASSWORD="$PW" MONGO_URI='<your Atlas connection string>' npm run create-admin
unset PW
```

**Create the designer's seller account** (single-brand mode; use a different email from the admin):

```bash
cd backend
read -s "PW?Designer password: " && echo
DESIGNER_EMAIL='designer@yourdomain.com' DESIGNER_PASSWORD="$PW" DESIGNER_NAME='Her Name' BRAND_NAME='Label Name' MONGO_URI='<your Atlas connection string>' npm run create-designer
unset PW
```

**Single brand vs marketplace:** by default the site is one designer's label: no seller sign-ups, no seller names or storefronts, no KYC, and her products publish without admin approval. To open it to other sellers later, set `MARKETPLACE=true` on the backend and `REACT_APP_MARKETPLACE=true` on the frontend (rebuild), then build vendor payouts first.

**Remove demo accounts, the demo vendor and its products:**

```bash
cd backend
CONFIRM=yes MONGO_URI='<your Atlas connection string>' npm run remove-demo
```

**Seed sample data** (only on a database you are happy to wipe; it deletes users, vendors, categories and products first, prints random demo passwords for non-local databases, and refuses to run with `NODE_ENV=production`):

```bash
cd backend
MONGO_URI='<your Atlas connection string>' npm run seed
```

**Backend environment variables on Render** (`NODE_ENV=production` is required in production):

| Variable | Notes |
|---|---|
| `MONGO_URI` | Atlas string with the database name, e.g. `.../sareebazaar?retryWrites=true&w=majority` |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET` | Different random values, 32+ characters each (`openssl rand -hex 32`). The server refuses to start otherwise. |
| `JWT_EXPIRE`, `JWT_REFRESH_EXPIRE`, `COOKIE_EXPIRE_DAYS` | `15m`, `7d`, `7` |
| `CLIENT_URL` | Exact frontend URL, no trailing slash (used for CORS and email links) |
| `SMTP_*`, `FROM_NAME`, `FROM_EMAIL` | Email sending |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Payments |
| `CLOUDINARY_*` | Product and KYC image uploads |
| `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_BASE_URL` | Shipping |
| `COD_NEW_ACCOUNT_LIMIT` | Optional, default 5000 |
| `SITE_URL` | Optional. Public storefront address used in sitemaps, feeds and emails once you have your own domain (defaults to `CLIENT_URL`) |
| `GIFT_WRAP_PRICE` | Optional gift wrap price per saree (default 50) |
| `MARKETPLACE` | Leave unset for a single designer's label. `true` reopens seller sign-ups and product approval (frontend needs `REACT_APP_MARKETPLACE=true` too) |
| `LOYALTY_ENABLED`, `LOYALTY_EARN_PERCENT`, `LOYALTY_MAX_REDEEM_PERCENT`, `REFERRAL_FRIEND_POINTS`, `REFERRAL_REFERRER_POINTS` | Optional loyalty settings (defaults on, 2, 20, 200, 200) |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Optional. Turn on WhatsApp order updates (see checklist) |
| `DISABLE_JOBS` | Optional. `true` stops the reminder email and drop launch jobs on this instance |
| `BRAND_NAME` | Optional. Shop name used in emails, SMS and feeds (default `SareeBazaar`). See "Rename the brand" |
| `BUSINESS_LEGAL_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_STATE`, `BUSINESS_GSTIN` | Printed on GST invoices. `BUSINESS_STATE` decides CGST+SGST vs IGST |
| `GST_RATE`, `DEFAULT_HSN` | Optional, default `5` and `5407`. Check with your CA |
| `REQUIRE_2FA_ROLES` | Optional, e.g. `admin` or `admin,vendor`: those accounts must turn on two-factor sign-in before using their dashboards |
| `TWO_FACTOR_KEY` | Optional. Encrypts authenticator secrets (defaults to `JWT_SECRET`). Changing it switches off everyone's 2FA |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT` | Optional. Error tracking |
| `META_PIXEL_ID`, `META_CAPI_TOKEN` | Optional. Meta Conversions API (server-side purchase events); `META_CAPI_TEST_CODE` only while testing |
| `TURNSTILE_SECRET_KEY` | Optional. Enables the Cloudflare Turnstile bot check on login/register/forgot-password |

**Frontend environment variables on Render:** `REACT_APP_API_URL=https://<backend>/api/v1` (must include `/api/v1`) `REACT_APP_RAZORPAY_KEY_ID` and optionally `REACT_APP_TURNSTILE_SITE_KEY`, `REACT_APP_GA_ID`, `REACT_APP_GOOGLE_ADS_ID` and `REACT_APP_GOOGLE_ADS_PURCHASE_LABEL` (Google Ads purchase conversions), `REACT_APP_META_PIXEL_ID`, `REACT_APP_SITE_URL` (your own domain, for canonical links), `REACT_APP_WHATSAPP=true` (shows the WhatsApp opt-in at checkout), `REACT_APP_BRAND_NAME` (shop name on the site), `REACT_APP_SENTRY_DSN` (error tracking). Changing any of them needs **Manual Deploy → Clear build cache & deploy** because they are baked in at build time.

**Rename the brand:** set `BRAND_NAME` on the backend and `REACT_APP_BRAND_NAME` on the frontend (the logo splits two-tone at the last capital letter, e.g. `MeeraWeaves` → MEERA·WEAVES). Also edit the name in `frontend/public/index.html` (title and share tags) and the business details in `frontend/src/config/siteConfig.js`, then clear build cache & deploy.

**Run the automated tests** (needs a local MongoDB; uses the separate database `sareebazaar_test`, set `MONGO_URI_TEST` to change it). The same tests run on every push through GitHub Actions (`.github/workflows/ci.yml`):

```bash
cd backend && npm test
```

**Run the browser walkthrough locally** (what CI runs; needs Google Chrome and a local MongoDB; uses a throwaway database `sareebazaar_e2e`):

```bash
npm install --no-save --legacy-peer-deps playwright-core@1
MONGO_URI=mongodb://127.0.0.1:27017/sareebazaar_e2e npm run seed --workspace backend
# terminal 1: API on 5001
MONGO_URI=mongodb://127.0.0.1:27017/sareebazaar_e2e PORT=5001 NODE_ENV=test CLIENT_URL=http://localhost:3001 DISABLE_JOBS=true RATE_LIMIT_MAX=100000 AUTH_RATE_LIMIT_MAX=1000 SENSITIVE_RATE_LIMIT_MAX=1000 node backend/src/server.js
# terminal 2: site on 3001, then the walkthrough (screenshots in e2e/shots)
CI=true BUILD_PATH=/tmp/e2e-build REACT_APP_API_URL=http://localhost:5001/api/v1 npm run build --workspace frontend
node e2e/serve.js /tmp/e2e-build 3001 & BASE=http://localhost:3001 node e2e/walkthrough.js
```

**Export newsletter subscribers** to `subscribers.csv`:

```bash
cd backend
MONGO_URI='<your Atlas connection string>' npm run export-subscribers
```

**Redeploy:** Render → the service → **Manual Deploy → Deploy latest commit**. Saving environment variables or pushing to `main` also redeploys.

**Gotchas that have already bitten us**
- A paused Atlas free cluster makes the backend fail with `querySrv ENOTFOUND`. Resume it in Atlas and check Network Access allows Render (`0.0.0.0/0`).
- A frontend built with `REACT_APP_API_URL` missing `/api/v1` shows no categories or products (every API call 404s).
- The API's rate limit (default 100 requests / 15 min / IP) can be hit by development reloads and surfaces as a CORS error; set `RATE_LIMIT_MAX` higher in local `.env`.

---

## 🤖 Prompt for Continuing With an AI Assistant

Copy everything in the block below into a new chat with a coding assistant
that can read this repository, then add your request after the last line.

```text
You are helping me finish and launch SareeBazaar, a multi-vendor saree marketplace
in this repository (React 18 + Redux Toolkit + Tailwind frontend, Node/Express +
MongoDB (Mongoose) backend, deployed on Render with MongoDB Atlas). Read README.md
first, especially "Launch Checklist" and "Operations Cheat Sheet".

Current state
- Frontend: frontend/ (CRA). Design is an "upscale modern heritage" look: ivory/ink/oxblood/brass palette, Cormorant Garamond + Jost fonts, square corners (see frontend/tailwind.config.js and src/index.css).
- Backend: backend/src (controllers, routes, models, middleware, utils, config).
- Business details and policy numbers live in frontend/src/config/siteConfig.js.
- The site currently runs as a single designer's label (her limited drops). Multi-seller marketplace code is kept but switched off: `MARKETPLACE` (backend) and `REACT_APP_MARKETPLACE` (frontend) must both be "true" to reopen seller sign-ups, seller names/storefronts, KYC and product approval.
- Info pages are in frontend/src/pages/InfoPages.js; seller screens in frontend/src/pages/vendor; admin screens in frontend/src/pages/admin.
- Already done (do not redo): security hardening (order ownership checks, field allow-lists, validated cart quantities, server-side prices/stock, Razorpay amount/user binding and replay protection, admin-approved returns, hashed and rate-limited OTPs, production secret checks, trust proxy, strict CORS), verified email or phone required before ordering, COD limits for first orders, email verification codes, seller/admin screens, info pages, SEO basics (favicon, meta, robots.txt), Node 20 pin, scripts create-admin / remove-demo / seed / export-subscribers; payment recovery (PendingPayment record plus signed Razorpay webhook creates the order if the browser never confirms, idempotent, auto-refund if stock ran out); order, shipping and seller emails (backend/src/utils/notify.js); private KYC documents (stored in the database, owner/admin only, magic-byte checked); privacy-trimmed public seller storefront; newsletter sign-up with signed unsubscribe links; optional Cloudflare Turnstile on auth forms; automated backend tests (Jest + supertest in backend/tests) and a GitHub Actions workflow; personalised "Picked for you" suggestions (backend/src/utils/recommendations.js); guest cart merged at sign-in; per-page SEO + product structured data (frontend/src/utils/useSEO.js), sitemap, Google Merchant feed and share-preview links (backend/src/routes/seo.routes.js); reminder emails job (backend/src/jobs/reminders.js) with signed opt-out; gift wrap per saree with note (backend/src/config/giftWrap.js); GA4 + Meta Pixel behind a cookie consent banner (frontend/src/utils/analytics.js); right-sized WebP/AVIF images (imgUrl in frontend/src/utils/helpers.js); typo-tolerant search with saree spelling variants (backend/src/utils/fuzzySearch.js); seller analytics page (vendor/AnalyticsPage.js, getVendorAnalytics); loyalty points and referrals (backend/src/utils/loyalty.js, PointsTransaction model, /rewards page); WhatsApp order updates via Meta Cloud API with checkout opt-in (backend/src/utils/sendWhatsApp.js); Drops with countdown, waitlist, early access and auto-launch (Drop/DropSignup models, backend/src/utils/drops.js, routes/drop.routes.js, pages /drops and /vendor/drops) and "Only N left"/"Sold out" labels.
- Also done: shop name as one setting (BRAND_NAME / REACT_APP_BRAND_NAME, BrandMark component, backend/src/config/brand.js); GST tax invoices (backend/src/utils/invoice.js, Counter model for atomic order and invoice numbers, GET /orders/:id/invoice); two-factor sign-in with authenticator apps and recovery codes (backend/src/utils/totp.js, /auth/2fa/*, TwoFactorCard, optional REQUIRE_2FA_ROLES); Sentry error tracking (backend/src/config/errorTracking.js, frontend/src/utils/errorTracking.js, ErrorBoundary); browser walkthrough in CI (e2e/walkthrough.js, job browser-walkthrough in .github/workflows/ci.yml); advertising: Google Ads purchase conversions and Pixel eventIDs (frontend/src/utils/analytics.js), Meta Conversions API (backend/src/utils/metaCapi.js), campaign source captured on arrival and saved on orders (frontend/src/utils/attribution.js, backend/src/utils/attribution.js, Order.attribution) with "Sales by Source" on the admin dashboard.
- Known gaps: vendor payouts are not built (only needed if the marketplace is switched on); GST credit notes for returns are not built; drop launch emails only (no WhatsApp for drops yet); finishing services (fall & pico, blouse stitching) were deliberately left out, as fittings are better handled by customers' own tailors (gift wrap is offered); Cloudinary uploads untested with live keys; WhatsApp untested with a live account; Sentry untested with a live DSN; phone OTP signup cannot create new accounts (a user needs an email); no frontend unit tests (the browser walkthrough covers the main journeys).

Rules
- Never ask me to paste passwords, API keys or database connection strings into the chat. For anything needing a secret, give me a command that prompts me locally (for example `read -s`) and tell me to type it in my own terminal.
- Confirm with me before pushing to git, deploying, or running anything destructive against a database.
- Test changes before reporting them done: run `CI=true npm run build` in frontend, and check backend behaviour with API calls against a local database. Report what you tested and what you could not test.
- Keep changes focused; do not refactor unrelated code. Do not create documentation files unless I ask.
- When something depends on a third-party dashboard (Render, Atlas, Cloudflare, Razorpay, Shiprocket, Google Search Console), give me exact click-by-click steps.

My request:
```

**Example requests to add after the prompt**
- "Build GST credit notes for returns."
- "Design and build vendor payouts using Razorpay Route."
- "Set up an uptime check, and tell me what to click."
- "Adjust the backend for Cloudflare in front of Render, and walk me through the DNS setup."
- "Write automated tests for checkout, returns and the seller approval flow."
- "Walk me through the next unchecked item in the Launch Checklist."
