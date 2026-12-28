// Turns an uploaded file into a plain table: a list of rows, each a list of texts.
// Supports CSV, Excel (.xlsx), PDF and photos or screenshots.
import path from 'node:path';
import { createRequire } from 'node:module';
import { parse } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';
import { maxPhotoMegapixels } from './config.js';
import { HttpError } from './errors.js';

const MAX_ROWS = 500;
const MAX_COLUMNS = 50;
const MAX_CELL = 200; // letters
const MAX_PAGES = 20;
const MAX_UNZIPPED = 50 * 1024 * 1024;
const ZIP_ENTRY = Buffer.from([0x50, 0x4b, 0x01, 0x02]);

const READERS = {
  '.csv': readCsv,
  '.xlsx': readXlsx,
  '.pdf': readPdf,
  '.jpg': readPhoto,
  '.jpeg': readPhoto,
  '.png': readPhoto,
};
export const READABLE_TYPES = Object.keys(READERS);

export async function readTable(file) {
  const reader = READERS[path.extname(file.originalname).toLowerCase()];
  if (!reader) throw new HttpError(400, `This file type cannot be read. Use one of: ${READABLE_TYPES.join(', ')}.`);

  refuseHugePicture(file.buffer);
  refuseHugeZip(file.buffer);

  let rows;
  try {
    rows = await reader(file.buffer);
  } catch (error) {
    console.error('Could not read', path.extname(file.originalname), 'file:', error.message);
    throw new HttpError(400, 'This file could not be read. It may be damaged or password-protected.');
  }
  rows = rows.map((row) => row.slice(0, MAX_COLUMNS).map((cell) => String(cell ?? '').trim().slice(0, MAX_CELL))).filter((row) => row.some(Boolean));
  if (rows.length > MAX_ROWS) throw new HttpError(400, `The file has more than ${MAX_ROWS} rows. Use one file for each class.`);
  if (rows.length === 0) {
    throw new HttpError(400, 'No text was found in this file. If it is a scanned PDF, upload a photo of the page instead.');
  }
  return rows;
}

// A small file can hold a picture or a sheet that is thousands of times larger, and fill the server's memory.
// Both kinds of file say in advance how large the content is.
function refuseHugePicture(buffer) {
  const isPng = buffer.readUInt32BE(0) === 0x89504e47;
  const isJpeg = buffer.readUInt16BE(0) === 0xffd8;
  let pixels = 0;
  if (isPng && buffer.length > 24) pixels = buffer.readUInt32BE(16) * buffer.readUInt32BE(20);
  if (isJpeg) {
    // A JPEG is a list of parts: FF, the kind of part, its length. Kinds C0 to CF hold the size, except C4, C8 and CC.
    for (let at = 2; at + 9 < buffer.length && buffer[at] === 0xff; at += 2 + buffer.readUInt16BE(at + 2)) {
      const kind = buffer[at + 1];
      if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) {
        pixels = buffer.readUInt16BE(at + 5) * buffer.readUInt16BE(at + 7);
        break;
      }
    }
  }
  if (pixels > maxPhotoMegapixels * 1_000_000) throw new HttpError(400, `The photo is too large. Use one with at most ${maxPhotoMegapixels} megapixels.`);
}

// An .xlsx file is a zip. Its list of contents holds the real size of each file inside it.
function refuseHugeZip(buffer) {
  let size = 0;
  for (let at = buffer.indexOf(ZIP_ENTRY); at !== -1 && at + 28 <= buffer.length; at = buffer.indexOf(ZIP_ENTRY, at + 4)) {
    size += buffer.readUInt32LE(at + 24);
  }
  if (size > MAX_UNZIPPED) throw new HttpError(400, 'The sheet is too large. Use one sheet for each class.');
}

function readCsv(buffer) {
  return parse(buffer, { bom: true, relax_column_count: true, skip_empty_lines: true });
}

// Only the first sheet is used.
function readXlsx(buffer) {
  return readSheet(buffer);
}

async function readPdf(buffer) {
  const loading = getDocument({ data: new Uint8Array(buffer), verbosity: 0 });
  const pdf = await loading.promise;
  const rows = [];
  for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number++) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    const words = items
      .filter((item) => item.str?.trim())
      .map((item) => ({
        text: item.str,
        left: item.transform[4],
        right: item.transform[4] + item.width,
        middle: -item.transform[5], // PDF counts upwards from the bottom of the page
        height: item.height || 10,
      }));
    rows.push(...groupIntoRows(words));
  }
  await loading.destroy();
  return rows;
}

// OCR (reading text from a picture) runs on this server, so photos never leave it.
const require = createRequire(import.meta.url);
const ocrLanguageFolder = path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');

async function readPhoto(buffer) {
  // A damaged picture must become an error here, not crash the server.
  let reportError;
  const failed = new Promise((resolve, reject) => (reportError = reject));
  failed.catch(() => {});
  const worker = await createWorker('eng', 1, {
    langPath: ocrLanguageFolder,
    cacheMethod: 'none',
    errorHandler: (error) => reportError(new Error(String(error))),
  });
  try {
    const { data } = await Promise.race([worker.recognize(buffer, { rotateAuto: true }, { blocks: true }), failed]);
    const words = (data.blocks ?? [])
      .flatMap((block) => block.paragraphs)
      .flatMap((paragraph) => paragraph.lines)
      .flatMap((line) => line.words)
      .map(({ text, bbox }) => ({
        text,
        left: bbox.x0,
        right: bbox.x1,
        middle: (bbox.y0 + bbox.y1) / 2,
        height: bbox.y1 - bbox.y0,
      }));
    return groupIntoRows(words);
  } finally {
    await worker.terminate();
  }
}

// PDFs and photos only give words with positions. Words at about the same height
// are one row, and a wide gap between two words starts a new cell.
export function groupIntoRows(words) {
  if (words.length === 0) return [];
  const heights = words.map((word) => word.height).sort((a, b) => a - b);
  const usualHeight = heights[Math.floor(heights.length / 2)];

  const rows = [];
  for (const word of [...words].sort((a, b) => a.middle - b.middle)) {
    const row = rows.at(-1);
    if (row && word.middle - row.at(-1).middle < usualHeight * 0.6) row.push(word);
    else rows.push([word]);
  }

  return rows.map((row) => {
    row.sort((a, b) => a.left - b.left);
    const cells = [];
    let previous = null;
    for (const word of row) {
      const startsCell = !previous || word.left - previous.right > Math.max(previous.height, word.height) * 0.9;
      if (startsCell) cells.push(word.text);
      else cells[cells.length - 1] += ` ${word.text}`;
      previous = word;
    }
    return cells;
  });
}
