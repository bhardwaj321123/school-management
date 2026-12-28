import { AsyncResource } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { rm, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { isDemo, maxUploadMegabytes } from './config.js';
import { currentSchool } from './db.js';
import { HttpError } from './errors.js';

// Files are saved on the server's disk. The database only stores their names.
// Each school has its own folder.
const UPLOAD_DIR = process.env.UPLOAD_DIR || fileURLToPath(new URL('../uploads', import.meta.url));
export const uploadFolder = (school = currentSchool()) => path.join(UPLOAD_DIR, school);

const storage = multer.diskStorage({
  destination: (req, file, done) => {
    const folder = uploadFolder(req.school);
    mkdirSync(folder, { recursive: true });
    done(null, folder);
  },
  // A random name, so two "homework.pdf" files never overwrite each other
  // and a user cannot choose a path on the server.
  filename: (req, file, done) => done(null, randomUUID() + extension(file)),
});

function extension(file) {
  return path.extname(file.originalname).toLowerCase();
}

const NAME_LENGTH = 255; // the longest file name that fits the database

// Makes a route middleware that reads one file from the form field "file" into req.file.
function uploader(allowedTypes, maxMegabytes) {
  const readFile = multer({
    storage,
    limits: { fileSize: Math.min(maxMegabytes, maxUploadMegabytes) * 1024 * 1024, files: 1, fields: 20, fieldSize: 50 * 1024 },
    defParamCharset: 'utf8', // keeps names such as "गृहकार्य.pdf" readable
    fileFilter: (req, file, done) => {
      if (isDemo) return done(new HttpError(403, 'The public demo does not keep files, because strangers could share anything here.'));
      file.originalname = file.originalname.slice(-NAME_LENGTH); // keeps the end, where the file type is
      if (allowedTypes.includes(extension(file))) return done(null, true);
      done(new HttpError(400, `File type not allowed. Use one of: ${allowedTypes.join(', ')}.`));
    },
  }).single('file');
  // multer calls next() from the upload stream, where Node no longer knows which school this is. bind() keeps it.
  return (req, res, next) => readFile(req, res, AsyncResource.bind(next));
}

const DOCUMENTS = ['.pdf', '.doc', '.docx', '.txt', '.jpg', '.jpeg', '.png'];
export const uploadFile = uploader(DOCUMENTS, 10); // homework
export const uploadAnswer = uploader(['.pdf', '.jpg', '.jpeg', '.png'], 10); // written quiz answers
export const uploadPhoto = uploader(['.jpg', '.jpeg', '.png', '.webp'], 5); // profile and news photos
export const uploadMaterial = uploader([...DOCUMENTS, '.ppt', '.pptx', '.mp4', '.mp3'], 200); // lectures and notes

// These types are safe to open in the browser. Everything else is downloaded,
// because a page opened from our own address could act as the logged-in user.
const OPENS_IN_BROWSER = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.mp4', '.mp3'];

export function sendFile(res, storedName, fileName) {
  const options = { root: uploadFolder() };
  if (OPENS_IN_BROWSER.includes(path.extname(storedName))) {
    res.attachment(fileName); // sets the file name
    res.set('Content-Disposition', res.get('Content-Disposition').replace('attachment', 'inline'));
    res.sendFile(storedName, options);
  } else {
    res.download(storedName, fileName, options);
  }
}

export async function deleteFile(storedName) {
  await unlink(path.join(uploadFolder(), storedName)).catch((error) => {
    if (error.code !== 'ENOENT') console.error('Could not delete upload', storedName, error);
  });
}

export const emptyUploadFolder = (school) => rm(uploadFolder(school), { recursive: true, force: true });

// The upload is on disk before the database is updated.
// If the update fails, remove the file so it is not left behind.
export async function keepFileOnlyIfSaved(file, save) {
  try {
    return await save();
  } catch (error) {
    if (file) await deleteFile(file.filename);
    throw error;
  }
}
