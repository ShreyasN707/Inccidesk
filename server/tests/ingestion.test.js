const { sendAlert, apiKey, alert, api } = require('./helpers');
const { Incident, Alert, Service } = require('../src/models');

test('20 simultaneous identical alerts create exactly one incident', async () => {
  const key = await apiKey();
  const res = await Promise.all(Array.from({ length: 20 }, () => sendAlert(key, alert())));
  expect(res.every((r) => [200, 201].includes(r.status))).toBe(true);
  expect(res.filter((r) => r.status === 201)).toHaveLength(1);
  const incidents = await Incident.find();
  expect(incidents).toHaveLength(1);
  expect(incidents[0].alertCount).toBe(20);
  expect(incidents[0].timeline).toHaveLength(1); // duplicates never grow the timeline
  expect(await Alert.countDocuments()).toBe(20);
});

test('titles are normalised before deduping', async () => {
  const key = await apiKey();
  await sendAlert(key, alert({ title: 'High error rate' }));
  await sendAlert(key, alert({ title: '  HIGH   Error Rate ' }));
  expect(await Incident.countDocuments()).toBe(1);
});

test('an alert after resolution opens a new, linked incident', async () => {
  const key = await apiKey();
  const first = await sendAlert(key, alert());
  await Incident.updateOne({ _id: first.body.incidentId }, { status: 'resolved', isActive: false, resolvedAt: new Date() });
  const second = await sendAlert(key, alert());
  expect(second.status).toBe(201);
  const inc = await Incident.findById(second.body.incidentId);
  expect(String(inc.previousIncidentId)).toBe(first.body.incidentId);
});

test('a higher-severity duplicate escalates the incident once', async () => {
  const key = await apiKey();
  await sendAlert(key, alert({ severity: 'P3' }));
  await Promise.all([sendAlert(key, alert({ severity: 'P1' })), sendAlert(key, alert({ severity: 'P1' }))]);
  const inc = await Incident.findOne();
  expect(inc.severity).toBe('P1');
  expect(inc.timeline.filter((t) => t.type === 'severity')).toHaveLength(1);
});

test('unknown services are accepted and registered as unmapped', async () => {
  const key = await apiKey();
  const res = await sendAlert(key, alert({ service: 'Brand New Service' }));
  expect(res.status).toBe(201);
  expect((await Service.findOne({ key: 'brand-new-service' })).status).toBe('unmapped');
});

test('the same externalId is processed only once', async () => {
  const key = await apiKey();
  await sendAlert(key, alert({ externalId: 'evt-1' }));
  await sendAlert(key, alert({ externalId: 'evt-1' }));
  expect((await Incident.findOne()).alertCount).toBe(1);
});

test('bad payloads and bad keys are rejected', async () => {
  const key = await apiKey();
  expect((await sendAlert(key, { service: 'x' })).status).toBe(400);
  expect((await sendAlert(key, alert({ severity: 'P9' }))).status).toBe(400);
  expect((await api('post', '/alerts').send(alert())).status).toBe(401);
  expect((await sendAlert('idk_wrong', alert())).status).toBe(401);
});
