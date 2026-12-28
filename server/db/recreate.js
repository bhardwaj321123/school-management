import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { connectionOptions, databaseOf } from '../src/db.js';

// Makes an empty database for one school. It stops with an error if the school already has one.
export async function createDatabase(school, { replace = false } = {}) {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');

  // A separate connection, because the app's own pool never allows
  // several statements in one query.
  const connection = await mysql.createConnection({
    ...connectionOptions,
    multipleStatements: true,
  });

  try {
    const name = connection.escapeId(databaseOf(school));
    if (replace) await connection.query(`DROP DATABASE IF EXISTS ${name}`);
    await connection.query(`CREATE DATABASE ${name} CHARACTER SET utf8mb4`);
    await connection.query(`USE ${name}`);
    await connection.query(schema);
  } finally {
    await connection.end();
  }
}
