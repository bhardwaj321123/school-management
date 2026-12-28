// School fees: the office asks for them and records what was paid. No money moves through this app.
// Admins change things, the principal reads, and families see their own. Teachers see nothing about fees.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { today } from '../dates.js';
import { query, transaction } from '../db.js';
import { HttpError } from '../errors.js';
import { announceTo } from '../live.js';
import { requireRole, requireStudentAccess } from '../middleware/auth.js';
import { toAmount, toChoice, toDate, toId, toIdList, toText } from '../validate.js';

const router = Router();
const LEADERS = ['admin', 'principal'];
const METHODS = ['cash', 'upi', 'card', 'bank', 'cheque'];

const MONEY = 'CAST(? AS DECIMAL(10, 2))'; // without this, MySQL would calculate with the text as an inexact number

// Every fee with what was paid. "owed" is what is left. MySQL does the sums, because DECIMAL is exact and JavaScript is not.
const DUES = `
  SELECT d.id, d.student_id, d.title, d.amount, d.discount, d.discount_reason, d.due_date,
         COALESCE(p.paid, 0) AS paid, d.amount - d.discount - COALESCE(p.paid, 0) AS owed
  FROM fee_dues d
  LEFT JOIN (SELECT due_id, SUM(amount) AS paid FROM fee_payments GROUP BY due_id) p ON p.due_id = d.id`;

// One row per student, for the overview. The page adds them up per class.
router.get('/fees', requireRole(...LEADERS), async (req, res) => {
  const students = await query(
    `SELECT s.id, s.name, s.class_id, c.name AS class_name,
            SUM(f.amount - f.discount) AS asked, SUM(f.paid) AS paid, SUM(f.owed) AS owed,
            SUM(IF(f.due_date < ?, f.owed, 0)) AS overdue
     FROM (${DUES}) f
     JOIN users s ON s.id = f.student_id
     JOIN classes c ON c.id = s.class_id
     GROUP BY s.id, s.name, s.class_id, c.name, c.grade_order, c.section
     ORDER BY c.grade_order, c.section, s.name`,
    [today()]
  );
  const [{ total }] = await query(
    'SELECT COALESCE(SUM(amount), 0) AS total FROM fee_payments WHERE paid_on >= ?', [`${today().slice(0, 7)}-01`]
  );
  res.json({ students, paid_this_month: total });
});

// One student's fees, each with its payments.
router.get('/students/:studentId/fees', requireRole(...LEADERS, 'parent', 'student'), requireStudentAccess, async (req, res) => {
  const dues = await query(`${DUES} WHERE d.student_id = ? ORDER BY d.due_date DESC, d.id DESC`, [req.studentId]);
  const payments = await query(
    `SELECT p.id, p.due_id, p.amount, p.paid_on, p.method, p.note
     FROM fee_payments p JOIN fee_dues d ON d.id = p.due_id
     WHERE d.student_id = ? ORDER BY p.id`,
    [req.studentId]
  );
  const paymentsOf = Map.groupBy(payments, (payment) => payment.due_id);
  res.json(dues.map((due) => ({ ...due, payments: paymentsOf.get(due.id) ?? [] })));
});

// Asks whole classes, or one student, for a fee. Students who already have a fee with this title are left out.
router.post('/fees', requireRole('admin'), async (req, res) => {
  const title = toText(req.body?.title, 'Title', 100);
  const amount = toPositive(req.body.amount);
  const dueDate = toDate(req.body.due_date);
  const isOneStudent = req.body.student_id !== undefined;
  const ids = isOneStudent ? [toId(req.body.student_id)] : toIdList(req.body.class_ids);
  if (ids.length === 0) throw new HttpError(400, 'Choose at least one class.');

  const { affectedRows: count } = await query(
    `INSERT IGNORE INTO fee_dues (student_id, title, amount, due_date, created_by)
     SELECT id, ?, ?, ?, ? FROM users
     WHERE role = 'student' AND is_active AND ${isOneStudent ? 'id' : 'class_id'} IN (${ids.map(() => '?').join(', ')})`,
    [title, amount, dueDate, req.user.id, ...ids]
  );
  if (count === 0) throw new HttpError(409, `Nobody was added. These students already have the fee “${title}”, or there are no students.`);
  await log(req.user, `Asked ${count} ${count === 1 ? 'student' : 'students'} for “${title}”, ${amount} each`);
  res.status(201).json({ count });
});

