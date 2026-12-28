import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useFetch } from '../useFetch.js';
import Avatar from './Avatar.jsx';

const PAGES = { attendance: '/attendance', marks: '/marks', homework: '/homework', salary: '/salaries', fees: '/fees' };

// The rules behind these are in server/src/warnings.js.
export default function Warnings({ studentId, showNames }) {
  const { data } = useFetch('/warnings');
  const [showAll, setShowAll] = useState(false);
  if (!data) return null;
  const warnings = studentId ? data.filter((warning) => warning.student_id === studentId) : data;
  if (warnings.length === 0) return <p className="all-good">Nothing needs attention right now.</p>;

  return (
    <>
      <ul className="warnings">
        {(showAll ? warnings : warnings.slice(0, 6)).map((warning) => (
          <li key={`${warning.name} ${warning.text}`} className={warning.serious ? 'serious' : ''}>
            <Link to={PAGES[warning.about]}>
              {showNames && warning.student_id ? <Avatar id={warning.student_id} name={warning.name} size={40} /> : <TriangleAlert size={24} aria-hidden />}
              <span>
                {showNames && <strong>{warning.name}{warning.class_name && `, ${warning.class_name}`}</strong>}
                {warning.text}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {warnings.length > 6 && !showAll && <button className="btn btn-outline-dark" onClick={() => setShowAll(true)}>Show all {warnings.length}</button>}
    </>
  );
}
