// Teachers' attendance, remarks, chat, and lessons.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { today } from '../src/dates.js';
import { idOf, loginAs, setUp, tearDown } from './helpers.js';

let admin, principal, teacher, teacher2, student, parent, class9A, rahul, sunita, kabir, isha, neha;

before(async () => {
  await setUp();
  [admin, principal, teacher, teacher2, student, parent] = await Promise.all(
    ['admin', 'principal', 'teacher', 'teacher2', 'student', 'parent'].map((name) => loginAs(name))
  );
  class9A = await idOf('classes', 'name', 'Class 9A');
  rahul = await idOf('users', 'name', 'Rahul Verma'); // teaches 9A and 9B
  sunita = await idOf('users', 'name', 'Sunita Rao'); // teaches 9B only
  kabir = await idOf('users', 'name', 'Kabir Mehta');
  isha = await idOf('users', 'name', 'Isha Mehta');
  neha = await idOf('users', 'name', 'Neha Mehta');
});
after(tearDown);

test('a teacher checks in once a day, and the principal sees and can correct it', async () => {
  await principal.post('/api/school1/check-in').expect(403);
  await teacher.post('/api/school1/check-in').expect(201);
  await teacher.post('/api/school1/check-in').expect(409);

  const list = (await principal.get('/api/school1/teachers').expect(200)).body;
  assert.ok(list.find((row) => row.id === rahul).check_in_at);
  assert.equal(list.find((row) => row.id === sunita).today, null);

  const correct = (client, status) => client.put(`/api/school1/teachers/${rahul}/attendance`).send({ date: today(), status });
  await correct(teacher, 'present').expect(403);
  await correct(principal, 'absent').expect(204);
  assert.equal((await principal.get(`/api/school1/teachers/${rahul}`)).body.days[0].status, 'absent');
  assert.match((await admin.get('/api/school1/admin/activity')).body[0].text, /Rahul Verma's attendance .* to absent/);
});

test('remarks: written by the student’s teachers, read by the family', async () => {
  const url = `/api/school1/students/${kabir}/remarks`;
  const remark = { type: 'praise', text: 'Great project work.' };
  await teacher2.post(url).send(remark).expect(403);
  await parent.post(url).send(remark).expect(403);
  await teacher.post(url).send(remark).expect(201);

  const [latest] = (await parent.get(url).expect(200)).body;
  assert.deepEqual([latest.text, latest.author_name], [remark.text, 'Rahul Verma']);
  await (await loginAs('ananya')).get(url).expect(403);
  await principal.delete(`/api/school1/remarks/${latest.id}`).expect(403);
  await teacher.delete(`/api/school1/remarks/${latest.id}`).expect(204);
});

test('chat: one parent, one teacher, one child', async () => {
  const chat = `/api/school1/chats/${kabir}/${neha}/${rahul}`;
  assert.equal((await teacher.get('/api/school1/chats').expect(200)).body.find((row) => row.student_id === kabir).unread, 1);
  await parent.post(chat).send({ text: 'Thank you!' }).expect(201);
  await teacher.get(chat).expect(200);
  assert.equal((await teacher.get('/api/school1/chats')).body.find((row) => row.student_id === kabir).unread, 0);
  await teacher.post(chat).send({ text: 'You are welcome.' }).expect(201);
  assert.equal((await parent.get(chat).expect(200)).body.at(-1).text, 'You are welcome.');

  await teacher2.get(chat).expect(403);
  await student.get(chat).expect(403);
  await principal.get(chat).expect(403);
  await parent.post(`/api/school1/chats/${kabir}/${neha}/${sunita}`).send({ text: 'Hi' }).expect(403); // not Kabir's teacher
  await parent.post(`/api/school1/chats/${isha}/${neha}/${sunita}`).send({ text: 'Hi' }).expect(201);
  await admin.get(chat).expect(200);
  await admin.post(chat).send({ text: 'Hi' }).expect(403); // may read, not write
});

test('lessons: teachers add files or links, the class opens them', async () => {
  const url = `/api/school1/classes/${class9A}/materials`;
  const details = { type: 'notes', subject: 'Maths', title: 'Circles' };
  await student.post(url).field(details).expect(403);
  await teacher.post(url).field(details).expect(400); // neither a file nor a link
  await teacher.post(url).field({ ...details, link: 'javascript:alert(1)' }).expect(400);
  await teacher.post(url).field(details).attach('file', Buffer.from('<h1>'), 'x.html').expect(400);
  const { id } = (await teacher.post(url).field(details).attach('file', Buffer.from('%PDF-'), 'circles.pdf').expect(201)).body;

  const file = await student.get(`/api/school1/materials/${id}/file`).expect(200);
  assert.match(file.headers['content-disposition'], /^inline; filename="?circles.pdf"?/);
  assert.equal(file.headers['x-content-type-options'], 'nosniff');
  await (await loginAs('isha')).get(`/api/school1/materials/${id}/file`).expect(403);
  assert.ok((await parent.get(url).expect(200)).body.some((row) => row.title === 'Circles'));
  await student.delete(`/api/school1/materials/${id}`).expect(403);
  await teacher.delete(`/api/school1/materials/${id}`).expect(204);
});
