// Finds the columns in a list of the whole school: one row per student, with class and parent.
// Nothing here saves anything: the result is a suggestion that a person checks first.
import { HttpError } from './errors.js';
import { describeClass, GRADES } from './grades.js';

const PARENT = /parent|father|mother|guardian/i;
const EMAIL = /e-?mail/i;
const PHONE = /phone|mobile|contact|whats/i;

// How to recognise each column by its title. The first column that fits is used.
const COLUMNS = {
  name: (title) => /name|student/i.test(title) && !PARENT.test(title) && !EMAIL.test(title) && !PHONE.test(title) && !/class|\bid\b|school/i.test(title),
  class: (title) => /class|grade|\bstd\b|standard/i.test(title) && !/teacher/i.test(title),
  section: (title) => /^sec/i.test(title),
  email: (title) => EMAIL.test(title) && !PARENT.test(title),
  parent_name: (title) => PARENT.test(title) && !EMAIL.test(title) && !PHONE.test(title),
  parent_email: (title) => EMAIL.test(title) && PARENT.test(title),
  parent_phone: (title) => PHONE.test(title),
};

export function understandSchoolList(table) {
  const headerIndex = table.findIndex((row) => row.some(COLUMNS.name) && row.some(COLUMNS.class));
  if (headerIndex === -1) throw new HttpError(400, 'The first row needs titles, with at least a “Name” and a “Class” column.');
  const titles = table[headerIndex];
  const place = Object.fromEntries(Object.entries(COLUMNS).map(([field, fits]) => [field, titles.findIndex((title) => fits(title))]));

  const rows = table.slice(headerIndex + 1).map((cells) => {
    const row = Object.fromEntries(Object.entries(place).map(([field, index]) => [field, cells[index] ?? '']));
    const { section, ...rest } = row;
    return { ...rest, class: readClass(row.class, section) ?? `${row.class} ${section}`.trim() };
  });
  return { columns: Object.keys(place).filter((field) => place[field] !== -1), rows };
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// "9A", "9-a", "Class 9 A", "IX A" and "9" with "A" in the column Section all become "Class 9A". Null if it is unclear.
export function readClass(text, section = '') {
  const words = `${text} ${section}`.toUpperCase()
    .replace(/CLASS|GRADE|STANDARD|STD|SECTION|SEC|[^A-Z0-9]+/g, ' ')
    .replace(/(\d)(ST|ND|RD|TH)\b/g, '$1 ').trim();
  const match = words.match(/^(NURSERY|LKG|UKG|\d{1,2}|[IVX]+)\s*([A-Z])?$/);
  if (!match) return null;
  const [, first, letter = 'A'] = match; // a school with one section often leaves the letter out
  const grade = ROMAN.includes(first) ? String(ROMAN.indexOf(first) + 1) : GRADES.find((name) => name.toUpperCase() === String(Number(first) || first));
  return grade ? describeClass(grade, letter).name : null;
}

// The other way round: "Class 9A" -> { grade: '9', section: 'A', ... }. Throws a 400 error if there is no such class.
export function classFromName(name) {
  const match = String(name).match(/^(?:Class )?(\w+?) ?([A-Z])$/);
  if (!match) throw new HttpError(400, `The class “${String(name).slice(0, 30)}” is not clear. Write it like 9A or Nursery A.`);
  return describeClass(match[1], match[2]);
}
