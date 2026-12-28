// The rules of the school day.
import { HttpError } from './errors.js';

export const PERIODS = [1, 2, 3, 4, 5, 6, 7];

// What every class has each day: 7 periods.
export const PERIODS_PER_DAY = { lecture: 4, practical: 2, activity: 1 };

// The most one teacher may take each day. Lectures and practicals both count as teaching.
export const MAX_TEACHING = 4;
export const MAX_ACTIVITIES = 1;

export const CINEMA_WEEKDAY = 6; // Saturday

// The full day. A part with a period number is filled from the timetable.
export const DAY_PLAN = [
  { start: '08:30', end: '08:45', title: 'Assembly and exercise' },
  { start: '08:45', end: '09:25', period: 1 },
  { start: '09:25', end: '10:05', period: 2 },
  { start: '10:05', end: '10:20', title: 'Snack break' },
  { start: '10:20', end: '11:00', period: 3 },
  { start: '11:00', end: '11:40', period: 4 },
  { start: '11:40', end: '12:20', period: 5 },
  { start: '12:20', end: '13:00', title: 'Lunch' },
  { start: '13:00', end: '13:30', title: 'Nap time' },
  { start: '13:30', end: '14:10', period: 6 },
  { start: '14:10', end: '14:50', period: 7 },
  { start: '14:50', end: '15:05', title: 'Snack break' },
  { start: '15:05', end: '16:00', title: 'Clubs', isClubs: true }, // cinema on Saturday
];

// Checks one day of one class: 7 periods with the right mix.
export function checkMix(periods) {
  for (const [kind, count] of Object.entries(PERIODS_PER_DAY)) {
    const found = periods.filter((period) => period.kind === kind).length;
    if (found !== count) throw new HttpError(400, `A day needs ${count} ${kind} period${count === 1 ? '' : 's'}. This one has ${found}.`);
  }
}

// Checks everything one teacher does on one weekday: [{ period, kind, class_name }, ...]
export function checkTeacherDay(name, lessons) {
  for (const period of PERIODS) {
    const together = lessons.filter((lesson) => lesson.period === period);
    if (together.length > 1) {
      throw new HttpError(409, `${name} would be in ${together.map((lesson) => lesson.class_name).join(' and ')} at the same time, in period ${period}.`);
    }
  }
  const activities = lessons.filter((lesson) => lesson.kind === 'activity').length;
  const teaching = lessons.length - activities;
  if (teaching > MAX_TEACHING) throw new HttpError(409, `${name} would teach ${teaching} periods that day. The most is ${MAX_TEACHING}.`);
  if (activities > MAX_ACTIVITIES) throw new HttpError(409, `${name} would take ${activities} activity periods that day. The most is ${MAX_ACTIVITIES}.`);
}
