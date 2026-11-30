const mongoose = require('mongoose');
const slugify = require('slugify');
const crypto = require('crypto');

// A limited collection released at a set time. Its pieces stay hidden (status "scheduled") until launch.
const dropSchema = new mongoose.Schema({
  vendor:        { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true },
  name:          { type: String, required: [true, 'Drop name is required'], trim: true, maxlength: 120 },
  slug:          { type: String, unique: true },
  description:   { type: String, maxlength: 2000 },
  heroImage:     String,
  launchAt:      { type: Date, required: [true, 'Launch date and time are required'] },
  earlyAccessAt: Date, // optional: waitlisted, signed-in customers can shop from this time
  launchedAt:      Date,
  earlyNotifiedAt: Date,
}, { timestamps: true });

dropSchema.pre('validate', function (next) {
  if (!this.slug && this.name) this.slug = `${slugify(this.name, { lower: true, strict: true })}-${crypto.randomBytes(3).toString('hex')}`;
  if (this.earlyAccessAt && this.launchAt && this.earlyAccessAt >= this.launchAt) {
    this.invalidate('earlyAccessAt', 'Early access must start before the launch');
  }
  next();
});

dropSchema.index({ launchAt: -1 });
dropSchema.index({ launchedAt: 1, launchAt: 1 });

module.exports = mongoose.model('Drop', dropSchema);
