const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User, ApiKey } = require('../models');
const { AppError, sha256 } = require('../utils');

const sign = (u) => jwt.sign({ sub: u.id, tv: u.tokenVersion }, env.JWT_SECRET, { expiresIn: '8h' });
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });
exports.sign = sign;
exports.publicUser = publicUser;

// Role is never read from the request: everyone registers as an engineer.
exports.register = async ({ name, email, password }) => {
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
  return { user: publicUser(user), token: sign(user) };
};

exports.login = async ({ email, password }) => {
  const user = await User.findOne({ email });
  // Same message for unknown email and wrong password.
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, 'BAD_CREDENTIALS', 'Incorrect email or password');
  }
  return { user: publicUser(user), token: sign(user) };
};

// The raw key is returned once; only its hash is stored.
exports.createApiKey = async (name, userId) => {
  const key = `idk_${crypto.randomBytes(24).toString('hex')}`;
  const doc = await ApiKey.create({ name, keyHash: sha256(key), prefix: key.slice(0, 8), createdBy: userId });
  return { id: doc.id, name, key };
};
