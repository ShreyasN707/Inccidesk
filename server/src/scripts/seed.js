// Dev/demo data. WARNING: wipes all collections first.
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { connect } = require('../config/db');
const models = require('../models');
const { ingest } = require('../services/ingestion');
const incidents = require('../services/incident');
const { createApiKey } = require('../services/auth');
const { normalise } = require('../utils');

(async () => {
  await connect();
  await Promise.all(Object.values(models).map((m) => m.deleteMany({})));

  const hash = await bcrypt.hash('Password@123', 12);
  const [admin, asha, ravi] = await models.User.create([
    { name: 'Admin', email: 'admin@example.com', passwordHash: hash, role: 'admin' },
    { name: 'Asha', email: 'asha@example.com', passwordHash: hash },
    { name: 'Ravi', email: 'ravi@example.com', passwordHash: hash },
  ]);

  await models.Runbook.create([
    { title: 'Payment API: general guide', service: 'payment-api', alertKey: null, updatedBy: admin._id,
      steps: '1. Open the service dashboard\n2. Check the last deployment\n3. Check database connections\n4. Escalate to the team lead after 15 minutes' },
    { title: 'Payment API: high error rate', service: 'payment-api', alertKey: normalise('High error rate'), updatedBy: admin._id,
      steps: '1. **Roll back** if a deploy went out in the last hour\n2. Restart the pods\n3. Check upstream gateway status\n4. Post an update in the incident comments' },
    { title: 'Orders DB: slow queries', service: 'orders-db', alertKey: normalise('Slow queries'), updatedBy: admin._id,
      steps: '1. Run `db.currentOp()` and find long-running queries\n2. Kill the offender\n3. Check missing indexes' },
  ]);

  for (let i = 0; i < 5; i += 1) await ingest({ service: 'payment-api', title: 'High error rate', severity: i === 3 ? 'P1' : 'P2', message: '5xx above 10%' });
  const disk = await ingest({ service: 'db-01', title: 'Disk almost full', severity: 'P2', message: '92% used' });
  await ingest({ service: 'orders-db', title: 'Slow queries', severity: 'P3' });
  await incidents.assign(disk.incident.id, admin, ravi.id);
  await incidents.changeStatus(disk.incident.id, ravi, { to: 'acknowledged' });

  const old = await ingest({ service: 'search-api', title: 'Cache hit ratio low', severity: 'P3' });
  await incidents.changeStatus(old.incident.id, asha, { to: 'resolved', note: 'Flushed and warmed the cache' });
  await models.Incident.updateOne({ _id: old.incident._id }, { createdAt: new Date(Date.now() - 2 * 3600 * 1000) });

  const { key } = await createApiKey('demo-monitor', admin._id);
  console.log('\nSeeded.\n  admin@example.com / Password@123 (admin)\n  asha@example.com  / Password@123 (engineer)');
  console.log(`\nDemo API key (shown once):\n  ${key}\n`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
