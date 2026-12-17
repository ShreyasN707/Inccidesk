const crypto = require('crypto');

class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const normalise = (s) => s.toLowerCase().trim().replace(/\s+/g, ' ');
const slug = (s) => normalise(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unknown';

// Same service + same (normalised) title = same problem. Senders can override with dedupKey.
const fingerprint = ({ service, title, dedupKey }) =>
  sha256(dedupKey ? `${service}|k:${dedupKey}` : `${service}|${normalise(title)}`);

module.exports = { AppError, asyncHandler, sha256, normalise, slug, fingerprint };
