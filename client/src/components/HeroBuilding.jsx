import { useEffect, useState } from 'react';
import { useSchool } from '../SchoolContext.jsx';

// A still picture of the school's 3D model, for the top of the home pages.
export default function HeroBuilding() {
  const picture = useBuildingPicture(useSchool().school);
  return picture && <img className="hero-building" key={picture} src={picture} alt="" />;
}

// The two ready-made buildings have a picture file. A building that was changed in the editor is drawn here.
export function useBuildingPicture(school) {
  const [drawn, setDrawn] = useState(null);
  const file = `/models/${school.building}.webp`;
  useEffect(() => {
    if (!school.design) return undefined;
    let isGone = false;
    import('../model/picture.js').then(({ pictureOf }) => pictureOf(school)).catch(() => file).then((address) => { if (!isGone) setDrawn(address); });
    return () => { isGone = true; };
  }, [school]);
  return school.design ? drawn : file;
}
