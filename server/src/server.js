const mongoose = require('mongoose');
const env = require('./config/env');
const logger = require('./config/logger');
const { connect } = require('./config/db');
const app = require('./app');

(async () => {
  await connect();
  const server = app.listen(env.PORT, () => logger.info(`API listening on :${env.PORT}`));

  // Graceful shutdown: stop accepting requests, let in-flight ones finish, close the DB.
  const stop = () => server.close(async () => { await mongoose.disconnect(); process.exit(0); });
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
})().catch((e) => { logger.error(e, 'startup failed'); process.exit(1); });
