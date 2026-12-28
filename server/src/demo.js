// The public demo (DEMO_MODE=true): anyone can log in as any role with one click.
// Strangers share the accounts, so the data is made new at every start and every few hours,
// nobody can lock the others out (notInDemo in middleware/auth.js), and no files are kept (uploads.js).
import { DEMO_SCHOOLS } from '../db/demoSchools.js';
import { createDatabase } from '../db/recreate.js';
import { seed } from '../db/seed.js';
import { closePool, inSchool } from './db.js';
import { pauseSchools } from './schools.js';
import { emptyUploadFolder } from './uploads.js';

const HOURS = Number(process.env.DEMO_RESET_HOURS) || 3;

export async function startDemo() {
  await resetDemo();
  setInterval(() => resetDemo().catch((error) => console.error('The demo could not be reset.', error)), HOURS * 3_600_000).unref();
}

// Requests that arrive during the reset wait until it is done, about two seconds.
export const resetDemo = () => pauseSchools(async () => {
  for (const [code, demo] of Object.entries(DEMO_SCHOOLS)) {
    await closePool(code);
    await emptyUploadFolder(code);
    await createDatabase(code, { replace: true });
    await inSchool(code, () => seed(demo));
  }
});
