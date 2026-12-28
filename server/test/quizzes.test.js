import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { idOf, loginAs, query, setUp, tearDown } from './helpers.js';

let admin, teacher, student, ananya, parent, isha, class9A, maths, speed;

before(async () => {
  await setUp();
  admin = await loginAs('admin');
  teacher = await loginAs('teacher');
  student = await loginAs('student');
  ananya = await loginAs('ananya');
  parent = await loginAs('parent');
  isha = await loginAs('isha'); // in Class 9B
  class9A = await idOf('classes', 'name', 'Class 9A');
  maths = await idOf('quizzes', 'title', 'Maths: Triangles');
  speed = await idOf('quizzes', 'title', 'Maths: Speed and graphs');
});
after(tearDown);

const leaderboard = async (client) => (await client.get(`/api/school1/classes/${class9A}/leaderboard`).expect(200)).body;
const start = async (client, quizId) => (await client.post(`/api/school1/quizzes/${quizId}/start`).expect(200)).body;
const answer = (client, attemptId, questionId, choice) =>
  client.put(`/api/school1/attempts/${attemptId}/answers`).send({ question_id: questionId, choice });
const find = (questions, text) => questions.find((question) => question.text.includes(text)).id;

test('a tie goes to the student who reached the score first', async () => {
  const rows = await leaderboard(teacher);
  assert.deepEqual(
    rows.map((row) => [row.position, row.name, row.points]),
    [
      [1, 'Ananya Iyer', 7],
      [2, 'Rohan Das', 5],
      [3, 'Zoya Khan', 5],
      [4, 'Kabir Mehta', 4],
      [5, 'Dev Patel', 2],
    ]
  );
});

test('a parent sees only their own child on the leaderboard', async () => {
  const rows = await leaderboard(parent);
  assert.deepEqual(rows.map((row) => [row.position, row.name]), [[4, 'Kabir Mehta']]);
});

test('a student takes a quiz: no answers leak, the server scores it, the leaderboard moves', async () => {
  const attempt = await start(student, maths);
  assert.ok(attempt.questions.every((question) => !('correct_option' in question)));
  assert.ok(attempt.seconds_left > 590 && attempt.seconds_left <= 600);

  await answer(student, attempt.attempt_id, find(attempt.questions, 'add up'), 'a').expect(204);
  await answer(student, attempt.attempt_id, find(attempt.questions, 'add up'), 'b').expect(204); // changed: right
  await answer(student, attempt.attempt_id, find(attempt.questions, 'hypotenuse'), 'a').expect(204); // right
  await answer(student, attempt.attempt_id, find(attempt.questions, 'equal sides'), 'd').expect(204); // wrong

  // Reloading the page continues with the saved answers and the same clock.
  const again = await start(student, maths);
  assert.equal(again.attempt_id, attempt.attempt_id);
  assert.equal(Object.keys(again.answers).length, 3);
  assert.deepEqual(again.questions, attempt.questions);

  const { body } = await student.post(`/api/school1/attempts/${attempt.attempt_id}/submit`).expect(200);
  assert.deepEqual(body, { score: 2, total: 3, waits_for_teacher: false });
  const kabir = (await leaderboard(student)).find((row) => row.name === 'Kabir Mehta');
  assert.equal(kabir.points, 6);
  assert.equal(kabir.position, 2);
});

test('a finished quiz cannot be changed or taken again, and other students are kept out', async () => {
  await student.post(`/api/school1/quizzes/${maths}/start`).expect(409);
  await isha.post(`/api/school1/quizzes/${maths}/start`).expect(403);
  await teacher.post(`/api/school1/quizzes/${maths}/start`).expect(403);

  const attempt = await start(ananya, speed);
  const question = find(attempt.questions, 'unit of speed');
  await answer(student, attempt.attempt_id, question, 'a').expect(403); // not their attempt
  await answer(ananya, attempt.attempt_id, find((await start(student, speed)).questions, 'at rest'), 'e').expect(400);
});

