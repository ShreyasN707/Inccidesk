const { Schema, model } = require('mongoose');

const schema = new Schema({
  incidentId: { type: Schema.Types.ObjectId, ref: 'Incident', index: true },
  service: String,
  title: String,
  severity: String,
  message: String,
  source: String,
  externalId: String,
  receivedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 }, // TTL: 30 days
});

schema.index({ service: 1, receivedAt: -1 });
// Makes sender retries idempotent when the sender provides its own event id.
schema.index({ source: 1, externalId: 1 }, { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } });

module.exports = model('Alert', schema);
