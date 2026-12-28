// The timetable, clubs and cinema, news, profiles, and ratings.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { addDays, today, weekdayOf } from '../src/dates.js';
import { checkTeacherDay } from '../src/timetable.js';
import { idOf, loginAs, query, setUp, tearDown } from './helpers.js';

let admin, principal, teacher, teacher2, student, parent, isha;
let class9A, class9B, rahul, sunita, kabir, ananya, ishaId;

before(async () => {
  await setUp();
  [admin, principal, teacher, teacher2, student, parent, isha] = await Promise.all(
    ['admin', 'principal', 'teacher', 'teacher2', 'student', 'parent', 'isha'].map((name) => loginAs(name))
  );
  class9A = await idOf('classes', 'name', 'Class 9A');
  class9B = await idOf('classes', 'name', 'Class 9B');
  rahul = await idOf('users', 'name', 'Rahul Verma');
  sunita = await idOf('users', 'name', 'Sunita Rao');
  kabir = await idOf('users', 'name', 'Kabir Mehta');
  ananya = await idOf('users', 'name', 'Ananya Iyer');
  ishaId = await idOf('users', 'name', 'Isha Mehta');
});
after(tearDown);

test('every section has 5 students, 7 subject teachers and 6 full days', async () => {
  const classes = (await admin.get('/api/school1/classes').expect(200)).body;
  for (const { id, name } of classes) {
    const section = (await admin.get(`/api/school1/classes/${id}`).expect(200)).body;
    assert.equal(section.students.length, 5, name);
    assert.equal(new Set(section.teachers.map((row) => row.subject)).size, 7, name);
    const week = (await admin.get(`/api/school1/classes/${id}/timetable`).expect(200)).body;
    for (const weekday of [1, 2, 3, 4, 5, 6]) {
      const kinds = week.filter((lesson) => lesson.weekday === weekday).map((lesson) => lesson.kind).sort();
      assert.deepEqual(kinds, ['activity', 'lecture', 'lecture', 'lecture', 'lecture', 'practical', 'practical'], `${name}, day ${weekday}`);
    }
  }
});

test('no teacher in the demo school breaks the daily limits', async () => {
  const lessons = await query("SELECT teacher_id, weekday, period, kind, 'x' AS class_name FROM timetable");
  const days = Map.groupBy(lessons, (lesson) => `${lesson.teacher_id}-${lesson.weekday}`);
  for (const day of days.values()) checkTeacherDay('Teacher', day);
});

test('an admin changes one day; the mix, clashes and limits are checked', async () => {
  const url = `/api/school1/classes/${class9A}/timetable`;
  const week = (await admin.get(url)).body;
  const monday = week.filter((lesson) => lesson.weekday === 1).map(({ kind, subject, teacher_id }) => ({ kind, subject, teacher_id }));
  const save = (client, periods, day = 1) => client.put(`${url}/${day}`).send({ periods });

  await save(teacher, monday).expect(403);
  await save(admin, monday).expect(204); // nothing changed, and it does not clash with itself
  await save(admin, monday.slice(1)).expect(400);
  await save(admin, monday, 7).expect(400);
  const fiveLectures = monday.map((lesson) => (lesson.kind === 'practical' ? { ...lesson, kind: 'lecture' } : lesson));
  assert.match((await save(admin, fiveLectures).expect(400)).body.error, /needs 4 lecture periods. This one has 6/);

  // A teacher from another class cannot give a lecture here.
  const withSunita = monday.map((lesson, index) => (index === monday.findIndex((row) => row.kind === 'lecture') ? { ...lesson, teacher_id: sunita } : lesson));
  assert.match((await save(admin, withSunita).expect(400)).body.error, /does not teach this class/);

  // Rahul cannot lead the activity while teaching another class in the same period.
  const [busy] = await query("SELECT period FROM timetable WHERE teacher_id = ? AND weekday = 1 AND class_id <> ? AND kind <> 'activity' LIMIT 1", [rahul, class9A]);
  const activity = monday.find((lesson) => lesson.kind === 'activity');
  const others = monday.filter((lesson) => lesson.kind !== 'activity');
  const clash = others.toSpliced(busy.period - 1, 0, { ...activity, teacher_id: rahul });
  assert.match((await save(admin, clash).expect(409)).body.error, /at the same time/);

  // Nothing was saved by the refused requests.
  assert.deepEqual((await student.get(url).expect(200)).body, week);
  await isha.get(url).expect(403);
});

