const router = require('express').Router();
const mongoose = require('mongoose');
const { auth, requireRole, apiKeyAuth } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { alertLimiter, loginLimiter } = require('../middleware/rateLimit');
const { asyncHandler, AppError, slug, normalise } = require('../utils');
const v = require('../validators');
const { User, Service, Runbook, ApiKey } = require('../models');
const authService = require('../services/auth');
const incidents = require('../services/incident');
const dashboard = require('../services/dashboard');
const { ingest } = require('../services/ingestion');

const admin = requireRole('admin');
const alertResult = ({ incident, created }) => ({ incidentId: incident.id, deduped: !created, alertCount: incident.alertCount });

// ---- health ----
router.get('/health', (req, res) => res.json({ status: 'ok' }));
router.get('/ready', async (req, res) => {
  try {
    await mongoose.connection.db.admin().ping();
    res.json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'db unavailable' });
  }
});

const api = require('express').Router();
router.use('/api/v1', api);

// ---- auth ----
api.post('/auth/register', loginLimiter, validate(v.register), asyncHandler(async (req, res) => res.status(201).json(await authService.register(req.body))));
api.post('/auth/login', loginLimiter, validate(v.login), asyncHandler(async (req, res) => res.json(await authService.login(req.body))));
api.get('/auth/me', auth, (req, res) => res.json({ user: authService.publicUser(req.user) }));

// ---- alert ingestion (machines, API key) ----
api.post('/alerts', alertLimiter, apiKeyAuth, validate(v.alert), asyncHandler(async (req, res) => {
  const out = await ingest(req.body);
  res.status(out.created ? 201 : 200).json(alertResult(out));
}));

// ---- incidents (humans) ----
api.get('/dashboard', auth, asyncHandler(async (req, res) => res.json(await dashboard.get())));
api.get('/incidents', auth, validate(v.incidentQuery, 'query'), asyncHandler(async (req, res) => res.json(await incidents.list(req.user, req.query))));
// Manual incidents use the same ingestion path, so they obey the same dedupe rules.
api.post('/incidents', auth, validate(v.alert), asyncHandler(async (req, res) => {
  const out = await ingest({ ...req.body, source: 'manual' }, req.user._id);
  res.status(out.created ? 201 : 200).json(alertResult(out));
}));
api.get('/incidents/:id', auth, asyncHandler(async (req, res) => res.json(await incidents.get(req.params.id))));
api.patch('/incidents/:id/status', auth, validate(v.status), asyncHandler(async (req, res) => res.json(await incidents.changeStatus(req.params.id, req.user, req.body))));
api.patch('/incidents/:id/assign', auth, validate(v.assign), asyncHandler(async (req, res) => res.json(await incidents.assign(req.params.id, req.user, req.body.assigneeId))));
api.patch('/incidents/:id/severity', auth, admin, validate(v.setSeverity), asyncHandler(async (req, res) => res.json(await incidents.setSeverity(req.params.id, req.user, req.body.severity))));
api.post('/incidents/:id/comments', auth, validate(v.comment), asyncHandler(async (req, res) => res.status(201).json(await incidents.comment(req.params.id, req.user, req.body.text))));

// ---- runbooks ----
const runbookDoc = (b, user) => ({
  title: b.title, service: slug(b.service), steps: b.steps, updatedBy: user._id,
  alertKey: b.alertTitle ? normalise(b.alertTitle) : null,
});
api.get('/runbooks', auth, asyncHandler(async (req, res) => {
  const filter = req.query.service ? { service: slug(String(req.query.service)) } : {};
  res.json(await Runbook.find(filter).select('-steps').sort({ service: 1, alertKey: 1 }).lean());
}));
api.get('/runbooks/:id', auth, asyncHandler(async (req, res) => {
  const rb = await Runbook.findById(req.params.id).lean();
  if (!rb) throw new AppError(404, 'NOT_FOUND', 'Runbook not found');
  res.json(rb);
}));
api.post('/runbooks', auth, admin, validate(v.runbook), asyncHandler(async (req, res) => res.status(201).json(await Runbook.create(runbookDoc(req.body, req.user)))));
api.put('/runbooks/:id', auth, admin, validate(v.runbook), asyncHandler(async (req, res) => {
  const rb = await Runbook.findByIdAndUpdate(req.params.id, runbookDoc(req.body, req.user), { returnDocument: 'after', runValidators: true });
  if (!rb) throw new AppError(404, 'NOT_FOUND', 'Runbook not found');
  res.json(rb);
}));
api.delete('/runbooks/:id', auth, admin, asyncHandler(async (req, res) => {
  if (!(await Runbook.findByIdAndDelete(req.params.id))) throw new AppError(404, 'NOT_FOUND', 'Runbook not found');
  res.status(204).end();
}));

// ---- services ----
api.get('/services', auth, asyncHandler(async (req, res) => res.json(await Service.find().sort({ key: 1 }).lean())));
api.patch('/services/:key', auth, admin, validate(v.servicePatch), asyncHandler(async (req, res) => {
  const s = await Service.findOneAndUpdate({ key: req.params.key }, req.body, { returnDocument: 'after' });
  if (!s) throw new AppError(404, 'NOT_FOUND', 'Service not found');
  res.json(s);
}));

// ---- users (assign dropdown for everyone, management for admins) ----
api.get('/users', auth, asyncHandler(async (req, res) => res.json(await User.find({ isActive: true }).select('name email role').sort({ name: 1 }).lean())));
api.patch('/users/:id', auth, admin, validate(v.userPatch), asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) throw new AppError(400, 'SELF_CHANGE', 'You cannot change your own role or status');
  // Bumping tokenVersion revokes every token that user already holds.
  const u = await User.findByIdAndUpdate(req.params.id, { ...req.body, $inc: { tokenVersion: 1 } }, { returnDocument: 'after' }).select('name email role isActive');
  if (!u) throw new AppError(404, 'NOT_FOUND', 'User not found');
  res.json(u);
}));

// ---- api keys (admin) ----
api.get('/api-keys', auth, admin, asyncHandler(async (req, res) => res.json(await ApiKey.find().select('name prefix lastUsedAt revokedAt createdAt').lean())));
api.post('/api-keys', auth, admin, validate(v.apiKey), asyncHandler(async (req, res) => res.status(201).json(await authService.createApiKey(req.body.name, req.user._id))));
api.delete('/api-keys/:id', auth, admin, asyncHandler(async (req, res) => {
  const k = await ApiKey.findByIdAndUpdate(req.params.id, { revokedAt: new Date() });
  if (!k) throw new AppError(404, 'NOT_FOUND', 'API key not found');
  res.status(204).end();
}));

module.exports = router;
