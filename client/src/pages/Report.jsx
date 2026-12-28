import { Printer, ThumbsUp, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import { StudentPicker } from '../components/Picker.jsx';
import Status from '../components/Status.jsx';
import { formatDate, groupBy, plural } from '../format.js';
import { useFetch } from '../useFetch.js';

// For students and parents: their own report, or one of their children's.
export function FamilyReport() {
  return <StudentPicker>{(student) => <Report student={student} />}</StudentPicker>;
}

// For staff: /students/:studentId
export function StudentReport() {
  const { studentId } = useParams();
  const { data, error } = useFetch('/students');
  const student = data?.find((row) => row.id === Number(studentId));
  if (!student) return <Status error={error} data={data ? [] : null} empty="This student is not in your classes." />;
  return <Report student={student} />;
}

function Report({ student }) {
  const { user } = useAuth();
  const url = `/students/${student.id}`;
  const attendance = useFetch(`${url}/attendance`);
  const { data: marks } = useFetch(`${url}/marks`);
  const { data: quizzes } = useFetch(`${url}/quizzes`);
  const { data: homework } = useFetch(`${url}/homework`);
  const remarks = useFetch(`${url}/remarks`);
  const { data: score } = useFetch(`${url}/score`);
  if (!attendance.data || !marks || !quizzes || !homework || !remarks.data) return <Status error={attendance.error} data={null} />;

  const taken = quizzes.filter((quiz) => quiz.submitted_at);
  const handedIn = homework.filter((item) => item.submission_id);
  const mayWrite = user.role === 'teacher' || user.role === 'principal';

  async function removeRemark(id) {
    await api(`/remarks/${id}`, { method: 'DELETE' });
    remarks.reload();
  }

  return (
    <article className="report">
      <header>
        <Avatar id={student.id} name={student.name} size={90} />
        <div><h1>{student.name}</h1><p>Report card, {student.class_name}, {formatDate(new Date().toISOString())}</p></div>
        <button className="btn btn-outline-dark" onClick={() => window.print()}><Printer size={18} aria-hidden /> Print or save as PDF</button>
      </header>

      <div className="facts">
        <div><strong>{attendance.data.percentage ?? 0}%</strong>attendance, {plural(attendance.data.absent, 'day')} absent</div>
        <div><strong>{handedIn.length}/{homework.length}</strong>homework handed in</div>
        <div><strong>{taken.length}/{quizzes.length}</strong>quizzes taken</div>
        {score && <div><strong>{score.stars}</strong>of 5 stars from {score.count} other parents in the class</div>}
      </div>

      <h2>Exam marks</h2>
      {marks.length === 0 && <p>There are no exam marks yet.</p>}
      {marks.length > 0 && <MarksTable marks={marks} />}

      <h2>What teachers say</h2>
      {mayWrite && <NewRemark studentId={student.id} onSaved={remarks.reload} />}
      <Status data={remarks.data} empty="No teacher has written a remark yet." />
      <ul className="remarks">
        {remarks.data.map((remark) => (
          <li key={remark.id} className={remark.type}>
            {remark.type === 'praise' ? <ThumbsUp aria-label="Praise" /> : <TriangleAlert aria-label="Concern" />}
            <div>{remark.text}<small>{remark.author_name}, {formatDate(remark.created_at)}</small></div>
            {(remark.author_id === user.id || user.role === 'admin') && <ConfirmButton onConfirm={() => removeRemark(remark.id)}>Delete</ConfirmButton>}
          </li>
        ))}
      </ul>
    </article>
  );
}

// One row per subject and one column per exam.
function MarksTable({ marks }) {
  const titles = [...new Set(marks.map((exam) => exam.title))];
  return (
    <div className="table-responsive">
      <table className="table">
        <thead><tr><th>Subject</th>{titles.map((title) => <th key={title}>{title}</th>)}<th>Average</th></tr></thead>
        <tbody>
          {Object.entries(groupBy(marks, 'subject')).map(([subject, exams]) => (
            <tr key={subject}>
              <th>{subject}</th>
              {titles.map((title) => {
                const exam = exams.find((row) => row.title === title);
                return <td key={title}>{exam ? `${exam.marks} of ${exam.max_marks}` : '–'}</td>;
              })}
              <td><strong>{Math.round(exams.reduce((sum, exam) => sum + exam.percent, 0) / exams.length)}%</strong></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NewRemark({ studentId, onSaved }) {
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await api(`/students/${studentId}/remarks`, { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset();
      setError(null);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <label>Type<select className="form-select" name="type"><option value="praise">Praise</option><option value="concern">Concern</option></select></label>
      <label className="wide">Remark, seen by the student and parents<input className="form-control" name="text" required maxLength={500} /></label>
      <button className="btn btn-primary">Add remark</button>
      {error && <span role="alert">{error}</span>}
    </form>
  );
}
