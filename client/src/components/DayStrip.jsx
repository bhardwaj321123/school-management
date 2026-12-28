import { useEffect, useRef, useState } from 'react';
import { useFetch } from '../useFetch.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

// The time now in minutes, updated twice a minute.
function useMinuteNow() {
  const read = () => new Date().getHours() * 60 + new Date().getMinutes();
  const [now, setNow] = useState(read);
  useEffect(() => {
    const timer = setInterval(() => setNow(read()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// The whole school day from assembly to home time, with the part that is happening now filled in.
// lessons: a week of timetable rows. studentId is only needed to show that student's clubs.
export default function DayStrip({ lessons, studentId }) {
  const { data: plan } = useFetch('/day-plan');
  const { data: clubs } = useFetch('/clubs');
  const { data: films } = useFetch('/films');
  const weekdayNow = new Date().getDay(); // 0 = Sunday
  const [weekday, setWeekday] = useState(weekdayNow || 1);
  const now = useMinuteNow();
  const strip = useRef(null);
  const isToday = weekday === weekdayNow;

  // Moves the strip sideways, not the page, so that the current part is in view.
  useEffect(() => {
    const current = strip.current?.querySelector('.now');
    if (current) strip.current.scrollLeft = current.offsetLeft - strip.current.offsetLeft - 40;
  }, [plan, weekday]);

  if (!plan) return null;

  function describe(part) {
    if (part.period) {
      const lesson = lessons.find((row) => row.weekday === weekday && row.period === part.period);
      if (!lesson) return { kind: 'free', title: 'Free period' };
      return { kind: lesson.kind, title: lesson.subject, detail: lesson.class_name ?? lesson.teacher_name ?? 'No teacher yet' };
    }
    if (!part.isClubs) return { kind: 'break', title: part.title };
    if (weekday === 6) return { kind: 'cinema', title: 'Cinema day', detail: films?.[0]?.title };
    const mine = clubs?.find((club) => club.weekday === weekday && club.members.some((member) => member.id === studentId));
    return { kind: 'club', title: mine?.name ?? 'Clubs', detail: mine?.place ?? 'Gym, sports, drama and more' };
  }

  return (
    <div className="day-strip">
      <div className="picker" role="group" aria-label="Day">
        {DAYS.map((name, index) => <button key={name} aria-pressed={weekday === index + 1} onClick={() => setWeekday(index + 1)}>{name.slice(0, 3)}</button>)}
      </div>
      <ol ref={strip} tabIndex={0} aria-label={`${DAYS[weekday - 1]}, from assembly to home time`}>
        {plan.map((part) => {
          const { kind, title, detail } = describe(part);
          const start = minutesOf(part.start);
          const length = minutesOf(part.end) - start;
          const isNow = isToday && now >= start && now < start + length;
          return (
            <li key={part.start} className={`${kind} ${isNow ? 'now' : ''}`} style={{ '--minutes': length, '--done': isNow ? (now - start) / length : 0 }}>
              <small>{part.start}{isNow && ', now'}</small>
              <strong>{title}</strong>
              {detail && <span>{detail}</span>}
              {['lecture', 'practical', 'activity'].includes(kind) && <em>{kind}</em>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
