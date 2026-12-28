// The rules for WHICH classes and students each user may see.
// Role checks (what kind of user you are) live in middleware/auth.js.
import { query } from './db.js';

// Each rule is a WHERE condition plus the values for its question marks.
function classRule(user) {
  switch (user.role) {
    case 'admin':
    case 'principal':
      return ['TRUE', []];
    case 'teacher':
      return ['c.id IN (SELECT class_id FROM teacher_classes WHERE teacher_id = ?)', [user.id]];
    case 'student':
      return ['c.id = (SELECT class_id FROM users WHERE id = ?)', [user.id]];
    case 'parent':
      return [
        `c.id IN (SELECT s.class_id FROM parent_students ps
                  JOIN users s ON s.id = ps.student_id
                  WHERE ps.parent_id = ?)`,
        [user.id],
      ];
  }
}

function studentRule(user) {
  switch (user.role) {
    case 'admin':
    case 'principal':
      return ['TRUE', []];
    case 'teacher':
      return ['s.class_id IN (SELECT class_id FROM teacher_classes WHERE teacher_id = ?)', [user.id]];
    case 'student':
      return ['s.id = ?', [user.id]];
    case 'parent':
      return ['s.id IN (SELECT student_id FROM parent_students WHERE parent_id = ?)', [user.id]];
  }
}

export async function visibleClasses(user) {
  const [condition, params] = classRule(user);
  return query(`SELECT c.id, c.name, c.grade, c.section, c.stream FROM classes c WHERE ${condition} ORDER BY c.grade_order, c.section`, params);
}

export async function visibleStudents(user) {
  const [condition, params] = studentRule(user);
  return query(
    `SELECT s.id, s.name, s.class_id, c.name AS class_name
     FROM users s
     JOIN classes c ON c.id = s.class_id
     WHERE s.role = 'student' AND s.is_active AND ${condition}
     ORDER BY c.grade_order, c.section, s.name`,
    params
  );
}

// The teachers of one class, with the subject each of them teaches there.
export async function teachersOf(classId) {
  return query(
    `SELECT t.id, t.name, t.about, tc.subject FROM teacher_classes tc
     JOIN users t ON t.id = tc.teacher_id
     WHERE tc.class_id = ? AND t.is_active
     ORDER BY tc.subject, t.name`,
    [classId]
  );
}

export async function canSeeClass(user, classId) {
  const [condition, params] = classRule(user);
  const rows = await query(`SELECT c.id FROM classes c WHERE c.id = ? AND ${condition}`, [classId, ...params]);
  return rows.length > 0;
}

export async function canSeeStudent(user, studentId) {
  const [condition, params] = studentRule(user);
  const rows = await query(
    `SELECT s.id FROM users s WHERE s.id = ? AND s.role = 'student' AND ${condition}`,
    [studentId, ...params]
  );
  return rows.length > 0;
}

// Marks which homework, quizzes, lessons or exams of a class the user may change. Every row needs created_by.
// A teacher changes their own. If its teacher has left the class, any teacher of the class can take over.
export async function withCanEdit(user, classId, rows) {
  const teachers = new Set((await query('SELECT teacher_id FROM teacher_classes WHERE class_id = ?', [classId])).map((row) => row.teacher_id));
  const mayEdit = (row) =>
    user.role === 'admin' || (user.role === 'teacher' && (row.created_by === user.id || !teachers.has(row.created_by)));
  return rows.map((row) => ({ ...row, can_edit: mayEdit(row) }));
}

export async function canChange(user, work) {
  const [{ can_edit: canEdit }] = await withCanEdit(user, work.class_id, [work]);
  return canEdit;
}

// Whose photo a user may see: their own, the people in their classes, and the school's leaders.
export async function visiblePhotos(user) {
  if (['admin', 'principal'].includes(user.role)) return query('SELECT id, photo FROM users WHERE photo IS NOT NULL');
  const [condition, params] = classRule(user);
  const classes = `(SELECT c.id FROM classes c WHERE ${condition})`;
  return query(
    `SELECT id, photo FROM users u
     WHERE photo IS NOT NULL AND (
       u.id = ? OR u.role IN ('admin', 'principal') OR u.class_id IN ${classes}
       OR u.id IN (SELECT teacher_id FROM teacher_classes WHERE class_id IN ${classes})
       OR (? = 'teacher' AND u.id IN (SELECT ps.parent_id FROM parent_students ps
                                      JOIN users s ON s.id = ps.student_id WHERE s.class_id IN ${classes})))`,
    [user.id, ...params, ...params, user.role, ...params]
  );
}
