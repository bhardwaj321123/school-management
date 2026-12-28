import { Clapperboard } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import { StudentPicker } from '../components/Picker.jsx';
import Status from '../components/Status.jsx';
import { formatDate, groupBy } from '../format.js';
import { isLeader, isStaff } from '../roles.js';
import { useFetch } from '../useFetch.js';

const DAYS = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday' };
const GRADES = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const gradeName = (order) => (Number(GRADES[order]) ? `Class ${GRADES[order]}` : GRADES[order]);

export default function Clubs() {
  const { user } = useAuth();
  return (
    <>
      <h1>Clubs and cinema</h1>
      <Cinema />
      <h2 className="space-above">Clubs after lessons, 15:05 to 16:00</h2>
      {user.role === 'admin' && <NewClub />}
      {isStaff(user) ? <ClubList /> : <StudentPicker>{(student) => <ClubList student={student} />}</StudentPicker>}
    </>
  );
}

function Cinema() {
  const { user } = useAuth();
  const { data: films, reload } = useFetch('/films');
  const [message, setMessage] = useState(null);
  if (!films) return null;
  const [next, ...later] = films;

  async function save(event) {
    event.preventDefault();
    const { date, ...film } = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api(`/films/${date}`, { method: 'PUT', body: film });
      setMessage('Saved.');
      reload();
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <section className="cinema">
      <Clapperboard size={48} aria-hidden />
      <div>
        <p>Cinema day is every Saturday at 15:05</p>
        {next && <h2>{next.title}</h2>}
        {next && <p>{formatDate(next.date)}. {next.about}</p>}
        {later.length > 0 && <p><small>Later: {later.map((film) => `${film.title} (${formatDate(film.date)})`).join(', ')}</small></p>}
        {isLeader(user) && (
          <form className="inline-form" onSubmit={save}>
            <label>Saturday<input className="form-control" type="date" name="date" required defaultValue={next?.date} /></label>
            <label className="wide">Film<input className="form-control" name="title" required maxLength={100} /></label>
            <label className="wide">About the film<input className="form-control" name="about" maxLength={300} /></label>
            <button className="btn btn-warning">Set the film</button>
            {message && <span role="status">{message}</span>}
          </form>
        )}
      </div>
    </section>
  );
}

function ClubList({ student }) {
  const { user } = useAuth();
  const { data: clubs, error, reload } = useFetch('/clubs');
  const [saveError, setSaveError] = useState(null);

  async function send(path, method) {
    try {
      await api(path, { method });
      setSaveError(null);
    } catch (err) {
      setSaveError(err.message);
    }
    reload();
  }

  if (!clubs) return <Status error={error} data={clubs} />;
  return (
    <>
      {student && <p>{user.role === 'parent' ? `Choose clubs for ${student.name}.` : 'Choose your clubs.'} One club is possible each day.</p>}
      {saveError && <div className="alert alert-danger" role="alert">{saveError}</div>}
      {Object.entries(groupBy(clubs, 'weekday')).map(([weekday, group]) => (
        <section key={weekday} className="club-day">
          <h3>{DAYS[weekday]}</h3>
          <div>
            {group.map((club) => {
              const isMember = student && club.members.some((member) => member.id === student.id);
              const isFull = club.member_count >= club.seats;
              const path = `/students/${student?.id}/clubs/${club.id}`;
              return (
                <article key={club.id} className={isMember ? 'joined' : ''}>
                  <h4>{club.name}</h4>
                  <p>{club.place}, with {club.coach}<br />{gradeName(club.first_grade)} to {gradeName(club.last_grade)}</p>
                  <div className="bar" aria-hidden><i style={{ width: `${(club.member_count / club.seats) * 100}%` }} /></div>
                  <p>{club.member_count} of {club.seats} seats taken</p>
                  {student && isMember && <button className="btn btn-outline-dark" onClick={() => send(path, 'DELETE')}>Leave</button>}
                  {student && !isMember && <button className="btn btn-primary" disabled={isFull} onClick={() => send(path, 'PUT')}>{isFull ? 'Full' : 'Join'}</button>}
                  {!student && club.members.length > 0 && (
                    <details>
                      <summary>{user.role === 'teacher' ? 'Your students here' : 'Members'} ({club.members.length})</summary>
                      <ul>{club.members.map((member) => <li key={member.id}><Avatar id={member.id} name={member.name} size={28} /> {member.name}, {member.class_name}</li>)}</ul>
                    </details>
                  )}
                  {user.role === 'admin' && <ConfirmButton onConfirm={() => send(`/clubs/${club.id}`, 'DELETE')}>Delete club</ConfirmButton>}
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

function NewClub() {
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState(null);
  if (!isOpen) return <p><button className="btn btn-primary" onClick={() => setIsOpen(true)}>Add a club</button></p>;

  async function handleSubmit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    for (const field of ['weekday', 'seats', 'first_grade', 'last_grade']) form[field] = Number(form[field]);
    try {
      await api('/clubs', { method: 'POST', body: form });
      setIsOpen(false); // the list loads again by itself, because the server announces the new club
    } catch (err) {
      setError(err.message);
    }
  }

  const gradeOptions = GRADES.map((grade, order) => <option key={grade} value={order}>{gradeName(order)}</option>);
  return (
    <form className="panel inline-form" onSubmit={handleSubmit}>
      <label className="wide">Name<input className="form-control" name="name" required maxLength={50} /></label>
      <label>Day<select className="form-select" name="weekday">{Object.entries(DAYS).map(([number, day]) => <option key={day} value={number}>{day}</option>)}</select></label>
      <label className="wide">Place<input className="form-control" name="place" required maxLength={50} /></label>
      <label className="wide">Coach<input className="form-control" name="coach" required maxLength={100} /></label>
      <label>Seats<input className="form-control" type="number" name="seats" min={1} max={500} defaultValue={30} required /></label>
      <label>From<select className="form-select" name="first_grade">{gradeOptions}</select></label>
      <label>To<select className="form-select" name="last_grade" defaultValue={14}>{gradeOptions}</select></label>
      <button className="btn btn-primary">Save club</button>
      <button type="button" className="btn btn-outline-dark" onClick={() => setIsOpen(false)}>Cancel</button>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}
