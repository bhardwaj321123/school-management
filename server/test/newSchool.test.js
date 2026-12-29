// A real school on a public server: starting it by email, a forgotten password, and filling it from one file.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.DEMO_MODE = 'true'; // these must be set before the app is loaded
process.env.ALLOW_SIGNUP = 'true';
process.env.STORE_FILES = 'database';
process.env.BREVO_API_KEY = 'test';
process.env.MAIL_FROM = 'office@example.com';
process.env.PUBLIC_URL = 'https://school.example/';
const { anonymous, setUp, tearDown } = await import('./helpers.js');
const { default: request } = await import('supertest');
const { app } = await import('../src/app.js');
const { closePool, inSchool, query } = await import('../src/db.js');
const { removeDatabase, updateSchools } = await import('../db/recreate.js');
const { forgetSchoolList, listSchools } = await import('../src/schools.js');
const { emptyUploadFolder } = await import('../src/uploads.js');

const CODE = 'mangotreeschool';
const API = `/api/${CODE}`;
const emails = [];
globalThis.fetch = async (url, { body }) => { emails.push(JSON.parse(body)); return new Response('{}', { status: 201 }); };
const lastToken = () => emails.at(-1).textContent.match(/https:\/\/school\.example\/\S+#(\S+)/)[1];

const removeOld = async () => {
  forgetSchoolList();
  for (const code of await listSchools()) if (code.startsWith(CODE)) { await closePool(code); await removeDatabase(code); }
  forgetSchoolList();
};
const admin = request.agent(app);

before(async () => {
  await setUp();
  await removeOld();
});
after(async () => {
  await removeOld();
  await emptyUploadFolder(CODE);
  await tearDown();
});

test('a school starts only after its email link is opened, and is not in the public list', async () => {
  await anonymous().post('/api/signup').send({ name: 'Mango Tree School', email: 'not an email' }).expect(400);
  await anonymous().post('/api/signup').send({ name: 'Mango Tree School', email: 'Head@Mango.example' }).expect(204);
  assert.equal(emails.at(-1).to[0].email, 'head@mango.example');
  assert.ok(!emails.at(-1).textContent.includes('Mango Tree')); // strangers cannot send their own text
  await anonymous().get(`${API}/school`).expect(404);

  await admin.post('/api/signup/finish').send({ token: 'made.up.token', password: 'mango-tree-1' }).expect(400);
  await admin.post('/api/signup/finish').send({ token: lastToken(), password: 'mango-tree-1' }).expect(201, { code: CODE });
  await admin.post('/api/signup/finish').send({ token: lastToken(), password: 'other-password' }).expect(409);
  assert.equal((await admin.get(`${API}/auth/me`).expect(200)).body.role, 'admin');
  assert.equal((await anonymous().get('/api/schools')).body.some((school) => school.code === CODE), false);
});

test('the new school is real: no demo login, and files are kept in the database', async () => {
  assert.equal((await anonymous().get(`${API}/auth/config`)).body.isDemo, false);
  assert.equal((await anonymous().get('/api/school1/auth/config')).body.isDemo, true);
  const picture = Buffer.alloc(2_500_000, 7);
  await admin.put(`${API}/school/logo`).attach('file', picture, 'logo.png').expect(204);
  await emptyUploadFolder(CODE); // what a free host does at every restart
  const { body } = await anonymous().get(`${API}/school/logo`).expect(200);
  assert.ok(picture.equals(body));
  await admin.delete(`${API}/school/logo`).expect(204);
  assert.equal((await inSchool(CODE, () => query('SELECT name FROM file_parts'))).length, 0);
});

const CSV = `S.No,Student Name,Class,Section,Student Email,Father's Name,Father's Mobile,Parent Email
1,Asha Rao,IX,A,,Ravi Rao,98100 00001,ravi@mango.example
2,Nikhil Rao,Nursery,B,,Ravi Rao,98100 00001,ravi@mango.example
3,Tara Bose,9,A,tara@mango.example,Mita Bose,98100 00002,
4,Joy Bose,10th,A,,Mita Bose,98100 00002,
5,Nobody,14,A,,,,
6,No Email,9,A,wrong,,,`;

test('one file fills the school: classes, students, parents and siblings', async () => {
  const { body } = await admin.post(`${API}/school-list/read`).attach('file', Buffer.from(CSV), 'school.csv').expect(200);
  assert.deepEqual(body.rows.map((row) => row.class), ['Class 9A', 'Nursery B', 'Class 9A', 'Class 10A', '14 A', 'Class 9A']);
  assert.deepEqual(body.rows.map((row) => row.problem === null), [true, true, true, true, false, false]);
  const rows = body.rows.filter((row) => !row.problem);
  await admin.post(`${API}/school-list`).send({ rows: body.rows }).expect(400); // a row with a problem is never saved

  const { body: saved } = await admin.post(`${API}/school-list`).send({ rows }).expect(201);
  assert.equal(saved.logins.filter((login) => login.role === 'student').length, 4);
  assert.deepEqual(saved.logins.filter((login) => login.role === 'parent').map((login) => login.email), ['ravi@mango.example', `mita.bose@${CODE}.local`]);
  const again = await admin.post(`${API}/school-list`).send({ rows }).expect(201);
  assert.deepEqual([again.body.logins.length, again.body.skipped.length], [0, 4]);

  const { email, password } = saved.logins.find((login) => login.name === 'Ravi Rao');
  const ravi = request.agent(app);
  await ravi.post(`${API}/auth/login`).send({ email, password }).expect(200);
  assert.deepEqual((await ravi.get(`${API}/students`)).body.map((child) => child.name), ['Nikhil Rao', 'Asha Rao']);
  await ravi.post(`${API}/school-list`).send({ rows }).expect(403);
  await ravi.post(`${API}/school-list/read`).attach('file', Buffer.from(CSV), 'school.csv').expect(403);
});

test('a forgotten password: the link works once, and only for its own account', async () => {
  const before = emails.length;
  await anonymous().post(`${API}/auth/forgot`).send({ email: 'nobody@mango.example' }).expect(204);
  await anonymous().post(`${API}/auth/forgot`).send({ email: `mita.bose@${CODE}.local` }).expect(204);
  await anonymous().post(`${API}/auth/forgot`).send({ email: 'head@mango.example' }).set('Host', 'evil.example').expect(204);
  await new Promise((resolve) => { setTimeout(resolve, 100); });
  assert.equal(emails.length, before + 1);
  const token = lastToken();

  await anonymous().get(`${API}/auth/me`).set('Cookie', `login_${CODE}=${token}`).expect(401); // the link is not a login
  await anonymous().post('/api/school1/auth/new-password').send({ token, password: 'stolen-password' }).expect(403);
  await anonymous().post(`${API}/auth/new-password`).send({ token, password: 'short' }).expect(400);
  const loginCookie = (await admin.post(`${API}/auth/login`).send({ email: 'head@mango.example', password: 'mango-tree-1' })).headers['set-cookie'][0].match(/=([^;]+)/)[1];
  await anonymous().post(`${API}/auth/new-password`).send({ token: loginCookie, password: 'stolen-password' }).expect(400);

  await anonymous().post(`${API}/auth/new-password`).send({ token, password: 'brand-new-password' }).expect(200);
  await anonymous().post(`${API}/auth/new-password`).send({ token, password: 'second-password' }).expect(400);
  await admin.get(`${API}/auth/me`).expect(401); // logged out everywhere
  await admin.post(`${API}/auth/login`).send({ email: 'HEAD@mango.example', password: 'brand-new-password' }).expect(200);
});

test('one person gets at most three emails an hour', async () => {
  const before = emails.length;
  for (let i = 0; i < 5; i++) await anonymous().post(`${API}/auth/forgot`).send({ email: 'ravi@mango.example' }).expect(204);
  await new Promise((resolve) => { setTimeout(resolve, 100); });
  assert.equal(emails.length, before + 3);
});

test('a school from an older version gets the new tables and keeps its data', async () => {
  const here = (sql) => inSchool(CODE, () => query(sql));
  await here('DROP TABLE fee_payments');
  await here('DROP TABLE fee_dues');
  await here("DELETE FROM settings WHERE name = 'db_version'");
  await here('ALTER TABLE school DROP COLUMN is_listed, DROP COLUMN design');
  await updateSchools();
  await updateSchools(); // the second time there is nothing to do
  await admin.get(`${API}/fees`).expect(200);
  assert.equal((await here('SELECT id FROM users')).length, 7);
});
