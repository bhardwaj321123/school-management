// What a student, or the student's parent, sees about one student.
import { Router } from 'express';
import { visibleStudents } from '../access.js';
import { query } from '../db.js';
import { requireStudentAccess } from '../middleware/auth.js';

const router = Router();

router.get('/', async (req, res) => {
  res.json(await visibleStudents(req.user));
});

router.get('/:studentId/attendance', requireStudentAccess, async (req, res) => {
  const records = await query(
    `SELECT a.id, a.date, a.status, c.name AS class_name
     FROM attendance a
     JOIN classes c ON c.id = a.class_id
     WHERE a.student_id = ?
     ORDER BY a.date DESC`,
    [req.studentId]
  );
  const count = (status) => records.filter((record) => record.status === status).length;
  const attended = count('present') + count('late'); // late still counts as attended

  res.json({
    present: count('present'),
    late: count('late'),
    absent: count('absent'),
    percentage: records.length ? Math.round((attended / records.length) * 100) : null,
    records,
  });
});

// All homework for the student's class, with this student's submission if there is one.
router.get('/:studentId/homework', requireStudentAccess, async (req, res) => {
  const homework = await query(
    `SELECT h.id, h.title, h.description, h.due_date, h.file_name,
            hs.id AS submission_id, hs.file_name AS submission_file_name,
            hs.submitted_at, hs.is_late, hs.grade, hs.feedback
     FROM users s
     JOIN homework h ON h.class_id = s.class_id
     LEFT JOIN homework_submissions hs ON hs.homework_id = h.id AND hs.student_id = s.id
     WHERE s.id = ?
     ORDER BY h.due_date DESC, h.id DESC`,
    [req.studentId]
  );
  res.json(homework);
});

export default router;
