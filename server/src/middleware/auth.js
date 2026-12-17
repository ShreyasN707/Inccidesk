const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User, ApiKey } = require('../models');
const { AppError, asyncHandler, sha256 } = require('../utils');

// Human access: Bearer JWT. The user is re-loaded each request so deactivation
// and token revocation (tokenVersion) take effect immediately.
exports.auth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) throw new AppError(401, 'UNAUTHENTICATED', 'Login required');
  let payload;
  try {
    payload = jwt.verify(header.slice(7), env.JWT_SECRET);
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired token');
  }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
    throw new AppError(401, 'INVALID_TOKEN', 'Session is no longer valid');
  }
  req.user = user;
  next();
});

exports.requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : next(new AppError(403, 'FORBIDDEN', 'You do not have permission to do this'));

// Machine access (monitoring tools): x-api-key, compared by hash, revocable.
exports.apiKeyAuth = asyncHandler(async (req, res, next) => {
  const raw = req.headers['x-api-key'];
  if (!raw) throw new AppError(401, 'NO_API_KEY', 'x-api-key header required');
  const key = await ApiKey.findOneAndUpdate(
    { keyHash: sha256(String(raw)), revokedAt: null },
    { lastUsedAt: new Date() },
  );
  if (!key) throw new AppError(401, 'BAD_API_KEY', 'Invalid or revoked API key');
  next();
});
