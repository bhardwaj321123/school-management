import { HttpError } from './errors.js';

// Each function returns a clean value, or throws a 400 error.

// Only a real number or text counts as a number. Without this check, Number([5]) is 5 and Number({}) can crash.
const isNumberOrText = (value) => ['number', 'string'].includes(typeof value);

export function toWhole(value, min, max, message) {
  const number = isNumberOrText(value) ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < min || number > max) throw new HttpError(400, message);
  return number;
}

const LARGEST_ID = 2 ** 31 - 1; // the largest number that fits an INT column
export const toId = (value) => toWhole(value, 1, LARGEST_ID, 'Invalid id.');

export function toIdList(value) {
  if (!Array.isArray(value) || value.length > 1000) throw new HttpError(400, 'Expected a list of ids.');
  return [...new Set(value.map(toId))];
}

export function toText(value, label, maxLength) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${label} is required.`);
  }
  if (value.trim().length > maxLength) {
    throw new HttpError(400, `${label} can have at most ${maxLength} characters.`);
  }
  return value.trim();
}

export function toEmail(value) {
  const text = toText(value, 'Email', 150).toLowerCase();
  return toPattern(text, /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/, 'This does not look like an email address.');
}

// For values with a fixed shape, such as a time or a colour.
export function toPattern(value, pattern, message) {
  if (typeof value !== 'string' || !pattern.test(value)) throw new HttpError(400, message);
  return value;
}

export function toChoice(value, choices, label) {
  if (!choices.includes(value)) {
    throw new HttpError(400, `${label} must be one of: ${choices.join(', ')}.`);
  }
  return value;
}

export function toDate(value) {
  const looksRight = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = looksRight ? new Date(value) : null;
  // The second check rejects dates such as 2026-02-31.
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, 'Date must be a real date in the form YYYY-MM-DD.');
  }
  return value;
}

export function toMonth(value) {
  return toPattern(value, /^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be in the form YYYY-MM.');
}

// Money stays text on its way to the DECIMAL column, because JavaScript numbers
// cannot hold every decimal exactly (0.1 + 0.2 is not 0.3).
export function toAmount(value) {
  const text = isNumberOrText(value) ? String(value).trim() : '';
  if (!/^-?\d{1,8}(\.\d{1,2})?$/.test(text) || Number(text) === 0) {
    throw new HttpError(400, 'Amount must be a number other than 0, with at most 2 decimals.');
  }
  return text;
}
