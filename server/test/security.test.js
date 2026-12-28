// What a stranger, or a curious student, could try once the app is online.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { anonymous, idOf, loginAs, query, setUp, tearDown } from './helpers.js';

const API = '/api/school1';
let admin, teacher, student, class9A;

before(async () => {
  await setUp();
  [admin, teacher, student] = await Promise.all(['admin', 'teacher', 'student'].map((name) => loginAs(name)));
  class9A = await idOf('classes', 'name', 'Class 9A');
});
after(tearDown);

test('the server does not start with a secret that others could guess', () => {
  const start = (secret) => spawnSync(process.execPath, ['src/index.js'], { env: { ...process.env, JWT_SECRET: secret }, encoding: 'utf8', timeout: 10_000 });
  for (const secret of ['', 'change-me', 'short']) {
    const { status, stderr } = start(secret);
    assert.equal(status, 1);
    assert.match(stderr, /JWT_SECRET/);
  }
});

test('every page tells the browser to run only our own scripts', async () => {
  const { headers } = await anonymous().get('/school1');
  assert.match(headers['content-security-policy'], /script-src 'self'/);
  assert.equal(headers['x-powered-by'], undefined);
});

test('ten wrong passwords lock that account for a while, but nobody else', async () => {
  const login = (email, password) => anonymous().post(`${API}/auth/login`).send({ email, password });
  for (let i = 0; i < 10; i++) await login('principal@school.test', `guess ${i}`).expect(401);
  await login('Principal@school.test ', 'password123').expect(429);
  await login('parent@school.test', 'password123').expect(200); // the same school, so the same address
});

test('an error never shows folders of the server', async () => {
  const essay = await idOf('homework', 'title', 'Essay: My favourite book');
  const [{ id }] = await query('SELECT hs.id FROM homework_submissions hs JOIN users u ON u.id = hs.student_id WHERE homework_id = ? AND u.name = ?', [essay, 'Kabir Mehta']);
  await rm(path.join(process.env.UPLOAD_DIR, 'school1'), { recursive: true });
  const { body } = await student.get(`${API}/submissions/${id}/file`).expect(404);
  assert.equal(body.error, 'This file is not on the server any more.');
  await student.put(`${API}/profile`).set('Content-Type', 'application/json').send('{"about": ').expect(400, { error: 'The request could not be read.' });
});

test('values of the wrong kind are refused instead of crashing the request', async () => {
  await admin.put(`${API}/admin/rules`).expect(204); // no body means no changes
  await admin.put(`${API}/admin/rules`).send({ attendance_opens: ['08:00'] }).expect(400);
  await admin.post(`${API}/admin/unlocks`).send({ teacher_id: { toString: 1 } }).expect(400);
  await admin.put(`${API}/classes/${class9A}/timetable/1`).send({ periods: { length: 7 } }).expect(400);
  await student.put(`${API}/profile`).send({ phone: ['1234567'] }).expect(400);
  await student.get(`${API}/students/1e300/marks`).expect(400);
});

test('a teacher cannot change the work of the other teachers of the class', async () => {
  const [exam] = await query("SELECT id, created_by FROM exams WHERE class_id = ? AND subject = 'English' LIMIT 1", [class9A]);
  const [quiz] = await query("SELECT id FROM quizzes WHERE class_id = ? AND title LIKE 'Science%'", [class9A]);
  const [lesson] = await query("SELECT id FROM materials WHERE class_id = ? AND subject = 'Science'", [class9A]);
  const kabir = await idOf('users', 'name', 'Kabir Mehta');
  const setMarks = () => teacher.put(`${API}/exams/${exam.id}/marks`).send({ marks: [{ student_id: kabir, marks: 1 }] });

  await setMarks().expect(403);
  await teacher.put(`${API}/quizzes/${quiz.id}`).send({ title: 'x', time_limit_minutes: 1 }).expect(403);
  await teacher.delete(`${API}/materials/${lesson.id}`).expect(403);
  const { body: lessons } = await teacher.get(`${API}/classes/${class9A}/materials`).expect(200);
  assert.deepEqual([...new Set(lessons.map((row) => `${row.subject} ${row.can_edit}`))].sort(), ['Maths true', 'Science false']);

  // When the English teacher leaves the class, another one can take over.
  await query('DELETE FROM teacher_classes WHERE teacher_id = ? AND class_id = ?', [exam.created_by, class9A]);
  await setMarks().expect(204);
});

test('a slow upload cannot add an answer after the quiz has ended', async () => {
  const quiz = await idOf('quizzes', 'title', 'Maths: Speed and graphs');
  const { body: attempt } = await student.post(`${API}/quizzes/${quiz}/start`).expect(200);
  const login = await anonymous().post(`${API}/auth/login`).send({ email: 'student@school.test', password: 'password123' });

  const server = app.listen(0);
  const upload = http.request({
    port: server.address().port, method: 'POST', path: `${API}/attempts/${attempt.attempt_id}/files`,
    headers: { cookie: login.headers['set-cookie'][0].split(';')[0], 'Content-Type': 'multipart/form-data; boundary=line' },
  });
  const answer = new Promise((resolve) => { upload.on('response', (res) => { res.resume(); resolve(res.statusCode); }); });
  upload.write('--line\r\nContent-Disposition: form-data; name="file"; filename="answer.pdf"\r\n\r\nfirst half');
  await new Promise((resolve) => { setTimeout(resolve, 200); });
  await student.post(`${API}/attempts/${attempt.attempt_id}/submit`).expect(200);
  upload.end(' second half\r\n--line--\r\n');

  assert.equal(await answer, 409);
  assert.equal((await query('SELECT id FROM attempt_files WHERE attempt_id = ?', [attempt.attempt_id])).length, 0);
  server.close();
});

test('live updates stop at once when an account is switched off', async () => {
  const id = await idOf('users', 'name', 'Ananya Iyer');
  const login = await anonymous().post(`${API}/auth/login`).send({ email: 'ananya@school.test', password: 'password123' });
  const server = app.listen(0);
  const stream = await new Promise((resolve) => {
    http.get({ port: server.address().port, path: `${API}/live`, headers: { cookie: login.headers['set-cookie'][0].split(';')[0] } }, resolve);
  });
  const ended = new Promise((resolve) => { stream.resume().on('end', resolve); });
  await admin.put(`${API}/users/${id}/active`).send({ is_active: false }).expect(204);
  await ended;
  server.close();
});

test('a small file that unpacks to something huge is refused', async () => {
  const read = (content, name) => teacher.post(`${API}/classes/${class9A}/import/read`).field('kind', 'marks').attach('file', content, name).expect(400);

  const picture = Buffer.alloc(33); // a PNG that says it is 60,000 x 60,000 pixels
  picture.writeUInt32BE(0x89504e47, 0);
  picture.writeUInt32BE(60_000, 16);
  picture.writeUInt32BE(60_000, 20);
  assert.match((await read(picture, 'list.png')).body.error, /megapixels/);

  const sheet = Buffer.alloc(60); // a zip whose list of contents names a file of 4 GB
  sheet.writeUInt32LE(0x02014b50, 0);
  sheet.writeUInt32LE(0xffffffff, 24);
  assert.match((await read(sheet, 'list.xlsx')).body.error, /too large/);

  const rows = ['Name,Marks', ...Array.from({ length: 600 }, (_, index) => `Student ${index},5`)].join('\n');
  assert.match((await read(Buffer.from(rows), 'list.csv')).body.error, /500 rows/);
});
