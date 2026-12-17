const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoSanitize = require('express-mongo-sanitize');
const pinoHttp = require('pino-http');
const env = require('./config/env');
const logger = require('./config/logger');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

// Built here (not in server.js) so tests can import the app without opening a port.
const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: env.CLIENT_ORIGIN }));
app.use(express.json({ limit: '100kb' }));
app.use(mongoSanitize());
app.use(pinoHttp({ logger, autoLogging: env.NODE_ENV !== 'test' }));
app.use(routes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
