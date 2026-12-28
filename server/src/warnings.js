// Simple rules that notice when something may be wrong.
// There is no AI here: every warning can be explained by the numbers in its text.
import { addDays, today } from './dates.js';
import { query } from './db.js';

const LOW_ATTENDANCE = 75; // percent, over the last 20 marked days
const MARKS_DROP = 15; // percentage points below the student's own earlier average

export async function studentWarnings(students) {
  if (students.length === 0) return [];
  const ids = students.map((student) => student.id);
  const marks = ids.map(() => '?').join(', '); // one question mark per student

  const attendance = await query(
    `SELECT student_id, status FROM attendance
     WHERE student_id IN (${marks}) AND date >= ? ORDER BY date DESC`,
    [...ids, addDays(today(), -60)]
  );
  const exams = await query(
    `SELECT em.student_id, e.subject, em.marks / e.max_marks * 100 AS percent
     FROM exam_marks em JOIN exams e ON e.id = em.exam_id
     WHERE em.student_id IN (${marks}) ORDER BY e.date, e.id`,
    ids
  );
  const overdue = await query(
    `SELECT s.id AS student_id, COUNT(*) AS total
     FROM users s
     JOIN homework h ON h.class_id = s.class_id
     LEFT JOIN homework_submissions hs ON hs.homework_id = h.id AND hs.student_id = s.id
     WHERE s.id IN (${marks}) AND hs.id IS NULL AND h.due_date BETWEEN ? AND ?
     GROUP BY s.id`,
    [...ids, addDays(today(), -30), addDays(today(), -1)]
  );

  // Sorted by student once, instead of searching the whole list again for each student.
  const [attendanceOf, examsOf, overdueOf] = [attendance, exams, overdue].map((rows) => Map.groupBy(rows, (row) => row.student_id));

  return students.flatMap(({ id, name, class_name: className }) => {
    const found = [
      ...attendanceWarnings((attendanceOf.get(id) ?? []).map((row) => row.status)),
      ...marksWarnings(examsOf.get(id) ?? []),
      ...homeworkWarnings(overdueOf.get(id)?.[0].total ?? 0),
    ];
    return found.map((warning) => ({
      student_id: id,
      name,
      class_name: className,
      ...warning,
    }));
  });
}

// statuses: newest first
export function attendanceWarnings(statuses) {
  const firstDayHere = statuses.findIndex((status) => status !== 'absent');
  const absentInARow = firstDayHere === -1 ? statuses.length : firstDayHere;
  if (absentInARow >= 3) {
    return [{ about: 'attendance', serious: true, text: `Absent for the last ${absentInARow} school days` }];
  }

  const recent = statuses.slice(0, 20);
  const percent = Math.round((recent.filter((status) => status !== 'absent').length / recent.length) * 100);
  if (recent.length >= 10 && percent < LOW_ATTENDANCE) {
    return [{ about: 'attendance', serious: false, text: `Came to ${percent}% of the last ${recent.length} school days` }];
  }
  return [];
}

// exams: oldest first. Compares the newest exam in each subject with the ones before it.
export function marksWarnings(exams) {
  const subjects = [...new Set(exams.map((exam) => exam.subject))];
  return subjects.flatMap((subject) => {
    const percents = exams.filter((exam) => exam.subject === subject).map((exam) => Number(exam.percent));
    if (percents.length < 3) return []; // too few exams to know what is normal
    const latest = percents.at(-1);
    const earlier = percents.slice(0, -1);
    const usual = earlier.reduce((sum, percent) => sum + percent, 0) / earlier.length;
    if (usual - latest < MARKS_DROP) return [];
    return [{
      about: 'marks',
      serious: usual - latest >= 2 * MARKS_DROP,
      text: `${subject} fell to ${Math.round(latest)}%, usually ${Math.round(usual)}%`,
    }];
  });
}

function homeworkWarnings(total) {
  return total < 2 ? [] : [{ about: 'homework', serious: false, text: `${total} pieces of homework are overdue` }];
}

// For parents only: the office has its own page for this.
export async function feeWarnings(students) {
  const overdue = await query(
    `SELECT d.student_id, d.title, d.due_date FROM fee_dues d
     LEFT JOIN fee_payments p ON p.due_id = d.id
     WHERE d.due_date < ? AND d.student_id IN (${students.map(() => '?').join(', ')})
     GROUP BY d.id, d.student_id, d.title, d.due_date, d.amount, d.discount
     HAVING COALESCE(SUM(p.amount), 0) < d.amount - d.discount
     ORDER BY d.due_date`,
    [today(), ...students.map((student) => student.id)]
  );
  return overdue.map(({ student_id: id, title }) => {
    const { name, class_name: className } = students.find((student) => student.id === id);
    return { about: 'fees', serious: false, student_id: id, name, class_name: className, text: `The fee “${title}” is overdue` };
  });
}

// Two full payments to one teacher for one month are probably a mistake.
// Corrections are left out, because they carry a note that explains them.
export async function salaryWarnings() {
  const doubles = await query(
    `SELECT t.name, sp.month, COUNT(*) AS payments
     FROM salary_payments sp JOIN users t ON t.id = sp.teacher_id
     WHERE sp.amount > 0 AND sp.note IS NULL
     GROUP BY sp.teacher_id, sp.month
     HAVING COUNT(*) > 1`
  );
  return doubles.map(({ name, month, payments }) => ({
    about: 'salary', serious: true, name, text: `Paid ${payments} times for ${month}`,
  }));
}

// Many changes to saved attendance by one person in a week are worth a look.
export async function editWarnings() {
  const editors = await query(
    `SELECT u.name, COUNT(*) AS changes
     FROM attendance_changes ac JOIN users u ON u.id = ac.changed_by
     WHERE ac.changed_at > NOW() - INTERVAL 7 DAY AND u.role <> 'admin'
     GROUP BY u.id
     HAVING COUNT(*) >= 10`
  );
  return editors.map(({ name, changes }) => ({
    about: 'attendance', serious: false, name, text: `Changed saved attendance ${changes} times this week`,
  }));
}
