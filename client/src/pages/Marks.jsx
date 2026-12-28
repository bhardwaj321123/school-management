import { Link } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import { ClassPicker, StudentPicker } from '../components/Picker.jsx';
import Status from '../components/Status.jsx';
import SubjectChart from '../components/SubjectChart.jsx';
import { formatDate, groupBy } from '../format.js';
import { canEdit, isStaff } from '../roles.js';
import { useFetch } from '../useFetch.js';

export default function Marks() {
  const { user } = useAuth();
  return (
    <>
      <h1>Marks</h1>
      {isStaff(user) ? (
        <ClassPicker>{(schoolClass) => <ClassExams classId={schoolClass.id} canCreate={canEdit(user)} />}</ClassPicker>
      ) : (
        <StudentPicker>{(student) => <StudentMarks studentId={student.id} />}</StudentPicker>
      )}
    </>
  );
}

function StudentMarks({ studentId }) {
  const { data, error } = useFetch(`/students/${studentId}/marks`);
  if (!data?.length) return <Status error={error} data={data} empty="There are no exam marks yet." />;
  return (
    <>
      <p>Point at an exam to see its details.</p>
      <div className="subjects">
        {Object.entries(groupBy(data, 'subject')).map(([subject, exams]) => <SubjectChart key={subject} subject={subject} exams={exams} />)}
      </div>
    </>
  );
}

function ClassExams({ classId, canCreate }) {
  const { data, error } = useFetch(`/classes/${classId}/exams`);
  return (
    <>
      {canCreate && <p><Link className="btn btn-primary" to={`/marks/new/${classId}`}>Add exam marks</Link></p>}
      <Status error={error} data={data} empty="This class has no exams yet." />
      {Object.entries(groupBy(data ?? [], 'title')).map(([title, exams]) => (
        <section className="exam-group" key={title}>
          <h2>{title}</h2>
          {exams.map((exam) => (
            <Link key={exam.id} to={`/marks/${exam.id}`} className="subject-bar">
              <span><strong>{exam.subject}</strong> {formatDate(exam.date)}</span>
              <span className="bar"><i style={{ width: `${exam.average_percent ?? 0}%` }} /></span>
              <span>{exam.average_percent ?? 0}% <small>average of {exam.marks_count} students</small></span>
            </Link>
          ))}
        </section>
      ))}
    </>
  );
}
