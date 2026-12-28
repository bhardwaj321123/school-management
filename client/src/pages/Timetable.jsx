import { useAuth } from '../AuthContext.jsx';
import DayStrip from '../components/DayStrip.jsx';
import { StudentPicker } from '../components/Picker.jsx';
import Status from '../components/Status.jsx';
import WeekTable from '../components/WeekTable.jsx';
import { useFetch } from '../useFetch.js';

export default function Timetable() {
  const { user } = useAuth();
  return (
    <>
      <h1>Timetable</h1>
      {user.role === 'teacher' ? (
        <>
          <p>Your lessons in all your classes. A teacher has at most 4 teaching periods and 1 activity each day.</p>
          <Week path="/my-timetable" />
        </>
      ) : (
        <StudentPicker>{(student) => <Week path={`/classes/${student.class_id}/timetable`} studentId={student.id} />}</StudentPicker>
      )}
    </>
  );
}

function Week({ path, studentId }) {
  const { data, error } = useFetch(path);
  if (!data) return <Status error={error} data={data} />;
  return (
    <>
      <DayStrip lessons={data} studentId={studentId} />
      <h2>The whole week</h2>
      <WeekTable lessons={data} />
    </>
  );
}
