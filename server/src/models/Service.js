const { Schema, model } = require('mongoose');

module.exports = model('Service', new Schema({
  key: { type: String, required: true, unique: true },
  displayName: { type: String, required: true },
  status: { type: String, enum: ['mapped', 'unmapped'], default: 'mapped' },
}, { timestamps: true }));
