import { useState } from 'react';
import { api } from '../api.js';
import { useFetch } from '../useFetch.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EMPTY_DAY = ['lecture', 'lecture', 'practical', 'lecture', 'practical', 'lecture', 'activity'].map((kind) => ({ kind, subject: '', teacher_id: '' }));

// An admin changes one day of the timetable. The server checks clashes and the limits for teachers.
export default function EditDay({ section, lessons, onSaved }) {
  const [weekday, setWeekday] = useState(null);
  const [message, setMessage] = useState(null);

  if (!weekday) {
    return (
      <div className="toolbar">
        Change a day:
        {DAYS.map((day, index) => <button key={day} className="btn btn-sm btn-outline-dark" onClick={() => { setWeekday(index + 1); setMessage(null); }}>{day}</button>)}
        {message && <span role="status">{message}</span>}
      </div>
    );
  }
  return (
    <DayForm
      key={weekday}
      section={section}
      weekday={weekday}
      saved={lessons.filter((lesson) => lesson.weekday === weekday)}
      onSaved={() => { setMessage(`${DAYS[weekday - 1]} is saved.`); setWeekday(null); onSaved(); }}
      onCancel={() => setWeekday(null)}
    />
  );
}

function DayForm({ section, weekday, saved, onSaved, onCancel }) {
  const { data: allTeachers } = useFetch('/teachers');
  const [periods, setPeriods] = useState(() => (saved.length ? saved : EMPTY_DAY).map(({ kind, subject, teacher_id }) => ({ kind, subject, teacher_id: teacher_id ?? '' })));
  const [error, setError] = useState(null);

  const change = (index, fields) => setPeriods(periods.map((lesson, i) => (i === index ? { ...lesson, ...fields } : lesson)));

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      await api(`/classes/${section.id}/timetable/${weekday}`, { method: 'PUT', body: { periods } });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      <h2>{DAYS[weekday - 1]} in {section.name}</h2>
      {periods.map((lesson, index) => (
        <div key={index} className="period-form">
          <strong>Period {index + 1}</strong>
          <select className="form-select" aria-label={`Kind, period ${index + 1}`} value={lesson.kind} onChange={(e) => change(index, { kind: e.target.value, teacher_id: '', subject: '' })}>
            <option>lecture</option><option>practical</option><option>activity</option>
          </select>
          {lesson.kind === 'activity' && <input className="form-control" aria-label="Activity" placeholder="Drama, sports, gym" required maxLength={50} value={lesson.subject} onChange={(e) => change(index, { subject: e.target.value })} />}
          <select className="form-select" aria-label={`Teacher, period ${index + 1}`} required value={lesson.teacher_id} onChange={(e) => change(index, { teacher_id: Number(e.target.value) })}>
            <option value="" disabled>Choose a teacher</option>
            {lesson.kind === 'activity'
              ? allTeachers?.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)
              : section.teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.subject}: {teacher.name}</option>)}
          </select>
        </div>
      ))}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="toolbar">
        <button className="btn btn-primary">Save day</button>
        <button type="button" className="btn btn-outline-dark" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
