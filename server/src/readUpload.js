// Reads an uploaded table in a separate thread, because a file from outside can be damaged or made to do harm.
// The thread is stopped if it takes too long or too much memory, and everyone else can keep using the app.
import { Worker } from 'node:worker_threads';
import { HttpError } from './errors.js';

const TIME_LIMIT = 60_000;
const MEMORY_LIMIT = 256; // megabytes
const MAX_WAITING = 5;

// One file at a time: reading a photo needs a lot of memory.
let last = Promise.resolve();
let waiting = 0;

export async function readUpload(file) {
  if (waiting >= MAX_WAITING) throw new HttpError(503, 'Many files are being read right now. Please try again in a minute.');
  waiting += 1;
  const result = last.then(() => readInThread(file));
  last = result.catch(() => {}).finally(() => { waiting -= 1; });
  return result;
}

function readInThread({ originalname, buffer }) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./readUploadThread.js', import.meta.url), {
      workerData: { originalname, buffer },
      resourceLimits: { maxOldGenerationSizeMb: MEMORY_LIMIT },
    });
    const fail = () => reject(new HttpError(400, 'This file could not be read. It may be damaged or too large.'));
    const timer = setTimeout(() => { fail(); worker.terminate(); }, TIME_LIMIT);

    worker.once('message', ({ rows, problem }) => {
      if (rows) resolve(rows);
      else reject(new HttpError(400, problem));
      worker.terminate();
    });
    worker.once('error', (error) => {
      console.error('Reading a file failed:', error.message);
      fail();
    });
    worker.once('exit', () => {
      clearTimeout(timer);
      fail(); // does nothing if there was an answer
    });
  });
}
