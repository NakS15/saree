const jwt = require('jsonwebtoken');
const User = require('../models/User.model');

// MAINTENANCE_MODE=true closes the shop to the public (503) while admins keep working.
exports.isMaintenanceMode = () => process.env.MAINTENANCE_MODE === 'true';

// Payment webhooks must still turn payments already in progress into orders; sign-in lets the admin get in
const ALWAYS_OPEN = [/^\/api\/v1\/payments\/webhook\//, /^\/api\/v1\/auth\//];

const isAdminRequest = async (req) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return false;
  try {
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    if (decoded.purpose) return false;
    const user = await User.findById(decoded.id).select('role isActive');
    return user?.role === 'admin' && user.isActive;
  } catch {
    return false;
  }
};

exports.maintenance = async (req, res, next) => {
  if (!exports.isMaintenanceMode() || req.method === 'OPTIONS' || ALWAYS_OPEN.some((r) => r.test(req.path))) return next();
  if (await isAdminRequest(req)) return next();
  res.set('Retry-After', '3600').status(503).json({
    success: false,
    maintenance: true,
    message: 'We are making some improvements. Please check back soon.',
  });
};
