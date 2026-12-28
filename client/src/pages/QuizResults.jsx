import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api.js';
import Avatar from '../components/Avatar.jsx';
import Status from '../components/Status.jsx';
import { formatDateTime, plural } from '../format.js';
import { useFetch } from '../useFetch.js';
import { serverUrl } from '../school.js';

export default function QuizResults() {
  const { quizId } = useParams();
  const { data: quiz, error, reload } = useFetch(`/quizzes/${quizId}/results`);
  if (!quiz) return <Status error={error} data={quiz} />;

  return (
    <>
      <Link to="/quizzes">Back to quizzes</Link>
      <h1>{quiz.title}</h1>
      <details className="panel">
        <summary>The {quiz.questions.length} questions and answers</summary>
        <ol>
          {quiz.questions.map((q) => (
            <li key={q.id}>{q.text} <strong>{q.type === 'choice' ? q[`option_${q.correct_option}`] : 'Written answer'}</strong>, {plural(q.max_marks, 'mark')}</li>
          ))}
        </ol>
      </details>
      <Status data={quiz.attempts} empty="Nobody has taken this quiz yet. Results appear here as they come in." />
      {quiz.attempts.map((attempt) => <Attempt key={attempt.id} attempt={attempt} quiz={quiz} mayMark={quiz.can_edit} onMarked={reload} />)}
    </>
  );
}

function Attempt({ attempt, quiz, mayMark, onMarked }) {
  const needsMarks = quiz.written_max > 0;
  const total = attempt.choice_score + (attempt.written_score ?? 0);
  return (
    <section className="attempt">
      <Avatar id={attempt.student_id} name={attempt.name} />
      <div>
        <h2>{attempt.name}</h2>
        {!attempt.submitted_at && <p>Working on it now.</p>}
        {attempt.submitted_at && (
          <p>
            <strong>{total} of {quiz.choice_max + quiz.written_max}</strong>
            {needsMarks && ` (choice questions ${attempt.choice_score} of ${quiz.choice_max})`}, handed in {formatDateTime(attempt.submitted_at)}
            {attempt.times_left > 0 && `. Left the page ${plural(attempt.times_left, 'time')}, which can also happen when taking a photo`}
          </p>
        )}
        {needsMarks && attempt.submitted_at && (
          <>
            <p className="files">
              {attempt.files.length === 0 && 'No written answers were handed in.'}
              {attempt.files.map((file) => <a key={file.id} href={serverUrl(`/attempt-files/${file.id}`)} target="_blank" rel="noreferrer">{file.file_name}</a>)}
            </p>
            {mayMark ? <MarkForm attempt={attempt} max={quiz.written_max} onMarked={onMarked} /> : <p>Written marks: {attempt.written_score ?? 'not marked yet'}</p>}
          </>
        )}
      </div>
    </section>
  );
}

function MarkForm({ attempt, max, onMarked }) {
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api(`/attempts/${attempt.id}/marks`, {
        method: 'PUT',
        body: { written_score: Number(form.get('score')), feedback: form.get('feedback') },
      });
      setMessage('Saved.');
      onMarked();
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <label>Marks out of {max}<input className="form-control" type="number" name="score" required min="0" max={max} defaultValue={attempt.written_score ?? ''} /></label>
      <label className="wide">Feedback<input className="form-control" name="feedback" maxLength={500} defaultValue={attempt.feedback ?? ''} /></label>
      <button className="btn btn-primary">Save marks</button>
      {message && <span role="status">{message}</span>}
    </form>
  );
}
