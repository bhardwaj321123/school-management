// Deletes a school with everything in it: npm run school:remove -- greenfield greenfield
import { removeDatabase } from './recreate.js';
import { listSchools } from '../src/schools.js';
import { emptyUploadFolder } from '../src/uploads.js';

const [code, again] = process.argv.slice(2);
if (!code || code !== again || !(await listSchools()).includes(code)) {
  console.error(`Use: npm run school:remove -- <code> <code>\nThe code is written twice, because this cannot be undone. The schools here: ${(await listSchools()).join(', ')}`);
  process.exit(1);
}
await removeDatabase(code);
await emptyUploadFolder(code);
console.log(`The school ${code} is deleted.`);
