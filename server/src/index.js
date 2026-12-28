import { updateSchools } from '../db/recreate.js';
import { app } from './app.js';
import { whySecretIsUnsafe } from './config.js';
import { closePools } from './db.js';
import { hasDemo } from './demoMode.js';
import { closeLiveStreams } from './live.js';

const problem = whySecretIsUnsafe();
if (problem) {
  console.error(`${problem} Set it in server/.env to a long random text. The file .env.example shows how to make one.`);
  process.exit(1);
}

await updateSchools(); // tables that are new in this version

const port = process.env.PORT || 4000;
const server = app.listen(port, process.env.HOST, () => console.log(`API running at http://localhost:${port}`));

// The pages open at once. Requests for the demo schools wait until they are filled.
if (hasDemo) {
  const { startDemo } = await import('./demo.js');
  await startDemo();
}

// A host sends SIGTERM before it restarts the app. Requests that are already running can finish first.
process.on('SIGTERM', () => {
  closeLiveStreams();
  server.close(async () => {
    await closePools();
    process.exit(0);
  });
});
