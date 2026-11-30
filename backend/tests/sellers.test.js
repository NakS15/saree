const { api, auth, connect, disconnect, reset, createUser, loginAs, createCatalog } = require('./helpers');
const Product = require('../src/models/Product.model');
const Vendor = require('../src/models/Vendor.model');
const KycDocument = require('../src/models/KycDocument.model');

beforeAll(connect);
afterAll(async () => { await reset(); await disconnect(); });
beforeEach(reset);

const productPayload = (category) => ({
  name: 'Atelier Silk Saree', category, description: 'Hand woven.', price: 9999, compareAtPrice: 12000, stock: 5, colors: ['Green'],
  images: [{ url: 'https://example.com/a.jpg', publicId: 'a', isPrimary: true }],
  attributes: { fabric: 'Silk', workType: 'Zari', occasion: ['Wedding'], length: 5.5, blousePieceIncluded: true },
});

describe('seller journey', () => {
  it('goes from application to a live product, with admin approvals at each step', async () => {
    const { category } = await createCatalog();
    const admin = await createUser({ role: 'admin' });
    const adminToken = await loginAs(admin);

    const seller = await createUser({ role: 'vendor' });
    const token = await loginAs(seller);

    expect((await api().get('/api/v1/vendors/profile').set(auth(token))).status).toBe(404); // no profile yet

    // Fields like status, rating and commission cannot be set by the applicant
    const created = await api().post('/api/v1/vendors/register').set(auth(token))
      .send({ businessName: 'New Atelier', status: 'active', kyc: { status: 'approved' }, commissionRate: 0, rating: 5 });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('pending');
    expect(created.body.data.kyc.status).toBe('not_submitted');
    expect(created.body.data.commissionRate).toBe(10);

    const selfApprove = await api().put('/api/v1/vendors/profile').set(auth(token)).send({ status: 'active', kyc: { status: 'approved' } });
    expect(selfApprove.body.data.status).toBe('pending');

    const kyc = await api().post('/api/v1/vendors/kyc').set(auth(token)).send({ panNumber: 'ABCDE1234F', panDocument: 'doc-id' });
    expect(kyc.body.data.kyc.status).toBe('submitted');

    // Cannot list before approval
    expect((await api().post('/api/v1/products').set(auth(token)).send(productPayload(category._id))).status).toBe(403);

    const vendor = await Vendor.findOne({ businessName: 'New Atelier' });
    expect((await api().put(`/api/v1/admin/vendors/${vendor._id}/review`).set(auth(adminToken)).send({ action: 'approve' })).status).toBe(200);

    const product = await api().post('/api/v1/products').set(auth(token)).send({ ...productPayload(category._id), status: 'active', isFeatured: true, rating: 5 });
    expect(product.status).toBe(201);
    expect(product.body.data.status).toBe('pending_approval');
    expect(product.body.data.isFeatured).toBe(false);
    expect(product.body.data.rating).toBe(0);

    const listed = () => api().get(`/api/v1/products?category=${category._id}&limit=50`);
    expect((await listed()).body.data.some((p) => p.name === 'Atelier Silk Saree')).toBe(false);

    expect((await api().put(`/api/v1/admin/products/${product.body.data._id}/review`).set(auth(adminToken)).send({ action: 'approve' })).status).toBe(200);
    expect((await listed()).body.data.some((p) => p.name === 'Atelier Silk Saree')).toBe(true);

    // Changing the price sends it back for review
    const edited = await api().put(`/api/v1/products/${product.body.data._id}`).set(auth(token)).send({ price: 10999, status: 'active', totalSales: 999 });
    expect(edited.body.data.status).toBe('pending_approval');
    expect((await Product.findById(product.body.data._id)).totalSales).toBe(0);
  });
});

describe('KYC documents', () => {
  const pdf = Buffer.from('%PDF-1.4 test document');

  it('are private to the owner and admins, and only accept real JPG, PNG or PDF files', async () => {
    const owner = await createUser({ role: 'vendor' });
    const other = await createUser({ role: 'vendor' });
    const customer = await createUser();
    const admin = await createUser({ role: 'admin' });
    const [ownerToken, otherToken, customerToken, adminToken] = await Promise.all([owner, other, customer, admin].map((u) => loginAs(u)));

    const upload = await api().post('/api/v1/upload/kyc-document').set(auth(ownerToken)).attach('document', pdf, { filename: 'pan.pdf', contentType: 'application/pdf' });
    expect(upload.status).toBe(200);
    const id = upload.body.data.id;
    expect(upload.body.data.url).toBeUndefined();

    const get = (token) => api().get(`/api/v1/upload/kyc-document/${id}`).set(token ? auth(token) : {});
    expect((await get(null)).status).toBe(401);
    expect((await get(customerToken)).status).toBe(403);
    expect((await get(otherToken)).status).toBe(403);
    const own = await get(ownerToken);
    expect(own.status).toBe(200);
    expect(own.headers['content-type']).toMatch(/pdf/);
    expect(own.headers['cache-control']).toMatch(/no-store/);
    expect((await get(adminToken)).status).toBe(200);

    // A script renamed to .pdf is refused, and customers cannot upload KYC files at all
    const fake = await api().post('/api/v1/upload/kyc-document').set(auth(ownerToken)).attach('document', Buffer.from('<script>alert(1)</script>'), { filename: 'pan.pdf', contentType: 'application/pdf' });
    expect(fake.status).toBe(400);
    expect((await api().post('/api/v1/upload/kyc-document').set(auth(customerToken)).attach('document', pdf, { filename: 'pan.pdf', contentType: 'application/pdf' })).status).toBe(403);
    expect(await KycDocument.countDocuments()).toBe(1);
  });

  it('keeps product photo uploads for sellers only', async () => {
    const customer = await createUser();
    const res = await api().post('/api/v1/upload/products').set(auth(await loginAs(customer)));
    expect(res.status).toBe(403);
  });
});
