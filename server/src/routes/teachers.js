// Teachers' own attendance, and what the principal reads about each teacher.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { addDays, timeNow, today } from '../dates.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { getRules } from '../rules.js';
import { toChoice, toDate, toId } from '../validate.js';

const STATUSES = ['present', 'late', 'absent', 'leave'];

const router = Router();
const leadersOnly = requireRole('admin', 'principal');

// ---- The teacher's own check-in ----
router.get('/check-in', requireRole('teacher'), async (req, res) => {
  const [row] = await query('SELECT status, check_in_at FROM teacher_attendance WHERE teacher_id = ? AND date = ?', [
    req.user.id, today(),
  ]);
  res.json({ status: row?.status ?? null, check_in_at: row?.check_in_at ?? null });
});

// The time comes from the server and only for today, so a teacher cannot choose it.
router.post('/check-in', requireRole('teacher'), async (req, res) => {
  const status = timeNow() > (await getRules()).school_starts ? 'late' : 'present';
  const result = await query(
    'INSERT IGNORE INTO teacher_attendance (teacher_id, date, status, check_in_at) VALUES (?, ?, ?, NOW())',
    [req.user.id, today(), status]
  );
  if (result.affectedRows === 0) throw new HttpError(409, 'Your attendance for today is already recorded.');
  res.status(201).json({ status });
});

// ---- For the principal and admin ----
router.get('/teachers', leadersOnly, async (req, res) => {
  const teachers = await query(
    `SELECT t.id, t.name, today.status AS today, today.check_in_at,
            (SELECT GROUP_CONCAT(c.name ORDER BY c.grade_order, c.section SEPARATOR ', ')
             FROM teacher_classes tc JOIN classes c ON c.id = tc.class_id WHERE tc.teacher_id = t.id) AS classes,
            (SELECT GROUP_CONCAT(DISTINCT subject SEPARATOR ', ') FROM teacher_classes WHERE teacher_id = t.id) AS subjects,
            (SELECT CAST(ROUND(AVG(status IN ('present', 'late')) * 100) AS SIGNED) FROM teacher_attendance
             WHERE teacher_id = t.id AND date >= ?) AS attendance_percent,
            (SELECT CAST(ROUND(AVG(stars), 1) AS DOUBLE) FROM ratings WHERE about_id = t.id) AS stars,
            (SELECT COUNT(*) FROM ratings WHERE about_id = t.id) AS review_count
     FROM users t
     LEFT JOIN teacher_attendance today ON today.teacher_id = t.id AND today.date = ?
     WHERE t.role = 'teacher' AND t.is_active
     ORDER BY t.name`,
    [addDays(today(), -30), today()]
  );
  res.json(teachers);
});

router.get('/teachers/:teacherId', leadersOnly, async (req, res) => {
  const teacher = await findTeacher(req);
  const days = await query(
    'SELECT date, status, check_in_at FROM teacher_attendance WHERE teacher_id = ? ORDER BY date DESC LIMIT 60',
    [teacher.id]
  );
  // The writer is left out on purpose. The order does not follow the time of writing either,
  // so nobody can guess the writer from who just used the app.
  const reviews = await query(
    `SELECT r.month, r.stars, r.comment, u.role AS written_by
     FROM ratings r JOIN users u ON u.id = r.author_id
     WHERE r.about_id = ? ORDER BY r.month DESC, r.stars DESC, r.comment`,
    [teacher.id]
  );
  res.json({ ...teacher, days, reviews });
});

router.put('/teachers/:teacherId/attendance', leadersOnly, async (req, res) => {
  const teacher = await findTeacher(req);
  const date = toDate(req.body?.date);
  const status = toChoice(req.body.status, STATUSES, 'Status');
  if (date > today() && status !== 'leave') throw new HttpError(400, 'Only leave can be entered for a future date.');

  const [old] = await query('SELECT status FROM teacher_attendance WHERE teacher_id = ? AND date = ?', [teacher.id, date]);
  await query(
    'INSERT INTO teacher_attendance (teacher_id, date, status) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE status = ?',
    [teacher.id, date, status, status]
  );
  await log(req.user, `Set ${teacher.name}'s attendance for ${date} to ${status}${old ? ` (was ${old.status})` : ''}`);
  res.status(204).end();
});

async function findTeacher(req) {
  const [teacher] = await query("SELECT id, name FROM users WHERE id = ? AND role = 'teacher'", [toId(req.params.teacherId)]);
  if (!teacher) throw new HttpError(404, 'Teacher not found.');
  return teacher;
}

export default router;
