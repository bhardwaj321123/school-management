import { Link } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import CountUp from '../components/CountUp.jsx';
import DayStrip from '../components/DayStrip.jsx';
import HeroBuilding from '../components/HeroBuilding.jsx';
import LatestNews from '../components/LatestNews.jsx';
import Status from '../components/Status.jsx';
import Warnings from '../components/Warnings.jsx';
import { formatDate, groupBy, plural, today } from '../format.js';
import { useFetch } from '../useFetch.js';

// What a student or parent needs to know, in plain sentences.
export default function StudentHome({ student }) {
  const { user } = useAuth();
  const attendance = useFetch(`/students/${student.id}/attendance`);
  const { data: marks } = useFetch(`/students/${student.id}/marks`);
  const { data: homework } = useFetch(`/students/${student.id}/homework`);
  const { data: quizzes } = useFetch(`/students/${student.id}/quizzes`);
  if (!attendance.data || !marks || !homework || !quizzes) return <Status error={attendance.error} data={null} />;

  const isMe = user.id === student.id;
  const firstName = student.name.split(' ')[0];
  const toDo = homework.filter((item) => !item.submission_id && item.due_date >= today()).reverse(); // soonest first
  const newQuizzes = quizzes.filter((quiz) => !quiz.submitted_at);
  const subjects = Object.entries(groupBy(marks, 'subject'));

  return (
    <>
      <header className="hero hero-student">
        <div>
          <p>{student.name}, {student.class_name}</p>
          <h1>{attendanceSentence(attendance.data, isMe ? 'You were' : `${firstName} was`)}</h1>
          <p className="hero-text">{marksSentence(subjects, isMe ? 'Your' : `${firstName}’s`)}</p>
        </div>
        <HeroBuilding />
      </header>

      <StudentDay student={student} />

      <div className="facts">
        <Link to="/attendance">
          <strong><CountUp to={attendance.data.percentage ?? 0} />%</strong>
          attendance, with {plural(attendance.data.absent, 'day')} absent
        </Link>
        <Link to="/homework">
          <strong><CountUp to={toDo.length} /></strong>
          homework to do{toDo[0] && `. Next: ${toDo[0].title}, due ${formatDate(toDo[0].due_date)}`}
        </Link>
        <Link to="/quizzes">
          <strong><CountUp to={newQuizzes.length} /></strong>
          {newQuizzes.length === 1 ? 'quiz' : 'quizzes'} waiting{newQuizzes[0] && `. Newest: ${newQuizzes[0].title}`}
        </Link>
      </div>

      <div className="columns">
        <section>
          <h2>Latest marks</h2>
          {subjects.length === 0 && <p className="text-secondary">There are no exam marks yet.</p>}
          {subjects.map(([subject, exams]) => <SubjectBar key={subject} subject={subject} exams={exams} />)}
        </section>
        <section>
          <h2>Needs attention</h2>
          <Warnings studentId={student.id} />
        </section>
      </div>
      <LatestNews />
    </>
  );
}

function StudentDay({ student }) {
  const { data } = useFetch(`/classes/${student.class_id}/timetable`);
  return data && <section className="space-above"><h2>The school day</h2><DayStrip lessons={data} studentId={student.id} /></section>;
}

function attendanceSentence({ records }, subject) {
  if (records.length === 0) return 'No attendance has been marked yet.';
  const [latest] = records;
  const day = latest.date === today() ? 'today' : `on ${formatDate(latest.date)}`;
  return `${subject} ${latest.status} ${day}.`;
}

// Names the subject that changed most since the exam before.
function marksSentence(subjects, whose) {
  const changes = subjects
    .filter(([, exams]) => exams.length > 1)
    .map(([subject, exams]) => ({ subject, change: exams.at(-1).percent - exams.at(-2).percent }))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const [biggest] = changes;
  if (!biggest || biggest.change === 0) return '';
  const direction = biggest.change > 0 ? 'went up' : 'went down';
  return `${whose} ${biggest.subject} marks ${direction} by ${Math.abs(biggest.change)} points in the last exam.`;
}

function SubjectBar({ subject, exams }) {
  const latest = exams.at(-1);
  return (
    <Link to="/marks" className="subject-bar">
      <span><strong>{subject}</strong> {latest.title}</span>
      <span className="bar"><i style={{ width: `${latest.percent}%` }} /><b style={{ left: `${latest.class_percent}%` }} /></span>
      <span>{latest.percent}% <small>class average {latest.class_percent}%</small></span>
    </Link>
  );
}
