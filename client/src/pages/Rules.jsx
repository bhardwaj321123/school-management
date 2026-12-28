import { useState } from 'react';
import { api } from '../api.js';
import ConfirmButton from '../components/ConfirmButton.jsx';
import Status from '../components/Status.jsx';
import { formatDate, formatDateTime, today } from '../format.js';
import { useFetch } from '../useFetch.js';

export default function Rules() {
  const { data, error } = useFetch('/admin/rules');
  if (!data) return <Status error={error} data={data} />;
  return (
    <>
      <h1>School rules</h1>
      <RulesForm rules={data} />
      <Unlocks />
    </>
  );
}

function RulesForm({ rules }) {
  const [form, setForm] = useState(rules);
  const [message, setMessage] = useState(null);
  const change = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
    setMessage(null);
  };

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      await api('/admin/rules', { method: 'PUT', body: form });
      setMessage('Saved. The rules apply from now on.');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <form className="panel rules" onSubmit={handleSubmit}>
      <h2>Who can edit attendance, and when</h2>
      <p>
        Teachers can mark today’s attendance from <input className="form-control" type="time" name="attendance_opens" aria-label="From" required value={form.attendance_opens} onChange={change} /> to{' '}
        <input className="form-control" type="time" name="attendance_closes" aria-label="To" required value={form.attendance_closes} onChange={change} />
      </p>
      <p>
        They can correct the last <input className="form-control" type="number" name="attendance_edit_days" aria-label="Days" min="0" max="30" required value={form.attendance_edit_days} onChange={change} /> days. Older days are locked.
      </p>
      <p>
        The principal{' '}
        <select className="form-select" name="principal_edits_attendance" aria-label="Principal" value={form.principal_edits_attendance} onChange={change}>
          <option value="no">cannot</option>
          <option value="yes">can</option>
        </select>{' '}
        edit student attendance.
      </p>
      <p>Teachers who check in after <input className="form-control" type="time" name="school_starts" aria-label="School starts" required value={form.school_starts} onChange={change} /> are marked late.</p>
      <p>An admin can always edit. Every change of saved attendance needs a reason.</p>
      <button className="btn btn-primary">Save rules</button>
      {message && <span role="status"> {message}</span>}
    </form>
  );
}

// Lets one teacher edit one locked day for a few hours.
function Unlocks() {
  const { data: users } = useFetch('/users');
  const { data: classes } = useFetch('/classes');
  const unlocks = useFetch('/admin/unlocks');
  const [teacherId, setTeacherId] = useState(null);
  const [error, setError] = useState(null);
  if (!users || !classes || !unlocks.data) return <Status error={unlocks.error} data={null} />;

  const teachers = users.filter((user) => user.role === 'teacher' && user.is_active);
  const teacher = teachers.find((row) => row.id === teacherId) ?? teachers[0];

  async function send(path, options) {
    try {
      await api(path, options);
      setError(null);
      unlocks.reload();
    } catch (err) {
      setError(err.message);
    }
  }

  function unlock(event) {
    event.preventDefault();
    send('/admin/unlocks', { method: 'POST', body: Object.fromEntries(new FormData(event.currentTarget)) });
  }

  return (
    <section>
      <h2>Unlock one day for one teacher</h2>
      {teacher && (
        <form className="inline-form" onSubmit={unlock}>
          <label>Teacher<select className="form-select" name="teacher_id" value={teacher.id} onChange={(e) => setTeacherId(Number(e.target.value))}>{teachers.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
          <label>Class<select className="form-select" name="class_id">{classes.filter((c) => teacher.class_ids.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Day<input className="form-control" type="date" name="date" max={today()} required /></label>
          <label>For how long<select className="form-select" name="hours"><option value="1">1 hour</option><option value="4">4 hours</option><option value="24">1 day</option></select></label>
          <button className="btn btn-primary">Unlock</button>
        </form>
      )}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <Status data={unlocks.data} empty="No day is unlocked right now." />
      <ul className="log">
        {unlocks.data.map((row) => (
          <li key={row.id}>
            <strong>{row.teacher_name}</strong> can edit {row.class_name} for {formatDate(row.date)} until {formatDateTime(row.expires_at)}{' '}
            <ConfirmButton onConfirm={() => send(`/admin/unlocks/${row.id}`, { method: 'DELETE' })}>Lock again</ConfirmButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
