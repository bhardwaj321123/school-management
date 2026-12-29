// Two schools in one app: each has its own look, people and data.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import { anonymous, idOf, loginAs, setUp, tearDown } from './helpers.js';

let admin1, admin2;
const LOOK = { name: 'School 1', main_color: '#112233', accent_color: '#ffcc00', style: 'modern', building: 'courtyard' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

before(async () => {
  await setUp('school2');
  admin1 = await loginAs('admin');
  admin2 = await loginAs('admin', 'school2');
});
after(tearDown);

test('the start page lists both schools with their own colours', async () => {
  const { body } = await anonymous().get('/api/schools').expect(200);
  assert.deepEqual(body.map((school) => [school.code, school.name]), [['school1', 'School 1'], ['school2', 'School 2']]);
  assert.notEqual(body[0].main_color, body[1].main_color);
});

test('anyone can open a school’s home page, but it names no student or teacher', async () => {
  const { body } = await anonymous().get('/api/school1/school/page').expect(200);
  assert.equal(body.totals.students, 150);
  assert.ok(!JSON.stringify(body).includes('Kabir'));
});

test('an address without a school gives 404', async () => {
  await anonymous().get('/api/nowhere/school').expect(404);
  await anonymous().get('/api/school1_x/school').expect(404);
});

test('each school has its own people', async () => {
  const names = async (admin, school) => (await admin.get(`/api/${school}/students`).expect(200)).body.map((student) => student.name);
  assert.ok((await names(admin1, 'school1')).includes('Kabir Mehta'));
  const school2 = await names(admin2, 'school2');
  assert.ok(school2.includes('Diya Reddy') && !school2.includes('Kabir Mehta'));
});

test('a login for one school does not work in another school', async () => {
  await admin1.get('/api/school2/students').expect(401);
  // The same token under the other school's cookie name is refused as well.
  const token = jwt.sign({ school: 'school1', userId: 1, version: 0 }, process.env.JWT_SECRET);
  await anonymous().get('/api/school1/students').set('Cookie', `login_school1=${token}`).expect(200);
  await anonymous().get('/api/school2/students').set('Cookie', `login_school2=${token}`).expect(401);
});

test('only the admin can change the look, and only of their own school', async () => {
  await (await loginAs('principal')).put('/api/school1/school').send(LOOK).expect(403);
  await anonymous().put('/api/school1/school').send(LOOK).expect(401);
  await admin2.put('/api/school1/school').send(LOOK).expect(401);

  await admin1.put('/api/school1/school').send(LOOK).expect(204);
  assert.equal((await anonymous().get('/api/school1/school')).body.main_color, '#112233');
  assert.equal((await anonymous().get('/api/school2/school')).body.main_color, '#0c3470');
});

test('a colour or style that could break the page is refused', async () => {
  await admin1.put('/api/school1/school').send({ ...LOOK, main_color: 'red;}' }).expect(400);
  await admin1.put('/api/school1/school').send({ ...LOOK, style: 'other' }).expect(400);
});

const DESIGN = {
  shape: 'wings', floors: 3, bays: 7, wall: 'paint', windows: 'arched', roof: 'tiles', tower: 'clock', trees: 'many',
  paintColor: '#D9E4DC', trimColor: '#f3ede0', tilesColor: '#35506e', bus: true, flag: true, solar: false, court: true,
};

test('the admin can change the building, and everyone sees it, also before login', async () => {
  await admin1.put('/api/school1/school/building').send({ design: { ...DESIGN, note: 'not a part' } }).expect(204);
  assert.deepEqual((await anonymous().get('/api/school1/school')).body.design, { ...DESIGN, paintColor: '#d9e4dc' });
  assert.equal((await anonymous().get('/api/school2/school')).body.design, null);
});

test('only the admin of the school can change its building', async () => {
  await (await loginAs('principal')).put('/api/school1/school/building').send({ design: DESIGN }).expect(403);
  await (await loginAs('teacher')).put('/api/school1/school/building').send({ design: DESIGN }).expect(403);
  await anonymous().put('/api/school1/school/building').send({ design: DESIGN }).expect(401);
  await admin2.put('/api/school1/school/building').send({ design: DESIGN }).expect(401);
});

test('a building with an unknown part, size or colour is refused', async () => {
  const wrong = [{ shape: 'castle' }, { floors: 40 }, { floors: 2.5 }, { bays: 1 }, { roof: ['flat'] }, { paintColor: 'red;}' }, { tilesColor: null }];
  for (const part of wrong) await admin1.put('/api/school1/school/building').send({ design: { ...DESIGN, ...part } }).expect(400);
  await admin1.put('/api/school1/school/building').send({}).expect(400);
  await admin1.put('/api/school1/school/building').send({ design: 'wings' }).expect(400);
});

test('the logo is saved in the right school, and can be removed', async () => {
  await admin1.put('/api/school1/school/logo').attach('file', PNG, 'logo.png').expect(204);
  await anonymous().get('/api/school1/school/logo').expect(200).expect('Content-Type', 'image/png');
  await anonymous().get('/api/school2/school/logo').expect(404);
  await admin1.put('/api/school1/school/name').attach('file', PNG, 'logo.png').expect(400);
  await admin1.delete('/api/school1/school/logo').expect(204);
  await anonymous().get('/api/school1/school/logo').expect(404);
});

test('a photo uploaded in one school belongs to that school’s own account', async () => {
  const student = await loginAs('student', 'school2');
  await student.put('/api/school2/profile/photo').attach('file', PNG, 'me.png').expect(204);
  assert.equal(Object.keys((await student.get('/api/school2/photos')).body).length, 1);
  assert.deepEqual((await (await loginAs('student')).get('/api/school1/photos')).body, {});
  assert.ok(await idOf('users', 'name', 'Kabir Mehta'));
});
