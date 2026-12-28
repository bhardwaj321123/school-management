// After-school clubs and the weekly cinema day.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { visibleStudents } from '../access.js';
import { today, weekdayOf } from '../dates.js';
import { query, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { announceToAll } from '../live.js';
import { requireRole, requireStudentAccess } from '../middleware/auth.js';
import { CINEMA_WEEKDAY } from '../timetable.js';
import { toDate, toId, toText } from '../validate.js';

const router = Router();

// All clubs, with the members this user may see: their own children, their own students, or everyone.
router.get('/clubs', async (req, res) => {
  const clubs = await query(
    `SELECT cl.*, (SELECT COUNT(*) FROM club_members WHERE club_id = cl.id) AS member_count
     FROM clubs cl ORDER BY cl.weekday, cl.name`
  );
  const members = await query('SELECT club_id, student_id FROM club_members');
  const students = new Map((await visibleStudents(req.user)).map((student) => [student.id, student]));
  res.json(
    clubs.map((club) => ({
      ...club,
      members: members
        .filter((row) => row.club_id === club.id && students.has(row.student_id))
        .map((row) => ({ id: row.student_id, name: students.get(row.student_id).name, class_name: students.get(row.student_id).class_name })),
    }))
  );
});

// A student joins for themselves, and a parent for their child.
router.put('/students/:studentId/clubs/:clubId', requireRole('student', 'parent', 'admin'), requireStudentAccess, async (req, res) => {
  const clubId = toId(req.params.clubId);
  await transaction(async (run) => {
    // FOR UPDATE makes two people who want the last seat wait for each other.
    // The student is locked as well, so that two clicks cannot join two clubs on the same day.
    const [club] = await run('SELECT * FROM clubs WHERE id = ? FOR UPDATE', [clubId]);
    if (!club) throw new HttpError(404, 'Club not found.');
    const [student] = await run('SELECT c.grade_order FROM users s JOIN classes c ON c.id = s.class_id WHERE s.id = ? FOR UPDATE', [req.studentId]);
    if (student.grade_order < club.first_grade || student.grade_order > club.last_grade) {
      throw new HttpError(403, 'This club is for another age group.');
    }
    const [sameDay] = await run(
      `SELECT cl.name FROM club_members cm JOIN clubs cl ON cl.id = cm.club_id
       WHERE cm.student_id = ? AND cl.weekday = ? AND cl.id <> ?`,
      [req.studentId, club.weekday, clubId]
    );
    if (sameDay) throw new HttpError(409, `${sameDay.name} is on the same day. Leave it first.`);
    const [{ total }] = await run('SELECT COUNT(*) AS total FROM club_members WHERE club_id = ? AND student_id <> ?', [clubId, req.studentId]);
    if (total >= club.seats) throw new HttpError(409, 'This club is full.');
    await run('INSERT IGNORE INTO club_members (club_id, student_id) VALUES (?, ?)', [clubId, req.studentId]);
  });
  res.status(204).end();
});

router.delete('/students/:studentId/clubs/:clubId', requireRole('student', 'parent', 'admin'), requireStudentAccess, async (req, res) => {
  await query('DELETE FROM club_members WHERE club_id = ? AND student_id = ?', [toId(req.params.clubId), req.studentId]);
  res.status(204).end();
});

// ---- Cinema day ----
router.get('/films', async (req, res) => {
  res.json(await query('SELECT date, title, about FROM films WHERE date >= ? ORDER BY date LIMIT 4', [today()]));
});

router.put('/films/:date', requireRole('admin', 'principal'), async (req, res) => {
  const date = toDate(req.params.date);
  if (weekdayOf(date) !== CINEMA_WEEKDAY || date < today()) throw new HttpError(400, 'Cinema day is on a Saturday that is not in the past.');
  const title = toText(req.body?.title, 'Film', 100);
  const about = req.body.about ? toText(req.body.about, 'Description', 300) : null;
  await query('INSERT INTO films (date, title, about) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE title = ?, about = ?', [
    date, title, about, title, about,
  ]);
  await log(req.user, `Set the film for ${date} to “${title}”`);
  announceToAll(`Cinema day: ${title}`);
  res.status(204).end();
});

// ---- An admin adds and removes clubs ----
router.post('/clubs', requireRole('admin'), async (req, res) => {
  const { weekday, seats, first_grade: first, last_grade: last } = req.body ?? {};
  const name = toText(req.body?.name, 'Name', 50);
  const place = toText(req.body.place, 'Place', 50);
  const coach = toText(req.body.coach, 'Coach', 100);
  if (![1, 2, 3, 4, 5].includes(weekday)) throw new HttpError(400, 'Clubs meet from Monday (1) to Friday (5).');
  if (!Number.isInteger(seats) || seats < 1 || seats > 500) throw new HttpError(400, 'Seats must be from 1 to 500.');
  if (![first, last].every((grade) => Number.isInteger(grade) && grade >= 0 && grade <= 14) || first > last) {
    throw new HttpError(400, 'Choose the youngest and the oldest class.');
  }
  const result = await query(
    'INSERT INTO clubs (name, weekday, place, coach, seats, first_grade, last_grade) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [name, weekday, place, coach, seats, first, last]
  );
  await log(req.user, `Added the club ${name}`);
  announceToAll(`New club: ${name}`);
  res.status(201).json({ id: result.insertId });
});

router.delete('/clubs/:clubId', requireRole('admin'), async (req, res) => {
  const [club] = await query('SELECT id, name FROM clubs WHERE id = ?', [toId(req.params.clubId)]);
  if (!club) throw new HttpError(404, 'Club not found.');
  await query('DELETE FROM clubs WHERE id = ?', [club.id]);
  await log(req.user, `Deleted the club ${club.name}`);
  announceToAll();
  res.status(204).end();
});

export default router;
