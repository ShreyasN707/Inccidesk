const { Incident, User, Runbook } = require('../models');
const { AppError, normalise } = require('../utils');

const RANK = { P1: 1, P2: 2, P3: 3 };
// Which current statuses may move to each target status (the state machine).
const ALLOWED_FROM = { acknowledged: ['open'], resolved: ['open', 'acknowledged'], open: ['resolved'] };

const entry = (type, user, data) => ({ type, by: user ? user._id : null, at: new Date(), data });

const notFoundOrConflict = async (id) => {
  const exists = await Incident.exists({ _id: id });
  throw exists
    ? new AppError(409, 'STATE_CONFLICT', 'The incident changed or does not allow this action. Refresh and try again.')
    : new AppError(404, 'NOT_FOUND', 'Incident not found');
};

// Every change is one conditional write: the state check, the update and the
// timeline entry succeed or fail together, so concurrent clicks can't corrupt it.
const mutate = async (filter, set, e) => {
  const update = { $push: { timeline: { $each: [e], $slice: -500 } } };
  if (Object.keys(set).length) update.$set = set;
  const doc = await Incident.findOneAndUpdate(filter, update, { returnDocument: 'after' });
  return doc || notFoundOrConflict(filter._id);
};

exports.list = async (user, q) => {
  const filter = {};
  if (q.status === 'active') filter.isActive = true;
  else if (q.status !== 'all') filter.status = q.status;
  if (q.severity) filter.severity = q.severity;
  if (q.service) filter.service = q.service;
  if (q.assignee) filter.assignee = q.assignee === 'me' ? user._id : q.assignee === 'none' ? null : q.assignee;
  if (q.q) filter.title = { $regex: q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };

  const [items, total] = await Promise.all([
    Incident.find(filter).select('-timeline').sort({ severityRank: 1, lastSeenAt: -1 })
      .skip((q.page - 1) * q.limit).limit(q.limit).populate('assignee', 'name').lean(),
    Incident.countDocuments(filter),
  ]);
  return { items, total, page: q.page, limit: q.limit };
};

// Runbook lookup: exact alert title first, then the service's default, else null.
exports.runbookFor = async ({ service, title }) =>
  (await Runbook.findOne({ service, alertKey: normalise(title) }).lean())
  || (await Runbook.findOne({ service, alertKey: null }).lean());

exports.get = async (id) => {
  const inc = await Incident.findById(id).populate('assignee', 'name email').populate('timeline.by', 'name').lean();
  if (!inc) throw new AppError(404, 'NOT_FOUND', 'Incident not found');
  return { ...inc, runbook: await exports.runbookFor(inc) };
};

exports.changeStatus = (id, user, { to, note }) => {
  if (to === 'open' && user.role !== 'admin') throw new AppError(403, 'FORBIDDEN', 'Only an admin can reopen an incident');
  const set = { status: to, isActive: to !== 'resolved' };
  if (to === 'resolved') Object.assign(set, { resolvedAt: new Date(), resolutionNote: note });
  if (to === 'open') Object.assign(set, { resolvedAt: null, resolutionNote: null });
  return mutate({ _id: id, status: { $in: ALLOWED_FROM[to] } }, set, entry('status', user, { to, note }));
};

exports.assign = async (id, user, assigneeId) => {
  const admin = user.role === 'admin';
  if (!admin && assigneeId !== user.id) throw new AppError(403, 'FORBIDDEN', 'Engineers can only assign an incident to themselves');
  let name = null;
  if (assigneeId) {
    const target = await User.findOne({ _id: assigneeId, isActive: true });
    if (!target) throw new AppError(400, 'BAD_ASSIGNEE', 'That user does not exist or is deactivated');
    name = target.name;
  }
  const filter = { _id: id, isActive: true };
  if (!admin) filter.assignee = null; // "Take it" only works on unassigned incidents
  return mutate(filter, { assignee: assigneeId }, entry('assigned', user, { to: assigneeId, name }));
};

exports.setSeverity = (id, user, severity) =>
  mutate({ _id: id, isActive: true }, { severity, severityRank: RANK[severity] }, entry('severity', user, { to: severity }));

exports.comment = (id, user, text) => mutate({ _id: id }, {}, entry('comment', user, { text }));
