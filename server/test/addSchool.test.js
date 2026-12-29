// On your own computer, a school is added at once, without an email.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.HOST = '127.0.0.1'; // this must be set before the app is loaded
const { anonymous, setUp, tearDown } = await import('./helpers.js');
const { default: request } = await import('supertest');
const { app } = await import('../src/app.js');
const { closePool } = await import('../src/db.js');
const { removeDatabase } = await import('../db/recreate.js');
const { forgetSchoolList, listSchools } = await import('../src/schools.js');

const CODE = 'papayatreeschool';
const removeOld = async () => {
  forgetSchoolList();
  for (const code of await listSchools()) if (code.startsWith(CODE)) { await closePool(code); await removeDatabase(code); }
  forgetSchoolList();
};

before(async () => { await setUp(); await removeOld(); });
after(async () => { await removeOld(); await tearDown(); });

test('a new school is ready at once, in the list, and its admin is logged in', async () => {
  await anonymous().get('/api/signup').expect(200, { isOpen: true, needsEmail: false });
  const admin = request.agent(app);
  const school = { name: 'Papaya Tree School', email: 'head@papaya.example', password: 'papaya-tree-1' };
  await admin.post('/api/signup').send({ ...school, password: 'short' }).expect(400);
  await admin.post('/api/signup').send({ ...school, name: '' }).expect(400);
  await admin.post('/api/signup').send(school).expect(201, { code: CODE });
  assert.equal((await admin.get(`/api/${CODE}/auth/me`).expect(200)).body.role, 'admin');
  assert.ok((await anonymous().get('/api/schools')).body.some((one) => one.code === CODE && one.name === school.name));
  await anonymous().post(`/api/${CODE}/auth/login`).send({ email: school.email, password: school.password }).expect(200);
  await anonymous().post('/api/signup').send(school).expect(201, { code: `${CODE}2` }); // the same name gets its own address
});
