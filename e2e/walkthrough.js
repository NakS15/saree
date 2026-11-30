// Headless browser walkthrough of the main shopper, designer and admin journeys against a freshly seeded database.
// Run: BASE=http://localhost:3000 node e2e/walkthrough.js   (see README "Browser walkthrough"). Exits 1 if any step fails.
// Every step is time-boxed. It leaves the data as it found it, apart from carts, wishlists and a drop waitlist signup.
const { chromium, devices } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const totp = require('../backend/src/utils/totp');

const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS_DIR || path.join(__dirname, 'shots');
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
let shotNo = 0;
let productName = '';

async function session(browser, label, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 }, ...opts });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(`JS error: ${e.message.slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 160)}`); });
  page.on('response', (r) => {
    const u = r.url();
    if (r.status() >= 400 && u.includes('/api/') && !u.includes('/auth/refresh-token')) problems.push(`API ${r.status()} ${r.request().method()} ${u.replace(/^https?:\/\/[^/]+/, '')}`);
  });
  page.on('requestfailed', (r) => { if (/\.(png|jpe?g|webp|svg)|unsplash/.test(r.url())) problems.push(`image failed: ${r.url().slice(0, 90)}`); });

  const step = async (name, fn) => {
    problems.length = 0;
    const t = Date.now();
    let status = 'PASS', note = '';
    try {
      note = (await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('step timed out (20s)')), 20000))])) || '';
    } catch (e) { status = 'FAIL'; note = e.message.split('\n')[0].slice(0, 200); }
    const notFound = await page.locator('text=Page not found').count().catch(() => 0);
    if (notFound && !name.includes('404')) { status = 'FAIL'; note = `shows "Page not found" ${note}`; }
    const shot = `${String(++shotNo).padStart(2, '0')}-${label}-${name.replace(/[^a-z0-9]+/gi, '_').slice(0, 40)}.png`;
    await page.screenshot({ path: `${SHOTS}/${shot}` }).catch(() => {});
    const issues = [...new Set(problems)];
    if (status === 'PASS' && issues.some((p) => p.startsWith('JS error') || / 5\d\d /.test(p))) status = 'WARN';
    results.push({ label, name, status, note, issues, ms: Date.now() - t, shot });
    console.log(`[${status}] ${label} > ${name} (${Date.now() - t}ms) ${note}${issues.length ? '\n        ' + issues.join('\n        ') : ''}`);
  };

  const go = async (path) => {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  };
  const login = async (email, password) => {
    await go('/login');
    await page.fill('input[type=email]', email);
    await page.fill('input[placeholder="Enter password"]', password);
    await page.click('button[type=submit]');
    await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 10000 });
  };
  const visit = (path, expectText) => async () => {
    await go(path);
    if (expectText) await page.getByText(expectText, { exact: false }).first().waitFor({ timeout: 8000 });
  };
  return { ctx, page, step, go, login, visit };
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true });

  // ─── Guest ───────────────────────────────────────────────────────────────
  {
    const { ctx, page, step, go, visit } = await session(browser, 'guest');
    await step('home', async () => { await go('/'); return `${await page.locator('a[href^="/products/"]').count()} product links`; });
    await step('products list', async () => {
      await go('/products');
      await page.locator('a[href^="/products/"]').first().waitFor();
      return `${await page.locator('a[href^="/products/"]').count()} product links`;
    });
    await step('filter by category nav', async () => {
      await go('/');
      await page.getByRole('link', { name: /^silk$/i }).first().click();
      await page.locator('a[href^="/products/"]').first().waitFor();
      return `url ${new URL(page.url()).pathname}, ${await page.locator('a[href^="/products/"]').count()} product links`;
    });
    await step('product detail', async () => {
      await go('/products');
      await page.locator('a[href^="/products/"]').first().click();
      await page.getByRole('button', { name: /add to cart/i }).first().waitFor();
      return new URL(page.url()).pathname;
    });
    await step('product page SEO tags', async () => {
      await page.waitForFunction(() => document.getElementById('ld-json'), null, { timeout: 8000 });
      const seo = await page.evaluate(() => ({
        title: document.title,
        desc: document.querySelector('meta[name="description"]')?.content,
        canonical: document.querySelector('link[rel="canonical"]')?.href,
        ld: JSON.parse(document.getElementById('ld-json').textContent),
      }));
      if (!seo.title.includes(seo.ld.name)) throw new Error(`title "${seo.title}" lacks product name`);
      if (seo.ld.offers?.priceCurrency !== 'INR' || !seo.ld.offers.price) throw new Error('missing price data');
      if (!seo.canonical.includes('/products/')) throw new Error(`canonical ${seo.canonical}`);
      return seo.title;
    });
    await step('category page title', async () => {
      await go('/category/silk-sarees');
      await page.waitForFunction(() => /Silk/i.test(document.title), null, { timeout: 8000 });
      return await page.title();
    });
    await step('search overlay', async () => {
      await go('/');
      await page.getByRole('button', { name: 'Search' }).first().click();
      await page.keyboard.type('silk');
      await page.waitForTimeout(1500);
      return `${await page.getByText(/silk/i).count()} matches on screen`;
    });
    await step('misspelt search still finds sarees', async () => {
      await go('/products?q=kanjeevaram');
      await page.getByText(/Showing results for/).waitFor();
      const n = await page.locator('a[href^="/products/"]').count();
      if (!n) throw new Error('no results for kanjeevaram');
      const found = await page.getByText(/sarees found/).innerText();
      if (!found.startsWith('1 ')) throw new Error(`expected 1 result, page says "${found}"`);
      return `${n} result link(s)`;
    });
    await step('heart while logged out -> login', async () => {
      await go('/products');
      const card = page.locator('a[href^="/products/"]').first();
      await card.hover();
      await page.getByRole('button', { name: 'Toggle wishlist' }).first().click();
      await page.waitForURL(/\/login/, { timeout: 8000 });
    });
    for (const p of ['about', 'contact', 'shipping', 'returns', 'faqs', 'privacy', 'terms', 'seller-guidelines'])
      await step(`info /${p}`, visit(`/${p}`));
    await step('invite link shows welcome note on sign-up', async () => {
      await go('/?ref=ABC123');
      await go('/register');
      await page.getByText('A friend invited you').waitFor();
    });
    await step('unknown url shows 404 page', async () => { await go('/no-such-page'); await page.getByText('Page not found').waitFor(); });
    await step('single brand: no seller sign-up anywhere', async () => {
      await go('/');
      for (const t of ['Apply to Sell', 'Become a Vendor', 'Sell on SareeBazaar', 'KYC verified vendors']) {
        if (await page.getByText(t).count()) throw new Error(`home still shows "${t}"`);
      }
      await go('/register');
      if (await page.getByText('Seller', { exact: true }).count()) throw new Error('register page offers a Seller option');
      await go('/seller-guidelines');
      await page.waitForURL(/\/about/);
      await go('/products');
      await page.locator('a[href^="/products/"]').first().click();
      await page.getByRole('button', { name: /add to cart/i }).first().waitFor();
      if (await page.getByText('Seller Info').count()) throw new Error('product page shows Seller Info');
    });
    await step('guest add to cart (no sign-in)', async () => {
      await go('/products');
      await page.locator('a[href^="/products/"]').first().click();
      await page.getByRole('button', { name: /add to cart/i }).first().click();
      await page.waitForTimeout(1200);
      if (page.url().includes('/login')) throw new Error('sent to sign-in instead of adding');
      return (await page.locator('.Toastify__toast').allInnerTexts()).join(' | ').slice(0, 60);
    });
    await step('guest cart survives reload', async () => {
      await go('/cart');
      if (await page.getByText(/your cart is empty/i).count()) throw new Error('guest cart is empty');
    });
    await step('guest checkout -> sign in -> back at checkout with items', async () => {
      await go('/checkout');
      await page.waitForURL(/\/login\?redirect=/);
      await page.fill('input[type=email]', 'user@sareebazaar.com');
      await page.fill('input[placeholder="Enter password"]', 'User@1234');
      await page.click('button[type=submit]');
      await page.waitForURL(/\/checkout/);
      await page.getByText(/address/i).first().waitFor();
      await page.waitForTimeout(1500);
      if (!page.url().includes('/checkout')) throw new Error(`bounced to ${new URL(page.url()).pathname}`);
      const left = await page.evaluate(() => localStorage.getItem('guestCart'));
      if (left) throw new Error('guest cart not cleared after merge');
    });
    await step('protected /orders -> login', async () => { await page.evaluate(() => localStorage.clear()); await go('/orders'); await page.waitForURL(/\/login/); });
    await ctx.close();
  }

  // ─── Customer ────────────────────────────────────────────────────────────
  {
    const { ctx, page, step, go, login, visit } = await session(browser, 'customer');
    await step('login form', () => login('user@sareebazaar.com', 'User@1234'));
    const clientNav = (path) => page.evaluate((p) => { window.history.pushState({}, '', p); window.dispatchEvent(new PopStateEvent('popstate')); }, path);
    await step('cart loads after sign-in (no reload)', async () => {
      await clientNav('/cart');
      await page.waitForTimeout(1500);
      if (await page.getByText(/your (cart|bag) is empty/i).count()) throw new Error('cart shows empty right after signing in');
    });
    await step('add to wishlist from card', async () => {
      await go('/products');
      const card = page.locator('a[href^="/products/"]').first();
      productName = (await card.locator('h3, h2, p').first().innerText().catch(() => '')).trim();
      await card.hover();
      const heart = page.getByRole('button', { name: 'Toggle wishlist' }).first();
      await heart.click();
      await page.waitForTimeout(1500);
      const toast = await page.locator('.Toastify__toast').allInnerTexts();
      if (toast.join(' ').includes('Removed')) { await heart.click(); await page.waitForTimeout(1500); }
      return `toast: ${toast.join(' | ').slice(0, 60)}`;
    });
    await step('wishlist page via navbar (no reload)', async () => {
      await page.getByRole('link', { name: 'Wishlist' }).first().click();
      await page.waitForURL(/\/wishlist/);
      await page.waitForTimeout(1500);
      const n = await page.locator('a[href^="/products/"]').count();
      if (!n) throw new Error('wishlist page is empty after adding');
      return `${n} item(s)`;
    });
    await step('wishlist header stays still on scroll', async () => {
      const h0 = await page.locator('header').first().boundingBox();
      const doc0 = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.mouse.wheel(0, 400); await page.waitForTimeout(800);
      const h1 = await page.locator('header').first().boundingBox();
      const doc1 = await page.evaluate(() => document.documentElement.scrollHeight);
      const title = await page.getByText('My Wishlist').first().boundingBox();
      if (h0.height !== h1.height || doc0 !== doc1) throw new Error(`header ${h0.height}->${h1.height}, page ${doc0}->${doc1}`);
      return `header ${h1.height}px, title y=${Math.round(title?.y)}`;
    });
    await step('wishlist after reload', async () => {
      await page.reload({ waitUntil: 'networkidle' }).catch(() => {});
      const n = await page.locator('a[href^="/products/"]').count();
      if (!n) throw new Error('empty after reload');
      return `${n} item(s)`;
    });
    await step('add to cart from product page', async () => {
      await go('/products');
      await page.locator('a[href^="/products/"]').first().click();
      await page.getByRole('button', { name: /add to cart/i }).first().click();
      await page.waitForTimeout(1500);
      return (await page.locator('.Toastify__toast').allInnerTexts()).join(' | ').slice(0, 80);
    });
    await step('add with gift wrap', async () => {
      await go('/products');
      await page.locator('a[href^="/products/"]').first().click();
      await page.getByLabel(/Gift wrap this saree/).check();
      await page.getByPlaceholder('Gift message (optional)').fill('Happy Diwali');
      await page.getByRole('button', { name: /add to cart/i }).first().click();
      await page.waitForTimeout(1500);
      await go('/cart');
      return await page.getByText(/Gift wrapped \(\+₹50\): .Happy Diwali/).first().innerText();
    });
    await step('cart quantity change keeps product details', async () => {
      await go('/cart');
      const name = (await page.locator('a[href^="/products/"]').nth(1).innerText()).trim();
      await page.locator('button:has(svg)').filter({ hasNot: page.locator('text=x') }).nth(0);
      const plus = page.locator('main button').filter({ has: page.locator('svg') });
      const count = await plus.count();
      // the "+" button is the third control in the first cart row (remove, minus, plus)
      await plus.nth(2).click();
      await page.waitForTimeout(1500);
      if (!(await page.getByText(name).count())) throw new Error(`"${name}" disappeared after changing quantity (${count} buttons)`);
      return name.slice(0, 50);
    });
    await step('cart page', async () => {
      await go('/cart');
      await page.waitForTimeout(1000);
      if (await page.getByText(/your (cart|bag) is empty/i).count()) throw new Error('cart is empty after adding');
      return `${await page.locator('a[href^="/products/"]').count()} item link(s)`;
    });
    await step('cart suggestions', async () => {
      await page.getByText('Complete the Look').waitFor({ timeout: 8000 });
    });
    await step('home "Picked for You"', async () => {
      await go('/');
      await page.getByText('Picked for You').waitFor({ timeout: 8000 });
      return await page.getByText(/Because you like|Based on your taste/).first().innerText();
    });
    await step('checkout page (direct load)', async () => {
      await go('/checkout');
      await page.getByText(/address/i).first().waitFor();
      if (!page.url().includes('/checkout')) throw new Error(`bounced to ${page.url()}`);
    });
    await step('orders page', visit('/orders'));
    await step('profile page', visit('/profile', 'Reminder emails'));
    await step('rewards page', async () => {
      await go('/rewards');
      await page.getByText('Invite a friend').waitFor();
      const link = await page.getByLabel('Your invite link').inputValue();
      if (!/\/register\?ref=[A-Z0-9]{6}$/.test(link)) throw new Error(`bad invite link ${link}`);
      return link;
    });
    await step('unsubscribe page rejects bad link', visit('/unsubscribe?type=reminders&email=x%40y.com&token=bad', 'Link not valid'));
    await step('remove from wishlist on wishlist page', async () => {
      await go('/wishlist');
      const before = await page.locator('a[href^="/products/"]').count();
      await page.locator('a[href^="/products/"]').first().hover();
      await page.getByRole('button', { name: 'Toggle wishlist' }).first().click();
      await page.waitForTimeout(1500);
      const after = await page.locator('a[href^="/products/"]').count();
      if (after >= before) throw new Error(`still ${after} item(s) after removing`);
      return `${before} -> ${after}`;
    });
    await step('logout clears counts', async () => {
      await page.getByRole('button', { name: 'Account' }).click();
      await page.getByRole('button', { name: 'Logout' }).click();
      await page.waitForTimeout(1000);
      const badges = await page.locator('a[aria-label="Wishlist"] span').count();
      if (badges) throw new Error('wishlist badge still shown after logout');
    });
    await step('sign in with redirect to checkout', async () => {
      await go('/login?redirect=/checkout');
      await page.fill('input[type=email]', 'user@sareebazaar.com');
      await page.fill('input[placeholder="Enter password"]', 'User@1234');
      await page.click('button[type=submit]');
      await page.waitForURL(/\/checkout/);
      await page.getByText(/address/i).first().waitFor();
      await page.waitForTimeout(1500);
      if (!page.url().includes('/checkout')) throw new Error(`bounced to ${new URL(page.url()).pathname}`);
    });
    await ctx.close();
  }

  // ─── Mobile ──────────────────────────────────────────────────────────────
  {
    const { ctx, page, step, go } = await session(browser, 'mobile', { ...devices['iPhone 13'], defaultBrowserType: undefined });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    for (const p of ['/', '/products', '/about', '/login', '/register']) {
      await step(`page ${p}`, async () => {
        await go(p);
        const o = await overflow();
        if (o > 2) throw new Error(`page is ${o}px wider than the screen (sideways scroll)`);
      });
    }
    await step('product detail', async () => {
      await go('/products');
      await page.locator('a[href^="/products/"]').first().click();
      await page.getByRole('button', { name: /add to cart/i }).first().waitFor();
      const o = await overflow();
      if (o > 2) throw new Error(`page is ${o}px wider than the screen`);
    });
    await step('menu opens', async () => {
      await go('/');
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByText(/wishlist/i).first().waitFor();
    });
    await ctx.close();
  }

  // ─── Seller ──────────────────────────────────────────────────────────────
  {
    const { ctx, page, step, go, login, visit } = await session(browser, 'seller');
    await step('login form', () => login('vendor@sareebazaar.com', 'Vendor@1234'));
    for (const p of ['dashboard', 'products', 'products/add', 'orders', 'kyc', 'settings'])
      await step(`/vendor/${p}`, visit(`/vendor/${p}`));
    await step('/vendor/analytics shows real numbers', async () => {
      await go('/vendor/analytics');
      await page.getByText('All-time revenue').waitFor();
      await page.getByRole('button', { name: '90 days' }).click();
      await page.getByText('Revenue by day').waitFor();
      return await page.locator('text=All-time revenue >> xpath=..').innerText().then((t) => t.replace(/\s+/g, ' '));
    });
    await ctx.close();
  }

  // ─── Admin ───────────────────────────────────────────────────────────────
  {
    const { ctx, step, login, visit } = await session(browser, 'admin');
    await step('login form', () => login('admin@sareebazaar.com', 'Admin@1234'));
    for (const p of ['dashboard', 'users', 'vendors', 'products', 'orders', 'categories', 'coupons'])
      await step(`/admin/${p}`, visit(`/admin/${p}`));
    await ctx.close();
  }

  // ─── Two-factor sign-in: set up, sign in with a code, turn off again ───
  {
    const { ctx, page, step, go, login } = await session(browser, '2fa');
    let recovery = [];
    await step('admin turns on two-factor', async () => {
      await login('admin@sareebazaar.com', 'Admin@1234');
      await go('/admin/dashboard');
      await page.getByText('turn on two-factor sign-in').waitFor();
      await go('/profile?tab=security');
      await page.getByRole('button', { name: 'Set up' }).click();
      await page.locator('img[alt="QR code for your authenticator app"]').waitFor();
      const secret = (await page.locator('.select-all').innerText()).trim();
      await page.fill('input[placeholder="123456"]', totp.codeAt(secret, totp.currentStep()));
      await page.getByRole('button', { name: 'Turn on' }).click();
      await page.getByText('Save these recovery codes now').waitFor();
      recovery = (await page.locator('pre').innerText()).trim().split('\n');
      if (recovery.length !== 8) throw new Error(`${recovery.length} recovery codes`);
      await page.getByRole('button', { name: 'I have saved them' }).click();
    });
    await step('sign-in asks for a code and refuses a wrong one', async () => {
      await page.evaluate(() => localStorage.clear());
      await ctx.clearCookies();
      await go('/login');
      await page.fill('input[type=email]', 'admin@sareebazaar.com');
      await page.fill('input[placeholder="Enter password"]', 'Admin@1234');
      await page.click('button[type=submit]');
      await page.getByText('Enter your code').waitFor();
      await page.fill('input[aria-label="Authenticator or recovery code"]', '000000');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.getByText('That code did not work').first().waitFor();
    });
    await step('recovery code signs in', async () => {
      await page.fill('input[aria-label="Authenticator or recovery code"]', recovery[0]);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.waitForURL((u) => !u.pathname.startsWith('/login'));
    });
    await step('admin turns two-factor off', async () => {
      await go('/profile?tab=security');
      await page.fill('input[aria-label="Password"]', 'Admin@1234');
      await page.fill('input[aria-label="Authenticator or recovery code"]', recovery[1]);
      await page.getByRole('button', { name: 'Turn off' }).click();
      await page.getByRole('button', { name: 'Set up' }).waitFor();
    });
    await ctx.close();
  }

  // ─── Drops: designer schedules, shopper waits, designer cancels (leaves data as it was) ───
  {
    const designer = await session(browser, 'drops');
    const shopper = await session(browser, 'drops-guest');
    let pieceSlug = '';
    let dropUrl = '';
    await designer.step('designer creates a drop', async () => {
      await designer.login('vendor@sareebazaar.com', 'Vendor@1234');
      await designer.go('/vendor/drops');
      await designer.page.getByRole('button', { name: '+ New drop' }).click();
      await designer.page.getByPlaceholder('e.g. Monsoon Indigo').fill('Walkthrough Drop');
      const launch = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      await designer.page.locator('input[type="datetime-local"]').first().fill(launch);
      const first = designer.page.locator('li input[type="checkbox"]').first();
      pieceSlug = await designer.page.evaluate(() => null);
      await first.check();
      await designer.page.getByRole('button', { name: 'Save drop' }).click();
      await designer.page.getByText('Walkthrough Drop').first().waitFor();
      dropUrl = await designer.page.getByRole('link', { name: 'View' }).first().getAttribute('href');
      return dropUrl;
    });
    await shopper.step('visitor sees countdown and joins waitlist', async () => {
      await shopper.go(dropUrl);
      await shopper.page.getByRole('timer').waitFor();
      await shopper.page.getByLabel('Email for drop alerts').fill(`drops${Date.now()}@example.com`);
      await shopper.page.getByRole('button', { name: 'Notify me' }).click();
      await shopper.page.getByText(/on the list/).first().waitFor();
    });
    await shopper.step('home page shows next drop', async () => {
      await shopper.go('/');
      await shopper.page.getByText('Walkthrough Drop').first().waitFor();
    });
    await designer.step('scheduled piece shows in seller list', async () => {
      await designer.go('/vendor/products');
      await designer.page.getByText('scheduled').first().waitFor();
    });
    await designer.step('designer cancels the drop', async () => {
      await designer.go('/vendor/drops');
      designer.page.once('dialog', (d) => d.accept());
      await designer.page.getByRole('button', { name: 'Cancel' }).first().click();
      await designer.page.getByText('Drop cancelled').waitFor();
    });
    await designer.ctx.close();
    await shopper.ctx.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify(results, null, 2));
  const count = (s) => results.filter((r) => r.status === s).length;
  console.log(`\nSUMMARY: ${count('PASS')} pass, ${count('WARN')} warn, ${count('FAIL')} fail, ${results.length} total`);
  if (count('FAIL')) process.exit(1);
})().catch((e) => { console.error('RUN ABORTED:', e.message); process.exit(1); });
