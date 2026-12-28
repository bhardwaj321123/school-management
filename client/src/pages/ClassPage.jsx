import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import ImportPanel from '../components/ImportPanel.jsx';
import Status from '../components/Status.jsx';
import WeekTable from '../components/WeekTable.jsx';
import { plural } from '../format.js';
import { isStaff } from '../roles.js';
import { useFetch } from '../useFetch.js';
import EditDay from './EditDay.jsx';

const WORK = [['/attendance', 'Attendance'], ['/homework', 'Homework'], ['/quizzes', 'Quizzes'], ['/lessons', 'Lessons'], ['/marks', 'Marks'], ['/leaderboard', 'Quiz race']];

// One section: its work, teachers, timetable and students.
export default function ClassPage() {
  const { classId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: section, error, reload } = useFetch(`/classes/${classId}`);
  const timetable = useFetch(`/classes/${classId}/timetable`);
  if (!section || !timetable.data) return <Status error={error ?? timetable.error} data={null} />;

  function openWork(page) {
    sessionStorage.setItem('/classes', classId); // the class that ClassPicker will show
    navigate(page);
  }

  return (
    <>
      {user.role !== 'student' && <Link to="/classes">All classes</Link>}
      <header className="class-head">
        <h1>{section.name}</h1>
        <p>{section.stream && `${section.stream}, `}{plural(section.students.length, 'student')}, {plural(section.teachers.length, 'subject teacher')}</p>
      </header>
      {isStaff(user) && <div className="toolbar">{WORK.map(([page, label]) => <button key={page} className="btn btn-outline-dark" onClick={() => openWork(page)}>{label}</button>)}</div>}

      <h2>Subject teachers</h2>
      <Status data={section.teachers} empty="No teachers yet. An admin adds them in Accounts." />
      <ul className="people">
        {section.teachers.map((teacher) => (
          <li key={`${teacher.id} ${teacher.subject}`}>
            <Avatar id={teacher.id} name={teacher.name} size={56} />
            <div><strong>{teacher.subject}</strong>{teacher.name}{teacher.about && <small>{teacher.about}</small>}</div>
          </li>
        ))}
      </ul>

      <h2 className="space-above">Timetable</h2>
      <p>7 periods each day: 4 lectures, 2 practicals and 1 activity.</p>
      {user.role === 'admin' && <EditDay section={section} lessons={timetable.data} onSaved={timetable.reload} />}
      {timetable.data.length ? <WeekTable lessons={timetable.data} /> : <p className="text-secondary">There is no timetable yet.</p>}

      <h2 className="space-above">Students</h2>
      {user.role === 'admin' && <AddStudents section={section} onAdded={reload} />}
      <Status data={section.students} empty="No students yet." />
      <ul className="people">
        {section.students.map((student) => (
          <li key={student.id}>
            <Avatar id={student.id} size={56} name={student.name} />
            <div>
              <strong>{student.name}</strong>
              {student.about && <small>{student.about}</small>}
              {student.score && <small>{student.score.stars} of 5 stars from {student.score.count} parents</small>}
            </div>
            {isStaff(user) && <Link className="btn btn-sm btn-outline-dark" to={`/students/${student.id}`}>Report card</Link>}
          </li>
        ))}
      </ul>
    </>
  );
}

function AddStudents({ section, onAdded }) {
  const [isOpen, setIsOpen] = useState(false);
  const [logins, setLogins] = useState(null);
  const [error, setError] = useState(null);

  async function add(rows) {
    try {
      const students = rows.map((row) => ({ name: row.name, email: row.value }));
      setLogins(await api(`/classes/${section.id}/students`, { method: 'POST', body: { students } }));
      setIsOpen(false);
      setError(null);
      onAdded();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      {!isOpen && !logins && <p><button className="btn btn-primary" onClick={() => setIsOpen(true)}>Add students from a file</button></p>}
      {isOpen && (
        <>
          <p>The file needs a name and an email for each student.</p>
          <ImportPanel classId={section.id} kind="students" useLabel="Create accounts" onUse={add} onClose={() => setIsOpen(false)} />
        </>
      )}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {logins && <NewLogins logins={logins} onClose={() => setLogins(null)} />}
    </>
  );
}

function NewLogins({ logins, onClose }) {
  // Excel runs a cell that starts with = + - or @ as a formula. The ' in front makes it plain text.
  const quote = (text) => `"${text.replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`;
  const csv = ['Name,Email,Password', ...logins.map((row) => [row.name, row.email, row.password].map(quote).join(','))].join('\n');
  return (
    <section className="panel">
      <h2>{logins.length} accounts created</h2>
      <p>Save these passwords now. They cannot be shown again.</p>
      <table className="table">
        <thead><tr><th>Name</th><th>Email</th><th>Password</th></tr></thead>
        <tbody>
          {logins.map((row) => <tr key={row.email}><td>{row.name}</td><td>{row.email}</td><td><code>{row.password}</code></td></tr>)}
        </tbody>
      </table>
      <div className="toolbar">
        <a className="btn btn-primary" download="new-students.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}>Download as CSV</a>
        <button className="btn btn-outline-dark" onClick={onClose}>I have saved them</button>
      </div>
    </section>
  );
}
