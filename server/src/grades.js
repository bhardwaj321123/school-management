// The usual Indian school years, youngest first. The position in this list is grade_order in the database.
import { HttpError } from './errors.js';

export const GRADES = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

// describeClass('9', 'A') -> { grade: '9', gradeOrder: 11, section: 'A', name: 'Class 9A' }
export function describeClass(grade, section) {
  const gradeOrder = GRADES.indexOf(grade);
  if (gradeOrder === -1) throw new HttpError(400, `Class must be one of: ${GRADES.join(', ')}.`);
  if (!/^[A-Z]$/.test(section)) throw new HttpError(400, 'Section must be one letter from A to Z.');
  const name = Number(grade) ? `Class ${grade}${section}` : `${grade} ${section}`;
  return { grade, gradeOrder, section, name };
}
