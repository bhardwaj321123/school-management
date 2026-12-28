// Who can log in, and who can see or do what.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { anonymous, idOf, loginAs, query, setUp, tearDown } from './helpers.js';

let admin, teacher, teacher2, student, parent;
let class9A, class9B, kabir, ananya, isha;

before(async () => {
  await setUp();
  admin = await loginAs('admin');
  teacher = await loginAs('teacher');
  teacher2 = await loginAs('teacher2'); // teaches Class 9B only
  student = await loginAs('student'); // Kabir, in Class 9A
  parent = await loginAs('parent'); // of Kabir and Isha
  class9A = await idOf('classes', 'name', 'Class 9A');
  class9B = await idOf('classes', 'name', 'Class 9B');
  kabir = await idOf('users', 'name', 'Kabir Mehta');
  ananya = await idOf('users', 'name', 'Ananya Iyer');
  isha = await idOf('users', 'name', 'Isha Mehta');
});
after(tearDown);

test('a wrong password is rejected', async () => {
  await anonymous().post('/api/school1/auth/login').send({ email: 'admin@school.test', password: 'nope' }).expect(401);
});

test('the login cookie is httpOnly and SameSite=Strict, and no password hash is sent', async () => {
  const res = await anonymous()
    .post('/api/school1/auth/login')
    .send({ email: 'admin@school.test', password: 'password123' })
    .expect(200);
  assert.match(res.headers['set-cookie'][0], /HttpOnly/);
  assert.match(res.headers['set-cookie'][0], /SameSite=Strict/);
  assert.equal(res.body.password_hash, undefined);
});

test('the API needs a login, and a forged token does not work', async () => {
  await anonymous().get('/api/school1/classes').expect(401);
  await anonymous().get('/api/school1/classes').set('Cookie', 'login_school1=forged').expect(401);
});

test('each role sees only its own classes', async () => {
  const names = async (client) => (await client.get('/api/school1/classes').expect(200)).body.map((c) => c.name);
  const all = await names(admin);
  assert.equal(all.length, 30);
  assert.deepEqual([...all.slice(0, 3), ...all.slice(-2)], ['Nursery A', 'Nursery B', 'LKG A', 'Class 12A', 'Class 12B']);
  assert.deepEqual(await names(teacher2), ['Class 9B']);
  assert.deepEqual(await names(student), ['Class 9A']);
  assert.deepEqual(await names(parent), ['Class 9A', 'Class 9B']);
});

test('a student can open their own records but not a classmate’s', async () => {
  for (const page of ['attendance', 'quizzes', 'homework']) {
    await student.get(`/api/school1/students/${kabir}/${page}`).expect(200);
    await student.get(`/api/school1/students/${ananya}/${page}`).expect(403);
  }
});

test('a parent can open their children’s records but not another child’s', async () => {
  await parent.get(`/api/school1/students/${kabir}/attendance`).expect(200);
  await parent.get(`/api/school1/students/${isha}/attendance`).expect(200);
  await parent.get(`/api/school1/students/${ananya}/attendance`).expect(403);
});

test('a teacher cannot use a class they do not teach', async () => {
  for (const page of ['attendance?date=2026-01-05', 'attendance/changes', 'quizzes', 'homework', 'leaderboard']) {
    await teacher2.get(`/api/school1/classes/${class9A}/${page}`).expect(403);
    await teacher2.get(`/api/school1/classes/${class9B}/${page}`).expect(200);
  }
  await teacher2.post(`/api/school1/classes/${class9A}/quizzes`).send({}).expect(403);
  await teacher2.post(`/api/school1/classes/${class9A}/homework`).field('title', 'x').expect(403);
});

test('students and parents cannot do staff work', async () => {
  for (const client of [student, parent]) {
    await client.put(`/api/school1/classes/${class9A}/attendance`).send({ date: '2026-01-05', entries: [] }).expect(403);
    await client.post(`/api/school1/classes/${class9A}/quizzes`).send({}).expect(403);
    await client.post(`/api/school1/classes/${class9A}/homework`).expect(403);
    await client.get(`/api/school1/classes/${class9A}/homework`).expect(403);
  }
});

