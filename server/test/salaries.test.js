import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { addDays, today } from '../src/dates.js';
import { idOf, loginAs, setUp, tearDown } from './helpers.js';

let admin, teacher, payment;

before(async () => {
  await setUp();
  admin = await loginAs('admin');
  teacher = await loginAs('teacher');
  payment = {
    teacher_id: await idOf('users', 'name', 'Rahul Verma'),
    month: '2026-01',
    amount: '42000.10',
    paid_on: today(),
  };
});
after(tearDown);

test('an admin can record a payment, and the exact amount is kept', async () => {
  await admin.post('/api/school1/salaries').send(payment).expect(201);
  const { body } = await admin.get('/api/school1/salaries').expect(200);
  assert.equal(body[0].amount, '42000.10');
  assert.equal(body[0].recorded_by_name, 'Meera Nair');
});

test('a teacher sees only their own salary and cannot record one', async () => {
  const { body } = await teacher.get('/api/school1/salaries').expect(200);
  assert.ok(body.length > 0);
  assert.ok(body.every((row) => row.teacher_name === 'Rahul Verma'));
  await teacher.post('/api/school1/salaries').send(payment).expect(403);
});

test('students and parents cannot see salaries', async () => {
  for (const name of ['student', 'parent']) {
    await (await loginAs(name)).get('/api/school1/salaries').expect(403);
  }
});

test('invalid payments are rejected', async () => {
  const studentId = await idOf('users', 'name', 'Kabir Mehta');
  for (const wrong of [
    { amount: '0' }, { amount: '1.234' }, { amount: 'lots' }, { month: '2026-13' },
    { paid_on: addDays(today(), 1) }, { teacher_id: studentId },
  ]) {
    await admin.post('/api/school1/salaries').send({ ...payment, ...wrong }).expect(400);
  }
});
