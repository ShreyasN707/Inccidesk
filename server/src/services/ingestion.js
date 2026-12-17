const { Incident, Alert, Service } = require('../models');
const { fingerprint, slug } = require('../utils');
const logger = require('../config/logger');

const RANK = { P1: 1, P2: 2, P3: 3 };

// One atomic upsert. The partial unique index on {fingerprint} (active only) means two
// simultaneous alerts can't both insert: the loser gets E11000, retries, and matches.
async function upsertIncident({ fp, service, title, severity, source, actor }, retry = true) {
  const now = new Date();
  try {
    const res = await Incident.findOneAndUpdate(
      { fingerprint: fp, isActive: true },
      {
        $inc: { alertCount: 1 },
        $set: { lastSeenAt: now },
        $setOnInsert: {
          title, service, status: 'open', severity, severityRank: RANK[severity], createdAt: now,
          timeline: [{ type: 'created', by: actor, at: now, data: { source } }],
        },
      },
      { upsert: true, returnDocument: 'after', includeResultMetadata: true, setDefaultsOnInsert: false },
    );
    return { incident: res.value, created: !res.lastErrorObject.updatedExisting };
  } catch (e) {
    if (e.code === 11000 && retry) return upsertIncident({ fp, service, title, severity, source, actor }, false);
    throw e;
  }
}

exports.ingest = async ({ service: rawService, title, severity = 'P3', message = '', dedupKey, source = 'webhook', externalId }, actor = null) => {
  // Idempotency: a sender retry with the same event id returns the original result.
  if (externalId) {
    const seen = await Alert.findOne({ source, externalId });
    if (seen) return { incident: await Incident.findById(seen.incidentId), created: false };
  }

  const service = slug(rawService);
  // Never reject an alert for an unfamiliar service: register it as 'unmapped' for an admin to review.
  await Service.updateOne({ key: service }, { $setOnInsert: { key: service, displayName: rawService, status: 'unmapped' } }, { upsert: true });

  const fp = fingerprint({ service, title, dedupKey });
  const { incident, created } = await upsertIncident({ fp, service, title, severity, source, actor });
  const rank = RANK[severity];

  if (created) {
    // Link recurrences: the most recent resolved incident with the same fingerprint.
    const prev = await Incident.findOne({ fingerprint: fp, isActive: false }).sort({ resolvedAt: -1 }).select('_id');
    if (prev) await Incident.updateOne({ _id: incident._id }, { previousIncidentId: prev._id });
  } else if (rank < incident.severityRank) {
    // Escalate once; the condition makes it idempotent under concurrency.
    await Incident.updateOne(
      { _id: incident._id, severityRank: { $gt: rank } },
      {
        $set: { severity, severityRank: rank },
        $push: { timeline: { $each: [{ type: 'severity', by: null, at: new Date(), data: { to: severity, auto: true } }], $slice: -500 } },
      },
    );
  }

  // The incident is the source of truth, so a failure storing the raw alert is logged, not fatal.
  try {
    await Alert.create({ incidentId: incident._id, service, title, severity, message, source, externalId });
  } catch (e) {
    logger.warn({ err: e }, 'raw alert not stored');
  }
  return { incident, created };
};
