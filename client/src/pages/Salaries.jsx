import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Status from '../components/Status.jsx';
import { formatDate, formatMoney, today } from '../format.js';
import { useFetch } from '../useFetch.js';

export default function Salaries() {
  const { user } = useAuth();
  const { data, error, reload } = useFetch('/salaries');
  const isAdmin = user.role === 'admin';

  return (
    <>
      <h1>Salary log</h1>
      {isAdmin && <NewPayment onSaved={reload} />}
      <Status error={error} data={data} empty="No salary payments have been recorded yet." />
      {data?.length > 0 && (
        <div className="table-responsive">
          <table className="table">
            <thead>
              <tr>
                {isAdmin && <th>Teacher</th>}
                <th>Salary month</th><th className="text-end">Amount</th><th>Paid on</th><th>Note</th><th>Recorded by</th>
              </tr>
            </thead>
            <tbody>
              {data.map((payment) => (
                <tr key={payment.id}>
                  {isAdmin && <td>{payment.teacher_name}</td>}
                  <td>{payment.month}</td>
                  <td className="text-end">{formatMoney(payment.amount)}</td>
                  <td>{formatDate(payment.paid_on)}</td>
                  <td>{payment.note}</td>
                  <td>{payment.recorded_by_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function NewPayment({ onSaved }) {
  const { data: users } = useFetch('/users');
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false); // stops a double click from logging a payment twice
  const teachers = users?.filter((user) => user.role === 'teacher') ?? [];

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setIsSaving(true);
    try {
      await api('/salaries', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset();
      setError(null);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
    setIsSaving(false);
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      <h2>Record a payment</h2>
      <p className="text-secondary">Saved payments cannot be edited. To fix a mistake, record the difference. It can be negative.</p>
      <div className="row">
        <label className="col-md-4 mb-3">
          Teacher
          <select className="form-select" name="teacher_id" required>
            {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
          </select>
        </label>
        <label className="col-md-4 mb-3">Salary month<input className="form-control" type="month" name="month" required defaultValue={today().slice(0, 7)} /></label>
        <label className="col-md-4 mb-3">Amount (₹)<input className="form-control" type="number" step="0.01" name="amount" required /></label>
        <label className="col-md-4 mb-3">Paid on<input className="form-control" type="date" name="paid_on" required max={today()} defaultValue={today()} /></label>
        <label className="col-md-8 mb-3">Note (optional)<input className="form-control" name="note" maxLength={200} /></label>
      </div>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <button className="btn btn-primary align-self-start" disabled={isSaving}>Record payment</button>
    </form>
  );
}
