import { Router } from 'express';
import { log } from '../activityLog.js';
import { canChange, canSeeStudent, withCanEdit } from '../access.js';
import { query } from '../db.js';
import { today } from '../dates.js';
import { HttpError } from '../errors.js';
import { announce } from '../live.js';
import { checkClassAccess, checkOwnWork, EDITORS, requireClassAccess, requireRole, STAFF } from '../middleware/auth.js';
import { deleteFile, keepFileOnlyIfSaved, sendFile, uploadFile } from '../uploads.js';
import { toDate, toId, toText } from '../validate.js';

const router = Router();

router.get('/classes/:classId/homework', requireRole(...STAFF), requireClassAccess, async (req, res) => {
  const homework = await query(
    `SELECT h.id, h.title, h.description, h.due_date, h.file_name, h.created_by,
            (SELECT COUNT(*) FROM homework_submissions WHERE homework_id = h.id) AS submission_count
     FROM homework h
     WHERE h.class_id = ?
     ORDER BY h.due_date DESC, h.id DESC`,
    [req.classId]
  );
  res.json(await withCanEdit(req.user, req.classId, homework));
});

// uploadFile comes after the permission checks, so a rejected request never saves a file.
router.post(
  '/classes/:classId/homework',
  requireRole(...EDITORS),
  requireClassAccess,
  uploadFile,
  async (req, res) => {
    const id = await keepFileOnlyIfSaved(req.file, async () => {
      const title = toText(req.body?.title, 'Title', 150);
      const description = toText(req.body.description, 'Description', 5000);
      const dueDate = toDate(req.body.due_date);
      const result = await query(
        `INSERT INTO homework (class_id, title, description, due_date, file_name, stored_name, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [req.classId, title, description, dueDate, req.file?.originalname ?? null, req.file?.filename ?? null, req.user.id]
      );
      return result.insertId;
    });
    announce(req.classId, 'New homework was set');
    res.status(201).json({ id });
  }
);

router.put('/homework/:homeworkId', requireRole(...EDITORS), async (req, res) => {
  const homework = await findHomework(req);
  await checkOwnWork(req.user, homework);
  const title = toText(req.body?.title, 'Title', 150);
  const description = toText(req.body.description, 'Description', 5000);
  const dueDate = toDate(req.body.due_date);
  await query('UPDATE homework SET title = ?, description = ?, due_date = ? WHERE id = ?', [
    title, description, dueDate, homework.id,
  ]);
  await log(req.user, `Edited the homework “${homework.title}”: “${title}”, due ${dueDate}`);
  announce(homework.class_id, `Homework edited: ${title}`);
  res.status(204).end();
});

router.delete('/homework/:homeworkId', requireRole(...EDITORS), async (req, res) => {
  const homework = await findHomework(req);
  await checkOwnWork(req.user, homework);
  const submissions = await query('SELECT stored_name FROM homework_submissions WHERE homework_id = ?', [homework.id]);
  if (submissions.length > 0 && req.user.role !== 'admin') {
    throw new HttpError(403, 'Students have already handed in work, so only an admin can delete this.');
  }
  await query('DELETE FROM homework WHERE id = ?', [homework.id]); // the submissions go with it
  for (const name of [homework.stored_name, ...submissions.map((row) => row.stored_name)]) {
    if (name) await deleteFile(name);
  }
  await log(req.user, `Deleted the homework “${homework.title}” and ${submissions.length} submissions`);
  announce(homework.class_id, `Homework deleted: ${homework.title}`);
  res.status(204).end();
});

// The worksheet the teacher attached.
router.get('/homework/:homeworkId/file', async (req, res) => {
  const homework = await findHomework(req);
  if (!homework.stored_name) throw new HttpError(404, 'This homework has no file.');
  await sendFile(res, homework.stored_name, homework.file_name);
});

// A student hands in a file. Handing in again replaces it, until it is graded.
router.post(
  '/homework/:homeworkId/submissions',
  requireRole('student'),
  async (req, res, next) => {
    req.homework = await findHomework(req);
    next();
  },
  uploadFile,
  async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Choose a file to hand in.');
    const { homework, user, file } = req;
    const isLate = today() > homework.due_date;

    const oldStoredName = await keepFileOnlyIfSaved(file, async () => {
      const [old] = await query(
        'SELECT id, stored_name FROM homework_submissions WHERE homework_id = ? AND student_id = ?',
        [homework.id, user.id]
      );
      if (!old) {
        await query(
          `INSERT INTO homework_submissions (homework_id, student_id, file_name, stored_name, is_late)
           VALUES (?, ?, ?, ?, ?)`,
          [homework.id, user.id, file.originalname, file.filename, isLate]
        );
        return null;
      }
      // "grade IS NULL" is part of the update, so it cannot overwrite work graded a moment ago.
      const result = await query(
        `UPDATE homework_submissions
         SET file_name = ?, stored_name = ?, is_late = ?, submitted_at = NOW()
         WHERE id = ? AND grade IS NULL`,
        [file.originalname, file.filename, isLate, old.id]
      );
      if (result.affectedRows === 0) throw new HttpError(409, 'This homework is already graded.');
      return old.stored_name;
    });

    if (oldStoredName) await deleteFile(oldStoredName);
    announce(homework.class_id, `${user.name} handed in “${homework.title}”`);
    res.status(201).json({ is_late: isLate });
  }
);

router.get('/homework/:homeworkId/submissions', requireRole(...STAFF), async (req, res) => {
  const homework = await findHomework(req);
  const submissions = await query(
    `SELECT hs.id, s.name AS student_name, hs.file_name, hs.submitted_at, hs.is_late, hs.grade, hs.feedback
     FROM homework_submissions hs
     JOIN users s ON s.id = hs.student_id
     WHERE hs.homework_id = ?
     ORDER BY s.name`,
    [homework.id]
  );
  res.json({ title: homework.title, can_edit: await canChange(req.user, homework), submissions });
});

// Staff need access to the class. Students and parents need access to the student.
router.get('/submissions/:submissionId/file', async (req, res) => {
  const submission = await findSubmission(req);
  if (STAFF.includes(req.user.role)) {
    await checkClassAccess(req.user, submission.class_id);
  } else if (!(await canSeeStudent(req.user, submission.student_id))) {
    throw new HttpError(403, 'You do not have access to this file.');
  }
  await sendFile(res, submission.stored_name, submission.file_name);
});

router.put('/submissions/:submissionId/grade', requireRole(...EDITORS), async (req, res) => {
  const submission = await findSubmission(req);
  await checkClassAccess(req.user, submission.class_id);
  await checkOwnWork(req.user, submission);
  const grade = toText(req.body?.grade, 'Grade', 10);
  const feedback = req.body.feedback ? toText(req.body.feedback, 'Feedback', 500) : null;

  await query('UPDATE homework_submissions SET grade = ?, feedback = ? WHERE id = ?', [
    grade, feedback, submission.id,
  ]);
  if (submission.grade && submission.grade !== grade) {
    await log(req.user, `Changed a grade in “${submission.homework_title}” from ${submission.grade} to ${grade}`);
  }
  announce(submission.class_id, 'Homework graded');
  res.status(204).end();
});

async function findHomework(req) {
  const [homework] = await query('SELECT * FROM homework WHERE id = ?', [toId(req.params.homeworkId)]);
  if (!homework) throw new HttpError(404, 'Homework not found.');
  await checkClassAccess(req.user, homework.class_id);
  return homework;
}

async function findSubmission(req) {
  const [submission] = await query(
    `SELECT hs.*, h.class_id, h.created_by, h.title AS homework_title
     FROM homework_submissions hs
     JOIN homework h ON h.id = hs.homework_id
     WHERE hs.id = ?`,
    [toId(req.params.submissionId)]
  );
  if (!submission) throw new HttpError(404, 'Submission not found.');
  return submission;
}

export default router;
