// Fills a new school from one Excel file: classes, students and their parents.
// Step 1 reads the file. Step 2 saves the rows after the admin has checked them, a few at a time.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { log } from '../activityLog.js';
import { query, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { makeLoginName } from '../loginNames.js';
import { requireRole } from '../middleware/auth.js';
import { readUpload } from '../readUpload.js';
import { classFromName, understandSchoolList } from '../understandSchoolList.js';
import { toEmail, toText } from '../validate.js';
import { uploadTable } from './imports.js';

const router = Router();
const MOST_ROWS = 20; // each row needs up to two slow password hashes, so the page sends the list in small parts

router.post('/school-list/read', requireRole('admin'), uploadTable, async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a file to read.');
  const { columns, rows } = understandSchoolList(await readUpload(req.file));
  res.json({ columns, rows: rows.map((row) => ({ ...row, problem: findProblem(row) })) });
});

function findProblem(row) {
  try {
    readRow(row);
    return null;
  } catch (error) {
    return error.message;
  }
}

function readRow(row) {
  const optional = (value, read) => (value ? read(value) : null);
  return {
    name: toText(row?.name, 'Name', 100),
    schoolClass: classFromName(row.class),
    email: optional(row.email, toEmail),
    parentName: optional(row.parent_name, (value) => toText(value, 'Parent’s name', 100)),
    parentEmail: optional(row.parent_email, toEmail),
    parentPhone: optional(row.parent_phone, (value) => toText(value, 'Phone', 20)),
  };
}

// Sending the same rows twice is safe: students who are already in their class are left out.
router.post('/school-list', requireRole('admin'), async (req, res) => {
  const list = req.body?.rows;
  if (!Array.isArray(list) || list.length === 0 || list.length > MOST_ROWS) throw new HttpError(400, `Send between 1 and ${MOST_ROWS} rows.`);

  // Hashing is slow on purpose, so it is done before the transaction starts to lock rows.
  const rows = [];
  for (const row of list.map(readRow)) rows.push({ ...row, student: await newPassword(), parent: await newPassword() });

  const result = await transaction(async (run) => {
    const logins = [];
    const skipped = [];
    for (const row of rows) {
      const problem = await addFamily(run, row, logins);
      if (problem) skipped.push({ name: row.name, class: row.schoolClass.name, problem });
    }
    return { logins, skipped };
  });
  if (result.logins.length > 0) await log(req.user, `Added ${result.logins.filter((login) => login.role === 'student').length} students and their parents from a file`);
  res.status(201).json(result);
});

async function newPassword() {
  const password = randomBytes(6).toString('base64url');
  return { password, hash: await bcrypt.hash(password, 10) };
}

// Returns the reason if the row cannot be added.
async function addFamily(run, row, logins) {
  const classId = await findOrAddClass(run, row.schoolClass);
  const [same] = await run("SELECT id FROM users WHERE role = 'student' AND class_id = ? AND name = ?", [classId, row.name]);
  if (same) return 'is already in this class';

  const findUser = async (email) => (await run('SELECT id, role FROM users WHERE email = ?', [email]))[0];
  if (row.email && (await findUser(row.email))) return `${row.email} already has an account`;

  // Brothers and sisters share a parent: the same email, or the same name and phone.
  let parent = row.parentEmail && (await findUser(row.parentEmail));
  if (parent && parent.role !== 'parent') return `${row.parentEmail} belongs to someone who is not a parent`;
  if (row.parentEmail && row.parentEmail === row.email) return 'student and parent have the same email';
  if (!parent && !row.parentEmail && row.parentName && row.parentPhone) {
    [parent] = await run("SELECT id FROM users WHERE role = 'parent' AND name = ? AND phone = ?", [row.parentName, row.parentPhone]);
  }

  const add = async (role, name, givenEmail, { password, hash }, inClass, phone) => {
    const email = givenEmail ?? (await makeLoginName(name, findUser));
    const { insertId } = await run('INSERT INTO users (name, email, password_hash, role, class_id, phone) VALUES (?, ?, ?, ?, ?, ?)', [name, email, hash, role, inClass, phone]);
    logins.push({ role, name, class: row.schoolClass.name, email, password });
    return insertId;
  };
  const studentId = await add('student', row.name, row.email, row.student, classId, null);
  if (!parent && (row.parentName || row.parentEmail)) {
    parent = { id: await add('parent', row.parentName ?? `Parent of ${row.name}`.slice(0, 100), row.parentEmail, row.parent, null, row.parentPhone) };
  }
  if (parent) await run('INSERT INTO parent_students (parent_id, student_id) VALUES (?, ?)', [parent.id, studentId]);
  return null;
}

async function findOrAddClass(run, { grade, gradeOrder, section, name }) {
  const [found] = await run('SELECT id FROM classes WHERE name = ?', [name]);
  if (found) return found.id;
  return (await run('INSERT INTO classes (grade, grade_order, section, name) VALUES (?, ?, ?, ?)', [grade, gradeOrder, section, name])).insertId;
}

export default router;