test('the limits per teacher and day', () => {
  const day = (...kinds) => kinds.map((kind, index) => ({ period: index + 1, kind, class_name: 'Class 9A' }));
  assert.doesNotThrow(() => checkTeacherDay('A', day('lecture', 'lecture', 'practical', 'practical', 'activity')));
  assert.throws(() => checkTeacherDay('A', day('lecture', 'lecture', 'lecture', 'practical', 'practical')), /would teach 5 periods/);
  assert.throws(() => checkTeacherDay('A', day('activity', 'activity')), /2 activity periods/);
});

test('a teacher sees their own week, and a teacher who leaves a class leaves its timetable', async () => {
  const mine = (await teacher.get('/api/school1/my-timetable').expect(200)).body;
  assert.ok(mine.some((lesson) => lesson.class_name === 'Class 10B'));
  await student.get('/api/school1/my-timetable').expect(403);

  const before = (await teacher2.get('/api/school1/my-timetable')).body.filter((lesson) => lesson.kind !== 'activity');
  assert.ok(before.length > 0);
  await admin.put(`/api/school1/users/${sunita}`).send({ name: 'Sunita Rao', email: 'teacher2@school.test', class_ids: [], subject: 'English' }).expect(204);
  assert.deepEqual((await teacher2.get('/api/school1/my-timetable')).body.filter((lesson) => lesson.kind !== 'activity'), []);
  await admin.put(`/api/school1/users/${sunita}`).send({ name: 'Sunita Rao', email: 'teacher2@school.test', class_ids: [class9B], subject: 'English' }).expect(204);
});

test('clubs: one per day, the right age, and not more members than seats', async () => {
  const club = async (name) => (await admin.get('/api/school1/clubs').expect(200)).body.find((row) => row.name === name);
  const join = (client, id, clubId) => client.put(`/api/school1/students/${id}/clubs/${clubId}`);
  await query('DELETE FROM club_members');

  const gym = await club('Gym');
  await join(student, kabir, gym.id).expect(204);
  await join(student, kabir, gym.id).expect(204); // joining twice changes nothing
  assert.equal((await club('Gym')).member_count, 1);
  assert.match((await join(student, kabir, (await club('Drama')).id).expect(409)).body.error, /Gym is on the same day/);
  await join(student, kabir, (await club('Story and puppet theatre')).id).expect(403); // for little ones
  await join(student, ananya, gym.id).expect(403); // not yourself
  await join(teacher, kabir, gym.id).expect(403);

  await query('UPDATE clubs SET seats = 1 WHERE id = ?', [gym.id]);
  await join(parent, ishaId, gym.id).expect(409); // full
  await parent.delete(`/api/school1/students/${kabir}/clubs/${gym.id}`).expect(204);
  await join(parent, ishaId, gym.id).expect(204);

  // A family sees only its own child in the member list.
  assert.deepEqual((await student.get('/api/school1/clubs')).body.find((row) => row.id === gym.id).members, []);
  assert.deepEqual((await parent.get('/api/school1/clubs')).body.find((row) => row.id === gym.id).members.map((row) => row.name), ['Isha Mehta']);

  const chess = { name: 'Quiz club', weekday: 5, place: 'Hall', coach: 'Coach A', seats: 10, first_grade: 3, last_grade: 14 };
  await teacher.post('/api/school1/clubs').send(chess).expect(403);
  await admin.post('/api/school1/clubs').send({ ...chess, weekday: 6 }).expect(400);
  const { id } = (await admin.post('/api/school1/clubs').send(chess).expect(201)).body;
  await admin.delete(`/api/school1/clubs/${id}`).expect(204);
});

