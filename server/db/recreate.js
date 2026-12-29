// Makes and updates the databases of the schools.
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { connectionOptions, databaseOf } from '../src/db.js';
import { HttpError } from '../src/errors.js';
import { listSchools } from '../src/schools.js';

// Changes to the tables since the first version, oldest first. New ones go to the end, and old ones are never edited:
// each school remembers how many it has, and gets only those that are missing. So nobody's data is lost.
const UPDATES = ['001-fees.sql', '002-files.sql', '003-unlisted-schools.sql', '004-building-design.sql'];

const readSql = (name) => readFile(new URL(`./${name}`, import.meta.url), 'utf8');

// A separate connection, because the app's own pool never allows several statements in one query.
async function connected(work) {
  const connection = await mysql.createConnection({ ...connectionOptions, multipleStatements: true });
  try {
    return await work(connection);
  } finally {
    await connection.end();
  }
}

// Makes an empty database for one school. It stops with an error if the school already has one.
export const createDatabase = (school, { replace = false } = {}) => connected(async (connection) => {
  const name = connection.escapeId(databaseOf(school));
  if (replace) await connection.query(`DROP DATABASE IF EXISTS ${name}`);
  try {
    // The collation decides that A and a are the same, for example in an email.
    await connection.query(`CREATE DATABASE ${name} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  } catch (error) {
    throw error.code === 'ER_DB_CREATE_EXISTS' ? new HttpError(409, 'There is already a school with this address.') : error;
  }
  try {
    await connection.query(`USE ${name}`);
    await connection.query(await readSql('schema.sql'));
    await update(connection);
  } catch (error) {
    await connection.query(`DROP DATABASE ${name}`); // half a school would only cause errors later
    throw error;
  }
});

async function update(connection) {
  const [[saved]] = await connection.query("SELECT value FROM settings WHERE name = 'db_version'");
  for (let version = Number(saved?.value ?? 0); version < UPDATES.length; version++) {
    await connection.query(await readSql(`updates/${UPDATES[version]}`));
    await connection.query("REPLACE INTO settings (name, value) VALUES ('db_version', ?)", [String(version + 1)]);
  }
}

// Runs at every start of the server.
export async function updateSchools() {
  const schools = await listSchools();
  await connected(async (connection) => {
    for (const school of schools) {
      await connection.query(`USE ${connection.escapeId(databaseOf(school))}`);
      await update(connection);
    }
  });
}

export const removeDatabase = (school) => connected((connection) => connection.query(`DROP DATABASE ${connection.escapeId(databaseOf(school))}`));
