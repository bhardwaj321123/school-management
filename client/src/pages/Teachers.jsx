import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import Avatar from '../components/Avatar.jsx';
import Stars from '../components/Stars.jsx';
import Status from '../components/Status.jsx';
import { formatTime, today } from '../format.js';
import { useFetch } from '../useFetch.js';

export default function Teachers() {
  const { data, error, reload } = useFetch('/teachers');
  const [search, setSearch] = useState('');
  const [saveError, setSaveError] = useState(null);
  const here = data?.filter((teacher) => ['present', 'late'].includes(teacher.today)).length;

  const shown = data?.filter((teacher) => `${teacher.name} ${teacher.subjects} ${teacher.classes}`.toLowerCase().includes(search.toLowerCase()));

  async function setStatus(teacher, status) {
    try {
      await api(`/teachers/${teacher.id}/attendance`, { method: 'PUT', body: { date: today(), status } });
      setSaveError(null);
      reload();
    } catch (err) {
      setSaveError(err.message);
    }
  }

  return (
    <>
      <h1>Teachers</h1>
      {data && <p>{here} of {data.length} teachers are here today. Teachers check in themselves, and you can correct it.</p>}
      {saveError && <div className="alert alert-danger" role="alert">{saveError}</div>}
      <div className="toolbar"><input className="form-control" type="search" aria-label="Search teachers" placeholder="Name, subject or class" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <Status error={error} data={shown} empty="No teachers found." />
      <div className="teacher-cards">
        {shown?.map((teacher) => (
          <article key={teacher.id} className="panel">
            <Avatar id={teacher.id} size={56} name={teacher.name} />
            <h2>{teacher.name}</h2>
            <p><strong>{teacher.subjects}</strong></p>
            <p>{teacher.classes ?? 'No classes yet'}</p>
            {teacher.stars ? <p><Stars value={teacher.stars} /> {teacher.stars} from {teacher.review_count} ratings</p> : <p>No ratings yet</p>}
            <p>{teacher.attendance_percent ?? 0}% attendance in the last 30 days</p>
            <label>
              Today{teacher.check_in_at && `, checked in at ${formatTime(teacher.check_in_at)}`}
              <select className="form-select" value={teacher.today ?? ''} onChange={(e) => setStatus(teacher, e.target.value)}>
                <option value="" disabled>Not checked in</option>
                <option>present</option><option>late</option><option>absent</option><option>leave</option>
              </select>
            </label>
            <Link className="btn btn-primary" to={`/teachers/${teacher.id}`}>Attendance and ratings</Link>
          </article>
        ))}
      </div>
    </>
  );
}
