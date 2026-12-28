import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { today } from '../src/dates.js';
import { idOf, loginAs, query, setUp, tearDown } from './helpers.js';

const API = '/api/school1';
let admin, principal, teacher, parent, student, kabir, ananya, class9A;

before(async () => {
  await setUp();
  [admin, principal, teacher, parent, student] = await Promise.all(['admin', 'principal', 'teacher', 'parent', 'student'].map((name) => loginAs(name)));
  kabir = await idOf('users', 'email', 'student@school.test');
  ananya = await idOf('users', 'email', 'ananya@school.test');
  class9A = await idOf('classes', 'name', 'Class 9A');
});
after(tearDown);

const feesOf = async (client, id) => (await client.get(`${API}/students/${id}/fees`).expect(200)).body;
const payment = (amount, more) => ({ amount, paid_on: today(), method: 'cash', ...more });

test('a class is asked for a fee once, even if the button is pressed twice', async () => {
  const fee = { title: 'Lab fee', amount: '0.30', due_date: '2027-03-01', class_ids: [class9A] };
  assert.equal((await admin.post(`${API}/fees`).send(fee).expect(201)).body.count, 5);
  await admin.post(`${API}/fees`).send(fee).expect(409);
  const [due] = (await feesOf(parent, kabir)).filter((row) => row.title === 'Lab fee');
  assert.deepEqual([due.amount, due.owed, due.payments.length], ['0.30', '0.30', 0]);
});

test('payments add up exactly and can never be more than is owed', async () => {
  const { id } = (await feesOf(admin, kabir)).find((row) => row.title === 'Lab fee');
  const url = `${API}/fees/${id}/payments`;
  await admin.post(url).send(payment('0.10')).expect(201);
  await admin.post(url).send(payment('0.21')).expect(400);
  await admin.post(url).send(payment('0.20')).expect(201); // 0.1 + 0.2 is exactly 0.30 here
  assert.equal((await feesOf(admin, kabir)).find((row) => row.id === id).owed, '0.00');

  await admin.post(url).send(payment('-0.20')).expect(400); // needs a note
  await admin.post(url).send(payment('-0.40', { note: 'Typing mistake' })).expect(400);
  await admin.post(url).send(payment('-0.20', { note: 'Typing mistake' })).expect(201);
  await admin.delete(`${API}/fees/${id}`).expect(409); // it has payments
});

test('two payments at the same moment cannot both be the last one', async () => {
  const { id } = (await feesOf(admin, ananya)).find((row) => row.title === 'Lab fee');
  const answers = await Promise.all([1, 2, 3].map(() => admin.post(`${API}/fees/${id}/payments`).send(payment('0.30'))));
  assert.deepEqual(answers.map((answer) => answer.status).sort(), [201, 400, 400]);
});

test('a discount needs a reason and lowers what is owed', async () => {
  const rohan = await idOf('users', 'email', 'rohan@school.test');
  const { id } = (await feesOf(admin, rohan)).find((row) => row.title === 'Lab fee');
  await admin.put(`${API}/fees/${id}/discount`).send({ discount: '0.10' }).expect(400);
  await admin.put(`${API}/fees/${id}/discount`).send({ discount: '0.40', reason: 'Too much' }).expect(400);
  await admin.put(`${API}/fees/${id}/discount`).send({ discount: '0.10', reason: 'Sister is here too' }).expect(204);
  assert.equal((await feesOf(admin, rohan)).find((row) => row.id === id).owed, '0.20');
  await admin.delete(`${API}/fees/${id}`).expect(204);
});

test('families see only their own fees, teachers none, and only an admin changes them', async () => {
  await student.get(`${API}/students/${kabir}/fees`).expect(200);
  await parent.get(`${API}/students/${ananya}/fees`).expect(403);
  await student.get(`${API}/students/${ananya}/fees`).expect(403);
  await teacher.get(`${API}/students/${kabir}/fees`).expect(403);
  for (const client of [teacher, parent, student]) await client.get(`${API}/fees`).expect(403);
  await principal.get(`${API}/fees`).expect(200);

  const [{ id }] = await feesOf(parent, kabir);
  for (const client of [principal, teacher, parent, student]) {
    await client.post(`${API}/fees`).send({ title: 'X', amount: '1', due_date: today(), student_id: kabir }).expect(403);
    await client.post(`${API}/fees/${id}/payments`).send(payment('1')).expect(403);
    await client.put(`${API}/fees/${id}/discount`).send({ discount: '1', reason: 'x' }).expect(403);
    await client.delete(`${API}/fees/${id}`).expect(403);
  }
});

test('the overview adds up to the single fees', async () => {
  const { body } = await admin.get(`${API}/fees`).expect(200);
  const [{ paid }] = await query('SELECT SUM(amount) AS paid FROM fee_payments');
  assert.equal(body.students.reduce((sum, row) => sum + Number(row.paid), 0).toFixed(2), paid);
  const row = body.students.find((student) => student.id === kabir);
  const dues = await feesOf(admin, kabir);
  assert.equal(Number(row.owed).toFixed(2), dues.reduce((sum, due) => sum + Number(due.owed), 0).toFixed(2));
});

test('parents are warned about an overdue fee, and teachers are not', async () => {
  const about = async (client) => (await client.get(`${API}/warnings`).expect(200)).body.filter((warning) => warning.about === 'fees');
  assert.match((await about(parent))[0].text, /Science museum trip/);
  assert.equal((await about(teacher)).length, 0);
});
