// Finds the useful columns in an uploaded table and matches names to students.
// Nothing here saves anything: the result is a suggestion that a person checks first.
import { HttpError } from './errors.js';

const NAME_HEADER = /\b(name|student)\b/i;

// What each kind of import looks for: the column's title, and how to read one cell.
const KINDS = {
  attendance: { header: /status|attendance|present/i, label: 'status', read: readStatus },
  marks: { header: /mark|score|obtained|total/i, label: 'marks', read: readMarks },
  students: { header: /e-?mail/i, label: 'email', read: readEmail },
};
export const IMPORT_KINDS = Object.keys(KINDS);

// Returns { columns, column, rows: [{ name, value }] }.
// `wantedColumn` is a column title, for sheets with several subjects side by side.
export function understandTable(table, kindName, wantedColumn) {
  const kind = KINDS[kindName];
  const headerIndex = table.findIndex((row) => row.length > 1 && row.some((cell) => NAME_HEADER.test(cell)));
  const headers = headerIndex === -1 ? null : table[headerIndex];
  const body = table.slice(headerIndex + 1);

  const nameIndex = headers?.findIndex((cell) => NAME_HEADER.test(cell));
  // Offer only the columns that really hold this kind of value.
  const columns = (headers ?? []).filter(
    (title, index) =>
      title && index !== nameIndex && !/roll|s\.? ?no|^no\.?$|^#$|\bid\b/i.test(title) &&
      body.some((row) => row.length === headers.length && kind.read(row[index]) !== null)
  );
  const column = columns.find((title) => title === wantedColumn) ?? columns.find((title) => kind.header.test(title)) ?? columns[0] ?? null;
  const valueIndex = column === null ? -1 : headers.indexOf(column);

  const rows = [];
  for (const row of body) {
    // A row with missing cells cannot be read by column number, so fall back to guessing.
    const isFullRow = headers && valueIndex !== -1 && row.length === headers.length;
    const { name, value } = isFullRow
      ? { name: row[nameIndex], value: kind.read(row[valueIndex]) }
      : guessCells(row, kind, columns.length > 1);
    if (looksLikeName(name)) rows.push({ name, value });
  }
  if (rows.length === 0) {
    throw new HttpError(400, `No names were found. The file needs a "Name" column and a "${kind.label}" column.`);
  }
  return { columns, column, rows };
}

// The longest text is the name, and the last readable cell is the value.
// With several subjects we cannot know which one a lone number belongs to, so it stays empty.
function guessCells(row, kind, hasSeveralColumns) {
  const readable = row.filter((cell) => kind.read(cell) !== null);
  const name = row.filter((cell) => !readable.includes(cell)).sort((a, b) => b.length - a.length)[0];
  const value = hasSeveralColumns || readable.length === 0 ? null : kind.read(readable.at(-1));
  return { name, value };
}

const looksLikeName = (text) => /\p{L}{2,}/u.test(text ?? '');

function readStatus(cell) {
  const text = (cell ?? '').toLowerCase().replace(/[^a-z✓✔✗✘]/g, '');
  if (['p', 'present', 'yes', '✓', '✔'].includes(text)) return 'present';
  if (['a', 'ab', 'absent', 'no', '✗', '✘'].includes(text)) return 'absent';
  if (['l', 'late'].includes(text)) return 'late';
  return null;
}

function readMarks(cell) {
  const match = (cell ?? '').match(/^(\d{1,3}(?:\.\d{1,2})?)(?:\s*\/\s*\d+)?$/); // "42" or "42/50"
  return match ? Number(match[1]) : null;
}

function readEmail(cell) {
  const text = (cell ?? '').toLowerCase().replace(/\s/g, '');
  return /^[^@]+@[^@]+\.[a-z]{2,}$/.test(text) ? text : null;
}

// Adds student_id to each row. `sure` is false when the spelling was not exactly the same.
export function matchStudents(rows, students) {
  const taken = new Set();
  return rows.map((row) => {
    const wanted = simplify(row.name);
    const ranked = students
      .filter((student) => !taken.has(student.id))
      .map((student) => ({ id: student.id, mistakes: countMistakes(wanted, simplify(student.name)) }))
      .sort((a, b) => a.mistakes - b.mistakes);
    const [best, second] = ranked;

    // Allow two wrong letters, for example from a blurry photo, but only if one student is clearly closest.
    const isMatch = best && best.mistakes <= 2 && (!second || second.mistakes > best.mistakes);
    if (isMatch) taken.add(best.id);
    return { ...row, student_id: isMatch ? best.id : null, sure: Boolean(isMatch) && best.mistakes === 0 };
  });
}

const simplify = (name) => name.toLowerCase().replace(/[^\p{L}\p{M}]/gu, '');

// Levenshtein distance: how many letters must be added, removed or changed to turn a into b.
export function countMistakes(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      current[j] = Math.min(change, previous[j] + 1, current[j - 1] + 1);
    }
    previous = current;
  }
  return previous[b.length];
}
