import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api.js';
import Status from '../components/Status.jsx';
import { formatDateTime } from '../format.js';
import { useFetch } from '../useFetch.js';
import { serverUrl } from '../school.js';

export default function HomeworkSubmissions() {
  const { homeworkId } = useParams();
  const { data, error, reload } = useFetch(`/homework/${homeworkId}/submissions`);
  if (!data) return <Status error={error} data={data} />;

  return (
    <>
      <Link to="/homework">Back to homework</Link>
      <h1>{data.title}</h1>
      <Status data={data.submissions} empty="Nobody has handed this in yet." />
      {data.submissions.map((submission) => (
        <section className="panel" key={submission.id}>
          <h2>{submission.student_name}</h2>
          <p className="mb-2">
            <a href={serverUrl(`/submissions/${submission.id}/file`)}>{submission.file_name}</a>, handed in{' '}
            {formatDateTime(submission.submitted_at)}{submission.is_late ? ' (late)' : ''}
          </p>
          {data.can_edit ? (
            <GradeForm submission={submission} onSaved={reload} />
          ) : (
            <p className="mb-0">Grade: {submission.grade ?? 'not graded yet'}</p>
          )}
        </section>
      ))}
    </>
  );
}

function GradeForm({ submission, onSaved }) {
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    const { grade, feedback } = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api(`/submissions/${submission.id}/grade`, { method: 'PUT', body: { grade, feedback } });
      setMessage('Grade saved.');
      onSaved();
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <label>Grade<input className="form-control" name="grade" size={6} required maxLength={10} defaultValue={submission.grade ?? ''} /></label>
      <label className="wide">Feedback<input className="form-control" name="feedback" maxLength={500} defaultValue={submission.feedback ?? ''} /></label>
      <button className="btn btn-primary">Save grade</button>
      {message && <span role="status">{message}</span>}
    </form>
  );
}
