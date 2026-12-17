const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

const make = (windowMs, limit) => rateLimit({
  windowMs,
  limit,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, slow down' } },
});

exports.alertLimiter = make(60 * 1000, 600);
exports.loginLimiter = make(15 * 60 * 1000, 20);
