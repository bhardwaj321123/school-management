// Teachers' remarks about a student. Together with marks and attendance they make the report card.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { announce } from '../live.js';
import { requireRole, requireStudentAccess } from '../middleware/auth.js';
import { toChoice, toId, toText } from '../validate.js';

const router = Router();

router.get('/students/:studentId/remarks', requireStudentAccess, async (req, res) => {
  const remarks = await query(
    `SELECT r.id, r.type, r.text, r.created_at, r.author_id, u.name AS author_name
     FROM remarks r JOIN users u ON u.id = r.author_id
     WHERE r.student_id = ? ORDER BY r.id DESC`,
    [req.studentId]
  );
  res.json(remarks);
});

router.post('/students/:studentId/remarks', requireRole('teacher', 'principal'), requireStudentAccess, async (req, res) => {
  const type = toChoice(req.body?.type, ['praise', 'concern'], 'Type');
  const text = toText(req.body.text, 'Remark', 500);
  await query('INSERT INTO remarks (student_id, author_id, type, text) VALUES (?, ?, ?, ?)', [
    req.studentId, req.user.id, type, text,
  ]);
  const [student] = await query('SELECT name, class_id FROM users WHERE id = ?', [req.studentId]);
  announce(student.class_id, `${req.user.name} wrote a remark about ${student.name}`);
  res.status(201).end();
});

// Authors can remove their own remark, and an admin any remark.
router.delete('/remarks/:remarkId', async (req, res) => {
  const [remark] = await query('SELECT id, author_id, text FROM remarks WHERE id = ?', [toId(req.params.remarkId)]);
  if (!remark) throw new HttpError(404, 'Remark not found.');
  if (req.user.role !== 'admin' && remark.author_id !== req.user.id) throw new HttpError(403, 'This is not your remark.');
  await query('DELETE FROM remarks WHERE id = ?', [remark.id]);
  await log(req.user, `Deleted a remark: “${remark.text}”`);
  res.status(204).end();
});

export default router;
