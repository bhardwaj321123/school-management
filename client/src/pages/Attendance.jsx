import { useAuth } from '../AuthContext.jsx';
import AttendanceCalendar from '../components/AttendanceCalendar.jsx';
import { ClassPicker, StudentPicker } from '../components/Picker.jsx';
import Status from '../components/Status.jsx';
import { isStaff } from '../roles.js';
import { useFetch } from '../useFetch.js';
import Classroom from './Classroom.jsx';

// Staff mark the register. Students and parents read one student's record.
export default function Attendance() {
  const { user } = useAuth();
  return (
    <>
      <h1>Attendance</h1>
      {isStaff(user) ? (
        <ClassPicker>{(schoolClass) => <Classroom schoolClass={schoolClass} />}</ClassPicker>
      ) : (
        <StudentPicker>{(student) => <StudentAttendance studentId={student.id} />}</StudentPicker>
      )}
    </>
  );
}

function StudentAttendance({ studentId }) {
  const { data, error } = useFetch(`/students/${studentId}/attendance`);
  if (!data) return <Status error={error} data={data} />;
  if (data.records.length === 0) return <p className="text-secondary">No attendance has been marked yet.</p>;

  const total = data.records.length;
  return (
    <>
      <p className="big-line"><strong>{data.percentage}%</strong> of {total} school days attended. Late counts as attended.</p>
      <div className="split" aria-hidden>
        {['present', 'late', 'absent'].map((status) => <i key={status} className={status} style={{ width: `${(data[status] / total) * 100}%` }} />)}
      </div>
      <p className="split-key">
        <span className="present">P</span> {data.present} present
        <span className="late">L</span> {data.late} late
        <span className="absent">A</span> {data.absent} absent
      </p>
      <AttendanceCalendar records={data.records} />
    </>
  );
}
