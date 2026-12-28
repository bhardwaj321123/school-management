import { Link } from 'react-router';
import { SCHOOL } from '../school.js';
import { useSchool } from '../SchoolContext.jsx';
import Crest from './Crest.jsx';

// The school's name across the top of everyone's home page. It opens the school's own page.
export default function SchoolBanner() {
  const { school } = useSchool();
  return (
    <Link className="school-banner" to="/school">
      <Crest school={school} code={SCHOOL} size={44} />
      <span><strong>{school.name}</strong>{school.tagline && <span>{school.tagline}</span>}</span>
    </Link>
  );
}
