import assert from 'node:assert/strict';
import path from 'node:path';
import { readdir, rm } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { addDays, today } from '../src/dates.js';
import { idOf, loginAs, query, setUp, tearDown } from './helpers.js';

let teacher, student, ananya, parent, isha, class9A, triangles, essay;

before(async () => {
  await rm(process.env.UPLOAD_DIR, { recursive: true, force: true });
  await setUp();
  teacher = await loginAs('teacher');
  student = await loginAs('student');
  ananya = await loginAs('ananya');
  parent = await loginAs('parent');
  isha = await loginAs('isha');
  class9A = await idOf('classes', 'name', 'Class 9A');
  triangles = await idOf('homework', 'title', 'Triangle problems');
  essay = await idOf('homework', 'title', 'Essay: My favourite book');
});
after(tearDown);

const countFiles = async () => (await readdir(path.join(process.env.UPLOAD_DIR, 'school1'))).length;
const handIn = (client, homeworkId, text, fileName = 'answers.txt') =>
  client.post(`/api/school1/homework/${homeworkId}/submissions`).attach('file', Buffer.from(text), fileName);

async function submissionId(homeworkId, name) {
  const { body } = await teacher.get(`/api/school1/homework/${homeworkId}/submissions`).expect(200);
  return body.submissions.find((row) => row.student_name === name).id;
}

test('a teacher can set homework with a file, and the class can download it', async () => {
  const { body } = await teacher
    .post(`/api/school1/classes/${class9A}/homework`)
    .field({ title: 'Reading', description: 'Read chapter 2.', due_date: addDays(today(), 3) })
    .attach('file', Buffer.from('chapter 2'), 'पाठ.txt')
    .expect(201);

  const file = await student.get(`/api/school1/homework/${body.id}/file`).expect(200);
  assert.equal(file.text, 'chapter 2');
  assert.match(file.headers['content-disposition'], /^attachment/);
  assert.ok(file.headers['content-disposition'].includes(encodeURIComponent('पाठ.txt')));
  await isha.get(`/api/school1/homework/${body.id}/file`).expect(403);
});

test('handing in again replaces the old file', async () => {
  const before = await countFiles();
  assert.deepEqual((await handIn(student, triangles, 'first').expect(201)).body, { is_late: false });
  await handIn(student, triangles, 'second').expect(201);
  assert.equal(await countFiles(), before + 1);

  const id = await submissionId(triangles, 'Kabir Mehta');
  assert.equal((await student.get(`/api/school1/submissions/${id}/file`).expect(200)).text, 'second');
});

test('only the student, their parent and their teacher can open a submission', async () => {
  const id = await submissionId(triangles, 'Kabir Mehta');
  await parent.get(`/api/school1/submissions/${id}/file`).expect(200);
  await teacher.get(`/api/school1/submissions/${id}/file`).expect(200);
  await ananya.get(`/api/school1/submissions/${id}/file`).expect(403);
  await isha.get(`/api/school1/submissions/${id}/file`).expect(403);
});

test('homework after the due date is accepted and marked late', async () => {
  assert.deepEqual((await handIn(ananya, essay, 'sorry').expect(201)).body, { is_late: true });
});

test('graded homework cannot be replaced', async () => {
  const id = await submissionId(triangles, 'Kabir Mehta');
  await student.put(`/api/school1/submissions/${id}/grade`).send({ grade: 'A' }).expect(403);
  await teacher.put(`/api/school1/submissions/${id}/grade`).send({ grade: 'B', feedback: 'Show your steps.' }).expect(204);

  const before = await countFiles();
  await handIn(student, triangles, 'third').expect(409);
  assert.equal(await countFiles(), before); // the rejected upload was removed
});

test('a teacher can edit homework, but only an admin can delete it once work is handed in', async () => {
  const admin = await loginAs('admin');
  const change = { title: 'Essay', description: 'Any book.', due_date: today() };
  await student.put(`/api/school1/homework/${essay}`).send(change).expect(403);
  await teacher.put(`/api/school1/homework/${essay}`).send(change).expect(403); // another teacher of the class set it
  const [{ email }] = await query('SELECT u.email FROM homework h JOIN users u ON u.id = h.created_by WHERE h.id = ?', [essay]);
  const itsTeacher = await loginAs(email.split('@')[0]);
  await itsTeacher.put(`/api/school1/homework/${essay}`).send(change).expect(204);
  await itsTeacher.delete(`/api/school1/homework/${essay}`).expect(403);
  const before = await countFiles();
  await admin.delete(`/api/school1/homework/${essay}`).expect(204);
  assert.ok((await countFiles()) < before); // the files are gone too
});

test('bad uploads are rejected and leave no file or row behind', async () => {
  const before = await countFiles();
  await handIn(ananya, triangles, '<script>', 'page.html').expect(400);
  await handIn(ananya, triangles, 'x'.repeat(10 * 1024 * 1024 + 1)).expect(400);
  await handIn(isha, triangles, 'wrong class').expect(403);
  await ananya.post(`/api/school1/homework/${triangles}/submissions`).expect(400);
  await teacher.post(`/api/school1/classes/${class9A}/homework`).attach('file', Buffer.from('x'), 'x.txt').expect(400);
  assert.equal(await countFiles(), before);
  assert.equal((await query('SELECT id FROM homework_submissions WHERE homework_id = ?', [triangles])).length, 1);
});
