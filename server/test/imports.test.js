// Reads real files in every supported format, from upload to saved data.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { countMistakes, matchStudents } from '../src/understandTable.js';
import { idOf, loginAs, setUp, tearDown } from './helpers.js';

let admin, teacher, teacher2, student, class9A, kabir;

before(async () => {
  await setUp();
  admin = await loginAs('admin');
  teacher = await loginAs('teacher');
  teacher2 = await loginAs('teacher2');
  student = await loginAs('student');
  class9A = await idOf('classes', 'name', 'Class 9A');
  kabir = await idOf('users', 'name', 'Kabir Mehta');
});
after(tearDown);

const fixture = (name) => readFile(new URL(`./fixtures/${name}`, import.meta.url));
const read = (client, kind, content, fileName, column = '') =>
  client.post(`/api/school1/classes/${class9A}/import/read`).field({ kind, column }).attach('file', content, fileName);
const values = (body) => body.rows.map((row) => [row.name, row.value]);

for (const file of ['marks.xlsx', 'marks.pdf']) {
  test(`${file}: finds names and marks, and offers each subject column`, async () => {
    const { body } = await read(teacher, 'marks', await fixture(file), file).expect(200);
    assert.deepEqual(body.columns, ['Maths', 'Science']);
    assert.deepEqual(values(body), [
      ['Kabir Mehta', 21], ['Ananya Iyer', 24], ['Rohan Das', 15.5], ['Unknown Person', 9],
    ]);
    assert.equal(body.rows[0].student_id, kabir);
    assert.equal(body.rows[3].student_id, null);

    const science = await read(teacher, 'marks', await fixture(file), file, 'Science').expect(200);
    assert.deepEqual(values(science.body).slice(0, 3), [['Kabir Mehta', 18], ['Ananya Iyer', 23], ['Rohan Das', null]]);
  });
}

test('a photo of a register is read with OCR', async () => {
  const { body } = await read(teacher, 'attendance', await fixture('attendance-photo.jpg'), 'photo.jpg').expect(200);
  assert.deepEqual(body.rows.map((row) => row.value), ['present', 'absent', 'late', 'present', 'absent']);
  // OCR reads the capital I in "Iyer" as a small L, and the name matching corrects it.
  assert.equal(body.rows[1].student_id, await idOf('users', 'name', 'Ananya Iyer'));
  assert.ok(body.rows.every((row) => row.student_id));
});

test('CSV: short codes for attendance work, and reading a file saves nothing', async () => {
  const csv = 'Name,Status\nKabir Mehta,P\n"Iyer, Ananya",A\nRohan Das,L\nZoya Khan,?\n';
  const { body } = await read(teacher, 'attendance', Buffer.from(csv), 'a.csv').expect(200);
  assert.deepEqual(body.rows.map((row) => row.value), ['present', 'absent', 'late', null]);
  const today = (await teacher.get('/api/school1/today').expect(200)).body.find((row) => row.id === class9A);
  assert.equal(today.marked, 0);
});

test('small spelling mistakes are matched but marked as unsure', () => {
  const students = [{ id: 1, name: 'Kabir Mehta' }, { id: 2, name: 'Rohan Das' }, { id: 3, name: 'Rohit Das' }];
  const match = (name) => matchStudents([{ name, value: null }], students)[0];
  assert.deepEqual([match('KABIR  MEHTA').student_id, match('KABIR  MEHTA').sure], [1, true]);
  assert.deepEqual([match('Kablr Mehta').student_id, match('Kablr Mehta').sure], [1, false]);
  assert.equal(match('Rohi Das').student_id, 3);
  assert.equal(match('Someone Else').student_id, null);
  assert.equal(countMistakes('kitten', 'sitting'), 3);
});

test('files that cannot be used give a clear error', async () => {
  await read(teacher, 'marks', Buffer.from('hello'), 'x.xls').expect(400);
  await read(teacher, 'marks', Buffer.from('not a pdf'), 'x.pdf').expect(400);
  await read(teacher, 'marks', Buffer.from('not an excel file'), 'x.xlsx').expect(400);
  await read(teacher, 'marks', Buffer.from('not a picture'), 'x.png').expect(400);
  await read(teacher, 'marks', Buffer.from('1,2,3\n4,5,6'), 'x.csv').expect(400);
});

test('only staff of the class can import', async () => {
  await read(student, 'marks', Buffer.from('a'), 'x.csv').expect(403);
  await read(teacher2, 'marks', Buffer.from('a'), 'x.csv').expect(403);
});

test('an admin can create students from a list, and they can log in', async () => {
  const csv = 'Student name,Email\nAsha Rawat,Asha@school.test\nBinod Kumar,binod@school.test\n';
  const { body } = await read(admin, 'students', Buffer.from(csv), 'list.csv').expect(200);
  const students = body.rows.map((row) => ({ name: row.name, email: row.value }));

  await teacher.post(`/api/school1/classes/${class9A}/students`).send({ students }).expect(403);
  const created = (await admin.post(`/api/school1/classes/${class9A}/students`).send({ students }).expect(201)).body;
  await student.post('/api/school1/auth/login').send(created[0]).expect(200);
  await admin.post(`/api/school1/classes/${class9A}/students`).send({ students }).expect(409);
});
