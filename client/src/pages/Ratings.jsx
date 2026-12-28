import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import { StudentPicker } from '../components/Picker.jsx';
import StarInput from '../components/StarInput.jsx';
import Status from '../components/Status.jsx';
import { useFetch } from '../useFetch.js';

// Students rate their teachers. Parents rate the teachers and score the students of the class.
export default function Ratings() {
  const { user } = useAuth();
  return (
    <>
      <h1>{user.role === 'parent' ? 'Ratings' : 'My teachers'}</h1>
      <p>You can rate each person once a month and change it until the month ends. Your name is never shown. The principal reads the comments about teachers.</p>
      <StudentPicker>{(student) => <ClassRatings student={student} />}</StudentPicker>
    </>
  );
}

function ClassRatings({ student }) {
  const { user } = useAuth();
  const url = `/students/${student.id}/ratings`;
  const { data, error } = useFetch(url);
  if (!data) return <Status error={error} data={data} />;

  return (
    <>
      {user.role === 'parent' && (
        <section>
          <h2>Students in {student.class_name}</h2>
          <p>Only the average of at least 3 parents is used. It is shown to the student, their own parents and the teachers. The score for your own child is not counted.</p>
          <ul className="people">
            {data.students.map((person) => <StudentScore key={person.id} url={url} person={person} isOwn={person.id === student.id} />)}
          </ul>
        </section>
      )}
      {user.role === 'parent' && <h2 className="space-above">Teachers</h2>}
      <Status data={data.teachers} empty="This class has no teachers yet." />
      <div className="teacher-cards">{data.teachers.map((teacher) => <TeacherRating key={teacher.id} url={url} teacher={teacher} />)}</div>
    </>
  );
}

// Saves as soon as a star is pressed.
function StudentScore({ url, person, isOwn }) {
  const [stars, setStars] = useState(person.mine?.stars ?? 0);
  const [message, setMessage] = useState(null);

  async function save(value) {
    try {
      await api(`${url}/${person.id}`, { method: 'PUT', body: { stars: value } });
      setStars(value);
      setMessage('Saved');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <li>
      <Avatar id={person.id} name={person.name} size={56} />
      <div><strong>{person.name}{isOwn && ' (your child)'}</strong><small role="status">{message ?? (stars ? 'Your score this month' : 'Not scored yet')}</small></div>
      <StarInput label={`Score for ${person.name}`} value={stars} onChange={save} size={26} />
    </li>
  );
}

function TeacherRating({ url, teacher }) {
  const [stars, setStars] = useState(teacher.mine?.stars ?? 0);
  const [comment, setComment] = useState(teacher.mine?.comment ?? '');
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      await api(`${url}/${teacher.id}`, { method: 'PUT', body: { stars, comment } });
      setMessage('Thank you. Your rating is saved.');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      <Avatar id={teacher.id} size={56} name={teacher.name} />
      <h2>{teacher.name}</h2>
      <p>{teacher.subject}{teacher.average && `, average ${teacher.average.stars} of 5`}</p>
      <StarInput label={`Stars for ${teacher.name}`} value={stars} onChange={setStars} />
      <label>Comment (optional)<textarea className="form-control" rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
      <button className="btn btn-primary" disabled={stars === 0}>Save rating</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
