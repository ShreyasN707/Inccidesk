const { Schema, model } = require('mongoose');

const schema = new Schema({
  title: { type: String, required: true },
  service: { type: String, required: true },
  alertKey: { type: String, default: null }, // normalised alert title, or null = service default
  steps: { type: String, required: true },   // markdown
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

schema.index({ service: 1, alertKey: 1 }, { unique: true }); // one default per service

module.exports = model('Runbook', schema);