test('when the time is up, the saved answers are handed in and nothing more is accepted', async () => {
  const attempt = await start(ananya, speed);
  const question = find(attempt.questions, 'unit of speed');
  const [{ correct_option: right }] = await query('SELECT correct_option FROM questions WHERE id = ?', [question]);
  await answer(ananya, attempt.attempt_id, question, right).expect(204);
  await query('UPDATE quiz_attempts SET ends_at = NOW() - INTERVAL 1 MINUTE WHERE id = ?', [attempt.attempt_id]);

  await answer(ananya, attempt.attempt_id, question, 'a').expect(409);
  await ananya.post(`/api/school1/attempts/${attempt.attempt_id}/files`).attach('file', Buffer.from('x'), 'x.pdf').expect(409);
  await ananya.post(`/api/school1/quizzes/${speed}/start`).expect(409);
  const { attempts } = (await teacher.get(`/api/school1/quizzes/${speed}/results`).expect(200)).body;
  const result = attempts.find((row) => row.name === 'Ananya Iyer');
  assert.ok(result.submitted_at);
  assert.equal(result.choice_score, 1);
});

test('written answers: the student uploads files, the teacher marks them', async () => {
  const { attempt_id: id } = await start(student, speed);
  const add = (name) => student.post(`/api/school1/attempts/${id}/files`).attach('file', Buffer.from('page'), name);
  await add('page.exe').expect(400);
  await add('page 1.jpg').expect(201);
  const { body: files } = await add('page 2.pdf').expect(201);
  assert.deepEqual(files.map((file) => file.file_name), ['page 1.jpg', 'page 2.pdf']);
  await student.delete(`/api/school1/attempts/${id}/files/${files[0].id}`).expect(200);
  await student.post(`/api/school1/attempts/${id}/left`).expect(204);

  const mark = (client, score) => client.put(`/api/school1/attempts/${id}/marks`).send({ written_score: score, feedback: 'Good steps.' });
  await mark(teacher, 8).expect(409); // the student is still working
  assert.equal((await student.post(`/api/school1/attempts/${id}/submit`).expect(200)).body.waits_for_teacher, true);

  await teacher.get(`/api/school1/attempt-files/${files[1].id}`).expect(200);
  await parent.get(`/api/school1/attempt-files/${files[1].id}`).expect(200);
  await ananya.get(`/api/school1/attempt-files/${files[1].id}`).expect(403);

  await mark(teacher, 11).expect(400); // more than the maximum
  await mark(student, 10).expect(403);
  await mark(teacher, 8).expect(204);
  const kabir = await idOf('users', 'name', 'Kabir Mehta');
  const quiz = (await student.get(`/api/school1/students/${kabir}/quizzes`)).body.find((row) => row.id === speed);
  assert.deepEqual([quiz.score, quiz.max_score, quiz.feedback, quiz.waiting_for_teacher], [8, 12, 'Good steps.', 0]);

  await mark(teacher, 9).expect(204);
  assert.match((await admin.get('/api/school1/admin/activity')).body[0].text, /Kabir Mehta.*from 8 to 9/);
});

test('a teacher can create, edit and delete a quiz, but not delete one that was taken', async () => {
  const choice = { type: 'choice', text: '2 + 2?', max_marks: 2, option_a: '3', option_b: '4', option_c: '5', option_d: '6', correct_option: 'b' };
  const create = (questions, minutes = 5) =>
    teacher.post(`/api/school1/classes/${class9A}/quizzes`).send({ title: 'Sums', time_limit_minutes: minutes, questions });
  await create([]).expect(400);
  await create([choice], 0).expect(400);
  await create([{ ...choice, option_c: '' }]).expect(400);
  await create([{ ...choice, correct_option: 'e' }]).expect(400);
  await create([{ type: 'written', text: 'Explain.', max_marks: 0 }]).expect(400);
  const { id } = (await create([choice, { type: 'written', text: 'Explain.', max_marks: 5 }]).expect(201)).body;

  await student.put(`/api/school1/quizzes/${id}`).send({ title: 'x', time_limit_minutes: 99 }).expect(403);
  await teacher.put(`/api/school1/quizzes/${id}`).send({ title: 'More sums', time_limit_minutes: 8 }).expect(204);
  await teacher.delete(`/api/school1/quizzes/${id}`).expect(204);
  await teacher.delete(`/api/school1/quizzes/${maths}`).expect(403);
  await admin.delete(`/api/school1/quizzes/${maths}`).expect(204);
});