test('cinema day is on Saturday, and only the principal or admin picks the film', async () => {
  const saturday = addDays(today(), ((6 - weekdayOf(today()) + 7) % 7) + 7);
  await student.put(`/api/school1/films/${saturday}`).send({ title: 'Cartoons' }).expect(403);
  await principal.put(`/api/school1/films/${addDays(saturday, 1)}`).send({ title: 'Cartoons' }).expect(400);
  await principal.put(`/api/school1/films/${saturday}`).send({ title: 'Cartoons' }).expect(204);
  assert.ok((await student.get('/api/school1/films').expect(200)).body.some((film) => film.title === 'Cartoons'));
});

test('news: each reader sees the school and their own classes', async () => {
  const post = (client, fields) => client.post('/api/school1/news').field({ topic: 'notice', text: 'Details', ...fields });
  await post(student, { title: 'Hi' }).expect(403);
  await post(teacher, { title: 'For everyone' }).expect(403); // teachers write for their own classes
  await post(teacher2, { title: 'Hi', class_id: class9A }).expect(403);
  const { id } = (await post(teacher, { title: 'Trip on Friday', class_id: class9A }).attach('photo', Buffer.from('x'), 'x.jpg').expect(400).then(() =>
    post(teacher, { title: 'Trip on Friday', class_id: class9A }).attach('file', Buffer.from('x'), 'x.jpg').expect(201))).body;
  await post(principal, { title: 'Holiday tomorrow' }).expect(201);

  const titles = async (client) => (await client.get('/api/school1/news').expect(200)).body.map((item) => item.title);
  assert.ok((await titles(student)).includes('Trip on Friday'));
  assert.ok((await titles(student)).includes('Triangle problems')); // homework joins the feed by itself
  assert.ok((await titles(isha)).includes('Holiday tomorrow'));
  assert.ok(!(await titles(isha)).includes('Trip on Friday'));
  await isha.get(`/api/school1/news/${id}/photo`).expect(403);
  await student.get(`/api/school1/news/${id}/photo`).expect(200);

  await student.put(`/api/school1/news/${id}/like`).send({ liked: true }).expect(204);
  await student.put(`/api/school1/news/${id}/like`).send({ liked: true }).expect(204);
  const mine = (await student.get('/api/school1/news')).body.find((item) => item.id === id && item.topic === 'notice');
  assert.deepEqual([mine.likes, mine.liked], [1, true]);
  await principal.delete(`/api/school1/news/${id}`).expect(403);
  await teacher.delete(`/api/school1/news/${id}`).expect(204);
});

test('everyone edits their own profile and photo, but not their name, role or class', async () => {
  for (const client of [admin, principal, teacher, student, parent]) {
    await client.put('/api/school1/profile').send({ phone: '+91 98765 43210', birthday: '2010-05-04', about: 'Hello', role: 'admin', name: 'X', class_id: class9B }).expect(204);
    assert.deepEqual((await client.get('/api/school1/profile').expect(200)).body, { phone: '+91 98765 43210', birthday: '2010-05-04', about: 'Hello' });
  }
  const me = (await student.get('/api/school1/auth/me')).body;
  assert.deepEqual([me.name, me.role], ['Kabir Mehta', 'student']);
  await student.put('/api/school1/profile').send({ phone: 'call me' }).expect(400);
  await student.put('/api/school1/profile').send({ birthday: '2999-01-01' }).expect(400);

  await student.put('/api/school1/profile/photo').attach('file', Buffer.from('<svg>'), 'me.svg').expect(400);
  await student.put('/api/school1/profile/photo').attach('file', Buffer.from('photo'), 'me.jpg').expect(204);
  assert.ok((await teacher.get('/api/school1/photos').expect(200)).body[kabir]);
  assert.ok((await parent.get('/api/school1/photos')).body[kabir]);
  assert.equal((await isha.get('/api/school1/photos')).body[kabir], undefined); // another class
  await isha.get(`/api/school1/photos/${kabir}`).expect(404);
  await teacher.get(`/api/school1/photos/${kabir}`).expect(200);
  await student.delete('/api/school1/profile/photo').expect(204);
  await teacher.get(`/api/school1/photos/${kabir}`).expect(404);
});

