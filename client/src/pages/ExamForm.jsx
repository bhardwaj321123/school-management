import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import ConfirmButton from '../components/ConfirmButton.jsx';
import ImportPanel from '../components/ImportPanel.jsx';
import Status from '../components/Status.jsx';
import { formatDate, today } from '../format.js';
import { canEdit } from '../roles.js';
import { useFetch } from '../useFetch.js';

// /marks/new/:classId adds an exam. /marks/:examId shows or corrects one.
export default function ExamForm() {
  const { classId, examId } = useParams();
  const exam = useFetch(examId ? `/exams/${examId}` : null);
  // For a new exam, today's register is an easy way to get the class list.
  const register = useFetch(classId ? `/classes/${classId}/attendance?date=${today()}` : null);

  const source = examId ? exam : register;
  if (!source.data) return <Status {...source} />;
  if (examId) return <Form exam={exam.data} classId={exam.data.class_id} students={exam.data.students} />;
  return <Form classId={Number(classId)} students={register.data.students} />;
}

function Form({ exam, classId, students }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const mayEdit = exam ? exam.can_edit : canEdit(user);
  const [details, setDetails] = useState({ subject: '', title: '', date: today(), max_marks: 25 });
  const [marks, setMarks] = useState(() => (exam ? Object.fromEntries(students.map((s) => [s.student_id, s.marks ?? ''])) : {}));
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState(null);

  const maxMarks = exam?.max_marks ?? Number(details.max_marks);
  const change = (event) => setDetails({ ...details, [event.target.name]: event.target.value });

  function applyImport(rows) {
    setMarks({ ...marks, ...Object.fromEntries(rows.map((row) => [row.student_id, row.value])) });
    setIsImporting(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const list = Object.entries(marks)
      .filter(([, value]) => value !== '')
      .map(([studentId, value]) => ({ student_id: Number(studentId), marks: Number(value) }));
    try {
      if (exam) await api(`/exams/${exam.id}/marks`, { method: 'PUT', body: { marks: list } });
      else await api(`/classes/${classId}/exams`, { method: 'POST', body: { ...details, marks: list } });
      navigate('/marks');
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove() {
    try {
      await api(`/exams/${exam.id}`, { method: 'DELETE' });
      navigate('/marks');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <h1>{exam ? `${exam.subject}, ${exam.title}` : 'Add exam marks'}</h1>
      {exam && <p>{formatDate(exam.date)}. Marks are out of {exam.max_marks}.</p>}
      {mayEdit && !isImporting && <p><button className="btn btn-outline-dark" onClick={() => setIsImporting(true)}><FileUp size={18} aria-hidden /> Fill in from a file</button></p>}
      {isImporting && <ImportPanel classId={classId} kind="marks" students={students} useLabel="Use these marks" onUse={applyImport} onClose={() => setIsImporting(false)} />}

      <form onSubmit={handleSubmit}>
        {!exam && (
          <div className="row">
            <label className="col-md-3 mb-3">Subject<input className="form-control" name="subject" required maxLength={50} value={details.subject} onChange={change} /></label>
            <label className="col-md-4 mb-3">Exam name<input className="form-control" name="title" placeholder="Unit test 4" required maxLength={100} value={details.title} onChange={change} /></label>
            <label className="col-md-3 mb-3">Date<input className="form-control" type="date" name="date" required value={details.date} onChange={change} /></label>
            <label className="col-md-2 mb-3">Marks out of<input className="form-control" type="number" name="max_marks" required min="1" max="999" value={details.max_marks} onChange={change} /></label>
          </div>
        )}
        <div className="marks-list">
          {students.map((student) => {
            const value = marks[student.student_id] ?? '';
            return (
              <label key={student.student_id}>
                <Avatar id={student.student_id} name={student.name} size={40} />
                <span>{student.name}</span>
                <span className="bar" aria-hidden><i style={{ width: `${Math.min(100, (Number(value) / maxMarks) * 100 || 0)}%` }} /></span>
                <input className="form-control" type="number" min="0" max={maxMarks} step="0.5" placeholder="–" readOnly={!mayEdit} value={value} onChange={(e) => setMarks({ ...marks, [student.student_id]: e.target.value })} />
              </label>
            );
          })}
        </div>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <div className="toolbar">
          {mayEdit && <button className="btn btn-primary">Save marks</button>}
          {exam && user.role === 'admin' && <ConfirmButton onConfirm={remove}>Delete exam</ConfirmButton>}
        </div>
        {mayEdit && <p className="text-secondary mt-2">Leave a student empty if they missed the exam.</p>}
      </form>
    </>
  );
}
