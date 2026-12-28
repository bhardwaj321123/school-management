// Exams, warnings, live updates and Google sign-in.
import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { OAuth2Client } from 'google-auth-library';
import { app } from '../src/app.js';
import { attendanceWarnings, marksWarnings } from '../src/warnings.js';
import { anonymous, idOf, loginAs, query, setUp, tearDown } from './helpers.js';

let admin, teacher, teacher2, student, parent, class9A, kabir, ananya;

before(async () => {
  await setUp();
  admin = await loginAs('admin');
  teacher = await loginAs('teacher');
  teacher2 = await loginAs('teacher2');
  student = await loginAs('student');
  parent = await loginAs('parent');
  class9A = await idOf('classes', 'name', 'Class 9A');
  kabir = await idOf('users', 'name', 'Kabir Mehta');
  ananya = await idOf('users', 'name', 'Ananya Iyer');
});
after(tearDown);

test('a teacher can add an exam and correct its marks; the student sees the class average', async () => {
  const exam = { subject: 'History', title: 'Test', date: '2026-01-10', max_marks: 20 };
  const url = `/api/school1/classes/${class9A}/exams`;
  const marks = [{ student_id: kabir, marks: 15 }, { student_id: ananya, marks: 10 }];

  await teacher.post(url).send({ ...exam, marks: [{ student_id: kabir, marks: 21 }] }).expect(400);
  await teacher.post(url).send({ ...exam, marks: [] }).expect(400);
  await teacher2.post(url).send({ ...exam, marks }).expect(403);
  await student.post(url).send({ ...exam, marks }).expect(403);
  const { id } = (await teacher.post(url).send({ ...exam, marks }).expect(201)).body;
  await teacher.put(`/api/school1/exams/${id}/marks`).send({ marks: [{ student_id: kabir, marks: 16 }, marks[1]] }).expect(204);

  const history = (await student.get(`/api/school1/students/${kabir}/marks`).expect(200)).body.find((row) => row.id === id);
  assert.match((await admin.get('/api/school1/admin/activity')).body[0].text, /Kabir Mehta in History, Test from 15 to 16/);
  assert.equal(history.percent, 80);
  assert.equal(history.class_percent, 65);
  await student.get(`/api/school1/students/${ananya}/marks`).expect(403);
  await student.get(`/api/school1/exams/${id}`).expect(403);
});

test('attendance warnings', () => {
  const days = (text) => [...text].map((letter) => ({ p: 'present', l: 'late', a: 'absent' })[letter]);
  assert.match(attendanceWarnings(days('aaapp'))[0].text, /last 3 school days/);
  assert.match(attendanceWarnings(days('paapapaplp'))[0].text, /Came to 60%/);
  assert.deepEqual(attendanceWarnings(days('aappppppppp')), []);
  assert.deepEqual(attendanceWarnings([]), []);
});

test('marks warnings compare a student with their own earlier marks', () => {
  const exams = (...percents) => percents.map((percent) => ({ subject: 'Maths', percent }));
  assert.equal(marksWarnings(exams(80, 80, 60))[0].text, 'Maths fell to 60%, usually 80%');
  assert.deepEqual(marksWarnings(exams(80, 80, 70)), []);
  assert.deepEqual(marksWarnings(exams(80, 40)), []); // too few exams
});

test('each user gets warnings only about students they can see', async () => {
  const names = async (client) => new Set((await client.get('/api/school1/warnings').expect(200)).body.map((row) => row.name));
  assert.ok((await names(teacher)).has('Dev Patel'));
  assert.deepEqual([...(await names(student))], ['Kabir Mehta']);
  assert.ok(!(await names(parent)).has('Dev Patel'));
});

test('an admin is warned about a double salary payment, but not about a correction', async () => {
  const salary = async () => (await admin.get('/api/school1/warnings')).body.filter((row) => row.about === 'salary');
  const before = (await salary()).length;
  const teacherId = await idOf('users', 'name', 'Rahul Verma');
  const payment = { teacher_id: teacherId, month: '2026-01', amount: '100', paid_on: '2026-01-31' };
  await admin.post('/api/school1/salaries').send(payment).expect(201);
  await admin.post('/api/school1/salaries').send({ ...payment, note: 'Correction' }).expect(201);
  assert.equal((await salary()).length, before);
  await admin.post('/api/school1/salaries').send(payment).expect(201);
  assert.equal((await salary()).length, before + 1);
});

test('live updates reach the class; only staff see the message', async () => {
  const server = app.listen(0);
  const stop = new AbortController();
  // Opens the stream as one user and returns a function that waits for the next event.
  async function listen(name) {
    const base = `http://127.0.0.1:${server.address().port}`;
    const login = await fetch(`${base}/api/school1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `${name}@school.test`, password: 'password123' }),
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const stream = (await fetch(`${base}/api/school1/live`, { headers: { cookie }, signal: stop.signal })).body
      .pipeThrough(new TextDecoderStream())
      .getReader();
    await stream.read(); // ":connected"
    return async () => JSON.parse((await stream.read()).value.replace('data: ', ''));
  }

  const nextForTeacher = await listen('teacher');
  const nextForStudent = await listen('student');
  const quiz = await idOf('quizzes', 'title', 'Social science: The French Revolution');
  const { attempt_id: attempt } = (await student.post(`/api/school1/quizzes/${quiz}/start`).expect(200)).body;
  await student.post(`/api/school1/attempts/${attempt}/submit`).expect(200);

  assert.match((await nextForTeacher()).message, /Kabir Mehta finished/);
  assert.deepEqual(await nextForStudent(), { classId: class9A, message: null });
  stop.abort();
  server.closeAllConnections();
  server.close();
});

test('Google sign-in works only for a verified email that already has an account', async () => {
  const signIn = () => anonymous().post('/api/school1/auth/google').send({ credential: 'from-google' });
  await signIn().expect(404); // not set up

  process.env.GOOGLE_CLIENT_ID = 'test-client';
  let payload = { email: 'student@school.test', email_verified: true };
  const verify = mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({ getPayload: () => payload }));

  assert.equal((await signIn().expect(200)).body.name, 'Kabir Mehta');
  assert.equal(verify.mock.calls[0].arguments[0].audience, 'test-client');
  payload = { email: 'student@school.test', email_verified: false };
  await signIn().expect(401);
  payload = { email: 'stranger@gmail.com', email_verified: true };
  await signIn().expect(403);
  await query("UPDATE users SET is_active = FALSE WHERE email = 'student@school.test'");
  payload = { email: 'student@school.test', email_verified: true };
  await signIn().expect(403);

  verify.mock.restore();
  await signIn().expect(401); // the real check rejects a made-up token
  delete process.env.GOOGLE_CLIENT_ID;
});
