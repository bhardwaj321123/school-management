// Quizzes with a time limit. Choice questions are scored here.
// Written questions are answered with a PDF or photos, which the teacher marks.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { canChange, canSeeStudent, visibleStudents, withCanEdit } from '../access.js';
import { query, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { announce } from '../live.js';
import { checkClassAccess, checkOwnWork, EDITORS, requireClassAccess, requireRole, requireStudentAccess, STAFF } from '../middleware/auth.js';
import { deleteFile, keepFileOnlyIfSaved, sendFile, uploadAnswer } from '../uploads.js';
import { toChoice, toId, toText, toWhole } from '../validate.js';

const OPTIONS = ['a', 'b', 'c', 'd'];
const GRACE = 'INTERVAL 20 SECOND'; // for a slow connection at the very end
const MAX_FILES = 10;

const router = Router();

// ---- Teachers create and manage quizzes ----
router.get('/classes/:classId/quizzes', requireRole(...STAFF), requireClassAccess, async (req, res) => {
  await closeExpiredAttempts();
  const quizzes = await query(
    `SELECT q.id, q.title, q.created_at, q.created_by, q.time_limit_minutes,
            (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) AS question_count,
            (SELECT COUNT(*) FROM quiz_attempts WHERE quiz_id = q.id AND submitted_at IS NOT NULL) AS attempt_count,
            (SELECT COUNT(*) FROM quiz_attempts WHERE quiz_id = q.id AND submitted_at IS NOT NULL
             AND written_score IS NULL
             AND EXISTS (SELECT 1 FROM questions WHERE quiz_id = q.id AND type = 'written')) AS to_mark
     FROM quizzes q
     WHERE q.class_id = ?
     ORDER BY q.id DESC`,
    [req.classId]
  );
  res.json(await withCanEdit(req.user, req.classId, quizzes));
});

router.post('/classes/:classId/quizzes', requireRole(...EDITORS), requireClassAccess, async (req, res) => {
  const title = toText(req.body?.title, 'Title', 150);
  const minutes = toMinutes(req.body.time_limit_minutes);
  const questions = readQuestions(req.body.questions);

  const id = await transaction(async (run) => {
    const quiz = await run('INSERT INTO quizzes (class_id, title, time_limit_minutes, created_by) VALUES (?, ?, ?, ?)', [
      req.classId, title, minutes, req.user.id,
    ]);
    for (const q of questions) {
      await run(
        `INSERT INTO questions (quiz_id, type, text, max_marks, option_a, option_b, option_c, option_d, correct_option)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [quiz.insertId, q.type, q.text, q.maxMarks, q.a, q.b, q.c, q.d, q.correct]
      );
    }
    return quiz.insertId;
  });
  await log(req.user, `Created the quiz “${title}”`);
  announce(req.classId, `New quiz: ${title}`);
  res.status(201).json({ id });
});

// The questions cannot be edited, because students may already have answered them.
router.put('/quizzes/:quizId', requireRole(...EDITORS), async (req, res) => {
  const quiz = await findQuiz(req);
  await checkOwnWork(req.user, quiz);
  const title = toText(req.body?.title, 'Title', 150);
  const minutes = toMinutes(req.body.time_limit_minutes);
  await query('UPDATE quizzes SET title = ?, time_limit_minutes = ? WHERE id = ?', [title, minutes, quiz.id]);
  await log(req.user, `Edited the quiz “${quiz.title}”: “${title}”, ${minutes} minutes`);
  announce(quiz.class_id, `Quiz edited: ${title}`);
  res.status(204).end();
});

router.delete('/quizzes/:quizId', requireRole(...EDITORS), async (req, res) => {
  const quiz = await findQuiz(req);
  await checkOwnWork(req.user, quiz);
  const attempts = await query('SELECT id FROM quiz_attempts WHERE quiz_id = ?', [quiz.id]);
  if (attempts.length > 0 && req.user.role !== 'admin') {
    throw new HttpError(403, 'Students have already taken this quiz, so only an admin can delete it.');
  }
  const files = await query(
    'SELECT stored_name FROM attempt_files WHERE attempt_id IN (SELECT id FROM quiz_attempts WHERE quiz_id = ?)',
    [quiz.id]
  );
  await query('DELETE FROM quizzes WHERE id = ?', [quiz.id]); // the attempts go with it (ON DELETE CASCADE)
  for (const file of files) await deleteFile(file.stored_name);
  await log(req.user, `Deleted the quiz “${quiz.title}” and ${attempts.length} attempts`);
  announce(quiz.class_id, `Quiz deleted: ${quiz.title}`);
  res.status(204).end();
});

// ---- Students take quizzes ----
// Every quiz for the student's class, with this student's result if there is one.
router.get('/students/:studentId/quizzes', requireStudentAccess, async (req, res) => {
  await closeExpiredAttempts();
  const quizzes = await query(
    `SELECT q.id, q.title, q.created_at, q.time_limit_minutes,
            qa.id AS attempt_id, qa.started_at, qa.submitted_at, qa.feedback,
            qa.choice_score + COALESCE(qa.written_score, 0) AS score,
            (SELECT CAST(SUM(max_marks) AS SIGNED) FROM questions WHERE quiz_id = q.id) AS max_score,
            (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) AS question_count,
            qa.submitted_at IS NOT NULL AND qa.written_score IS NULL
              AND EXISTS (SELECT 1 FROM questions WHERE quiz_id = q.id AND type = 'written') AS waiting_for_teacher
     FROM users s
     JOIN quizzes q ON q.class_id = s.class_id
     LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.id AND qa.student_id = s.id
     WHERE s.id = ?
     ORDER BY q.id DESC`,
    [req.studentId]
  );
  res.json(quizzes);
});

// Starts the clock, or continues if the page was reloaded. The end time is fixed by the
// server at the first start, so reloading never gives more time.
router.post('/quizzes/:quizId/start', requireRole('student'), async (req, res) => {
  const quiz = await findQuiz(req);
  await query(
    `INSERT IGNORE INTO quiz_attempts (quiz_id, student_id, started_at, ends_at)
     VALUES (?, ?, NOW(), NOW() + INTERVAL ? MINUTE)`,
    [quiz.id, req.user.id, quiz.time_limit_minutes]
  );
  await closeExpiredAttempts();
  const [attempt] = await query(
    `SELECT id, submitted_at, TIMESTAMPDIFF(SECOND, NOW(), ends_at) AS seconds_left
     FROM quiz_attempts WHERE quiz_id = ? AND student_id = ?`,
    [quiz.id, req.user.id]
  );
  if (attempt.submitted_at) throw new HttpError(409, 'You have already taken this quiz.');

  // The correct answers are not selected: a student could read them in the browser's dev tools.
  // RAND(attempt id) gives each student a different order that stays the same after a reload.
  const questions = await query(
    `SELECT id, type, text, max_marks, option_a, option_b, option_c, option_d
     FROM questions WHERE quiz_id = ? ORDER BY type, RAND(?)`,
    [quiz.id, attempt.id]
  );
  const answers = await query('SELECT question_id, choice FROM attempt_answers WHERE attempt_id = ?', [attempt.id]);
  res.json({
    attempt_id: attempt.id,
    title: quiz.title,
    seconds_left: Math.max(0, attempt.seconds_left),
    total_seconds: quiz.time_limit_minutes * 60,
    questions,
    answers: Object.fromEntries(answers.map((row) => [row.question_id, row.choice])),
    files: await filesOf(attempt.id),
  });
});

// Saves one answer. Called after every click.
router.put('/attempts/:attemptId/answers', requireRole('student'), requireOpenAttempt, async (req, res) => {
  const questionId = toId(req.body?.question_id);
  const choice = toChoice(req.body.choice, OPTIONS, 'Answer');
  const [question] = await query("SELECT id FROM questions WHERE id = ? AND quiz_id = ? AND type = 'choice'", [
    questionId, req.attempt.quiz_id,
  ]);
  if (!question) throw new HttpError(400, 'This question is not in the quiz.');
  await transaction(async (run) => {
    await lockOpenAttempt(run, req.attempt.id);
    await run(
      'INSERT INTO attempt_answers (attempt_id, question_id, choice) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE choice = ?',
      [req.attempt.id, questionId, choice, choice]
    );
  });
  res.status(204).end();
});

// A PDF or photo with the written answers.
router.post('/attempts/:attemptId/files', requireRole('student'), requireOpenAttempt, uploadAnswer, async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a PDF or photo.');
  await keepFileOnlyIfSaved(req.file, () => transaction(async (run) => {
    await lockOpenAttempt(run, req.attempt.id); // a slow upload can end after the time is up
    const [{ total }] = await run('SELECT COUNT(*) AS total FROM attempt_files WHERE attempt_id = ?', [req.attempt.id]);
    if (total >= MAX_FILES) throw new HttpError(400, `You can add at most ${MAX_FILES} files.`);
    await run('INSERT INTO attempt_files (attempt_id, file_name, stored_name) VALUES (?, ?, ?)', [
      req.attempt.id, req.file.originalname, req.file.filename,
    ]);
  }));
  res.status(201).json(await filesOf(req.attempt.id));
});

router.delete('/attempts/:attemptId/files/:fileId', requireRole('student'), requireOpenAttempt, async (req, res) => {
  const [file] = await query('SELECT id, stored_name FROM attempt_files WHERE id = ? AND attempt_id = ?', [
    toId(req.params.fileId), req.attempt.id,
  ]);
  if (!file) throw new HttpError(404, 'File not found.');
  await query('DELETE FROM attempt_files WHERE id = ?', [file.id]);
  await deleteFile(file.stored_name);
  res.json(await filesOf(req.attempt.id));
});

// The browser reports when the student switches to another tab. It proves nothing by itself,
// so the teacher only sees the number.
router.post('/attempts/:attemptId/left', requireRole('student'), requireOpenAttempt, async (req, res) => {
  await query('UPDATE quiz_attempts SET times_left = times_left + 1 WHERE id = ?', [req.attempt.id]);
  res.status(204).end();
});

router.post('/attempts/:attemptId/submit', requireRole('student'), requireOpenAttempt, async (req, res) => {
  await finishAttempt(req.attempt.id);
  const [quiz] = await query('SELECT title, class_id FROM quizzes WHERE id = ?', [req.attempt.quiz_id]);
  const [{ score }] = await query('SELECT choice_score AS score FROM quiz_attempts WHERE id = ?', [req.attempt.id]);
  const [{ total, written }] = await query(
    `SELECT CAST(COALESCE(SUM(IF(type = 'choice', max_marks, 0)), 0) AS SIGNED) AS total,
            CAST(SUM(type = 'written') AS SIGNED) AS written
     FROM questions WHERE quiz_id = ?`,
    [req.attempt.quiz_id]
  );
  announce(quiz.class_id, `${req.user.name} finished “${quiz.title}”`);
  res.json({ score, total, waits_for_teacher: written > 0 });
});

// ---- Teachers mark ----
router.get('/quizzes/:quizId/results', requireRole(...STAFF), async (req, res) => {
  const quiz = await findQuiz(req);
  await closeExpiredAttempts();
  const questions = await query('SELECT * FROM questions WHERE quiz_id = ? ORDER BY type, id', [quiz.id]);
  const attempts = await query(
    `SELECT qa.id, qa.student_id, s.name, qa.started_at, qa.submitted_at, qa.choice_score, qa.written_score,
            qa.feedback, qa.times_left
     FROM quiz_attempts qa JOIN users s ON s.id = qa.student_id
     WHERE qa.quiz_id = ?
     ORDER BY s.name`,
    [quiz.id]
  );
  const files = await query(
    `SELECT f.id, f.attempt_id, f.file_name FROM attempt_files f
     JOIN quiz_attempts qa ON qa.id = f.attempt_id WHERE qa.quiz_id = ? ORDER BY f.id`,
    [quiz.id]
  );
  const marksFor = (type) => questions.filter((q) => q.type === type).reduce((sum, q) => sum + q.max_marks, 0);
  res.json({
    title: quiz.title,
    can_edit: await canChange(req.user, quiz),
    time_limit_minutes: quiz.time_limit_minutes,
    choice_max: marksFor('choice'),
    written_max: marksFor('written'),
    questions,
    attempts: attempts.map((attempt) => ({ ...attempt, files: files.filter((file) => file.attempt_id === attempt.id) })),
  });
});

router.put('/attempts/:attemptId/marks', requireRole(...EDITORS), async (req, res) => {
  const attempt = await findAttempt(req);
  await checkClassAccess(req.user, attempt.class_id);
  await checkOwnWork(req.user, attempt);
  if (!attempt.submitted_at) throw new HttpError(409, 'The student is still working on this quiz.');

  const [{ max }] = await query(
    "SELECT CAST(COALESCE(SUM(max_marks), 0) AS SIGNED) AS max FROM questions WHERE quiz_id = ? AND type = 'written'",
    [attempt.quiz_id]
  );
  const score = req.body?.written_score;
  if (!Number.isInteger(score) || score < 0 || score > max) throw new HttpError(400, `Marks must be a whole number from 0 to ${max}.`);
  const feedback = req.body.feedback ? toText(req.body.feedback, 'Feedback', 500) : null;

  await query('UPDATE quiz_attempts SET written_score = ?, feedback = ? WHERE id = ?', [score, feedback, attempt.id]);
  if (attempt.written_score !== null && attempt.written_score !== score) {
    await log(req.user, `Changed quiz marks of ${attempt.student_name} in “${attempt.title}” from ${attempt.written_score} to ${score}`);
  }
  announce(attempt.class_id, `“${attempt.title}” marked for ${attempt.student_name}`);
  res.status(204).end();
});

router.get('/attempt-files/:fileId', async (req, res) => {
  const [file] = await query(
    `SELECT f.file_name, f.stored_name, qa.student_id, q.class_id
     FROM attempt_files f
     JOIN quiz_attempts qa ON qa.id = f.attempt_id
     JOIN quizzes q ON q.id = qa.quiz_id
     WHERE f.id = ?`,
    [toId(req.params.fileId)]
  );
  if (!file) throw new HttpError(404, 'File not found.');
  if (STAFF.includes(req.user.role)) await checkClassAccess(req.user, file.class_id);
  else if (!(await canSeeStudent(req.user, file.student_id))) throw new HttpError(403, 'You do not have access to this file.');
  await sendFile(res, file.stored_name, file.file_name);
});

// ---- Leaderboard ----
// Worked out from quiz_attempts on every request, so it is always up to date
// and there is no stored total that could go wrong.
// Ties: the student who reached the score first ranks higher.
router.get('/classes/:classId/leaderboard', requireClassAccess, async (req, res) => {
  await closeExpiredAttempts();
  const rows = await query(
    `SELECT RANK() OVER (ORDER BY SUM(qa.choice_score + COALESCE(qa.written_score, 0)) DESC, MAX(qa.submitted_at)) AS position,
            s.id AS student_id, s.name,
            CAST(SUM(qa.choice_score + COALESCE(qa.written_score, 0)) AS SIGNED) AS points,
            (SELECT CAST(SUM(qu.max_marks) AS SIGNED) FROM questions qu JOIN quizzes cq ON cq.id = qu.quiz_id
             WHERE cq.class_id = ?) AS points_possible
     FROM quiz_attempts qa
     JOIN quizzes q ON q.id = qa.quiz_id
     JOIN users s ON s.id = qa.student_id
     WHERE q.class_id = ? AND s.class_id = q.class_id AND s.is_active AND qa.submitted_at IS NOT NULL
     GROUP BY s.id, s.name
     ORDER BY position, s.name`,
    [req.classId, req.classId]
  );

  // Parents see where their own child stands, but not other people's children.
  if (req.user.role === 'parent') {
    const children = (await visibleStudents(req.user)).map((student) => student.id);
    return res.json(rows.filter((row) => children.includes(row.student_id)));
  }
  res.json(rows);
});

// ---- Helpers ----
async function findQuiz(req) {
  const [quiz] = await query('SELECT * FROM quizzes WHERE id = ?', [toId(req.params.quizId)]);
  if (!quiz) throw new HttpError(404, 'Quiz not found.');
  await checkClassAccess(req.user, quiz.class_id);
  return quiz;
}

async function findAttempt(req) {
  const [attempt] = await query(
    `SELECT qa.*, qa.ends_at + ${GRACE} > NOW() AS has_time, q.class_id, q.created_by, q.title, s.name AS student_name
     FROM quiz_attempts qa
     JOIN quizzes q ON q.id = qa.quiz_id
     JOIN users s ON s.id = qa.student_id
     WHERE qa.id = ?`,
    [toId(req.params.attemptId)]
  );
  if (!attempt) throw new HttpError(404, 'Attempt not found.');
  return attempt;
}

// Route middleware: the attempt must be the student's own, not handed in, and still in time.
async function requireOpenAttempt(req, res, next) {
  req.attempt = await findAttempt(req);
  if (req.attempt.student_id !== req.user.id) throw new HttpError(403, 'This is not your quiz.');
  checkIsOpen(req.attempt);
  next();
}

function checkIsOpen({ submitted_at: submittedAt, has_time: hasTime }) {
  if (submittedAt) throw new HttpError(409, 'This quiz is already handed in.');
  if (!hasTime) throw new HttpError(409, 'The time is up. Your saved answers were handed in.');
}

// Checks again at the moment of saving. FOR UPDATE makes "hand in" wait, so nothing can be added after it.
async function lockOpenAttempt(run, id) {
  const [attempt] = await run(`SELECT submitted_at, ends_at + ${GRACE} > NOW() AS has_time FROM quiz_attempts WHERE id = ? FOR UPDATE`, [id]);
  checkIsOpen(attempt);
}

// Hands in every quiz whose time ran out, with the answers saved so far.
// It runs whenever quiz data is read, so no background job is needed.
const closeExpiredAttempts = () => handIn(`qa.ends_at <= NOW() - ${GRACE}`);
const finishAttempt = (id) => handIn('qa.id = ?', [id]);

// The score is worked out here, never in the browser, so it cannot be faked.
async function handIn(condition, params = []) {
  await query(
    `UPDATE quiz_attempts qa
     SET qa.submitted_at = LEAST(NOW(), qa.ends_at),
         qa.choice_score = (SELECT COALESCE(SUM(q.max_marks), 0)
                            FROM attempt_answers a JOIN questions q ON q.id = a.question_id
                            WHERE a.attempt_id = qa.id AND a.choice = q.correct_option)
     WHERE qa.submitted_at IS NULL AND ${condition}`,
    params
  );
}

const filesOf = (attemptId) => query('SELECT id, file_name FROM attempt_files WHERE attempt_id = ? ORDER BY id', [attemptId]);

const toMinutes = (value) => toWhole(value, 1, 180, 'The time limit must be from 1 to 180 minutes.');

function readQuestions(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new HttpError(400, 'A quiz needs at least one question.');
  }
  return questions.map((question, index) => {
    const label = `Question ${index + 1}`;
    const type = toChoice(question?.type, ['choice', 'written'], `${label} type`);
    const text = toText(question.text, `${label} text`, 500);
    const maxMarks = toWhole(question.max_marks, 1, 100, `${label} needs marks from 1 to 100.`);
    if (type === 'written') return { type, text, maxMarks, a: null, b: null, c: null, d: null, correct: null };
    return {
      type,
      text,
      maxMarks,
      a: toText(question.option_a, `${label} option A`, 200),
      b: toText(question.option_b, `${label} option B`, 200),
      c: toText(question.option_c, `${label} option C`, 200),
      d: toText(question.option_d, `${label} option D`, 200),
      correct: toChoice(question.correct_option, OPTIONS, `${label} correct option`),
    };
  });
}

export default router;