test('ratings: students rate teachers; parents rate teachers and score the class', async () => {
  const rate = (client, child, about, stars) => client.put(`/api/school1/students/${child}/ratings/${about}`).send({ stars, comment: 'My secret note' });
  await rate(student, kabir, rahul, 6).expect(400);
  await rate(student, kabir, sunita, 1).expect(403); // not Kabir's teacher
  await rate(student, kabir, ananya, 1).expect(403); // students do not score each other
  await rate(student, ananya, rahul, 1).expect(403); // not for someone else
  await rate(teacher, kabir, ananya, 1).expect(403);
  await rate(parent, kabir, ishaId, 3).expect(403); // Isha is not in Kabir's class
  await rate(student, kabir, rahul, 2).expect(204);
  await rate(student, kabir, rahul, 4).expect(204); // replaces the first one
  await rate(parent, kabir, rahul, 5).expect(204);
  await rate(parent, kabir, ananya, 5).expect(204);

  const { teachers, students } = (await parent.get(`/api/school1/students/${kabir}/ratings`).expect(200)).body;
  assert.equal(teachers.length, 7);
  assert.equal(students.length, 5);
  assert.equal(students.find((row) => row.id === ananya).mine.comment, null); // no notes about children

  // The principal reads the notes about a teacher, but never who wrote them.
  await teacher.get(`/api/school1/teachers/${rahul}`).expect(403);
  const { reviews } = (await principal.get(`/api/school1/teachers/${rahul}`).expect(200)).body;
  const month = today().slice(0, 7);
  assert.deepEqual(reviews.filter((row) => row.comment === 'My secret note'), [
    { month, stars: 5, comment: 'My secret note', written_by: 'parent' },
    { month, stars: 4, comment: 'My secret note', written_by: 'student' },
  ]);
});

test('a student’s score: own parent left out, hidden below 3 ratings, seen by the right people', async () => {
  const parents = await query(
    'SELECT ps.parent_id AS id FROM parent_students ps JOIN users s ON s.id = ps.student_id WHERE s.class_id = ? ORDER BY ps.student_id', [class9A]
  );
  await query('DELETE FROM ratings WHERE about_id = ?', [kabir]);
  const add = (author, stars) => query('INSERT INTO ratings (author_id, about_id, month, stars) VALUES (?, ?, ?, ?)', [author, kabir, '2026-01', stars]);
  const score = async (client) => (await client.get(`/api/school1/students/${kabir}/score`).expect(200)).body;

  await add(parents[0].id, 1); // Neha, Kabir's own parent
  await add(parents[1].id, 5);
  await add(parents[2].id, 4);
  assert.equal(await score(parent), null);
  await add(parents[3].id, 3);
  assert.deepEqual(await score(parent), { stars: 4, count: 3 });
  assert.deepEqual(await score(student), { stars: 4, count: 3 });
  assert.equal((await teacher.get(`/api/school1/classes/${class9A}`)).body.students.find((row) => row.id === kabir).score.stars, 4);
  await (await loginAs('ananya')).get(`/api/school1/students/${kabir}/score`).expect(403);
  assert.ok((await student.get(`/api/school1/classes/${class9A}`)).body.students.every((row) => row.score === undefined));
});
