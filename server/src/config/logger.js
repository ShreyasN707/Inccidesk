const pino = require('pino');
const env = require('./env');

// Never write credentials to the logs.
module.exports = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : 'info',
  redact: ['req.headers.authorization', 'req.headers["x-api-key"]', 'req.headers.cookie'],
});
