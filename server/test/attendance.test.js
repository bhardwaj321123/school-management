import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { addDays, today } from '../src/dates.js';
import { idOf, loginAs, query, setUp, tearDown } from './helpers.js';

let teacher, admin, student, url, kabir, isha;

before(async () => {
  await setUp();
  teacher = await loginAs('teacher');
  admin = await loginAs('admin');
  student = await loginAs('student');
  url = `/api/school1/classes/${await idOf('classes', 'name', 'Class 9A')}/attendance`;
  kabir = await idOf('users', 'name', 'Kabir Mehta');
  isha = await idOf('users', 'name', 'Isha Mehta'); // in Class 9B
});
after(tearDown);

const save = (client, date, studentId, status, reason) =>
  client.put(url).send({ date, reason, entries: [{ student_id: studentId, status }] });

async function kabirToday() {
  const res = await teacher.get(`${url}?date=${today()}`).expect(200);
  return res.body.students.find((row) => row.student_id === kabir).status;
}

test('marking is saved, and a first mark is not logged as a change', async () => {
  assert.equal(await kabirToday(), null);
  await save(teacher, today(), kabir, 'absent').expect(204);
  assert.equal(await kabirToday(), 'absent');
  assert.deepEqual((await teacher.get(`${url}/changes`)).body, []);
});

test('changing a mark updates the same row and logs who changed it', async () => {
  await save(admin, today(), kabir, 'late').expect(400); // a change needs a reason
  await save(admin, today(), kabir, 'late', 'Came at 9:10').expect(204);
  await save(admin, today(), kabir, 'late').expect(204); // no change, so no second log entry
  assert.equal(await kabirToday(), 'late');

  const rows = await query('SELECT id FROM attendance WHERE student_id = ? AND date = ?', [kabir, today()]);
  assert.equal(rows.length, 1);

  const changes = (await teacher.get(`${url}/changes`)).body;
  assert.equal(changes.length, 1);
  assert.equal(changes[0].old_status, 'absent');
  assert.equal(changes[0].new_status, 'late');
  assert.equal(changes[0].changed_by_name, 'Meera Nair');
  assert.equal(changes[0].reason, 'Came at 9:10');
});

test('if one entry is wrong, nothing is saved', async () => {
  await teacher
    .put(url)
    .send({ date: today(), entries: [{ student_id: kabir, status: 'present' }, { student_id: isha, status: 'present' }] })
    .expect(400);
  assert.equal(await kabirToday(), 'late');
});

test('future dates, impossible dates and unknown statuses are rejected', async () => {
  await save(admin, addDays(today(), 1), kabir, 'present').expect(403);
  await save(teacher, '2026-02-31', kabir, 'present').expect(400);
  await save(teacher, today(), kabir, 'asleep').expect(400);
});

test('a teacher can edit only recent days, unless the admin unlocks a day', async () => {
  const oldDay = addDays(today(), -5);
  const reason = 'Wrong student';
  const lockedFor = async (client) => (await client.get(`${url}?date=${oldDay}`).expect(200)).body.locked;
  assert.match(await lockedFor(teacher), /locked/);
  assert.equal(await lockedFor(admin), null);
  await save(teacher, oldDay, kabir, 'late', reason).expect(403);

  // Unlock that one day for this teacher.
  const teacherId = await idOf('users', 'name', 'Rahul Verma');
  const classId = await idOf('classes', 'name', 'Class 9A');
  const unlock = { teacher_id: teacherId, class_id: classId, date: oldDay, hours: 2 };
  await teacher.post('/api/school1/admin/unlocks').send(unlock).expect(403);
  await admin.post('/api/school1/admin/unlocks').send({ ...unlock, hours: 100 }).expect(400);
  await admin.post('/api/school1/admin/unlocks').send({ ...unlock, teacher_id: await idOf('users', 'name', 'Sunita Rao') }).expect(400);
  await admin.post('/api/school1/admin/unlocks').send(unlock).expect(201);
  await save(teacher, oldDay, kabir, 'late', reason).expect(204);
  await save(teacher, addDays(oldDay, -1), kabir, 'late', reason).expect(403); // other days stay locked

  // Ending the permission locks the day again.
  const [{ id }] = (await admin.get('/api/school1/admin/unlocks').expect(200)).body;
  await admin.delete(`/api/school1/admin/unlocks/${id}`).expect(204);
  await save(teacher, oldDay, kabir, 'absent', reason).expect(403);
});

test('the admin can change the rules, and every change is in the activity log', async () => {
  const principal = await loginAs('principal');
  await save(principal, today(), kabir, 'present', 'test').expect(403);
  await admin.put('/api/school1/admin/rules').send({ principal_edits_attendance: 'yes', attendance_edit_days: '5' }).expect(204);
  await save(principal, today(), kabir, 'present', 'test').expect(204);
  await save(teacher, addDays(today(), -5), kabir, 'absent', 'test').expect(204);

  await admin.put('/api/school1/admin/rules').send({ attendance_closes: '00:00' }).expect(400); // before it opens
  await admin.put('/api/school1/admin/rules').send({ attendance_edit_days: '999' }).expect(400);
  await admin.put('/api/school1/admin/rules').send({ constructor: 'x' }).expect(400);
  await principal.put('/api/school1/admin/rules').send({}).expect(403);

  const { body } = await admin.get('/api/school1/admin/activity').expect(200);
  assert.match(body[0].text, /attendance_edit_days: 1 to 5/);
});

test('the student summary counts late as attended', async () => {
  const { body } = await student.get(`/api/school1/students/${kabir}/attendance`).expect(200);
  assert.equal(body.present + body.late + body.absent, body.records.length);
  assert.equal(body.percentage, Math.round(((body.present + body.late) / body.records.length) * 100));
});
