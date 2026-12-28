// Admin only: create accounts, edit them, and switch them on or off.
import { Router } from 'express';
import { query, transaction } from '../db.js';
import { log } from '../activityLog.js';
import { HttpError } from '../errors.js';
import { disconnect } from '../live.js';
import { notInDemo, requireRole } from '../middleware/auth.js';
import { hashPassword } from '../passwords.js';
import { toChoice, toId, toIdList, toText } from '../validate.js';

const ROLES = ['admin', 'principal', 'teacher', 'student', 'parent'];

const router = Router();
router.use(requireRole('admin'));

router.get('/', async (req, res) => {
  const users = await query(
    'SELECT id, name, email, role, class_id, is_active, phone FROM users ORDER BY role, name'
  );
  const teacherClasses = await query('SELECT teacher_id, class_id, subject FROM teacher_classes');
  const parentStudents = await query('SELECT parent_id, student_id FROM parent_students');

  const classesOf = Map.groupBy(teacherClasses, (row) => row.teacher_id);
  const childrenOf = Map.groupBy(parentStudents, (row) => row.parent_id);

  res.json(
    users.map((user) => ({
      ...user,
      is_active: Boolean(user.is_active),
      class_ids: (classesOf.get(user.id) ?? []).map((row) => row.class_id),
      subject: classesOf.get(user.id)?.[0].subject ?? '',
      student_ids: (childrenOf.get(user.id) ?? []).map((row) => row.student_id),
    }))
  );
});

router.post('/', async (req, res) => {
  const role = toChoice(req.body?.role, ROLES, 'Role');
  const user = readUser(req.body, role);
  const passwordHash = await hashPassword(req.body.password);

  const id = await transaction(async (run) => {
    const result = await run(
      'INSERT INTO users (name, email, password_hash, role, class_id) VALUES (?, ?, ?, ?, ?)',
      [user.name, user.email, passwordHash, role, user.classId]
    );
    await saveLinks(run, result.insertId, user);
    return result.insertId;
  });
  await log(req.user, `Added ${user.name} (${role})`);
  res.status(201).json({ id });
});

// The role cannot be changed, because old records depend on it.
router.put('/:userId', notInDemo, async (req, res) => {
  const id = toId(req.params.userId);
  const [existing] = await query('SELECT role FROM users WHERE id = ?', [id]);
  if (!existing) throw new HttpError(404, 'User not found.');

  const user = readUser(req.body, existing.role);
  // An empty password means "keep the old one".
  const passwordHash = req.body.password ? await hashPassword(req.body.password) : null;

  await transaction(async (run) => {
    await run(
      `UPDATE users SET name = ?, email = ?, class_id = ?, password_hash = COALESCE(?, password_hash),
              token_version = token_version + ?
       WHERE id = ?`,
      [user.name, user.email, user.classId, passwordHash, passwordHash ? 1 : 0, id]
    );
    await saveLinks(run, id, user);
  });
  disconnect(id); // the browser connects again by itself, with the new classes, if the login is still valid
  await log(req.user, `Edited ${user.name} (${existing.role})${passwordHash ? ' and set a new password' : ''}`);
  res.status(204).end();
});

// Accounts are switched off instead of deleted, so attendance and grades are kept.
router.put('/:userId/active', notInDemo, async (req, res) => {
  const id = toId(req.params.userId);
  if (id === req.user.id) throw new HttpError(400, 'You cannot deactivate your own account.');
  if (typeof req.body?.is_active !== 'boolean') throw new HttpError(400, 'is_active must be true or false.');

  const [user] = await query('SELECT name FROM users WHERE id = ?', [id]);
  if (!user) throw new HttpError(404, 'User not found.');
  await query('UPDATE users SET is_active = ? WHERE id = ?', [req.body.is_active, id]);
  disconnect(id);
  await log(req.user, `${req.body.is_active ? 'Activated' : 'Deactivated'} the account of ${user.name}`);
  res.status(204).end();
});

// Students have one class, teachers have several, parents are linked to students.
function readUser(body, role) {
  return {
    name: toText(body?.name, 'Name', 100),
    email: toText(body?.email, 'Email', 150),
    classId: role === 'student' ? toId(body.class_id) : null,
    classIds: role === 'teacher' ? toIdList(body.class_ids) : [],
    subject: role === 'teacher' && body.subject ? toText(body.subject, 'Subject', 50) : 'General',
    studentIds: role === 'parent' ? toIdList(body.student_ids) : [],
  };
}

// Replaces the user's class and child links with the new lists.
async function saveLinks(run, userId, { classIds, subject, studentIds }) {
  await run('DELETE FROM teacher_classes WHERE teacher_id = ?', [userId]);
  for (const classId of classIds) {
    await run('INSERT INTO teacher_classes (teacher_id, class_id, subject) VALUES (?, ?, ?)', [userId, classId, subject]);
  }
  // Lessons in a class that the teacher has left now need another teacher.
  await run(
    `UPDATE timetable SET teacher_id = NULL WHERE teacher_id = ? AND kind <> 'activity'
     AND class_id NOT IN (SELECT class_id FROM teacher_classes WHERE teacher_id = ?)`,
    [userId, userId]
  );

  await run('DELETE FROM parent_students WHERE parent_id = ?', [userId]);
  for (const studentId of studentIds) {
    const [student] = await run("SELECT id FROM users WHERE id = ? AND role = 'student'", [studentId]);
    if (!student) throw new HttpError(400, 'A parent can only be linked to students.');
    await run('INSERT INTO parent_students (parent_id, student_id) VALUES (?, ?)', [userId, studentId]);
  }
}

export default router;
