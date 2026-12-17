const { Incident, Alert } = require('../models');

// One endpoint, parallel index-backed queries: enough to see what's broken, who owns it, how we're doing.
exports.get = async () => {
  const day = 24 * 3600 * 1000;
  const d1 = new Date(Date.now() - day);
  const d7 = new Date(Date.now() - 7 * day);

  const [bySeverity, unassigned, mttr, alerts24h, noisyAlerts, incidents7d, active] = await Promise.all([
    Incident.aggregate([{ $match: { isActive: true } }, { $group: { _id: '$severity', n: { $sum: 1 } } }]),
    Incident.countDocuments({ isActive: true, assignee: null }),
    Incident.aggregate([
      { $match: { status: 'resolved', resolvedAt: { $gte: d7 } } },
      { $group: { _id: null, ms: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } } } },
    ]),
    Alert.countDocuments({ receivedAt: { $gte: d1 } }),
    Alert.aggregate([
      { $match: { receivedAt: { $gte: d7 } } },
      { $group: { _id: '$service', alerts: { $sum: 1 } } },
      { $sort: { alerts: -1 } },
      { $limit: 5 },
    ]),
    Incident.aggregate([{ $match: { createdAt: { $gte: d7 } } }, { $group: { _id: '$service', incidents: { $sum: 1 } } }]),
    Incident.find({ isActive: true }).select('-timeline').sort({ severityRank: 1, lastSeenAt: -1 }).limit(5).populate('assignee', 'name').lean(),
  ]);

  const open = { total: 0, P1: 0, P2: 0, P3: 0 };
  bySeverity.forEach((r) => { open[r._id] = r.n; open.total += r.n; });
  const incByService = Object.fromEntries(incidents7d.map((r) => [r._id, r.incidents]));

  return {
    open,
    unassigned,
    mttrMinutes: mttr[0] ? Math.round(mttr[0].ms / 60000) : null,
    alerts24h,
    noisy: noisyAlerts.map((r) => ({ service: r._id, alerts: r.alerts, incidents: incByService[r._id] || 0 })),
    active,
  };
};
