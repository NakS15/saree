const { api, connect, disconnect, reset, createCatalog } = require('./helpers');
const Product = require('../src/models/Product.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);

describe('search engine and sharing endpoints', () => {
  it('lists only live products in the sitemap', async () => {
    const { products, vendor } = await createCatalog({ prices: [1000, 2000] });
    await Product.updateOne({ _id: products[1]._id }, { status: 'draft' });
    const res = await api().get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/xml/);
    expect(res.text).toContain(`/products/${products[0].slug}</loc>`);
    expect(res.text).not.toContain(products[1].slug);
    expect(res.text).toContain(`/vendor/${vendor.slug}</loc>`);
    expect(res.text).toContain('/category/silk-sarees</loc>');
  });

  it('builds a Google Shopping feed with price, stock and escaped text', async () => {
    const { products } = await createCatalog({ prices: [1500] });
    await Product.updateOne({ _id: products[0]._id }, { name: 'Silk & <Zari> Saree', compareAtPrice: 2000, stock: 0 });
    const res = await api().get('/feeds/google-merchant.xml');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<g:title>Silk &amp; &lt;Zari&gt; Saree</g:title>');
    expect(res.text).toContain('<g:price>2000.00 INR</g:price>');
    expect(res.text).toContain('<g:sale_price>1500.00 INR</g:sale_price>');
    expect(res.text).toContain('<g:availability>out_of_stock</g:availability>');
  });

  it('serves a share page with preview tags that forwards to the product', async () => {
    const { products } = await createCatalog();
    await Product.updateOne({ _id: products[0]._id }, { name: '"><script>alert(1)</script>' });
    const res = await api().get(`/share/p/${products[0].slug}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain('og:image');
    expect(res.text).toContain(`/products/${products[0].slug}`);
    expect(res.text).not.toContain('<script>alert(1)');

    const missing = await api().get('/share/p/no-such-saree');
    expect(missing.text).toContain('/products"');
  });
});
