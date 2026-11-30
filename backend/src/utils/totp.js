const crypto = require('crypto');

// Time-based one-time codes (RFC 6238), as used by Google Authenticator, Microsoft Authenticator, 1Password etc.
// 6 digits, 30-second steps, SHA-1. Written here rather than pulled in as a package because it is short and security-sensitive.

const STEP_SECONDS = 30;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const base32Encode = (buf) => {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
};

const base32Decode = (str) => {
  let bits = 0, value = 0; const out = [];
  for (const ch of str.replace(/=+$/, '').toUpperCase()) {
    const idx = ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
};

const codeAt = (secret, step) => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const num = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1e6;
  return String(num).padStart(6, '0');
};

const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

exports.generateSecret = () => base32Encode(crypto.randomBytes(20));

exports.otpauthUrl = ({ secret, account, issuer }) =>
  `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;

// Returns the time step the code belongs to (one step either side allowed for clock drift), or null.
// Callers store the step and refuse codes from it or earlier, so a code cannot be used twice.
exports.verify = (secret, code, lastUsedStep = -1, now = Date.now()) => {
  const clean = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(clean)) return null;
  const step = currentStep(now);
  for (const s of [step - 1, step, step + 1]) {
    if (s <= lastUsedStep) continue;
    const a = Buffer.from(codeAt(secret, s)); const b = Buffer.from(clean);
    if (crypto.timingSafeEqual(a, b)) return s;
  }
  return null;
};

exports.codeAt = codeAt;
exports.currentStep = currentStep;

// ─── Secret storage ───
// Secrets are kept encrypted (AES-256-GCM) so a leaked database alone cannot generate codes.
// The key comes from TWO_FACTOR_KEY, falling back to JWT_SECRET. Changing it switches off everyone's authenticator.
const key = () => crypto.createHash('sha256').update(process.env.TWO_FACTOR_KEY || process.env.JWT_SECRET || '').digest();

exports.encrypt = (plain) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
};

exports.decrypt = (stored) => {
  const [iv, tag, data] = String(stored).split('.').map((s) => Buffer.from(s, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
};

// Single-use recovery codes for when the phone is lost: shown once, stored hashed
exports.newRecoveryCodes = (n = 8) => Array.from({ length: n }, () => {
  const raw = crypto.randomBytes(5).toString('hex'); // 10 hex chars
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
});
exports.hashRecovery = (code) => crypto.createHash('sha256').update(String(code).toLowerCase().replace(/[^0-9a-f]/g, '')).digest('hex');
