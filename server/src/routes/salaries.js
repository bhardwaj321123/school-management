// The salary log. Admins add payments, and teachers can read only their own.
import { Router } from 'express';
import { today } from '../dates.js';
import { log } from '../activityLog.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { toAmount, toDate, toId, toMonth, toText } from '../validate.js';

const router = Router();

router.get('/', requireRole('admin', 'teacher'), async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  const payments = await query(
    `SELECT sp.id, t.name AS teacher_name, sp.month, sp.amount, sp.paid_on, sp.note,
            r.name AS recorded_by_name
     FROM salary_payments sp
     JOIN users t ON t.id = sp.teacher_id
     JOIN users r ON r.id = sp.recorded_by
     ${isAdmin ? '' : 'WHERE sp.teacher_id = ?'}
     ORDER BY sp.paid_on DESC, sp.id DESC`,
    isAdmin ? [] : [req.user.id]
  );
  res.json(payments);
});

// There is no edit or delete route on purpose: see the comment in schema.sql.
router.post('/', requireRole('admin'), async (req, res) => {
  const teacherId = toId(req.body?.teacher_id);
  const month = toMonth(req.body.month);
  const amount = toAmount(req.body.amount);
  const paidOn = toDate(req.body.paid_on);
  const note = req.body.note ? toText(req.body.note, 'Note', 200) : null;
  if (paidOn > today()) throw new HttpError(400, 'The payment date cannot be in the future.');

  const [teacher] = await query("SELECT id, name FROM users WHERE id = ? AND role = 'teacher'", [teacherId]);
  if (!teacher) throw new HttpError(400, 'Salaries can only be recorded for teachers.');

  const result = await query(
    `INSERT INTO salary_payments (teacher_id, month, amount, paid_on, note, recorded_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [teacherId, month, amount, paidOn, note, req.user.id]
  );
  await log(req.user, `Recorded a salary payment of ${amount} to ${teacher.name} for ${month}`);
  res.status(201).json({ id: result.insertId });
});

export default router;
