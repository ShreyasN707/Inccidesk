const mongoose = require('mongoose');
const env = require('./env');
const models = require('../models');

exports.connect = async () => {
  await mongoose.connect(env.MONGO_URI);
  // Build indexes up front: the partial unique index is what guarantees dedupe.
  await Promise.all(Object.values(models).map((m) => m.init()));
};
