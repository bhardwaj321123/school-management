// Every school has its own MySQL database, so one school can never read another school's data.
// The part before the underscore comes from DB_NAME: school "school1" is in the database "school_school1".
import { AsyncLocalStorage } from 'node:async_hooks';
import mysql from 'mysql2/promise';

export const connectionOptions = {
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  // MySQL 8 needs this to log in without TLS. It is only safe on the same machine.
  allowPublicKeyRetrieval: ['localhost', '127.0.0.1'].includes(process.env.DB_HOST),
  // A database on another machine must use TLS, or the passwords could be read on the way.
  ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2' } : undefined,
};

const PREFIX = `${process.env.DB_NAME}_`;
export const databaseOf = (school) => PREFIX + school;

// The short name of a school, as it appears in the address: small letters and digits only.
// These words cannot be used, because the addresses of the server's own files are taken, and school_test is for the tests.
const RESERVED = ['api', 'assets', 'models', 'views', 'test', 'start', 'signup', 'schools'];
export const isSchoolCode = (code) => /^[a-z][a-z0-9]{1,30}$/.test(code) && !RESERVED.includes(code);

// Remembers which school the running request belongs to. Node keeps it through every await,
// so query() finds the right database without each route having to pass it along.
const school = new AsyncLocalStorage();
export const inSchool = (code, work) => school.run(code, work);

export function currentSchool() {
  const code = school.getStore();
  if (!code) throw new Error('No school is chosen here. Wrap the code in inSchool().');
  return code;
}

const pools = new Map(); // one set of connections per school, opened the first time it is needed
function pool() {
  const code = currentSchool();
  if (!pools.has(code)) {
    const newPool = mysql.createPool({
      ...connectionOptions,
      database: databaseOf(code),
      connectionLimit: Number(process.env.DB_CONNECTIONS) || 10, // small databases allow only a few
      timezone: 'Z', // read timestamps as UTC
      dateStrings: ['DATE'], // keep plain dates as 'YYYY-MM-DD' text
    });
    newPool.on('connection', (connection) => {
      connection.query("SET time_zone = '+00:00'"); // store timestamps as UTC too, whatever the MySQL server's own time zone is
      // Each step of a transaction sees what others have just saved. Without this, somebody who waited for a lock
      // on TiDB would still count the old rows, for example the payments of a fee.
      connection.query('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
    });
    pools.set(code, newPool);
  }
  return pools.get(code);
}

export async function closePool(code) {
  const old = pools.get(code);
  pools.delete(code);
  await old?.end();
}
export const closePools = () => Promise.all([...pools.keys()].map(closePool));

// Values always go in `params`, never inside the SQL text. That prevents SQL injection.
export async function query(sql, params = []) {
  const [rows] = await pool().execute(sql, params);
  return rows;
}

// Runs `work` in a transaction: either every query is saved or none is.
// When two transactions wait for each other, MySQL stops one of them. That one simply runs again.
export async function transaction(work, triesLeft = 2) {
  try {
    return await tryTransaction(work);
  } catch (error) {
    if (error.code !== 'ER_LOCK_DEADLOCK' || triesLeft === 0) throw error;
    return transaction(work, triesLeft - 1);
  }
}

async function tryTransaction(work) {
  const connection = await pool().getConnection();
  const run = async (sql, params = []) => (await connection.execute(sql, params))[0];
  try {
    await connection.beginTransaction();
    const result = await work(run);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
