const { Schema, model } = require('mongoose');

module.exports = model('ApiKey', new Schema({
  name: { type: String, required: true },
  keyHash: { type: String, required: true, unique: true }, // the raw key is never stored
  prefix: String,
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  lastUsedAt: Date,
  revokedAt: { type: Date, default: null },
}, { timestamps: true }));
