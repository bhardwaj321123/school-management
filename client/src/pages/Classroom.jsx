import { Check, Clock, FileUp, Lock, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { api } from '../api.js';
import Avatar from '../components/Avatar.jsx';
import ImportPanel from '../components/ImportPanel.jsx';
import Status from '../components/Status.jsx';
import { formatDate, formatDateTime, today } from '../format.js';
import { useFetch } from '../useFetch.js';

// Tapping a student moves to the next status.
const NEXT = { undefined: 'present', null: 'present', present: 'absent', absent: 'late', late: 'present' };
const ICONS = { present: Check, absent: X, late: Clock };

// The register: one tile per student, and a bar that fills up while you mark.
export default function Classroom({ schoolClass }) {
  const classId = schoolClass.id;
  const [date, setDate] = useState(today());
  const [marks, setMarks] = useState({}); // unsaved choices: { studentId: status }
  const [message, setMessage] = useState(null);
  const [reason, setReason] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const register = useFetch(date ? `/classes/${classId}/attendance?date=${date}` : null);
  const changes = useFetch(`/classes/${classId}/attendance/changes`);

  // An unsaved choice wins over the saved status.
  const statusOf = (student) => marks[student.student_id] ?? student.status;
  const students = register.data?.students ?? [];
  const locked = register.data?.locked;
  const count = (status) => students.filter((student) => statusOf(student) === status).length;
  const unmarked = students.filter((student) => !statusOf(student));
  const changesSaved = students.some((student) => student.status && marks[student.student_id] && marks[student.student_id] !== student.status);
  const hasUnsaved = students.some((student) => marks[student.student_id] && marks[student.student_id] !== student.status);

  function changeDate(event) {
    setDate(event.target.value);
    setMarks({});
    setMessage(null);
  }

  function tap(student) {
    setMessage(null);
    setMarks({ ...marks, [student.student_id]: NEXT[statusOf(student)] });
  }

  function markRestPresent() {
    setMarks({ ...marks, ...Object.fromEntries(unmarked.map((student) => [student.student_id, 'present'])) });
  }

  function applyImport(rows) {
    setMarks({ ...marks, ...Object.fromEntries(rows.map((row) => [row.student_id, row.value])) });
    setIsImporting(false);
    setMessage({ type: 'info', text: `${rows.length} students filled in from the file. Check them, then save.` });
  }

  async function save() {
    const entries = students.map((student) => ({ student_id: student.student_id, status: statusOf(student) }));
    try {
      await api(`/classes/${classId}/attendance`, { method: 'PUT', body: { date, reason, entries } });
      setReason('');
      setMessage({ type: 'success', text: `Saved attendance for ${formatDate(date)}.` });
      register.reload();
      changes.reload();
    } catch (error) {
      setMessage({ type: 'danger', text: error.message });
    }
  }

  return (
    <>
      <div className="toolbar">
        <label>Date <input className="form-control" type="date" max={today()} value={date} onChange={changeDate} /></label>
        <button className="btn btn-outline-dark" disabled={Boolean(locked)} onClick={() => setIsImporting(true)}><FileUp size={18} aria-hidden /> Fill in from a file</button>
      </div>
      {isImporting && <ImportPanel classId={classId} kind="attendance" students={students} useLabel="Use these" onUse={applyImport} onClose={() => setIsImporting(false)} />}

      <Status error={register.error} data={register.data?.students} empty="This class has no students yet." />
      {students.length > 0 && (
        <section className="register">
          <header>
            <h2>{schoolClass.name}</h2>
            <span>{count('present')} present, {count('late')} late, {count('absent')} absent{unmarked.length > 0 && `, ${unmarked.length} to mark`}</span>
            <div className="register-bar" aria-hidden>
              {['present', 'late', 'absent'].map((status) => <i key={status} className={status} style={{ width: `${(count(status) / students.length) * 100}%` }} />)}
            </div>
          </header>
          <div className="tiles">
            {students.map((student, index) => (
              <Tile key={student.student_id} student={student} status={statusOf(student)} order={index} isLocked={Boolean(locked)} onTap={() => tap(student)} />
            ))}
          </div>
          <div className="save-bar">
            {locked ? (
              <span><Lock size={18} aria-hidden /> {locked}</span>
            ) : (
              <>
                {message ? <span role="status" className={`message ${message.type}`}>{message.text}</span> : <span>Tap a student: present, absent, late.</span>}
                {unmarked.length > 0 && <button className="btn btn-light" onClick={markRestPresent}>{unmarked.length === students.length ? 'Everyone is here' : 'The rest are here'}</button>}
                {changesSaved && <input className="form-control" aria-label="Reason for the change" placeholder="Reason for the change" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />}
                <button className="btn btn-warning" onClick={save} disabled={unmarked.length > 0 || !hasUnsaved || (changesSaved && !reason.trim())}>Save attendance</button>
              </>
            )}
          </div>
        </section>
      )}

      <h2>Change log</h2>
      <Status {...changes} empty="No saved attendance has been changed." />
      <ul className="log">
        {changes.data?.map((change) => (
          <li key={change.id}>
            <strong>{change.student_name}</strong>, {formatDate(change.date)}: {change.old_status} to {change.new_status}
            <span>Reason: {change.reason}</span>
            <small>{change.changed_by_name}, {formatDateTime(change.changed_at)}</small>
          </li>
        ))}
      </ul>
    </>
  );
}

function Tile({ student, status, order, isLocked, onTap }) {
  const Icon = ICONS[status];
  return (
    <motion.button
      className={`tile ${status ?? 'unmarked'}`} onClick={onTap} disabled={isLocked}
      initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: order * 0.02 }} whileTap={{ scale: 0.96 }}
      aria-label={`${student.name}: ${status ?? 'not marked'}. Press to change.`}
    >
      <Avatar id={student.student_id} name={student.name} size={44} />
      <strong>{student.name}</strong>
      <motion.span key={status} initial={{ rotateX: 80 }} animate={{ rotateX: 0 }}>{Icon && <Icon size={17} strokeWidth={3} aria-hidden />}{status ?? 'not marked'}</motion.span>
    </motion.button>
  );
}
