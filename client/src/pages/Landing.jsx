import { ArrowRight, Plus, Search } from 'lucide-react';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import Crest from '../components/Crest.jsx';
import SchoolModel, { DayNight } from '../components/SchoolModel.jsx';
import { CHOICES } from '../model/designs.js';
import { applyTheme, themeOf } from '../theme.js';
import '../landing.css';

const MOST_MODELS = 2; // more buildings than this would be slow on a phone
const asModel = (school) => ({ name: school.name, building: school.building, design: school.design, color: school.main_color });

// The home page of the software: find your school, or see what the software does.
export default function Landing() {
  const [schools, setSchools] = useState(null);
  const [failed, setFailed] = useState(false);
  const [night, setNight] = useState(false);
  const [canStart, setCanStart] = useState(false); // only on a server where visitors may add a school

  useEffect(() => {
    fetch('/api/signup').then((response) => response.json()).then(({ isOpen }) => setCanStart(Boolean(isOpen))).catch(() => {});
    applyTheme();
    document.title = 'Education Management System';
    fetch('/api/schools').then((response) => (response.ok ? response.json() : Promise.reject())).then(setSchools).catch(() => setFailed(true));
  }, []);

  return (
    <main className={`landing ${night ? 'night' : ''}`}>
      <Finder schools={schools} failed={failed} canStart={canStart} night={night} onNight={setNight} />
      <LookInside />
      <Views />
      <MakeItYours />
      <footer className="landing-end">
        <h2>Ready to go in?</h2>
        {canStart && <a className="landing-button" href="/start">Add a new school</a>}
        <a className="landing-button" href="#find" onClick={() => document.getElementById('school-search')?.focus({ preventScroll: true })}>Find your school</a>
      </footer>
    </main>
  );
}

