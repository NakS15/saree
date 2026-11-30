const mongoose = require('mongoose');

// Gap-free sequences (order numbers, invoice numbers per financial year). Incremented atomically, so two checkouts never share a number.
const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });
const Counter = mongoose.model('Counter', counterSchema);

// `startFrom` runs once, the first time a sequence is used, so numbering continues after existing records
Counter.next = async (name, startFrom) => {
  const bumped = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { new: true });
  if (bumped) return bumped.seq;
  const start = startFrom ? await startFrom() : 0;
  await Counter.create({ _id: name, seq: start }).catch((e) => { if (e.code !== 11000) throw e; });
  return (await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { new: true })).seq;
};

module.exports = Counter;
