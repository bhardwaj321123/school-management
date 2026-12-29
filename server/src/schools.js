// The schools that use this app. A school exists if its database has the table `school`,
// so there is no second list to keep in step.
import mysql from 'mysql2/promise';
import { connectionOptions, databaseOf, inSchool, isSchoolCode, query } from './db.js';
import { isDemoSchool } from './demoMode.js';
import { HttpError } from './errors.js';

// The list is kept for half a minute. Otherwise a stranger who asks for many schools
// that do not exist would open a new database connection each time.
const LIST_LASTS = 30_000;
let list = { codes: null, until: 0 };
export const forgetSchoolList = () => { list.until = 0; };

export function listSchools() {
  if (Date.now() > list.until) {
    const codes = findSchools();
    list = { codes, until: Date.now() + LIST_LASTS };
    codes.catch(forgetSchoolList); // ask again if MySQL could not be reached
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

// While the demo schools are made new, requests for them wait here.
let pause = Promise.resolve();
export async function pauseDemo(work) {
  const done = work();
  pause = done.catch(() => {});
  await done;
}

// When a visitor last changed something in a demo school. After a restart nobody knows, so it counts as changed.
export const recentChanges = { last: Date.now() };

// Middleware for /api/:school. Everything after it works with that school's own database.
export async function chooseSchool(req, res, next) {
  const code = req.params.school;
  if (isDemoSchool(code)) {
    await pause;
    if (req.method !== 'GET') recentChanges.last = Date.now();
  }
  if (!isSchoolCode(code) || !(await listSchools()).includes(code)) throw new HttpError(404, 'There is no school at this address.');
  req.school = code;
  inSchool(code, next);
}

// The start page lists the schools, so that people can pick their own.
export async function listedSchools() {
  await pause;
  const codes = await listSchools();
  const schools = await Promise.all(codes.map((code) => inSchool(code, async () => ({ code, ...(await readSchool()) }))));
  return schools.filter((school) => school.is_listed);
}

// What anyone may know about the school before logging in: its name, look and home page text.
export async function readSchool() {
  const [school] = await query('SELECT * FROM school');
  return { ...school, design: school.design && JSON.parse(school.design) };
}
