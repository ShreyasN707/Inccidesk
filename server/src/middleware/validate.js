const { AppError } = require('../utils');

// validate(schema, 'body' | 'query'): replaces the input with the parsed (typed, stripped) data.
module.exports = (schema, where = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[where]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid input', details));
  }
  req[where] = result.data;
  next();
};
