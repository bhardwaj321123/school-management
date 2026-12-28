import { Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import '../model.css';

// The 3D model of one or more schools. The 3D code is large, so it is only loaded on pages that show a model.
// Until it is ready, and on devices without 3D, a picture of the same model is shown.
// focus: the number of the school to fly to. lifted: the storey to look into. shift: see model/stage.js.
export default function SchoolModel({ schools, night = false, focus = null, near = false, lifted = null, intro = true, shift, distance, onFail }) {
  const canvas = useRef(null);
  const stage = useRef(null);
  const [state, setState] = useState('loading');
  const first = useRef({ schools, night, intro, shift, distance });
  const kinds = schools.map((school) => school.building).join(' ');

  useEffect(() => {
    let isGone = false;
    import('../model/stage.js')
      .then(({ createStage }) => {
        if (isGone) return;
        stage.current = createStage(canvas.current, { ...first.current, onReady: () => setState('ready') });
      })
      .catch(() => { setState('failed'); onFail?.(); });
    return () => {
      isGone = true;
      stage.current?.stop();
      stage.current = null;
    };
    // The model is built again only if a school gets another building.
  }, [kinds]);

  const isReady = state === 'ready';
  useEffect(() => { stage.current?.setNight(night); }, [night, isReady]);
  useEffect(() => { if (schools.length > 1 || near) stage.current?.focus(focus, { near }); }, [focus, near, isReady, schools.length]);
  useEffect(() => { stage.current?.lift(lifted); }, [lifted, isReady]);
  useEffect(() => {
    schools.forEach((school, index) => {
      stage.current?.setColor(index, school.color);
      stage.current?.setName(index, school.name);
    });
  }, [schools.map((school) => school.color + school.name).join(), isReady]);

  return (
    <div className={`model ${state}`}>
      {!isReady && <div className="model-picture">{schools.map((school, index) => <img key={index} src={`/models/${school.building}.webp`} alt="" />)}</div>}
      <canvas ref={canvas} role="img" aria-label={`3D model of ${schools.map((school) => school.name).join(' and ')}. Drag it sideways to turn it.`} />
    </div>
  );
}

export function DayNight({ night, onChange }) {
  return (
    <button type="button" className="day-night" aria-pressed={night} onClick={() => onChange(!night)}>
      {night ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />} {night ? 'See it by day' : 'See it at night'}
    </button>
  );
}
