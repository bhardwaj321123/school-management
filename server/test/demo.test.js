// The public demo: strangers share the accounts, so nobody may spoil them for the next visitor.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.DEMO_MODE = 'true'; // must be set before the app is loaded
const { anonymous, idOf, loginAs, query, tearDown } = await import('./helpers.js');
const { resetDemo, resetIfNeeded } = await import('../src/demo.js');

const API = '/api/school1';
let admin;

before(async () => {
  await resetDemo();
  admin = await loginAs('admin');
});
after(tearDown);

test('the login page learns that this is the demo', async () => {
  assert.equal((await anonymous().get(`${API}/auth/config`)).body.isDemo, true);
});

test('nobody can lock the others out', async () => {
  const id = await idOf('users', 'email', 'teacher@school.test');
  await admin.put(`${API}/auth/password`).send({ old_password: 'password123', new_password: 'only-mine-now' }).expect(403);
  await admin.put(`${API}/users/${id}/active`).send({ is_active: false }).expect(403);
  await admin.put(`${API}/users/${id}`).send({ name: 'X', email: 'x@x.test', class_ids: [] }).expect(403);
});

test('no files are kept, and forms without a file still work', async () => {
  await admin.put(`${API}/school/logo`).attach('file', Buffer.from('x'), 'logo.png').expect(403);
  const post = () => admin.post(`${API}/news`).field({ topic: 'notice', title: 'Hello', text: 'Everyone' });
  await post().attach('file', Buffer.from('x'), 'photo.png').expect(403);
  await post().expect(201);
});

test('the colours can change, but not the name', async () => {
  const look = { main_color: '#224466', accent_color: '#ffcc00', style: 'modern', building: 'courtyard' };
  await admin.put(`${API}/school`).send({ ...look, name: 'Rude name' }).expect(204);
  const { body: school } = await anonymous().get(`${API}/school`);
  assert.deepEqual([school.name, school.main_color], ['School 1', '#224466']);
});

test('a reset brings the first data back, and requests wait for it', async () => {
  const reset = resetDemo();
  const { body: school } = await anonymous().get(`${API}/school`).expect(200);
  assert.equal(school.main_color, '#8c2531');
  await reset;
  assert.equal((await query("SELECT id FROM news WHERE title = 'Hello'")).length, 0);
  await admin.get(`${API}/users`).expect(200); // the login still works
});

test('the demo is made new only after a change, and when it has been quiet for a while', async () => {
  const look = { main_color: '#224466', accent_color: '#ffcc00', style: 'modern', building: 'courtyard', name: 'x' };
  const color = async () => (await anonymous().get(`${API}/school`)).body.main_color;
  await admin.put(`${API}/school`).send(look).expect(204);
  await resetIfNeeded();
  assert.equal(await color(), '#224466'); // somebody is still using it
  await resetIfNeeded(Date.now() + 11 * 60_000);
  assert.equal(await color(), '#8c2531');
});
