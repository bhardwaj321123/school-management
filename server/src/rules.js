// The school rules that an admin can change, and the check for who may edit attendance.
import { addDays, timeNow, today } from './dates.js';
import { query } from './db.js';
import { HttpError } from './errors.js';
import { toPattern } from './validate.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// Every rule: its default, and what a valid value looks like.
const RULES = {
  attendance_opens: { default: '00:00', pattern: TIME }, // teachers can mark today's register from this time
  attendance_closes: { default: '23:59', pattern: TIME }, // ... until this time
  attendance_edit_days: { default: '1', pattern: /^([0-9]|[12]\d|30)$/ }, // how many days back a teacher may edit
  principal_edits_attendance: { default: 'no', pattern: /^(yes|no)$/ },
  school_starts: { default: '08:30', pattern: TIME }, // a teacher who checks in after this is late
};

export async function getRules() {
  const saved = Object.fromEntries((await query('SELECT name, value FROM settings')).map((row) => [row.name, row.value]));
  return Object.fromEntries(Object.entries(RULES).map(([name, rule]) => [name, saved[name] ?? rule.default]));
}

// Returns a list of the changes, such as "attendance_edit_days: 1 to 3".
export async function saveRules(newRules = {}) {
  const old = await getRules();
  const changes = Object.entries(newRules).filter(([name, value]) => old[name] !== value);
  for (const [name, value] of changes) {
    if (!Object.hasOwn(RULES, name)) throw new HttpError(400, `There is no rule ${name}.`);
    toPattern(value, RULES[name].pattern, `Invalid value for ${name}.`);
  }
  if ((newRules.attendance_opens ?? old.attendance_opens) >= (newRules.attendance_closes ?? old.attendance_closes)) {
    throw new HttpError(400, 'The closing time must be after the opening time.');
  }
  for (const [name, value] of changes) {
    await query('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = ?', [name, value, value]);
  }
  return changes.map(([name, value]) => `${name}: ${old[name]} to ${value}`);
}

// Returns null if the user may edit this register, or the reason why not.
export async function whyAttendanceIsLocked(user, classId, date) {
  if (date > today()) return 'Attendance cannot be marked for a future date.';
  if (user.role === 'admin') return null;

  const rules = await getRules();
  if (user.role === 'principal') {
    return rules.principal_edits_attendance === 'yes' ? null : 'The school rules let only teachers and admins edit attendance.';
  }
  if (await hasUnlock(user.id, classId, date)) return null;

  if (date === today()) {
    const isOpen = timeNow() >= rules.attendance_opens && timeNow() <= rules.attendance_closes;
    return isOpen ? null : `Attendance can be marked from ${rules.attendance_opens} to ${rules.attendance_closes}. Ask the admin to unlock it.`;
  }
  const oldestDate = addDays(today(), -Number(rules.attendance_edit_days));
  return date >= oldestDate ? null : 'This day is locked. Ask the admin to unlock it for you.';
}

async function hasUnlock(teacherId, classId, date) {
  const rows = await query(
    'SELECT id FROM attendance_unlocks WHERE teacher_id = ? AND class_id = ? AND date = ? AND expires_at > NOW()',
    [teacherId, classId, date]
  );
  return rows.length > 0;
}
