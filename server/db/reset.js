// Deletes the data and uploads of the two demo schools, and fills them again. Other schools are not touched.
import { DEMO_SCHOOLS } from './demoSchools.js';
import { createDatabase } from './recreate.js';
import { seed } from './seed.js';
import { closePools, inSchool } from '../src/db.js';
import { emptyUploadFolder } from '../src/uploads.js';

for (const [code, demo] of Object.entries(DEMO_SCHOOLS)) {
  await emptyUploadFolder(code);
  await createDatabase(code, { replace: true });
  await inSchool(code, () => seed(demo));
  console.log(`${demo.school.name} is ready at /${code}`);
}
await closePools();
console.log('Every demo account uses the password "password123".');
