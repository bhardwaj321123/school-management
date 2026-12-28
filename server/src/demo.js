// The two demo schools of a public server. Strangers share their accounts, so the data is made new again and again,
// nobody can lock the others out (notInDemo in middleware/auth.js), and no files are kept (uploads.js).
import { DEMO_SCHOOLS } from '../db/demoSchools.js';
import { createDatabase } from '../db/recreate.js';
import { seed } from '../db/seed.js';
import { closePool, inSchool } from './db.js';
import { forgetSchoolList, listSchools, pauseDemo, recentChanges } from './schools.js';
import { emptyUploadFolder } from './uploads.js';

const HOURS = Number(process.env.DEMO_RESET_HOURS) || 3;
const QUIET = 10 * 60_000; // free hosts put the server to sleep after 15 quiet minutes, so the reset comes before that
let lastReset = Date.now();

export async function startDemo() {
  const existing = await listSchools();
  if (!Object.keys(DEMO_SCHOOLS).every((code) => existing.includes(code))) await resetDemo();
  setInterval(() => resetIfNeeded().catch((error) => console.error('The demo could not be reset.', error)), 60_000).unref();
}

// Only after somebody has changed something, and best while nobody is looking.
export async function resetIfNeeded(now = Date.now()) {
  if (recentChanges.last === null) return;
  const isQuiet = now - recentChanges.last > QUIET;
  if (isQuiet || now - lastReset > HOURS * 3_600_000) await resetDemo();
}

// Visitors of the demo schools wait until it is done. The other schools notice nothing.
export const resetDemo = () => pauseDemo(async () => {
  for (const [code, demo] of Object.entries(DEMO_SCHOOLS)) {
    await closePool(code);
    await emptyUploadFolder(code);
    await createDatabase(code, { replace: true });
    await inSchool(code, () => seed(demo));
  }
  forgetSchoolList();
  recentChanges.last = null;
  lastReset = Date.now();
});
