import { Fragment } from 'react';
import { useFetch } from '../useFetch.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// The full week, with breaks, nap time, clubs and cinema day.
export default function WeekTable({ lessons }) {
  const { data: plan } = useFetch('/day-plan');
  if (!plan) return null;
  const today = new Date().getDay();
  const lessonAt = (weekday, period) => lessons.find((row) => row.weekday === weekday && row.period === period);

  return (
    <div className="week-scroll" tabIndex={0} role="region" aria-label="Weekly timetable">
      <table className="week">
        <thead><tr><th>Time</th>{DAYS.map((day, index) => <th key={day} className={index + 1 === today ? 'today' : ''}>{day}</th>)}</tr></thead>
        <tbody>
          {plan.map((part) => (
            <tr key={part.start} className={part.period ? '' : 'pause'}>
              <th>{part.start}</th>
              {part.period && DAYS.map((day, index) => <Lesson key={day} lesson={lessonAt(index + 1, part.period)} />)}
              {!part.period && !part.isClubs && <td colSpan={6}>{part.title}</td>}
              {part.isClubs && <Fragment><td colSpan={5}>Clubs: gym, sports, drama and more</td><td>Cinema day</td></Fragment>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="week-key"><span className="lecture">Lecture</span> <span className="practical">Practical</span> <span className="activity">Activity</span></p>
    </div>
  );
}

function Lesson({ lesson }) {
  if (!lesson) return <td className="free">Free</td>;
  return (
    <td className={lesson.kind}>
      <strong>{lesson.subject}</strong>
      <span>{lesson.class_name ?? lesson.teacher_name ?? 'No teacher yet'}</span>
    </td>
  );
}
