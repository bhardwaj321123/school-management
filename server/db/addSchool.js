// Adds a new, empty school: npm run school:add -- greenfield "Greenfield School" office@greenfield.example
import { randomBytes } from 'node:crypto';
import { createDatabase } from './recreate.js';
import { closePools, inSchool, isSchoolCode, query } from '../src/db.js';
import { hashPassword } from '../src/passwords.js';
import { toText } from '../src/validate.js';

const [code, name, email] = process.argv.slice(2);
if (!isSchoolCode(code ?? '') || !name || !email?.includes('@')) {
  console.error('Use: npm run school:add -- <code> "<Name>" <admin email>\nThe code is the address of the school: small letters and digits, such as greenfield.');
  process.exit(1);
}

const password = randomBytes(9).toString('base64url');
await createDatabase(code);
await inSchool(code, async () => {
  await query('INSERT INTO school (name) VALUES (?)', [toText(name, 'Name', 80)]);
  await query("INSERT INTO users (name, email, password_hash, role) VALUES ('School admin', ?, ?, 'admin')", [email, await hashPassword(password)]);
});
await closePools();
console.log(`${name} is ready at /${code}\nLog in as ${email} with the password ${password} and change it on the profile page.`);
