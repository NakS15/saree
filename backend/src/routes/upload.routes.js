const express = require('express');
const multer  = require('multer');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth.middleware');
const { upload, uploadAvatar } = require('../config/cloudinary');
const KycDocument = require('../models/KycDocument.model');
const ErrorResponse = require('../utils/errorResponse');

// Kept in memory and stored privately; the file type is checked by its content, not the name the client gives it.
const kycUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const SIGNATURES = [
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46] },
];
const detectMime = (buf) => SIGNATURES.find((s) => s.bytes.every((b, i) => buf[i] === b))?.mime;

// ─── POST /upload/products ────────────────────────────────────────────────────────────
router.post('/products', protect, authorize('vendor', 'admin'), upload.array('images', 10), (req, res) => {
  const files = req.files.map((f) => ({ url: f.path, publicId: f.filename, alt: '' }));
  res.status(200).json({ success: true, data: files });
});

// ─── POST /upload/avatar ──────────────────────────────────────────────────────
router.post('/avatar', protect, uploadAvatar.single('avatar'), (req, res) => {
  res.status(200).json({ success: true, data: { url: req.file.path, publicId: req.file.filename } });
});

// ─── POST /upload/kyc-document ────────────────────────────────────────────────
router.post('/kyc-document', protect, authorize('vendor'), kycUpload.single('document'), async (req, res, next) => {
  if (!req.file) return next(new ErrorResponse('No file uploaded', 400));
  const mimeType = detectMime(req.file.buffer);
  if (!mimeType) return next(new ErrorResponse('Only JPG, PNG or PDF files are allowed', 400));

  const doc = await KycDocument.create({ owner: req.user.id, filename: String(req.file.originalname).slice(0, 120), mimeType, size: req.file.size, data: req.file.buffer });
  res.status(200).json({ success: true, data: { id: doc._id, name: doc.filename } });
});

// ─── GET /upload/kyc-document/:id (owner or admin) ─────────────────────────────────────────
router.get('/kyc-document/:id', protect, async (req, res, next) => {
  const doc = await KycDocument.findById(req.params.id).select('+data');
  if (!doc) return next(new ErrorResponse('Document not found', 404));
  if (String(doc.owner) !== req.user.id && req.user.role !== 'admin') return next(new ErrorResponse('Not authorized', 403));

  res.set({
    'Content-Type': doc.mimeType,
    'Content-Disposition': 'inline',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  });
  res.send(doc.data);
});

module.exports = router;
