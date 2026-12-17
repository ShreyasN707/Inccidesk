const { api, makeUser } = require('./helpers');

test('register always creates an engineer, even if a role is sent', async () => {
  const res = await api('post', '/auth/register').send({ name: 'Eve', email: 'eve@t.io', password: 'password123', role: 'admin' });
  expect(res.status).toBe(201);
  expect(res.body.user.role).toBe('engineer');
});

test('login works, and a wrong password is a generic 401', async () => {
  await api('post', '/auth/register').send({ name: 'Bo', email: 'bo@t.io', password: 'password123' });
  expect((await api('post', '/auth/login').send({ email: 'bo@t.io', password: 'password123' })).status).toBe(200);
  expect((await api('post', '/auth/login').send({ email: 'bo@t.io', password: 'nope-nope' })).status).toBe(401);
});

test('protected routes need a token', async () => {
  expect((await api('get', '/incidents')).status).toBe(401);
  expect((await api('get', '/incidents', 'garbage')).status).toBe(401);
});

test('deactivating a user kills their existing token immediately', async () => {
  const admin = await makeUser('admin'); const eng = await makeUser();
  expect((await api('get', '/auth/me', eng.token)).status).toBe(200);
  await api('patch', `/users/${eng.user.id}`, admin.token).send({ isActive: false });
  expect((await api('get', '/auth/me', eng.token)).status).toBe(401);
});
