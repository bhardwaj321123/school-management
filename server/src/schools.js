// The schools that use this app. A school exists if its database has the table `school`,
// so there is no second list to keep in step.
import mysql from 'mysql2/promise';
import { connectionOptions, databaseOf, inSchool, isSchoolCode, query } from './db.js';
import { HttpError } from './errors.js';

// The list is kept for half a minute. Otherwise a stranger who asks for many schools
// that do not exist would open a new database connection each time.
const LIST_LASTS = 30_000;
let list = { codes: null, until: 0 };

export function listSchools() {
  if (Date.now() > list.until) {
    const codes = findSchools();
    list = { codes, until: Date.now() + LIST_LASTS };
    codes.catch(() => { list.until = 0; }); // ask again if MySQL could not be reached
  }
  return list.codes;
}

async function findSchools() {
  const connection = await mysql.createConnection(connectionOptions);
  try {
    const [rows] = await connection.query("SELECT table_schema AS name FROM information_schema.tables WHERE table_name = 'school'");
    const start = databaseOf('');
    const codes = rows.filter(({ name }) => name.startsWith(start)).map(({ name }) => name.slice(start.length));
    return codes.filter(isSchoolCode).sort();
  } finally {
    await connection.end();
  }
}

// While the demo is made new, requests wait here.
let pause = Promise.resolve();
export async function pauseSchools(work) {
  const done = work();
  pause = done.catch(() => {});
  await done;
}
export async function waitForSchools(req, res, next) {
  await pause;
  next();
}

// Middleware for /api/:school. Everything after it works with that school's own database.
export async function chooseSchool(req, res, next) {
  const code = req.params.school;
  if (!isSchoolCode(code) || !(await listSchools()).includes(code)) throw new HttpError(404, 'There is no school at this address.');
  req.school = code;
  inSchool(code, next);
}

// What anyone may know about the school before logging in: its name, look and home page text.
export async function readSchool() {
  const [school] = await query('SELECT * FROM school');
  return school;
}
