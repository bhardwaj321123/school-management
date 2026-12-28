import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { ClassPicker, StudentPicker } from '../components/Picker.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import FileDrop from '../components/FileDrop.jsx';
import Status from '../components/Status.jsx';
import { formatDate, plural, today } from '../format.js';
import { canEdit, isStaff } from '../roles.js';
import { useFetch } from '../useFetch.js';
import { serverUrl } from '../school.js';

const FILE_TYPES = '.pdf,.doc,.docx,.txt,.jpg,.jpeg,.png';

export default function Homework() {
  const { user } = useAuth();
  return (
    <>
      <h1>Homework</h1>
      {isStaff(user) ? (
        <ClassPicker>{(schoolClass) => <ClassHomework classId={schoolClass.id} canCreate={canEdit(user)} />}</ClassPicker>
      ) : (
        <StudentPicker>{(student) => <StudentHomework studentId={student.id} canHandIn={user.role === 'student'} />}</StudentPicker>
      )}
    </>
  );
}

function ClassHomework({ classId, canCreate }) {
  const { data, error, reload } = useFetch(`/classes/${classId}/homework`);
  return (
    <>
      {canCreate && <NewHomework classId={classId} onCreated={reload} />}
      <Status error={error} data={data} empty="This class has no homework yet." />
      {data?.map((homework) => (
        <HomeworkCard homework={homework} key={homework.id}>
          <div className="toolbar">
            <Link className="btn btn-dark btn-sm" to={`/homework/${homework.id}/submissions`}>{homework.submission_count} handed in</Link>
            {homework.can_edit && <EditHomework homework={homework} onChange={reload} />}
          </div>
        </HomeworkCard>
      ))}
    </>
  );
}

function StudentHomework({ studentId, canHandIn }) {
  const { data, error, reload } = useFetch(`/students/${studentId}/homework`);
  return (
    <>
      <Status error={error} data={data} empty="There is no homework yet." />
      {data?.map((homework) => (
        <HomeworkCard homework={homework} key={homework.id}>
          {homework.submission_id ? (
            <p className="mb-2">
              Handed in: <a href={serverUrl(`/submissions/${homework.submission_id}/file`)}>{homework.submission_file_name}</a>{' '}
              on {formatDate(homework.submitted_at)}{homework.is_late ? ' (late)' : ''}
            </p>
          ) : (
            <p className="mb-2">Not handed in yet.</p>
          )}
          {homework.grade && (
            <p className="mb-0"><strong>Grade: {homework.grade}</strong>{homework.feedback && `. ${homework.feedback}`}</p>
          )}
          {canHandIn && !homework.grade && (
            <HandIn homeworkId={homework.id} isReplacing={Boolean(homework.submission_id)} onDone={reload} />
          )}
        </HomeworkCard>
      ))}
    </>
  );
}

function HomeworkCard({ homework, children }) {
  const daysLeft = Math.round((new Date(homework.due_date) - new Date(today())) / 86_400_000);
  const isDone = Boolean(homework.submission_id);
  return (
    <section className={`homework ${isDone ? 'done' : daysLeft < 0 ? 'overdue' : ''}`}>
      <div className="due">
        <strong>{Number(homework.due_date.slice(8))}</strong>
        {new Date(homework.due_date).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}
        <small>{describeDaysLeft(daysLeft)}</small>
      </div>
      <div>
        <h2>{homework.title}</h2>
        <p>{homework.description}</p>
        {homework.file_name && <p>Worksheet: <a href={serverUrl(`/homework/${homework.id}/file`)}>{homework.file_name}</a></p>}
        {children}
      </div>
    </section>
  );
}

function describeDaysLeft(days) {
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  return days > 0 ? `${days} days left` : `${plural(-days, 'day')} ago`;
}

function HandIn({ homeworkId, isReplacing, onDone }) {
  const [error, setError] = useState(null);
  const [isBusy, setIsBusy] = useState(false);

  async function send(file) {
    const body = new FormData();
    body.append('file', file);
    setIsBusy(true);
    setError(null);
    try {
      await api(`/homework/${homeworkId}/submissions`, { method: 'POST', body });
      onDone();
    } catch (err) {
      setError(err.message);
    }
    setIsBusy(false);
  }

  return (
    <>
      <FileDrop accept={FILE_TYPES} onFile={send} isBusy={isBusy} busyText="Sending your file.">
        {isReplacing ? 'Drop a new file here to replace it' : 'Drop your work here to hand it in, or click to choose a file'}
      </FileDrop>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
    </>
  );
}

function EditHomework({ homework, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState(null);

  async function send(method, body) {
    try {
      await api(`/homework/${homework.id}`, { method, body });
      setIsOpen(false);
      setError(null);
      onChange();
    } catch (err) {
      setError(err.message);
    }
  }

  function save(event) {
    event.preventDefault();
    send('PUT', Object.fromEntries(new FormData(event.currentTarget)));
  }

  return (
    <>
      {!isOpen && <button className="btn btn-outline-dark btn-sm" onClick={() => setIsOpen(true)}>Edit</button>}
      {!isOpen && <ConfirmButton onConfirm={() => send('DELETE')}>Delete</ConfirmButton>}
      {isOpen && (
        <form className="panel form-stack w-100" onSubmit={save}>
          <label>Title<input className="form-control" name="title" required maxLength={150} defaultValue={homework.title} /></label>
          <label>Description<textarea className="form-control" name="description" required maxLength={5000} rows={3} defaultValue={homework.description} /></label>
          <label>Due date<input className="form-control w-auto" type="date" name="due_date" required defaultValue={homework.due_date} /></label>
          <div className="toolbar">
            <button className="btn btn-primary btn-sm">Save</button>
            <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => setIsOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {error && <span role="alert">{error}</span>}
    </>
  );
}

function NewHomework({ classId, onCreated }) {
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('file').size === 0) form.delete('file'); // the worksheet is optional
    try {
      await api(`/classes/${classId}/homework`, { method: 'POST', body: form });
      setIsOpen(false);
      setError(null);
      onCreated();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!isOpen) return <p><button className="btn btn-primary" onClick={() => setIsOpen(true)}>New homework</button></p>;

  return (
    <form className="panel form-stack" onSubmit={handleSubmit}>
      <h2>New homework</h2>
      <label>Title<input className="form-control" name="title" required maxLength={150} /></label>
      <label>Description<textarea className="form-control" name="description" required maxLength={5000} rows={3} /></label>
      <label>Due date<input className="form-control w-auto" type="date" name="due_date" required /></label>
      <label>Worksheet (optional, up to 10 MB)<input className="form-control" type="file" name="file" accept={FILE_TYPES} /></label>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="d-flex gap-2">
        <button className="btn btn-primary">Set homework</button>
        <button type="button" className="btn btn-outline-secondary" onClick={() => setIsOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
