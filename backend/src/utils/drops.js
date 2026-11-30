const Drop = require('../models/Drop.model');
const DropSignup = require('../models/DropSignup.model');
const Product = require('../models/Product.model');
const sendEmail = require('./sendEmail');
const logger = require('../config/logger');

const site = () => (process.env.SITE_URL || process.env.CLIENT_URL || '').replace(/\/$/, '');
const dropUrl = (d) => `${site()}/drops/${d.slug}`;

// upcoming -> early (waitlist can shop) -> live
function dropState(drop, now = new Date()) {
  if (drop.launchedAt || drop.launchAt <= now) return 'live';
  if (drop.earlyAccessAt && drop.earlyAccessAt <= now) return 'early';
  return 'upcoming';
}

async function onWaitlist(drop, user) {
  if (!user) return false;
  return Boolean(await DropSignup.exists({ drop: drop._id, $or: [{ user: user._id }, { email: user.email }] }));
}

// Whether this shopper may see and buy this piece right now
async function canShop(product, user, now = new Date()) {
  if (product?.status === 'active') return true;
  if (product?.status !== 'scheduled' || !product.drop) return false;
  const drop = await Drop.findById(product.drop?._id || product.drop);
  if (!drop) return false;
  const state = dropState(drop, now);
  if (state === 'live') return true; // launch is due; the launcher will publish it within seconds
  return state === 'early' && onWaitlist(drop, user);
}

// Publishes every drop whose launch time has passed. Safe to call often and from several places.
async function launchDue(now = new Date()) {
  const due = await Drop.find({ launchedAt: null, launchAt: { $lte: now } });
  for (const d of due) {
    const claimed = await Drop.updateOne({ _id: d._id, launchedAt: null }, { launchedAt: now });
    if (!claimed.modifiedCount) continue;
    const r = await Product.updateMany({ drop: d._id, status: 'scheduled' }, { status: 'active' });
    logger.info(`Drop "${d.name}" launched: ${r.modifiedCount} pieces published`);
  }
  return due.length;
}

async function notifyWaitlist(drop, kind, limit = 300) {
  const field = kind === 'early' ? 'notifiedEarly' : 'notifiedLaunch';
  const signups = await DropSignup.find({ drop: drop._id, [field]: null }).limit(limit);
  for (const s of signups) {
    await DropSignup.updateOne({ _id: s._id }, { [field]: new Date() });
    await sendEmail({ to: s.email, template: kind === 'early' ? 'dropEarlyAccess' : 'dropLive', data: { drop, url: dropUrl(drop) } });
  }
  return signups.length;
}

let running = false;
async function runDropJob(now = new Date()) {
  if (running) return null;
  running = true;
  try {
    // Early access opening
    const opening = await Drop.find({ launchedAt: null, earlyNotifiedAt: null, earlyAccessAt: { $lte: now }, launchAt: { $gt: now } });
    for (const d of opening) {
      if ((await Drop.updateOne({ _id: d._id, earlyNotifiedAt: null }, { earlyNotifiedAt: now })).modifiedCount) await notifyWaitlist(d, 'early', 100000);
    }
    await launchDue(now);
    // "It's live" emails, in batches, for drops launched in the last two days
    const recent = await Drop.find({ launchedAt: { $gte: new Date(now - 2 * 24 * 60 * 60 * 1000) } });
    let sent = 0;
    for (const d of recent) sent += await notifyWaitlist(d, 'launch');
    return { opened: opening.length, launchEmails: sent };
  } catch (err) {
    logger.error(`Drop job failed: ${err.message}`);
    require('../config/errorTracking').reportError(err, { job: 'drops' });
    return null;
  } finally {
    running = false;
  }
}

function startDropJob() {
  if (process.env.DISABLE_JOBS === 'true') return;
  setInterval(() => runDropJob(), 30 * 1000).unref();
  logger.info('Drop launcher scheduled (every 30 seconds)');
}

module.exports = { dropState, onWaitlist, canShop, launchDue, runDropJob, startDropJob, dropUrl };
