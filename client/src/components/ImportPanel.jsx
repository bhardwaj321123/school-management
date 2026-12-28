import { useState } from 'react';
import { api } from '../api.js';
import { shrinkPhoto } from '../shrinkPhoto.js';
import FileDrop from './FileDrop.jsx';

const FILE_TYPES = '.csv,.xlsx,.pdf,.jpg,.jpeg,.png';
const VALUE_TITLES = { attendance: 'Status', marks: 'Marks', students: 'Email' };
const isEmpty = (value) => value === null || value === '';

// Reads a file on the server, then shows what was found so a person can correct it.
// Nothing is saved here: `onUse` receives the checked rows.
// `students` is the class list to match names with. Leave it out when importing new students.
export default function ImportPanel({ classId, kind, students, useLabel, onUse, onClose }) {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null); // { columns, column, rows }
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  async function read(newFile, column = '') {
    setIsBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('kind', kind);
      body.append('column', column);
      body.append('file', await shrinkPhoto(newFile, 2000));
      setResult(await api(`/classes/${classId}/import/read`, { method: 'POST', body }));
      setFile(newFile);
    } catch (err) {
      setError(err.message);
    }
    setIsBusy(false);
  }

  function changeRow(index, change) {
    setResult({ ...result, rows: result.rows.map((row, i) => (i === index ? { ...row, ...change } : row)) });
  }

  const isReady = (row) => !isEmpty(row.value) && (!students || row.student_id);
  const ready = result?.rows.filter(isReady) ?? [];
  const hasTwice = students && new Set(ready.map((row) => row.student_id)).size !== ready.length;

  return (
    <section className="panel import">
      <div className="panel-head">
        <h2>Fill in from a file</h2>
        <button className="btn btn-outline-dark btn-sm" onClick={onClose}>Close</button>
      </div>
      <FileDrop accept={FILE_TYPES} onFile={read} isBusy={isBusy} busyText="Reading the file. A photo can take a few seconds.">
        {file ? `${file.name}. Drop another file to replace it.` : 'Drop an Excel, CSV or PDF file here, or a clear photo of a printed list. Click to choose one.'}
      </FileDrop>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      {result && (
        <>
          {result.columns.length > 1 && (
            <div className="picker" role="group" aria-label="Column">
              {result.columns.map((column) => (
                <button key={column} aria-pressed={column === result.column} onClick={() => read(file, column)}>{column}</button>
              ))}
            </div>
          )}
          <p>Check each row before you use it. Rows with something missing are skipped.</p>
          <div className="table-responsive">
            <table className="table align-middle">
              <thead>
                <tr><th>In the file</th>{students && <th>Student</th>}<th>{VALUE_TITLES[kind]}</th><th>Check</th></tr>
              </thead>
              <tbody>
                {result.rows.map((row, index) => (
                  <tr key={index} className={isReady(row) ? '' : 'skipped'}>
                    <td>
                      {students ? row.name : <input className="form-control" aria-label="Name" value={row.name} onChange={(e) => changeRow(index, { name: e.target.value })} />}
                    </td>
                    {students && (
                      <td>
                        <select className="form-select" aria-label={`Student for ${row.name}`} value={row.student_id ?? ''} onChange={(e) => changeRow(index, { student_id: Number(e.target.value) || null, sure: true })}>
                          <option value="">Skip this row</option>
                          {students.map((student) => <option key={student.student_id} value={student.student_id}>{student.name}</option>)}
                        </select>
                      </td>
                    )}
                    <td><ValueInput kind={kind} value={row.value} label={`${VALUE_TITLES[kind]} for ${row.name}`} onChange={(value) => changeRow(index, { value })} /></td>
                    <td>{describeRow(row, students)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hasTwice && <div className="alert alert-warning">One student is chosen twice. Set one of the two rows to “Skip this row”.</div>}
          <button className="btn btn-primary" disabled={ready.length === 0 || hasTwice} onClick={() => onUse(ready)}>
            {useLabel} ({ready.length} of {result.rows.length} rows)
          </button>
        </>
      )}
    </section>
  );
}

function describeRow(row, students) {
  if (students && !row.student_id) return 'No matching student';
  if (isEmpty(row.value)) return 'Value missing';
  if (students && !row.sure) return 'Spelling differs, please check';
  return 'OK';
}

function ValueInput({ kind, value, label, onChange }) {
  if (kind === 'attendance') {
    return (
      <select className="form-select" aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Not read</option>
        <option>present</option><option>late</option><option>absent</option>
      </select>
    );
  }
  if (kind === 'marks') {
    return <input className="form-control" type="number" min="0" step="0.5" aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />;
  }
  return <input className="form-control" type="email" aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
}
