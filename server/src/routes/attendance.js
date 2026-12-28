// The class register: teachers mark it, and every later change needs a reason and is logged.
import { Router } from 'express';
import { today } from '../dates.js';
import { query, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { announce } from '../live.js';
import { requireClassAccess, requireRole, STAFF } from '../middleware/auth.js';
import { whyAttendanceIsLocked } from '../rules.js';
import { toChoice, toDate, toId, toText } from '../validate.js';

const STATUSES = ['present', 'absent', 'late'];

const router = Router();
const staffOnly = [requireRole(...STAFF), requireClassAccess];

// Every active student in the class. status is null if not marked yet.
// locked is null, or a sentence that says why this user cannot edit this day.
router.get('/classes/:classId/attendance', staffOnly, async (req, res) => {
  const date = toDate(req.query.date);
  const students = await query(
    `SELECT s.id AS student_id, s.name, a.status
     FROM users s
     LEFT JOIN attendance a ON a.student_id = s.id AND a.class_id = s.class_id AND a.date = ?
     WHERE s.class_id = ? AND s.role = 'student' AND s.is_active
     ORDER BY s.name`,
    [date, req.classId]
  );
  res.json({ locked: await whyAttendanceIsLocked(req.user, req.classId, date), students });
});

// Saves the register for one day. Body: { date, reason, entries: [{ student_id, status }] }
// The reason is only needed when a saved status changes.
router.put('/classes/:classId/attendance', staffOnly, async (req, res) => {
  const date = toDate(req.body?.date);
  const locked = await whyAttendanceIsLocked(req.user, req.classId, date);
  if (locked) throw new HttpError(403, locked);
  if (!Array.isArray(req.body.entries)) throw new HttpError(400, 'entries must be a list.');
  const entries = req.body.entries.map((entry) => ({
    studentId: toId(entry?.student_id),
    status: toChoice(entry.status, STATUSES, 'Status'),
  }));

  // One transaction, so the register and its change log can never disagree.
  await transaction(async (run) => {
    for (const { studentId, status } of entries) {
      const [student] = await run(
        "SELECT id FROM users WHERE id = ? AND class_id = ? AND role = 'student'",
        [studentId, req.classId]
      );
      if (!student) throw new HttpError(400, 'A student in the list is not in this class.');

      // FOR UPDATE locks the row, so two people saving at once cannot skip a log entry.
      const [existing] = await run(
        'SELECT id, status FROM attendance WHERE student_id = ? AND class_id = ? AND date = ? FOR UPDATE',
        [studentId, req.classId, date]
      );

      if (!existing) {
        await run(
          'INSERT INTO attendance (student_id, class_id, date, status, marked_by) VALUES (?, ?, ?, ?, ?)',
          [studentId, req.classId, date, status, req.user.id]
        );
      } else if (existing.status !== status) {
        const reason = toText(req.body.reason, 'A reason for the change', 200);
        await run('UPDATE attendance SET status = ? WHERE id = ?', [status, existing.id]);
        await run(
          `INSERT INTO attendance_changes (attendance_id, old_status, new_status, changed_by, reason)
           VALUES (?, ?, ?, ?, ?)`,
          [existing.id, existing.status, status, req.user.id, reason]
        );
      }
    }
  });
  announce(req.classId, date === today() ? "Today's attendance was saved" : `Attendance for ${date} was saved`);
  res.status(204).end();
});

// The 50 most recent edits to this class's register.
router.get('/classes/:classId/attendance/changes', staffOnly, async (req, res) => {
  const changes = await query(
    `SELECT ac.id, s.name AS student_name, a.date, ac.old_status, ac.new_status, ac.reason,
            u.name AS changed_by_name, ac.changed_at
     FROM attendance_changes ac
     JOIN attendance a ON a.id = ac.attendance_id
     JOIN users s ON s.id = a.student_id
     JOIN users u ON u.id = ac.changed_by
     WHERE a.class_id = ?
     ORDER BY ac.id DESC
     LIMIT 50`,
    [req.classId]
  );
  res.json(changes);
});

export default router;
