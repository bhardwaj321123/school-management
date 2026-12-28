import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import FileDrop from '../components/FileDrop.jsx';
import NewLogins from '../components/NewLogins.jsx';
import { csvLink } from '../csv.js';
import { plural } from '../format.js';

const TITLES = { name: 'Student', class: 'Class', email: 'Student email', parent_name: 'Parent', parent_email: 'Parent email', parent_phone: 'Phone' };
const SAMPLE = [
  ['Student name', 'Class', 'Student email', 'Parent name', 'Parent email', 'Parent phone'],
  ['Asha Rao', '9A', '', 'Ravi Rao', 'ravi@example.com', '98100 00001'],
  ['Nikhil Rao', 'Nursery A', '', 'Ravi Rao', 'ravi@example.com', '98100 00001'],
];
const AT_ONCE = 10;

// Fills the school from one Excel file: classes, students and parents.
export default function SchoolList() {
  const [rows, setRows] = useState(null);
  const [isReading, setIsReading] = useState(false);
  const [saved, setSaved] = useState(null); // { done, logins, skipped } once saving has started
  const [error, setError] = useState(null);
  const good = rows?.filter((row) => !row.problem) ?? [];
  const isSaving = saved !== null && saved.done < good.length && !error;

  async function read(file) {
    setIsReading(true);
    setError(null);
    setSaved(null);
    setRows(null);
    try {
      const body = new FormData();
      body.append('file', file);
      setRows((await api('/school-list/read', { method: 'POST', body })).rows);
    } catch (err) {
      setError(err.message);
    }
    setIsReading(false);
  }

  // A few rows at a time, so that the bar moves and no request takes too long.
  // If the connection breaks, pressing the button again is safe: students who are already there are left out.
  async function save() {
    setError(null);
    let progress = { done: 0, logins: saved?.logins ?? [], skipped: [] };
    setSaved(progress);
    try {
      while (progress.done < good.length) {
        const part = good.slice(progress.done, progress.done + AT_ONCE);
        const result = await api('/school-list', { method: 'POST', body: { rows: part } });
        progress = { done: progress.done + part.length, logins: [...progress.logins, ...result.logins], skipped: [...progress.skipped, ...result.skipped] };
        setSaved(progress);
      }
    } catch (err) {
      setError(`${err.message} Press the button again to go on.`);
    }
  }

  const close = () => { setRows(null); setSaved(null); };
  const isDone = saved !== null && !isSaving && !error;

  return (
    <>
      <Link to="/users">All accounts</Link>
      <h1>Add the school from a file</h1>
      <p>One row for each student, with name and class. Email and parent are optional. Missing classes are added by themselves, and brothers and sisters with the same parent share one parent account.</p>
      <p><a download="school-list.csv" href={csvLink(SAMPLE)}>Download an example file</a></p>

      {saved?.logins.length > 0 && !isSaving && <NewLogins logins={saved.logins} onClose={close} />}
      {saved?.skipped.length > 0 && (
        <div className="alert alert-warning">
          {plural(saved.skipped.length, 'row')} left out: {saved.skipped.slice(0, 10).map((row) => `${row.name} (${row.class}) ${row.problem}`).join('; ')}{saved.skipped.length > 10 && '; and more'}.
        </div>
      )}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {isSaving && (
        <div role="status">
          <p>{saved.done} of {good.length} students added. Please keep this page open.</p>
          <div className="bar"><i style={{ width: `${(saved.done / good.length) * 100}%` }} /></div>
        </div>
      )}
      {saved === null && (
        <FileDrop accept=".xlsx,.csv,.pdf" onFile={read} isBusy={isReading} busyText="Reading the file.">Drop your Excel, CSV or PDF file here, or click to choose one.</FileDrop>
      )}

      {rows && !isSaving && !isDone && (
        <>
          <p><strong>{plural(good.length, 'student')} can be added.</strong>{rows.length > good.length && ` ${plural(rows.length - good.length, 'row')} with a problem will be skipped. Correct the file and drop it again to include them.`}</p>
          <p><button className="btn btn-primary" disabled={good.length === 0} onClick={save}>Create accounts</button></p>
          <div className="table-responsive">
            <table className="table">
              <thead><tr>{Object.values(TITLES).map((title) => <th key={title}>{title}</th>)}<th>Check</th></tr></thead>
              <tbody>
                {[...rows].sort((a, b) => Boolean(b.problem) - Boolean(a.problem)).map((row, index) => (
                  <tr key={index} className={row.problem ? 'table-warning' : ''}>
                    {Object.keys(TITLES).map((field) => <td key={field}>{row[field]}</td>)}
                    <td>{row.problem ?? 'OK'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
