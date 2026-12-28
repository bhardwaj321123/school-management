// Imports from files. Step 1 (/import/read) reads the file and returns what it found.
// Step 2 is the normal save route, called after the user has checked the rows.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import multer from 'multer';
import { log } from '../activityLog.js';
import { query, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { announce } from '../live.js';
import { EDITORS, requireClassAccess, requireRole } from '../middleware/auth.js';
import { readUpload } from '../readUpload.js';
import { IMPORT_KINDS, matchStudents, understandTable } from '../understandTable.js';
import { toChoice, toText } from '../validate.js';

const router = Router();

// Kept in memory: once the file has been read it is not needed again.
export const uploadTable = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5, fieldSize: 1024 },
  defParamCharset: 'utf8',
}).single('file');

router.post(
  '/classes/:classId/import/read',
  requireRole(...EDITORS),
  requireClassAccess,
  uploadTable,
  async (req, res) => {
    const kind = toChoice(req.body?.kind, IMPORT_KINDS, 'Kind');
    if (!req.file) throw new HttpError(400, 'Choose a file to read.');

    const result = understandTable(await readUpload(req.file), kind, req.body.column);
    if (kind !== 'students') {
      const students = await query(
        "SELECT id, name FROM users WHERE class_id = ? AND role = 'student' AND is_active",
        [req.classId]
      );
      result.rows = matchStudents(result.rows, students);
    }
    res.json(result);
  }
);

// Creates many students at once. Each gets a random password, which is shown to the
// admin this one time. Only its hash is stored.
router.post('/classes/:classId/students', requireRole('admin'), requireClassAccess, async (req, res) => {
  const list = req.body?.students;
  if (!Array.isArray(list) || list.length === 0 || list.length > 100) {
    throw new HttpError(400, 'Send between 1 and 100 students.');
  }
  const students = list.map((student) => ({
    name: toText(student?.name, 'Name', 100),
    email: toText(student?.email, 'Email', 150).toLowerCase(),
    password: randomBytes(6).toString('base64url'),
  }));

  const emails = students.map((student) => student.email);
  const existing = await query(
    `SELECT email FROM users WHERE email IN (${emails.map(() => '?').join(', ')})`,
    emails
  );
  if (existing.length > 0) {
    throw new HttpError(409, `These emails already have an account: ${existing.map((row) => row.email).join(', ')}.`);
  }

  // Hashing is slow on purpose, so it is done before the transaction starts to lock rows.
  const hashes = [];
  for (const { password } of students) hashes.push(await bcrypt.hash(password, 10));
  await transaction(async (run) => {
    for (const [index, { name, email }] of students.entries()) {
      await run("INSERT INTO users (name, email, password_hash, role, class_id) VALUES (?, ?, ?, 'student', ?)", [
        name, email, hashes[index], req.classId,
      ]);
    }
  });
  await log(req.user, `Added ${students.length} students from a file`);
  announce(req.classId, `${students.length} students added`);
  res.status(201).json(students);
});

export default router;
