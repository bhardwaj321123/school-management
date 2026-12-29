import { ArrowRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { designOf } from '../model/designs.js';
import SchoolModel from '../components/SchoolModel.jsx';
import Status from '../components/Status.jsx';
import { groupBy } from '../format.js';
import { useSchool } from '../SchoolContext.jsx';
import { useFetch } from '../useFetch.js';

// The parts of the school, from the ground up. A building with fewer or more floors shares them out. Little ones do not climb stairs.
const STOREYS = [
  ['Pre-primary', ['Nursery', 'LKG', 'UKG']],
  ['Primary', ['1', '2', '3', '4', '5']],
  ['Middle school', ['6', '7', '8']],
  ['Senior school', ['9', '10', '11', '12']],
];

// The school as a building. Pointing at a storey opens it in the 3D model; choosing a class shows its sections.
export default function Classes() {
  const { user } = useAuth();
  const { school } = useSchool();
  const { data: classes, error, reload } = useFetch('/classes');
  const [openGrade, setOpenGrade] = useState(() => sessionStorage.getItem('openGrade'));
  const [storey, setStorey] = useState(null);
  const model = useMemo(() => [{ name: school.name, building: school.building, design: school.design, color: school.main_color }], [school]);
  const { floors } = designOf(school);
  if (!classes?.length) return <Status error={error} data={classes} empty="You have no classes yet." />;
  if (user.role === 'student') return <Navigate to={`/classes/${classes[0].id}`} replace />;

  const byGrade = groupBy(classes, 'grade');

  function toggle(grade) {
    const next = grade === openGrade ? null : grade;
    sessionStorage.setItem('openGrade', next ?? '');
    setOpenGrade(next);
  }

  return (
    <>
      <h1>Classes</h1>
      <p>Choose a class to see its sections. Each storey of the building opens as you point at it.</p>
      {user.role === 'admin' && <NewSection onAdded={reload} />}
      <div className="building">
        <ol className="storeys" onPointerLeave={() => setStorey(null)}>
          {STOREYS.map(([name, all], index) => {
            const grades = all.filter((grade) => byGrade[grade]);
            if (grades.length === 0) return null;
            return (
              <li key={name} className={storey === index ? 'on' : ''} onPointerEnter={() => setStorey(index)} onFocus={() => setStorey(index)}>
                <h2>{name}</h2>
                <div>
                  {grades.map((grade) => (
                    <button key={grade} aria-expanded={grade === openGrade} onClick={() => toggle(grade)}>{grade}</button>
                  ))}
                </div>
                <AnimatePresence initial={false}>
                  {grades.includes(openGrade) && (
                    <motion.div key={openGrade} className="sections" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                      {byGrade[openGrade].map((schoolClass) => (
                        <Link key={schoolClass.id} to={`/classes/${schoolClass.id}`}>
                          Section <strong>{schoolClass.section}</strong>{schoolClass.stream && <small>{schoolClass.stream}</small>}<ArrowRight size={18} aria-hidden />
                        </Link>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ol>
        <SchoolModel schools={model} lifted={storey === null ? null : Math.round((storey * (floors - 1)) / 3)} intro={false} />
      </div>
    </>
  );
}

function NewSection({ onAdded }) {
  const { data: grades } = useFetch('/classes/grades');
  const [message, setMessage] = useState(null);

  async function add(event) {
    event.preventDefault();
    try {
      const { name } = await api('/classes', { method: 'POST', body: Object.fromEntries(new FormData(event.currentTarget)) });
      setMessage(`${name} is added.`);
      onAdded();
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <form className="inline-form" onSubmit={add}>
      <label>Class<select className="form-select" name="grade">{grades?.map((grade) => <option key={grade}>{grade}</option>)}</select></label>
      <label>Section<select className="form-select" name="section" defaultValue="C">{[...'ABCDEFGH'].map((letter) => <option key={letter}>{letter}</option>)}</select></label>
      <button className="btn btn-primary">Add section</button>
      {message && <span role="status">{message}</span>}
    </form>
  );
}
