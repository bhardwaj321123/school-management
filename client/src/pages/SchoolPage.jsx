import { Film, Mail, MapPin, Phone } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import CountUp from '../components/CountUp.jsx';
import Crest from '../components/Crest.jsx';
import LoginForm from '../components/LoginForm.jsx';
import SchoolModel, { DayNight } from '../components/SchoolModel.jsx';
import { formatDate, groupBy } from '../format.js';
import { SCHOOL, serverUrl } from '../school.js';
import { useSchool } from '../SchoolContext.jsx';
import { useDark } from '../theme.js';
import { useFetch } from '../useFetch.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// The school's home page. Visitors see it with the login form; people who are logged in see it from the menu.
export default function SchoolPage() {
  const { user } = useAuth();
  const { school } = useSchool();
  const { data } = useFetch('/school/page');
  const isDark = useDark();
  const [night, setNight] = useState(isDark);
  useEffect(() => { setNight(isDark); }, [isDark]);
  const model = useMemo(() => [{ name: school.name, building: school.building, design: school.design, color: school.main_color }], [school]);
  const isWide = window.innerWidth > 900;
  const Page = user ? 'div' : 'main';

  return (
    <Page className={`school-page ${user ? 'inside' : ''}`}>
      <header className={`school-hero ${night ? 'night' : ''}`}>
        <SchoolModel schools={model} night={night} shift={isWide ? [user ? 0.2 : 0.16, 0.03] : [0, 0]} />
        <div className="school-name">
          <Crest school={school} code={SCHOOL} size={72} />
          <h1><span>Education Management System <b aria-label="for">×</b></span> {school.name}</h1>
          {school.tagline && <p>{school.tagline}</p>}
          {user?.role === 'admin' && <p className="toolbar"><Link className="btn btn-primary" to="/school/building">Edit the building</Link><Link className="btn btn-outline-dark" to="/school/edit">Change this page</Link></p>}
          {!user && <LoginForm />}
        </div>
        <DayNight night={night} onChange={setNight} />
      </header>

      <div className="school-body">
        {(school.about || data) && (
          <section className="school-about">
            {school.about && <div><h2>About {school.name}</h2><p>{school.about}</p></div>}
            {data && data.totals.sections > 0 && (
              <dl>
                <div><dt>classes</dt><dd><CountUp to={data.totals.grades} /></dd></div>
                <div><dt>sections</dt><dd><CountUp to={data.totals.sections} /></dd></div>
                <div><dt>students</dt><dd><CountUp to={data.totals.students} /></dd></div>
                <div><dt>teachers</dt><dd><CountUp to={data.totals.teachers} /></dd></div>
              </dl>
            )}
          </section>
        )}

        {school.cover && <img className="school-photo" src={serverUrl(`/school/cover?${school.cover}`)} alt={`Photo of ${school.name}`} />}
        {data && <SchoolDay plan={data.dayPlan} />}
        {data?.film && (
          <section className="cinema">
            <Film size={44} aria-hidden />
            <div><p>Cinema day, {formatDate(data.film.date)}</p><h2>{data.film.title}</h2>{data.film.about && <p>{data.film.about}</p>}</div>
          </section>
        )}
        {data?.clubs.length > 0 && <ClubWeek clubs={data.clubs} />}

        {(school.address || school.phone || school.email) && (
          <section className="school-contact">
            <h2>Visit or call</h2>
            <address>
              {school.address && <span><MapPin size={20} aria-hidden />{school.address}</span>}
              {school.phone && <a href={`tel:${school.phone.replace(/[^+\d]/g, '')}`}><Phone size={20} aria-hidden />{school.phone}</a>}
              {school.email && <a href={`mailto:${school.email}`}><Mail size={20} aria-hidden />{school.email}</a>}
            </address>
          </section>
        )}
      </div>
    </Page>
  );
}

// The whole day on one line. A wider block is a longer part of the day.
function SchoolDay({ plan }) {
  return (
    <section>
      <h2>A day at school, {plan[0].start} to {plan.at(-1).end}</h2>
      <div className="day-strip">
        <ol tabIndex={0} aria-label="The school day">
          {plan.map((part) => {
            const minutes = (Date.parse(`2000-01-01T${part.end}`) - Date.parse(`2000-01-01T${part.start}`)) / 60_000;
            const kind = part.period ? 'lecture' : part.isClubs ? 'club' : 'break';
            return <li key={part.start} className={kind} style={{ '--minutes': minutes }}><small>{part.start}</small><strong>{part.title ?? `Period ${part.period}`}</strong></li>;
          })}
        </ol>
      </div>
      <p>The seven periods are four lectures, two practicals and one activity, such as sports, gym or drama.</p>
    </section>
  );
}

function ClubWeek({ clubs }) {
  return (
    <section>
      <h2>Clubs after lessons</h2>
      <div className="club-week">
        {Object.entries(groupBy(clubs, 'weekday')).map(([weekday, list]) => (
          <div key={weekday}>
            <h3>{DAYS[weekday - 1]}</h3>
            <ul>{list.map((club) => <li key={club.id}><strong>{club.name}</strong> <small>{club.place}</small></li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}
