// The weekly timetable: read by everyone in the class, changed by an admin.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { teachersOf } from '../access.js';
import { query, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { announce } from '../live.js';
import { requireClassAccess, requireRole } from '../middleware/auth.js';
import { checkMix, checkTeacherDay, DAY_PLAN, PERIODS } from '../timetable.js';
import { toChoice, toId, toText, toWhole } from '../validate.js';

const router = Router();

router.get('/day-plan', (req, res) => {
  res.json(DAY_PLAN);
});

router.get('/classes/:classId/timetable', requireClassAccess, async (req, res) => {
  const lessons = await query(
    `SELECT tt.weekday, tt.period, tt.kind, tt.subject, t.id AS teacher_id, t.name AS teacher_name
     FROM timetable tt
     LEFT JOIN users t ON t.id = tt.teacher_id AND t.is_active
     WHERE tt.class_id = ? ORDER BY tt.weekday, tt.period`,
    [req.classId]
  );
  res.json(lessons);
});

// The teacher's own week, across all classes.
router.get('/my-timetable', requireRole('teacher'), async (req, res) => {
  const lessons = await query(
    `SELECT tt.weekday, tt.period, tt.kind, tt.subject, tt.class_id, c.name AS class_name
     FROM timetable tt JOIN classes c ON c.id = tt.class_id
     WHERE tt.teacher_id = ? ORDER BY tt.weekday, tt.period`,
    [req.user.id]
  );
  res.json(lessons);
});

// An admin saves one whole day of one class, so the mix of lectures, practicals and activity is always right.
router.put('/classes/:classId/timetable/:weekday', requireRole('admin'), requireClassAccess, async (req, res) => {
  const weekday = toWhole(req.params.weekday, 1, 6, 'The day must be from 1 (Monday) to 6 (Saturday).');
  if (!Array.isArray(req.body?.periods) || req.body.periods.length !== PERIODS.length) throw new HttpError(400, `A day has ${PERIODS.length} periods.`);

  const classTeachers = await teachersOf(req.classId);
  const periods = req.body.periods.map((lesson, index) => readLesson(lesson, PERIODS[index], classTeachers));
  checkMix(periods);
  const [schoolClass] = await query('SELECT name FROM classes WHERE id = ?', [req.classId]);

  await transaction(async (run) => {
    await run('DELETE FROM timetable WHERE class_id = ? AND weekday = ?', [req.classId, weekday]);
    for (const teacherId of new Set(periods.map((lesson) => lesson.teacherId))) {
      const [teacher] = await run("SELECT name FROM users WHERE id = ? AND role = 'teacher' AND is_active", [teacherId]);
      if (!teacher) throw new HttpError(400, 'Choose a teacher for every period.');
      const elsewhere = await run(
        `SELECT tt.period, tt.kind, c.name AS class_name FROM timetable tt JOIN classes c ON c.id = tt.class_id
         WHERE tt.teacher_id = ? AND tt.weekday = ?`,
        [teacherId, weekday]
      );
      const here = periods.filter((lesson) => lesson.teacherId === teacherId).map((lesson) => ({ ...lesson, class_name: schoolClass.name }));
      checkTeacherDay(teacher.name, [...elsewhere, ...here]);
    }
    for (const { period, kind, subject, teacherId } of periods) {
      await run('INSERT INTO timetable (class_id, weekday, period, kind, subject, teacher_id) VALUES (?, ?, ?, ?, ?, ?)', [
        req.classId, weekday, period, kind, subject, teacherId,
      ]);
    }
  });
  await log(req.user, `Changed the timetable of ${schoolClass.name}, day ${weekday}`);
  announce(req.classId, `The timetable of ${schoolClass.name} was changed`);
  res.status(204).end();
});

// Any teacher may lead an activity. A lecture or practical needs one of the class's own teachers,
// and its subject is the one that teacher has in this class.
function readLesson(lesson, period, classTeachers) {
  const kind = toChoice(lesson?.kind, ['lecture', 'practical', 'activity'], 'Kind');
  const teacherId = toId(lesson.teacher_id);
  if (kind === 'activity') return { period, kind, teacherId, subject: toText(lesson.subject, 'Activity', 50) };
  const teacher = classTeachers.find((row) => row.id === teacherId);
  if (!teacher) throw new HttpError(400, `The teacher in period ${period} does not teach this class.`);
  return { period, kind, teacherId, subject: teacher.subject };
}

export default router;
