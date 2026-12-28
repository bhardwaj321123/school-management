// Admin only: the school rules, special permissions for old attendance, and the activity log.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { canSeeClass } from '../access.js';
import { today } from '../dates.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { announceTo } from '../live.js';
import { requireRole } from '../middleware/auth.js';
import { getRules, saveRules } from '../rules.js';
import { toDate, toId, toWhole } from '../validate.js';

const router = Router();
router.use(requireRole('admin'));

router.get('/rules', async (req, res) => res.json(await getRules()));

router.put('/rules', async (req, res) => {
  const changes = await saveRules(req.body);
  if (changes.length > 0) await log(req.user, `Changed the school rules: ${changes.join(', ')}`);
  res.status(204).end();
});

// Permissions that are still valid.
router.get('/unlocks', async (req, res) => {
  const unlocks = await query(
    `SELECT u.id, t.name AS teacher_name, c.name AS class_name, u.date, u.expires_at
     FROM attendance_unlocks u
     JOIN users t ON t.id = u.teacher_id
     JOIN classes c ON c.id = u.class_id
     WHERE u.expires_at > NOW()
     ORDER BY u.expires_at`
  );
  res.json(unlocks);
});

router.post('/unlocks', async (req, res) => {
  const teacherId = toId(req.body?.teacher_id);
  const classId = toId(req.body.class_id);
  const date = toDate(req.body.date);
  const hours = toWhole(req.body.hours, 1, 72, 'Hours must be from 1 to 72.');
  if (date > today()) throw new HttpError(400, 'A future date cannot be unlocked.');

  const [teacher] = await query("SELECT id, name FROM users WHERE id = ? AND role = 'teacher' AND is_active", [teacherId]);
  if (!teacher || !(await canSeeClass({ id: teacherId, role: 'teacher' }, classId))) {
    throw new HttpError(400, 'This teacher does not teach this class.');
  }
  await query(
    `INSERT INTO attendance_unlocks (teacher_id, class_id, date, expires_at, granted_by)
     VALUES (?, ?, ?, NOW() + INTERVAL ? HOUR, ?)`,
    [teacherId, classId, date, hours, req.user.id]
  );
  await log(req.user, `Let ${teacher.name} edit attendance for ${date} for ${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  announceTo(teacherId, `You can now edit attendance for ${date}`);
  res.status(201).end();
});

router.delete('/unlocks/:unlockId', async (req, res) => {
  await query('UPDATE attendance_unlocks SET expires_at = NOW() WHERE id = ?', [toId(req.params.unlockId)]);
  await log(req.user, 'Ended an attendance permission early');
  res.status(204).end();
});

router.get('/activity', async (req, res) => {
  const rows = await query(
    `SELECT l.id, u.id AS user_id, u.name, u.role, l.text, l.created_at
     FROM activity_log l JOIN users u ON u.id = l.user_id
     ORDER BY l.id DESC LIMIT 200`
  );
  res.json(rows);
});

export default router;
