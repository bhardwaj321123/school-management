// Runs inside the thread that readUpload.js starts.
import { parentPort, workerData } from 'node:worker_threads';
import { HttpError } from './errors.js';
import { readTable } from './readTable.js';

const { originalname, buffer } = workerData;
try {
  parentPort.postMessage({ rows: await readTable({ originalname, buffer: Buffer.from(buffer) }) });
} catch (error) {
  if (!(error instanceof HttpError)) throw error;
  parentPort.postMessage({ problem: error.message });
}
