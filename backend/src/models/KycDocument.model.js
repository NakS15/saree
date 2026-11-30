const mongoose = require('mongoose');

// KYC documents (PAN, GST certificates). Stored privately and only served to the owner or an admin.
const kycDocumentSchema = new mongoose.Schema({
  owner:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  filename: String,
  mimeType: { type: String, required: true },
  size:     Number,
  data:     { type: Buffer, required: true, select: false },
}, { timestamps: true });

module.exports = mongoose.model('KycDocument', kycDocumentSchema);
