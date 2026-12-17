const { Schema, model } = require('mongoose');

const entry = new Schema({
  type: { type: String, required: true }, // created | status | assigned | severity | comment
  by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  at: { type: Date, default: Date.now },
  data: Schema.Types.Mixed,
}, { _id: false });

// No schema defaults on fields written by the ingestion upsert (it sets them itself),
// and no `timestamps`, so the upsert stays a single, conflict-free update.
const schema = new Schema({
  title: { type: String, required: true },
  service: { type: String, required: true },
  fingerprint: { type: String, required: true },
  status: { type: String, enum: ['open', 'acknowledged', 'resolved'] },
  isActive: Boolean, // true while open or acknowledged
  severity: { type: String, enum: ['P1', 'P2', 'P3'] },
  severityRank: Number,
  alertCount: Number,
  createdAt: Date,
  lastSeenAt: Date,
  assignee: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  resolvedAt: Date,
  resolutionNote: String,
  previousIncidentId: { type: Schema.Types.ObjectId, ref: 'Incident' },
  timeline: [entry], // capped at 500 by every $push
});

// The invariant: at most ONE active incident per problem, enforced by the database.
schema.index({ fingerprint: 1 }, { unique: true, partialFilterExpression: { isActive: true } });
schema.index({ isActive: 1, severityRank: 1, lastSeenAt: -1 });
schema.index({ service: 1, status: 1 });
schema.index({ assignee: 1, isActive: 1 });
schema.index({ resolvedAt: 1 });

module.exports = model('Incident', schema);
