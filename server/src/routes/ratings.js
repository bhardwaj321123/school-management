// Students rate their teachers. Parents rate the teachers and score the students in their child's class.
import { Router } from 'express';
import { teachersOf } from '../access.js';
import { today } from '../dates.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { requireRole, requireStudentAccess } from '../middleware/auth.js';
import { averageStars } from '../ratings.js';
import { toId, toText, toWhole } from '../validate.js';

const router = Router();
const familiesOnly = requireRole('student', 'parent');
const thisMonth = () => today().slice(0, 7);

// Who this student or parent can rate, with their own rating for this month.
router.get('/students/:studentId/ratings', familiesOnly, requireStudentAccess, async (req, res) => {
  const { teachers, classmates } = await peopleAround(req.studentId);
  const mine = await query('SELECT about_id, stars, comment FROM ratings WHERE author_id = ? AND month = ?', [
    req.user.id, thisMonth(),
  ]);
  const addMine = (person) => ({ ...person, mine: mine.find((row) => row.about_id === person.id) ?? null });
  if (req.user.role === 'student') return res.json({ teachers: teachers.map(addMine), students: [] });

  const averages = await averageStars(teachers.map((teacher) => teacher.id));
  res.json({
    teachers: teachers.map((teacher) => ({ ...addMine(teacher), average: averages.get(teacher.id) ?? null })),
    students: classmates.map(addMine),
  });
});

// The parents' average score for one student.
router.get('/students/:studentId/score', requireStudentAccess, async (req, res) => {
  res.json((await averageStars([req.studentId])).get(req.studentId) ?? null);
});

// Rating again in the same month replaces the earlier rating.
router.put('/students/:studentId/ratings/:aboutId', familiesOnly, requireStudentAccess, async (req, res) => {
  const aboutId = toId(req.params.aboutId);
  const { teachers, classmates } = await peopleAround(req.studentId);
  const isTeacher = teachers.some((teacher) => teacher.id === aboutId);
  const isStudent = req.user.role === 'parent' && classmates.some((student) => student.id === aboutId);
  if (!isTeacher && !isStudent) throw new HttpError(403, 'You can only rate people in your own class.');

  const stars = toWhole(req.body?.stars, 1, 5, 'Choose from 1 to 5 stars.');
  // Comments are for teachers only: a note without a name about a child could be used to bully.
  const comment = isTeacher && req.body.comment ? toText(req.body.comment, 'Comment', 500) : null;
  await query(
    `INSERT INTO ratings (author_id, about_id, month, stars, comment) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE stars = ?, comment = ?`,
    [req.user.id, aboutId, thisMonth(), stars, comment, stars, comment]
  );
  res.status(204).end();
});

// Everyone in the student's class, the student included.
async function peopleAround(studentId) {
  const classmates = await query(
    `SELECT s.id, s.name FROM users me JOIN users s ON s.class_id = me.class_id AND s.is_active
     WHERE me.id = ? ORDER BY s.name`,
    [studentId]
  );
  const [{ class_id: classId }] = await query('SELECT class_id FROM users WHERE id = ?', [studentId]);
  return { teachers: await teachersOf(classId), classmates };
}

export default router;