test('only an admin can manage users and classes', async () => {
  for (const client of [teacher, student, parent]) {
    await client.get('/api/school1/users').expect(403);
    await client.post('/api/school1/classes').send({ grade: '9', section: 'C' }).expect(403);
  }
  assert.equal((await admin.post('/api/school1/classes').send({ grade: '9', section: 'C' }).expect(201)).body.name, 'Class 9C');
  await admin.post('/api/school1/classes').send({ grade: '9', section: 'C' }).expect(409);
  await admin.post('/api/school1/classes').send({ grade: '13', section: 'A' }).expect(400);
});

test('an admin can create a student, who can then log in', async () => {
  const user = { name: 'Nina Roy', email: 'nina@school.test', role: 'student', class_id: class9A };
  await admin.post('/api/school1/users').send({ ...user, password: 'short' }).expect(400);
  await admin.post('/api/school1/users').send({ ...user, password: 'password123' }).expect(201);
  await admin.post('/api/school1/users').send({ ...user, password: 'password123' }).expect(409);
  await loginAs('nina');
});

test('a parent can only be linked to students', async () => {
  const teacherId = await idOf('users', 'name', 'Rahul Verma');
  const body = { name: 'P', email: 'p@school.test', role: 'parent', password: 'password123', student_ids: [teacherId] };
  await admin.post('/api/school1/users').send(body).expect(400);
  // The transaction was rolled back, so no half-finished account is left.
  assert.equal((await query("SELECT id FROM users WHERE email = 'p@school.test'")).length, 0);
});

test('editing a user keeps the old password when none is given', async () => {
  await admin
    .put(`/api/school1/users/${ananya}`)
    .send({ name: 'Ananya R. Iyer', email: 'ananya@school.test', class_id: class9A })
    .expect(204);
  await loginAs('ananya');
});

test('a deactivated user is locked out at once, even with a valid cookie', async () => {
  const dev = await loginAs('dev');
  await dev.get('/api/school1/auth/me').expect(200);
  await admin.put(`/api/school1/users/${await idOf('users', 'name', 'Dev Patel')}/active`).send({ is_active: false }).expect(204);
  await dev.get('/api/school1/auth/me').expect(401);
});

test('changing a password logs out the other devices', async () => {
  const phone = await loginAs('rohan');
  const laptop = await loginAs('rohan');
  await laptop.put('/api/school1/auth/password').send({ old_password: 'wrong', new_password: 'password456' }).expect(400);
  await laptop.put('/api/school1/auth/password').send({ old_password: 'password123', new_password: 'password456' }).expect(204);
  await laptop.get('/api/school1/auth/me').expect(200);
  await phone.get('/api/school1/auth/me').expect(401);
});

test('the principal can see everything but not edit school work', async () => {
  const principal = await loginAs('principal');
  await principal.get(`/api/school1/students/${kabir}/attendance`).expect(200);
  await principal.get(`/api/school1/classes/${class9A}/quizzes`).expect(200);
  await principal.post(`/api/school1/classes/${class9A}/quizzes`).send({}).expect(403);
  await principal.post(`/api/school1/classes/${class9A}/homework`).expect(403);
  await principal.get('/api/school1/users').expect(403);
  await principal.get('/api/school1/salaries').expect(403);
});

test('an admin cannot deactivate their own account', async () => {
  const id = await idOf('users', 'name', 'Meera Nair');
  await admin.put(`/api/school1/users/${id}/active`).send({ is_active: false }).expect(400);
});

test('logging out ends the session', async () => {
  const client = await loginAs('zoya');
  await client.post('/api/school1/auth/logout').expect(204);
  await client.get('/api/school1/auth/me').expect(401);
});
