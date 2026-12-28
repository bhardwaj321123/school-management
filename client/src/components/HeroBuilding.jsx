import { useSchool } from '../SchoolContext.jsx';

// A still picture of the school's 3D model, for the top of the home pages.
export default function HeroBuilding() {
  const { school } = useSchool();
  return <img className="hero-building" src={`/models/${school.building}.webp`} alt="" />;
}
