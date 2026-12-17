const logger = require('../config/logger');
const { AppError } = require('../utils');

exports.notFound = (req, res, next) => next(new AppError(404, 'NOT_FOUND', 'Route not found'));

// Every error leaves the API in one shape: { error: { code, message, details } }.
exports.errorHandler = (err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err.code === 11000) err = new AppError(409, 'CONFLICT', 'That already exists or conflicts with an active record');
  else if (err.name === 'CastError') err = new AppError(400, 'BAD_ID', 'Invalid id');
  const status = err.status || 500;
  if (status >= 500) logger.error(err);
  res.status(status).json({
    error: {
      code: err.code || 'INTERNAL',
      message: status >= 500 ? 'Something went wrong' : err.message,
      details: err.details,
    },
  });
};
