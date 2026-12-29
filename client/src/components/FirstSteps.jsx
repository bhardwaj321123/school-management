import { Check } from 'lucide-react';
import { Link } from 'react-router';
import { useSchool } from '../SchoolContext.jsx';
import { useFetch } from '../useFetch.js';

// Guides the admin of a new, empty school. It disappears when everything is done.
export default function FirstSteps() {
  const { school } = useSchool();
  const { data } = useFetch('/school/page');
  if (!data) return null;
  const { students, teachers, sections } = data.totals;
  const steps = [
    [students > 0, '/users/import', 'Add your students and parents', 'One Excel file is enough. The classes are made from it.'],
    [teachers > 0, '/users', 'Add your teachers', 'Give each one a subject and classes.'],
    [Boolean(school.tagline || school.about), '/school/edit', 'Make it look like your school', 'Colours, logo and a few words about it.'],
    [Boolean(school.design), '/school/building', 'Build it in 3D', 'Its floors, walls and roof, as they look in real life.'],
  ];
  if (sections > 0 && steps.every(([isDone]) => isDone)) return null;
  return (
    <section className="first-steps panel">
      <h2>Set up {school.name}</h2>
      <ol>
        {steps.map(([isDone, to, title, text]) => (
          <li key={to} className={isDone ? 'done' : ''}>
            <Link to={to}><strong>{isDone && <Check size={20} aria-label="Done" />}{title}</strong><small>{text}</small></Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
