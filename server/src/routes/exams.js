// Exams and their marks.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { canChange } from '../access.js';
import { query, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { announce } from '../live.js';
import { checkClassAccess, checkOwnWork, EDITORS, requireClassAccess, requireRole, requireStudentAccess, STAFF } from '../middleware/auth.js';
import { toDate, toId, toText, toWhole } from '../validate.js';

const router = Router();

router.get('/classes/:classId/exams', requireRole(...STAFF), requireClassAccess, async (req, res) => {
  const exams = await query(
    `SELECT e.id, e.subject, e.title, e.date, e.max_marks,
            COUNT(em.student_id) AS marks_count,
            CAST(ROUND(AVG(em.marks) / e.max_marks * 100) AS SIGNED) AS average_percent
     FROM exams e
     LEFT JOIN exam_marks em ON em.exam_id = e.id
     WHERE e.class_id = ?
     GROUP BY e.id
     ORDER BY e.date DESC, e.id DESC`,
    [req.classId]
  );
  res.json(exams);
});

router.post('/classes/:classId/exams', requireRole(...EDITORS), requireClassAccess, async (req, res) => {
  const subject = toText(req.body?.subject, 'Subject', 50);
  const title = toText(req.body.title, 'Title', 100);
  const date = toDate(req.body.date);
  const maxMarks = toWhole(req.body.max_marks, 1, 999, 'Maximum marks must be a whole number from 1 to 999.');
  const marks = readMarks(req.body.marks, maxMarks);

  const id = await transaction(async (run) => {
    const exam = await run(
      'INSERT INTO exams (class_id, subject, title, date, max_marks, created_by) VALUES (?, ?, ?, ?, ?, ?)',
      [req.classId, subject, title, date, maxMarks, req.user.id]
    );
    await saveMarks(run, exam.insertId, req.classId, marks);
    return exam.insertId;
  });
  announce(req.classId, `Marks added: ${subject}, ${title}`);
  res.status(201).json({ id });
});

// One exam with every student in the class. marks is null if the student has none.
router.get('/exams/:examId', requireRole(...STAFF), async (req, res) => {
  const exam = await findExam(req);
  const students = await query(
    `SELECT s.id AS student_id, s.name, em.marks
     FROM users s
     LEFT JOIN exam_marks em ON em.student_id = s.id AND em.exam_id = ?
     WHERE s.class_id = ? AND s.role = 'student' AND s.is_active
     ORDER BY s.name`,
    [exam.id, exam.class_id]
  );
  res.json({ ...exam, can_edit: await canChange(req.user, exam), students: students.map((s) => ({ ...s, marks: s.marks === null ? null : Number(s.marks) })) });
});

router.put('/exams/:examId/marks', requireRole(...EDITORS), async (req, res) => {
  const exam = await findExam(req);
  await checkOwnWork(req.user, exam);
  const marks = readMarks(req.body?.marks, exam.max_marks);
  const old = await query(
    'SELECT em.student_id, em.marks, s.name FROM exam_marks em JOIN users s ON s.id = em.student_id WHERE em.exam_id = ?',
    [exam.id]
  );
  await transaction(async (run) => {
    await run('DELETE FROM exam_marks WHERE exam_id = ?', [exam.id]);
    await saveMarks(run, exam.id, exam.class_id, marks);
  });
  for (const row of old) {
    const now = marks.find((entry) => entry.studentId === row.student_id)?.marks ?? 'none';
    if (now !== Number(row.marks)) {
      await log(req.user, `Changed marks of ${row.name} in ${exam.subject}, ${exam.title} from ${Number(row.marks)} to ${now}`);
    }
  }
  announce(exam.class_id, `Marks changed: ${exam.subject}, ${exam.title}`);
  res.status(204).end();
});

router.delete('/exams/:examId', requireRole('admin'), async (req, res) => {
  const exam = await findExam(req);
  await query('DELETE FROM exams WHERE id = ?', [exam.id]); // the marks go with it
  await log(req.user, `Deleted the exam ${exam.subject}, ${exam.title}`);
  announce(exam.class_id, `Exam deleted: ${exam.subject}, ${exam.title}`);
  res.status(204).end();
});

// One student's marks, next to the class average so they are easy to judge.
router.get('/students/:studentId/marks', requireStudentAccess, async (req, res) => {
  const marks = await query(
    `SELECT e.id, e.subject, e.title, e.date, e.max_marks, em.marks,
            (SELECT AVG(marks) FROM exam_marks WHERE exam_id = e.id) AS class_average
     FROM exam_marks em
     JOIN exams e ON e.id = em.exam_id
     WHERE em.student_id = ?
     ORDER BY e.date, e.id`,
    [req.studentId]
  );
  res.json(
    marks.map(({ class_average: average, ...row }) => ({
      ...row,
      marks: Number(row.marks),
      percent: Math.round((row.marks / row.max_marks) * 100),
      class_percent: Math.round((average / row.max_marks) * 100),
    }))
  );
});

async function findExam(req) {
  const [exam] = await query(
    'SELECT id, class_id, subject, title, date, max_marks, created_by FROM exams WHERE id = ?',
    [toId(req.params.examId)]
  );
  if (!exam) throw new HttpError(404, 'Exam not found.');
  await checkClassAccess(req.user, exam.class_id);
  return exam;
}

// Body: marks: [{ student_id, marks }]
function readMarks(list, maxMarks) {
  if (!Array.isArray(list) || list.length === 0) throw new HttpError(400, 'Enter marks for at least one student.');
  return list.map((entry) => {
    const marks = entry?.marks;
    if (typeof marks !== 'number' || !(marks >= 0 && marks <= maxMarks)) {
      throw new HttpError(400, `Marks must be from 0 to ${maxMarks}.`);
    }
    return { studentId: toId(entry.student_id), marks };
  });
}

async function saveMarks(run, examId, classId, marks) {
  for (const { studentId, marks: value } of marks) {
    const [student] = await run("SELECT id FROM users WHERE id = ? AND class_id = ? AND role = 'student'", [
      studentId, classId,
    ]);
    if (!student) throw new HttpError(400, 'A student in the list is not in this class.');
    await run('INSERT INTO exam_marks (exam_id, student_id, marks) VALUES (?, ?, ?)', [examId, studentId, value]);
  }
}

export default router;
