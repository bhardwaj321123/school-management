import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import { ClassPicker, StudentPicker } from '../components/Picker.jsx';
import Status from '../components/Status.jsx';
import { canEdit, isStaff } from '../roles.js';
import { useFetch } from '../useFetch.js';

export default function Quizzes() {
  const { user } = useAuth();
  return (
    <>
      <h1>Quizzes</h1>
      {isStaff(user) ? (
        <ClassPicker>{(schoolClass) => <ClassQuizzes classId={schoolClass.id} mayEdit={canEdit(user)} />}</ClassPicker>
      ) : (
        <StudentPicker>{(student) => <StudentQuizzes studentId={student.id} canTake={user.role === 'student'} />}</StudentPicker>
      )}
    </>
  );
}

function ClassQuizzes({ classId, mayEdit }) {
  const { data, error, reload } = useFetch(`/classes/${classId}/quizzes`);
  return (
    <>
      {mayEdit && <p><Link className="btn btn-primary" to={`/quizzes/new/${classId}`}>New quiz</Link></p>}
      <Status error={error} data={data} empty="This class has no quizzes yet." />
      <div className="quiz-cards">
        {data?.map((quiz) => <ClassQuiz key={quiz.id} quiz={quiz} mayEdit={quiz.can_edit} onChange={reload} />)}
      </div>
    </>
  );
}

function ClassQuiz({ quiz, mayEdit, onChange }) {
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState(null);

  async function send(method, body) {
    try {
      await api(`/quizzes/${quiz.id}`, { method, body });
      setIsEditing(false);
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

  if (isEditing) {
    return (
      <form className="quiz-card" onSubmit={save}>
        <label>Title<input className="form-control" name="title" required maxLength={150} defaultValue={quiz.title} /></label>
        <label>Minutes<input className="form-control" type="number" name="time_limit_minutes" required min="1" max="180" defaultValue={quiz.time_limit_minutes} /></label>
        {error && <div role="alert">{error}</div>}
        <div className="toolbar">
          <button className="btn btn-dark btn-sm">Save</button>
          <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => setIsEditing(false)}>Cancel</button>
        </div>
      </form>
    );
  }
  return (
    <article className="quiz-card">
      <h2>{quiz.title}</h2>
      <span>{quiz.question_count} questions, {quiz.time_limit_minutes} minutes</span>
      <strong>{quiz.attempt_count} handed in{quiz.to_mark > 0 && `, ${quiz.to_mark} to mark`}</strong>
      {error && <div role="alert">{error}</div>}
      <div className="toolbar">
        <Link className="btn btn-dark btn-sm" to={`/quizzes/${quiz.id}/results`}>{quiz.to_mark > 0 && mayEdit ? 'Mark answers' : 'Results'}</Link>
        {mayEdit && <button className="btn btn-outline-dark btn-sm" onClick={() => setIsEditing(true)}>Edit</button>}
        {mayEdit && <ConfirmButton onConfirm={() => send('DELETE')}>Delete</ConfirmButton>}
      </div>
    </article>
  );
}

function StudentQuizzes({ studentId, canTake }) {
  const { data, error } = useFetch(`/students/${studentId}/quizzes`);
  return (
    <>
      <Status error={error} data={data} empty="There are no quizzes yet." />
      <div className="quiz-cards">
        {data?.map((quiz) => (
          <article key={quiz.id} className={`quiz-card ${quiz.submitted_at ? 'done' : ''}`}>
            <h2>{quiz.title}</h2>
            <span>{quiz.question_count} questions, {quiz.time_limit_minutes} minutes</span>
            {quiz.submitted_at && <strong>{quiz.score} out of {quiz.max_score}</strong>}
            {quiz.waiting_for_teacher === 1 && <span>The written answers are not marked yet.</span>}
            {quiz.feedback && <span>Teacher: {quiz.feedback}</span>}
            {!quiz.submitted_at && canTake && <Link className="btn btn-dark" to={`/quizzes/${quiz.id}`}>{quiz.attempt_id ? 'Continue, the clock is running' : 'Open quiz'}</Link>}
            {!quiz.submitted_at && !canTake && <strong>{quiz.attempt_id ? 'Working on it now' : 'Not taken yet'}</strong>}
          </article>
        ))}
      </div>
    </>
  );
}
