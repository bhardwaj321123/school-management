import { lettersOf } from '../schoolIcon.js';

// The school's logo, or its first letters until a logo is added.
export default function Crest({ school, code, size = 56 }) {
  if (school.logo) return <img className="crest" src={`/api/${code}/school/logo?${school.logo}`} alt="" width={size} height={size} />;
  return (
    <svg className="crest" width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path d="M4 3h40v21c0 11-8 17.5-20 21C12 41.5 4 35 4 24z" fill="var(--accent)" />
      <text x="24" y="29" textAnchor="middle" fontSize="18" fontWeight="700" fill="var(--on-accent)" fontFamily="var(--display)">{lettersOf(school.name)}</text>
    </svg>
  );
}