// The search. While you type or move through the list, the camera flies to that school.
function Finder({ schools, failed, canStart, night, onNight }) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState(null); // the row that is pointed at
  const [leaving, setLeaving] = useState(null);
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const found = schools?.filter((school) => words.every((word) => `${school.name} ${school.tagline ?? ''} ${school.address ?? ''}`.toLowerCase().includes(word))) ?? [];
  const chosen = leaving ?? picked ?? (words.length && found.length === 1 ? found[0] : null);
  const shown = schools?.slice(0, MOST_MODELS) ?? [];
  const place = shown.indexOf(chosen);

  function open(school) {
    if (leaving) return;
    setLeaving(school);
    setTimeout(() => window.location.assign(`/${school.code}`), window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1000);
  }

  function handleKey(event) {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !found.length) return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    setPicked(found[(found.indexOf(picked) + step + found.length) % found.length] ?? found[0]);
  }

  // Coming back with the browser's Back button shows the page as it was, so the way out is taken back.
  useEffect(() => {
    const back = (event) => { if (event.persisted) setLeaving(null); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  return (
    <section className="finder" id="find">
      {shown.length > 0 && <SchoolModel schools={shown.map(asModel)} night={night} focus={place === -1 ? null : place} near={Boolean(leaving)} shift={[0, 0.22 + 0.05 * Math.max(0, Math.min(5, schools.length) - 2)]} />}
      <div className="finder-text">
        <p className="wordmark">Education Management System</p>
        <h1>Find your school</h1>
        <form role="search" onSubmit={(event) => { event.preventDefault(); const school = picked ?? found[0]; if (school) open(school); }}>
          <Search size={24} aria-hidden />
          <input
            id="school-search" type="search" autoComplete="off" placeholder="Type the school’s name" aria-label="School name"
            value={text} onChange={(event) => { setText(event.target.value); setPicked(null); }} onKeyDown={handleKey}
          />
        </form>
        {failed && <p role="alert">The schools could not be loaded. Reload the page to try again.</p>}
        {schools && found.length === 0 && <p role="status">{schools.length ? `No school matches “${text}”. Check the spelling, or ask your school for its link.` : 'No school has been added yet.'}</p>}
        <ul onPointerLeave={() => setPicked(null)}>
          <AnimatePresence initial={false} mode="popLayout">
            {found.slice(0, 5).map((school) => (
              <motion.li key={school.code} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <a
                  className="themed" style={themeOf(school, night)} data-style={school.style} href={`/${school.code}`} aria-current={school === chosen}
                  onPointerEnter={() => setPicked(school)} onFocus={() => setPicked(school)}
                  onClick={(event) => { if (event.metaKey || event.ctrlKey) return; event.preventDefault(); open(school); }}
                >
                  <Crest school={school} code={school.code} size={36} />
                  <span><strong>{school.name}</strong>{school.tagline && <small>{school.tagline}</small>}</span>
                  <ArrowRight size={20} aria-hidden />
                </a>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {canStart && <a className="add-school" href="/start"><Plus size={22} aria-hidden />Add a new school</a>}
      </div>
      <DayNight night={night} onChange={onNight} />
      <AnimatePresence>
        {leaving && <motion.div className="curtain" style={themeOf(leaving)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55, duration: 0.4 }} />}
      </AnimatePresence>
    </section>
  );
}

// Scrolling takes the building apart, one storey for each thing the software does.
const STOREY_TEXTS = [
  ['Attendance in a minute', 'Tap the names of those who are away. Parents see it on their phone at once, and every later change needs a reason.'],
  ['Quizzes with a clock', 'Teachers write a quiz or import it. Students answer against the time, on screen or with a photo of their paper.'],
  ['Parents in the picture', 'Marks, homework, remarks and a private chat with each teacher. A warning comes before a small problem grows.'],
  ['The office in control', 'Fees with receipts, timetables without clashes, rules for who may edit what and when, and a log of every change.'],
];
function LookInside() {
  const box = useRef(null);
  const [part, setPart] = useState(-1);
  const { scrollYProgress } = useScroll({ target: box, offset: ['start start', 'end end'] });
  useMotionValueEvent(scrollYProgress, 'change', (progress) => setPart(Math.min(3, Math.floor(progress * 5) - 1)));
  const storey = part < 0 ? null : 3 - part; // from the top storey down

  return (
    <section className="inside-look" ref={box}>
      <div className="inside-stick">
        <SchoolModel schools={[{ name: 'Your school', building: 'redbrick', color: '#1f5fa8' }]} lifted={storey} intro={false} shift={window.innerWidth > 900 ? [0.17, 0.05] : [0, -0.1]} />
        <div className="inside-text">
          <AnimatePresence mode="wait">
            <motion.div key={part} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -24 }} transition={{ duration: 0.28 }}>
              {part < 0
                ? <><h2>Take a look inside</h2><p>Scroll to lift the roof.</p></>
                : <><h2>{STOREY_TEXTS[part][0]}</h2><p>{STOREY_TEXTS[part][1]}</p></>}
            </motion.div>
          </AnimatePresence>
          <div className="inside-steps" aria-hidden>{STOREY_TEXTS.map((_, index) => <i key={index} className={index === part ? 'on' : ''} />)}</div>
        </div>
      </div>
    </section>
  );
}

const VIEWS = [
  ['student', 'Student', 'Today’s lessons, homework with its due date, timed quizzes and marks that show progress.'],
  ['parent', 'Parent', 'How each child is doing, and a direct line to every teacher.'],
  ['teacher', 'Teacher', 'The day’s classes, the register, and work that waits to be marked.'],
  ['principal', 'Principal', 'Which classes are full, which teachers are in, and what needs attention.'],
  ['admin', 'Admin', 'Accounts, timetables, rules and the look of the school.'],
];
function Views() {
  const [view, setView] = useState('student');
  const text = VIEWS.find(([name]) => name === view)[2];
  return (
    <section className="views">
      <h2>One school, five views</h2>
      <div className="views-tabs" role="tablist" aria-label="Who is looking">
        {VIEWS.map(([name, label]) => (
          <button key={name} role="tab" id={`tab-${name}`} aria-controls="view-panel" aria-selected={name === view} onClick={() => setView(name)}>
            {name === view && <motion.span layoutId="view-marker" />}<b>{label}</b>
          </button>
        ))}
      </div>
      <div role="tabpanel" id="view-panel" aria-labelledby={`tab-${view}`}>
        <p>{text}</p>
        <div className="views-screen">
          <AnimatePresence initial={false}>
            <motion.img key={view} src={`/views/${view}.webp`} width="1440" height="900" loading="lazy" alt={`The ${view}’s home page`} initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} />
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const COLORS = ['#8c2531', '#0c3470', '#1f5130', '#5b2a6e', '#b4541a', '#0f6b6b'];
function MakeItYours() {
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[1]);
  const [design, setDesign] = useState({ shape: 'hall', floors: 3, wall: 'paint', windows: 'arched', roof: 'tiles', tower: 'clock' });
  const change = (part) => (event) => setDesign({ ...design, [part]: event.currentTarget.value });
  const [night, setNight] = useState(false);
  return (
    <section className={`yours ${night ? 'night' : ''}`} style={themeOf({ main_color: color, accent_color: '#ffffff' }, night)}>
      <div className="yours-text">
        <h2>Put your name on it</h2>
        <p>Every school has its own colours, logo, address and data. Try it here. The building editor in the app can do much more.</p>
        <label>Your school’s name<input type="text" maxLength={26} placeholder="Your school" value={name} onChange={(event) => setName(event.target.value)} /></label>
        <div className="yours-colors" role="group" aria-label="School colour">
          {COLORS.map((one) => <button key={one} style={{ background: one }} aria-label={`Colour ${one}`} aria-pressed={one === color} onClick={() => setColor(one)} />)}
        </div>
        {[['shape', 'Building'], ['roof', 'Roof'], ['wall', 'Walls']].map(([part, title]) => (
          <div key={part} className="yours-buildings" role="group" aria-label={title}>
            {Object.entries(CHOICES[part]).map(([value, label]) => <button key={value} value={value} aria-pressed={value === design[part]} onClick={change(part)}>{label}</button>)}
          </div>
        ))}
        <DayNight night={night} onChange={setNight} />
      </div>
      <SchoolModel schools={[{ name: name.trim() || 'Your school', building: 'redbrick', design, color }]} night={night} />
    </section>
  );
}
