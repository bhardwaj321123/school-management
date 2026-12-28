import { ReceiptIndianRupee } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { formatDate, formatMoney, today } from '../format.js';
import { useFetch } from '../useFetch.js';
import ConfirmButton from './ConfirmButton.jsx';
import Status from './Status.jsx';

export const METHODS = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank transfer', cheque: 'Cheque' };

// All fees of one student. Families read it, and an admin also records payments here.
export default function FeeSheet({ student }) {
  const { user } = useAuth();
  const { data: dues, error, reload } = useFetch(`/students/${student.id}/fees`);
  if (!dues) return <Status error={error} data={null} />;

  const total = dues.reduce((sum, due) => sum + Number(due.owed), 0);
  return (
    <>
      <p className="big-line"><strong>{total > 0 ? formatMoney(total) : 'All paid'}</strong> {total > 0 && `to pay for ${student.name}`}</p>
      {user.role === 'parent' && total > 0 && <p>Pay at the school office. The payment and its receipt then appear here.</p>}
      {user.role === 'admin' && <OneFee student={student} onSaved={reload} />}
      <Status data={dues} empty="No fee has been asked for yet." />
      {dues.map((due) => <Due key={due.id} due={due} student={student} isAdmin={user.role === 'admin'} onChanged={reload} />)}
    </>
  );
}

function Due({ due, student, isAdmin, onChanged }) {
  const [open, setOpen] = useState(null); // 'pay' or 'discount'
  const [error, setError] = useState(null);
  const owed = Number(due.owed);
  const state = owed <= 0 ? 'done' : due.due_date < today() ? 'overdue' : '';

  async function send(method, path, body) {
    try {
      await api(`/fees/${due.id}${path}`, { method, body });
      setOpen(null);
      setError(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  }
  const submit = (method, path) => (event) => {
    event.preventDefault();
    return send(method, path, Object.fromEntries(new FormData(event.currentTarget)));
  };

  return (
    <article className={`homework fee ${state}`}>
      <div className="due">
        <strong>{Number(due.due_date.slice(8))}</strong>
        <small>{new Date(due.due_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })}</small>
      </div>
      <div>
        <h2>{due.title}</h2>
        <p>
          {formatMoney(due.amount)}{Number(due.discount) > 0 && `, minus ${formatMoney(due.discount)} (${due.discount_reason})`}.{' '}
          <strong>{state === 'done' ? 'Paid' : `${formatMoney(owed)} ${state === 'overdue' ? `overdue since ${formatDate(due.due_date)}` : `to pay until ${formatDate(due.due_date)}`}`}</strong>
        </p>
        {due.payments.length > 0 && (
          <ul className="fee-payments">
            {due.payments.map((payment) => (
              <li key={payment.id}>
                {formatMoney(payment.amount)} on {formatDate(payment.paid_on)}, {METHODS[payment.method]}{payment.note && `, ${payment.note}`}
                {Number(payment.amount) > 0 && <Link to={`/fees/${student.id}/receipts/${payment.id}`}><ReceiptIndianRupee size={16} aria-hidden /> Receipt</Link>}
              </li>
            ))}
          </ul>
        )}

        {isAdmin && open === null && (
          <div className="toolbar">
            {owed > 0 && <button className="btn btn-primary btn-sm" onClick={() => setOpen('pay')}>Record a payment</button>}
            {due.payments.length > 0 && <button className="btn btn-outline-dark btn-sm" onClick={() => setOpen('fix')}>Correct a mistake</button>}
            {(owed > 0 || Number(due.discount) > 0) && <button className="btn btn-outline-dark btn-sm" onClick={() => setOpen('discount')}>Discount</button>}
            {due.payments.length === 0 && <ConfirmButton onConfirm={() => send('DELETE', '')}>Remove this fee</ConfirmButton>}
          </div>
        )}
        {(open === 'pay' || open === 'fix') && (
          <PaymentForm key={open} isFix={open === 'fix'} owed={due.owed} onSubmit={submit('POST', '/payments')} onCancel={() => setOpen(null)} />
        )}
        {open === 'discount' && (
          <form className="inline-form" onSubmit={submit('PUT', '/discount')}>
            <label>Discount (₹), 0 for none<input className="form-control" name="discount" type="number" min="0" step="0.01" required defaultValue={Number(due.discount) || ''} /></label>
            <label className="wide">Reason, seen by the parents<input className="form-control" name="reason" maxLength={200} defaultValue={due.discount_reason ?? ''} /></label>
            <button className="btn btn-primary">Save</button>
            <button type="button" className="btn btn-outline-dark" onClick={() => setOpen(null)}>Cancel</button>
          </form>
        )}
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
      </div>
    </article>
  );
}

function PaymentForm({ isFix, owed, onSubmit, onCancel }) {
  const [isSaving, setIsSaving] = useState(false); // stops a double click from recording a payment twice

  async function handleSubmit(event) {
    setIsSaving(true);
    await onSubmit(event);
    setIsSaving(false);
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <label>Amount (₹)<input className="form-control" name="amount" type="number" step="0.01" required {...(isFix ? { max: '-0.01', placeholder: '-500' } : { min: '0.01', defaultValue: owed })} /></label>
      <label>Date<input className="form-control" name="paid_on" type="date" required max={today()} defaultValue={today()} /></label>
      <label>Paid by<select className="form-select" name="method">{Object.entries(METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="wide">{isFix ? 'What went wrong' : 'Note, such as the UPI number'}<input className="form-control" name="note" maxLength={200} required={isFix} /></label>
      <button className="btn btn-primary" disabled={isSaving}>{isFix ? 'Save correction' : 'Save payment'}</button>
      <button type="button" className="btn btn-outline-dark" onClick={onCancel}>Cancel</button>
      {isFix && <p>Saved payments stay in the books. Enter the difference with a minus, and the total is right again.</p>}
    </form>
  );
}

function OneFee({ student, onSaved }) {
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      await api('/fees', { method: 'POST', body: { ...Object.fromEntries(new FormData(event.currentTarget)), student_id: student.id } });
      setIsOpen(false);
      setError(null);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!isOpen) return <p><button className="btn btn-outline-dark" onClick={() => setIsOpen(true)}>Add a fee for this student</button></p>;
  return (
    <form className="inline-form panel" onSubmit={handleSubmit}>
      <label className="wide">What for<input className="form-control" name="title" required maxLength={100} /></label>
      <label>Amount (₹)<input className="form-control" name="amount" type="number" min="0.01" step="0.01" required /></label>
      <label>Pay until<input className="form-control" name="due_date" type="date" required /></label>
      <button className="btn btn-primary">Add fee</button>
      <button type="button" className="btn btn-outline-dark" onClick={() => setIsOpen(false)}>Cancel</button>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}
