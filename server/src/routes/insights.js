// The home pages: today's numbers, the attendance trend, and warnings.
import { Router } from 'express';
import { visibleClasses, visibleStudents } from '../access.js';
import { today } from '../dates.js';
import { query } from '../db.js';
import { requireClassAccess, requireRole, STAFF } from '../middleware/auth.js';
import { editWarnings, feeWarnings, salaryWarnings, studentWarnings } from '../warnings.js';

const router = Router();

// Each class the user can see, with how many students are marked today.
router.get('/today', requireRole(...STAFF), async (req, res) => {
  const classes = await visibleClasses(req.user);
  const counts = await query(
    `SELECT s.class_id, COUNT(*) AS students, COUNT(a.id) AS marked,
            COALESCE(SUM(a.status IN ('present', 'late')), 0) AS here
     FROM users s
     LEFT JOIN attendance a ON a.student_id = s.id AND a.class_id = s.class_id AND a.date = ?
     WHERE s.role = 'student' AND s.is_active
     GROUP BY s.class_id`,
    [today()]
  );
  res.json(
    classes.map((schoolClass) => {
      const count = counts.find((row) => row.class_id === schoolClass.id);
      return {
        ...schoolClass,
        students: count?.students ?? 0,
        marked: count?.marked ?? 0,
        here: Number(count?.here ?? 0),
      };
    })
  );
});

// The share of students who came, for the last 20 days that were marked.
router.get('/classes/:classId/attendance/trend', requireRole(...STAFF), requireClassAccess, async (req, res) => {
  const days = await query(
    `SELECT date, CAST(ROUND(AVG(status <> 'absent') * 100) AS SIGNED) AS percent
     FROM attendance
     WHERE class_id = ?
     GROUP BY date
     ORDER BY date DESC
     LIMIT 20`,
    [req.classId]
  );
  res.json(days.reverse());
});

router.get('/warnings', async (req, res) => {
  const students = await visibleStudents(req.user);
  const warnings = await studentWarnings(students);
  if (req.user.role === 'parent' && students.length > 0) warnings.push(...(await feeWarnings(students)));
  if (req.user.role === 'admin') warnings.push(...(await salaryWarnings()), ...(await editWarnings()));
  warnings.sort((a, b) => Number(b.serious) - Number(a.serious));
  res.json(warnings);
});

export default router;
