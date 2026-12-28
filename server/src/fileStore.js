// Where uploaded files stay. Normally that is only the disk of the server.
// Free hosts start each time with an empty disk. There, STORE_FILES=database also keeps a copy in the school's database,
// and the disk is just a quick shelf in front of it.
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { maxSchoolMegabytes, storesFilesInDatabase } from './config.js';
import { currentSchool, query, transaction } from './db.js';
import { HttpError } from './errors.js';

const UPLOAD_DIR = process.env.UPLOAD_DIR || fileURLToPath(new URL('../uploads', import.meta.url));
export const uploadFolder = (school = currentSchool()) => path.join(UPLOAD_DIR, school);

const PART = 1024 * 1024; // bytes

// Called after a file has arrived on the disk.
export async function keepFile(name) {
  if (!storesFilesInDatabase) return;
  const content = await readFile(path.join(uploadFolder(), name));
  const [{ used }] = await query('SELECT COALESCE(SUM(size), 0) AS used FROM files');
  if (Number(used) + content.length > maxSchoolMegabytes * 1024 * 1024) {
    throw new HttpError(400, `The files of this school can take ${maxSchoolMegabytes} MB in total. Delete some old lessons first.`);
  }
  await transaction(async (run) => {
    await run('INSERT INTO files (name, size) VALUES (?, ?)', [name, content.length]);
    for (let part = 0; part * PART < content.length; part++) {
      await run('INSERT INTO file_parts (name, part, data) VALUES (?, ?, ?)', [name, part, content.subarray(part * PART, (part + 1) * PART)]);
    }
  });
}

// Called before a file is sent. Puts it back on the disk if a restart has removed it.
export async function fetchFile(name) {
  const file = path.join(uploadFolder(), name);
  if (!storesFilesInDatabase || existsSync(file)) return;
  const parts = await query('SELECT data FROM file_parts WHERE name = ? ORDER BY part', [name]);
  if (parts.length === 0) return; // sendFile then answers that the file is gone
  await mkdir(uploadFolder(), { recursive: true });
  await writeFile(file, Buffer.concat(parts.map((part) => part.data)));
}

export async function deleteFile(name) {
  await unlink(path.join(uploadFolder(), name)).catch((error) => {
    if (error.code !== 'ENOENT') console.error('Could not delete upload', name, error);
  });
  if (!storesFilesInDatabase) return;
  await query('DELETE FROM file_parts WHERE name = ?', [name]);
  await query('DELETE FROM files WHERE name = ?', [name]);
}

export const emptyUploadFolder = (school) => rm(uploadFolder(school), { recursive: true, force: true });
