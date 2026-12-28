import { Router } from 'express';
import { log } from '../activityLog.js';
import { teachersOf, visibleClasses } from '../access.js';
import { query } from '../db.js';
import { describeClass, GRADES } from '../grades.js';
import { requireClassAccess, requireRole, STAFF } from '../middleware/auth.js';
import { averageStars } from '../ratings.js';

const router = Router();

// Everyone gets a different list: see access.js.
router.get('/', async (req, res) => {
  res.json(await visibleClasses(req.user));
});

router.get('/grades', (req, res) => {
  res.json(GRADES);
});

// One section: its subject teachers and its students.
router.get('/:classId', requireClassAccess, async (req, res) => {
  const [schoolClass] = await query('SELECT id, name, grade, section, stream FROM classes WHERE id = ?', [req.classId]);
  const students = await query(
    "SELECT id, name, about FROM users WHERE class_id = ? AND role = 'student' AND is_active ORDER BY name",
    [req.classId]
  );
  // The parents' average score of each student is for staff here. A family sees its own child's on the report card.
  if (STAFF.includes(req.user.role)) {
    const scores = await averageStars(students.map((student) => student.id));
    for (const student of students) student.score = scores.get(student.id) ?? null;
  }
  res.json({ ...schoolClass, teachers: await teachersOf(req.classId), students });
});

router.post('/', requireRole('admin'), async (req, res) => {
  const { grade, gradeOrder, section, name } = describeClass(req.body?.grade, req.body?.section);
  const result = await query('INSERT INTO classes (grade, grade_order, section, name) VALUES (?, ?, ?, ?)', [
    grade, gradeOrder, section, name,
  ]);
  await log(req.user, `Added the class ${name}`);
  res.status(201).json({ id: result.insertId, name });
});

export default router;
