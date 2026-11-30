const { api, connect, disconnect, reset, createCatalog } = require('./helpers');
const Product = require('../src/models/Product.model');
const { distance } = require('../src/utils/fuzzySearch');

beforeAll(async () => { await connect(); await Product.init(); });
afterAll(async () => { await reset(); await disconnect(); });

// Vocabulary is cached for 5 minutes, so one catalogue is shared by every test here
beforeAll(async () => {
  await reset();
  const { products } = await createCatalog({ prices: [18000, 22000, 2500] });
  await Product.updateOne({ _id: products[0]._id }, { name: 'Kanjivaram Pure Silk Saree - Royal Red', 'attributes.fabric': 'Silk' });
  await Product.updateOne({ _id: products[1]._id }, { name: 'Banarasi Bridal Saree - Gold Zari', 'attributes.fabric': 'Banarasi' });
  await Product.updateOne({ _id: products[2]._id }, { name: 'Cotton Handloom Saree - Pastel Blue', 'attributes.fabric': 'Cotton' });
});

const names = (res) => res.body.data.map((p) => p.name);

describe('typo-tolerant search', () => {
  it('measures typos, including swapped letters', () => {
    expect(distance('kanjivram', 'kanjivaram')).toBe(1);
    expect(distance('silk', 'slik')).toBe(1);
  });

  it('understands other spellings of saree names', async () => {
    const res = await api().get('/api/v1/products?q=kanjeevaram');
    expect(names(res)).toEqual(['Kanjivaram Pure Silk Saree - Royal Red']);
    expect(res.body.searchedFor).toBe('kanjivaram');
    expect(res.body.total).toBe(1);

    const banarsi = await api().get('/api/v1/products?q=banarsi');
    expect(names(banarsi)).toContain('Banarasi Bridal Saree - Gold Zari');
  });

  it('forgives small typos and says what it searched for', async () => {
    const res = await api().get('/api/v1/products?q=cottn');
    expect(names(res)).toEqual(['Cotton Handloom Saree - Pastel Blue']);
    expect(res.body.searchedFor).toBe('cotton');

    const auto = await api().get('/api/v1/products/search/autocomplete?q=banarasy');
    expect(auto.body.data.map((p) => p.name)).toContain('Banarasi Bridal Saree - Gold Zari');
  });

  it('leaves correct searches alone and finds nothing for nonsense', async () => {
    const ok = await api().get('/api/v1/products?q=cotton');
    expect(ok.body.searchedFor).toBeUndefined();
    expect(ok.body.total).toBe(1);

    const none = await api().get('/api/v1/products?q=zzqxv');
    expect(none.body.data).toHaveLength(0);
    expect(none.body.total).toBe(0);
  });
});
