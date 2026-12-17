const { api, makeUser, apiKey, sendAlert, alert } = require('./helpers');
const { Incident, Runbook } = require('../src/models');

const newIncident = async (over) => (await sendAlert(await apiKey(), alert(over))).body.incidentId;

test('state machine rejects illegal transitions with 409 and leaves the timeline alone', async () => {
  const { token } = await makeUser();
  const id = await newIncident();
  expect((await api('patch', `/incidents/${id}/status`, token).send({ to: 'acknowledged' })).status).toBe(200);
  expect((await api('patch', `/incidents/${id}/status`, token).send({ to: 'acknowledged' })).status).toBe(409);
  expect((await api('patch', `/incidents/${id}/status`, token).send({ to: 'resolved' })).status).toBe(400); // note required
  expect((await Incident.findById(id)).timeline).toHaveLength(2);
});

test('two concurrent resolves: one wins, one gets 409', async () => {
  const a = await makeUser(); const b = await makeUser();
  const id = await newIncident();
  const body = { to: 'resolved', note: 'fixed' };
  const res = await Promise.all([api('patch', `/incidents/${id}/status`, a.token).send(body), api('patch', `/incidents/${id}/status`, b.token).send(body)]);
  expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
});

test('reopening conflicts when a newer active incident exists', async () => {
  const admin = await makeUser('admin');
  const id = await newIncident();
  await api('patch', `/incidents/${id}/status`, admin.token).send({ to: 'resolved', note: 'ok' });
  await newIncident(); // same problem fires again -> new active incident
  expect((await api('patch', `/incidents/${id}/status`, admin.token).send({ to: 'open' })).status).toBe(409);
});

test('role rules: engineers cannot reopen, change severity or assign others', async () => {
  const eng = await makeUser(); const other = await makeUser(); const admin = await makeUser('admin');
  const id = await newIncident();
  expect((await api('patch', `/incidents/${id}/severity`, eng.token).send({ severity: 'P1' })).status).toBe(403);
  expect((await api('patch', `/incidents/${id}/assign`, eng.token).send({ assigneeId: other.user.id })).status).toBe(403);
  expect((await api('patch', `/incidents/${id}/assign`, eng.token).send({ assigneeId: eng.user.id })).status).toBe(200); // take it
  expect((await api('patch', `/incidents/${id}/assign`, other.token).send({ assigneeId: other.user.id })).status).toBe(409); // already taken
  expect((await api('patch', `/incidents/${id}/assign`, admin.token).send({ assigneeId: other.user.id })).status).toBe(200);
  expect((await api('patch', `/incidents/${id}/severity`, admin.token).send({ severity: 'P1' })).status).toBe(200);
});

test('runbook matching: exact title beats service default, default beats none', async () => {
  const { token } = await makeUser();
  const id = await newIncident();
  expect((await api('get', `/incidents/${id}`, token)).body.runbook).toBeNull();
  await Runbook.create({ title: 'default', service: 'payment-api', alertKey: null, steps: 's' });
  expect((await api('get', `/incidents/${id}`, token)).body.runbook.title).toBe('default');
  await Runbook.create({ title: 'exact', service: 'payment-api', alertKey: 'high error rate', steps: 's' });
  expect((await api('get', `/incidents/${id}`, token)).body.runbook.title).toBe('exact');
});

test('dashboard reports open, unassigned and noisy numbers', async () => {
  const { token } = await makeUser();
  const key = await apiKey();
  await Promise.all([1, 2, 3].map(() => sendAlert(key, alert())));
  await sendAlert(key, alert({ service: 'db-01', title: 'Disk full', severity: 'P3' }));
  const { body } = await api('get', '/dashboard', token);
  expect(body.open).toMatchObject({ total: 2, P2: 1, P3: 1 });
  expect(body.unassigned).toBe(2);
  expect(body.alerts24h).toBe(4);
  expect(body.noisy[0]).toMatchObject({ service: 'payment-api', alerts: 3, incidents: 1 });
});
