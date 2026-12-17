const { Schema, model } = require('mongoose');

module.exports = model('User', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'engineer'], default: 'engineer' },
  isActive: { type: Boolean, default: true },
  tokenVersion: { type: Number, default: 0 }, // bump to revoke every issued token
}, { timestamps: true }));
