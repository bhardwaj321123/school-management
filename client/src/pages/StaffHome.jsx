import { motion } from 'motion/react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { ClassPicker } from '../components/Picker.jsx';
import DayStrip from '../components/DayStrip.jsx';
import FirstSteps from '../components/FirstSteps.jsx';
import HeroBuilding from '../components/HeroBuilding.jsx';
import LatestNews from '../components/LatestNews.jsx';
import Status from '../components/Status.jsx';
import TrendBars from '../components/TrendBars.jsx';
import Warnings from '../components/Warnings.jsx';
import { formatTime } from '../format.js';
import { useLive } from '../LiveContext.jsx';
import { canEdit, isLeader } from '../roles.js';
import { useFetch } from '../useFetch.js';

export default function StaffHome() {
  const { user } = useAuth();
  const { news } = useLive();
  const { data: classes, error } = useFetch('/today');
  if (!classes) return <Status error={error} data={classes} />;

  const students = classes.reduce((sum, c) => sum + c.students, 0);
  const marked = classes.reduce((sum, c) => sum + c.marked, 0);
  const here = classes.reduce((sum, c) => sum + c.here, 0);

  return (
    <>
      <header className="hero">
        <HeroBuilding />
        <p>Hello {user.name.split(' ')[0]}. {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1>{todaySentence(students, marked, here)}</h1>
        {user.role === 'teacher' && <CheckIn />}
        {isLeader(user) && <TeachersToday />}
        <div className={`rooms ${classes.length > 6 ? 'many' : ''}`}>
          {classes.map((schoolClass) => <ClassCard key={schoolClass.id} schoolClass={schoolClass} mayMark={canEdit(user)} />)}
        </div>
      </header>

      {user.role === 'admin' && <FirstSteps />}
      {user.role === 'teacher' && <MyDay />}
      <LatestNews />

      <div className="columns">
        <section>
          <h2>Needs attention</h2>
          <Warnings showNames />
        </section>
        <div>
          <section>
            <h2>Attendance, last 20 days</h2>
            <ClassPicker>{(schoolClass) => <ClassTrend classId={schoolClass.id} />}</ClassPicker>
          </section>
          <section>
            <h2>Happening now</h2>
            {news.length === 0 && <p className="text-secondary">New quiz results, homework and marks appear here while this page is open.</p>}
            <ul className="news">
              {news.map((item) => (
                <motion.li key={item.id} layout initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}>
                  {item.text} <small>{item.time.toLocaleTimeString('en-IN', { timeStyle: 'short' })}</small>
                </motion.li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

function MyDay() {
  const { data } = useFetch('/my-timetable');
  return data && <section className="space-above"><h2>Your day</h2><DayStrip lessons={data} /></section>;
}

// The teacher's own attendance. The server records the time.
function CheckIn() {
  const { data, reload } = useFetch('/check-in');
  if (!data) return null;
  if (data.status) return <p>Your own attendance today: {data.status}{data.check_in_at && `, checked in at ${formatTime(data.check_in_at)}`}.</p>;

  async function checkIn() {
    await api('/check-in', { method: 'POST' }).catch(() => {}); // a second press is refused, and the reload shows why
    reload();
  }
  return <button className="btn btn-warning" onClick={checkIn}>Check in for today</button>;
}

function TeachersToday() {
  const { data } = useFetch('/teachers');
  if (!data) return null;
  const here = data.filter((teacher) => ['present', 'late'].includes(teacher.today)).length;
  return <p><Link to="/teachers">{here} of {data.length} teachers have checked in</Link></p>;
}

function todaySentence(students, marked, here) {
  if (students === 0) return 'Your classes have no students yet.';
  if (marked === 0) return 'Nobody is marked yet today.';
  if (marked < students) return `${here} students are here. ${students - marked} are not marked yet.`;
  return here === students ? 'Everyone is here today.' : `${here} of ${students} students are here today.`;
}

// One dot per student, so a full class can be seen at a glance.
function ClassCard({ schoolClass, mayMark }) {
  const navigate = useNavigate();
  const { id, name, students, marked, here } = schoolClass;

  function openRegister() {
    sessionStorage.setItem('/classes', id); // the class that ClassPicker will show
    navigate('/attendance');
  }

  return (
    <button className="room" onClick={openRegister}>
      <strong>{name}</strong>
      <span className="dots" aria-hidden>
        {Array.from({ length: students }, (_, index) => (
          <i key={index} className={index < here ? 'here' : index < marked ? 'away' : ''} />
        ))}
      </span>
      <span>{marked === 0 ? (mayMark ? 'Mark attendance' : 'Not marked yet') : `${here} here, ${marked - here} absent${marked < students ? `, ${students - marked} not marked` : ''}`}</span>
    </button>
  );
}

function ClassTrend({ classId }) {
  const { data, error } = useFetch(`/classes/${classId}/attendance/trend`);
  if (!data?.length) return <Status error={error} data={data} empty="No attendance has been marked yet." />;
  return <TrendBars days={data} />;
}
