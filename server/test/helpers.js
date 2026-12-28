import request from 'supertest';
import { app } from '../src/app.js';
import { closePools, inSchool, query as queryInSchool } from '../src/db.js';
import { DEMO_SCHOOLS } from '../db/demoSchools.js';
import { createDatabase } from '../db/recreate.js';
import { seed } from '../db/seed.js';

// The tests use School 1, unless they say otherwise.
export const query = (...args) => inSchool('school1', () => queryInSchool(...args));

export async function setUp(...schools) {
  for (const code of ['school1', ...schools]) {
    await createDatabase(code, { replace: true });
    await inSchool(code, () => seed(DEMO_SCHOOLS[code]));
  }
}

export const tearDown = () => closePools();

// Logs in and returns a client that keeps the login cookie.
export async function loginAs(name, school = 'school1') {
  const client = request.agent(app);
  await client.post(`/api/${school}/auth/login`).send({ email: `${name}@school.test`, password: 'password123' }).expect(200);
  return client;
}

export const anonymous = () => request(app);

export async function idOf(table, column, value) {
  const [row] = await query(`SELECT id FROM ${table} WHERE ${column} = ?`, [value]);
  return row.id;
}