// There is no edit or delete route for payments on purpose. A mistake is fixed with a negative payment and a note.
router.post('/fees/:dueId/payments', requireRole('admin'), async (req, res) => {
  const amount = toAmount(req.body?.amount);
  const paidOn = toDate(req.body.paid_on);
  const method = toChoice(req.body.method, METHODS, 'Method');
  const note = req.body.note ? toText(req.body.note, 'Note', 200) : null;
  if (paidOn > today()) throw new HttpError(400, 'The payment date cannot be in the future.');
  if (Number(amount) < 0 && !note) throw new HttpError(400, 'Write a note that explains the correction.');

  const { id, due } = await transaction(async (run) => {
    const due = await lockDue(run, req.params.dueId);
    const [{ fits }] = await run(
      `SELECT ${MONEY} + COALESCE(SUM(amount), 0) BETWEEN 0 AND ${MONEY} - ${MONEY} AS fits FROM fee_payments WHERE due_id = ?`,
      [amount, due.amount, due.discount, due.id]
    );
    if (!fits) throw new HttpError(400, Number(amount) < 0 ? 'The correction is larger than what was paid.' : 'This is more than the student still owes.');
    const result = await run(
      'INSERT INTO fee_payments (due_id, amount, paid_on, method, note, recorded_by) VALUES (?, ?, ?, ?, ?, ?)',
      [due.id, amount, paidOn, method, note, req.user.id]
    );
    return { id: result.insertId, due };
  });
  await log(req.user, `Recorded a fee payment of ${amount} from ${due.student_name} for “${due.title}”, receipt ${id}`);
  await tellFamily(due.student_id, `The school recorded a payment for “${due.title}”`);
  res.status(201).json({ id });
});

router.put('/fees/:dueId/discount', requireRole('admin'), async (req, res) => {
  const discount = ['0', '0.00', 0].includes(req.body?.discount) ? '0' : toPositive(req.body?.discount);
  const reason = discount === '0' ? null : toText(req.body.reason, 'Reason', 200);
  const due = await transaction(async (run) => {
    const due = await lockDue(run, req.params.dueId);
    const [{ fits }] = await run(`SELECT ${MONEY} + COALESCE(SUM(amount), 0) <= ${MONEY} AS fits FROM fee_payments WHERE due_id = ?`, [discount, due.amount, due.id]);
    if (!fits) throw new HttpError(400, 'The discount is larger than what is still owed.');
    await run('UPDATE fee_dues SET discount = ?, discount_reason = ? WHERE id = ?', [discount, reason, due.id]);
    return due;
  });
  await log(req.user, `Set a discount of ${discount} for ${due.student_name} on “${due.title}”${reason ? `: ${reason}` : ''}`);
  await tellFamily(due.student_id, `The school changed the fee “${due.title}”`);
  res.status(204).end();
});

// Takes back a fee that was asked for by mistake.
router.delete('/fees/:dueId', requireRole('admin'), async (req, res) => {
  const due = await transaction(async (run) => {
    const due = await lockDue(run, req.params.dueId);
    const payments = await run('SELECT id FROM fee_payments WHERE due_id = ? LIMIT 1', [due.id]);
    if (payments.length > 0) throw new HttpError(409, 'This fee has payments, so it stays in the books. Give a discount instead.');
    await run('DELETE FROM fee_dues WHERE id = ?', [due.id]);
    return due;
  });
  await log(req.user, `Removed the fee “${due.title}” of ${due.student_name}`);
  await tellFamily(due.student_id, `The school removed the fee “${due.title}”`);
  res.status(204).end();
});

// Locks the fee, so two payments at the same moment cannot both be the last one.
async function lockDue(run, id) {
  const [due] = await run('SELECT * FROM fee_dues WHERE id = ? FOR UPDATE', [toId(id)]);
  if (!due) throw new HttpError(404, 'Fee not found.');
  const [student] = await run('SELECT name FROM users WHERE id = ?', [due.student_id]);
  return { ...due, student_name: student.name };
}

function toPositive(value) {
  const amount = toAmount(value);
  if (Number(amount) < 0) throw new HttpError(400, 'Amount must be more than 0.');
  return amount;
}

async function tellFamily(studentId, message) {
  const parents = await query('SELECT parent_id AS id FROM parent_students WHERE student_id = ?', [studentId]);
  for (const { id } of [{ id: studentId }, ...parents]) announceTo(id, message);
}

export default router;
