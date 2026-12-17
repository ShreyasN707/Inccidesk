const request = require('supertest');
const app = require('../src/app');
const { User } = require('../src/models');
const auth = require('../src/services/auth');

let n = 0;
exports.api = (method, path, token) => {
  const r = request(app)[method](`/api/v1${path}`);
  return token ? r.set('Authorization', `Bearer ${token}`) : r;
};
exports.makeUser = async (role = 'engineer') => {
  n += 1;
  const { user } = await auth.register({ name: `${role}${n}`, email: `${role}${n}@t.io`, password: 'password123' });
  if (role === 'admin') await User.updateOne({ _id: user.id }, { role: 'admin' });
  const doc = await User.findById(user.id);
  return { user: doc, token: auth.sign(doc) };
};
exports.apiKey = async () => (await auth.createApiKey('test', null)).key;
exports.alert = (over = {}) => ({ service: 'payment-api', title: 'High error rate', severity: 'P2', ...over });
exports.sendAlert = (key, body) => exports.api('post', '/alerts').set('x-api-key', key).send(body);
