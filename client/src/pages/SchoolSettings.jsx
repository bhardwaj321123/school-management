import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { shrinkPhoto } from '../shrinkPhoto.js';
import { useBuildingPicture } from '../components/HeroBuilding.jsx';
import FileDrop from '../components/FileDrop.jsx';
import { useSchool } from '../SchoolContext.jsx';
import { applyTheme, STYLES, useDark } from '../theme.js';

// Pairs that look good together: [name, main colour, accent colour].
const PAIRS = [
  ['Peacock and marigold', '#0b5f58', '#ffb938'],
  ['Mulberry and sky', '#8f1d55', '#7fd6f7'],
  ['Ink blue and coral', '#23337a', '#ff9b85'],
  ['Forest and lime', '#1f5130', '#c6e265'],
  ['Brick and butter', '#9a3b1f', '#ffd98a'],
  ['Slate and mint', '#37424f', '#8fe3c0'],
];

export default function SchoolSettings() {
  const { school, reload } = useSchool();
  const [form, setForm] = useState(school);
  const [message, setMessage] = useState(null);

  const isDark = useDark();

  // The whole app shows the new look while you choose. Leaving without saving brings the old look back.
  useEffect(() => { applyTheme(form, isDark); }, [form, isDark]);
  useEffect(() => () => applyTheme(school, isDark), [school, isDark]);

  const set = (changes) => { setForm({ ...form, ...changes }); setMessage(null); };
  const field = (name) => ({ className: 'form-control', name, value: form[name] ?? '', onChange: (event) => set({ [name]: event.target.value }) });

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      await api('/school', { method: 'PUT', body: form });
      await reload();
      setMessage('Saved. Everyone at the school sees it now.');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <>
      <h1>School look and home page</h1>
      <p>These are the name, colours and text of your school’s <Link to="/school">home page</Link>, and of every page after login.</p>
      <div className="columns">
        <form className="panel form-stack" onSubmit={handleSubmit}>
          <h2>Colours and style</h2>
          <div className="pairs">
            {PAIRS.map(([name, main, accent]) => (
              <button key={name} type="button" title={name} aria-label={name} aria-pressed={form.main_color === main && form.accent_color === accent} onClick={() => set({ main_color: main, accent_color: accent })}>
                <i style={{ background: main }} /><i style={{ background: accent }} />
              </button>
            ))}
          </div>
          <div className="toolbar">
            <label>Main colour<input {...field('main_color')} className="form-control form-control-color" type="color" /></label>
            <label>Second colour<input {...field('accent_color')} className="form-control form-control-color" type="color" /></label>
          </div>
          <fieldset className="styles">
            <legend>Style</legend>
            {Object.entries(STYLES).map(([style, text]) => (
              <label key={style} data-style={style}>
                <input type="radio" name="style" value={style} checked={form.style === style} onChange={() => set({ style })} /> {text}
              </label>
            ))}
          </fieldset>

          <h2>Name and text</h2>
          <label>School name<input {...field('name')} required maxLength={80} /></label>
          <label>Short line under the name<input {...field('tagline')} maxLength={120} /></label>
          <label>About the school<textarea {...field('about')} rows={6} maxLength={1500} /></label>
          <label>Address<input {...field('address')} maxLength={200} /></label>
          <label>Phone<input {...field('phone')} type="tel" maxLength={30} /></label>
          <label>Email<input {...field('email')} type="email" maxLength={150} /></label>
          <button className="btn btn-primary">Save</button>
          {message && <p role="status">{message}</p>}
        </form>
        <div>
          <Building />
          <Picture name="logo" title="Logo" text="A square picture looks best." />
          <Picture name="cover" title="Photo on the home page" text="A wide photo of your school, shown under the text about it." />
        </div>
      </div>
    </>
  );
}

function Building() {
  const picture = useBuildingPicture(useSchool().school);
  return (
    <section className="building-card">
      {picture && <img src={picture} alt="Your school’s building" />}
      <h2>Building</h2>
      <p>Choose its shape, floors, walls, roof and what stands around it.</p>
      <Link className="btn btn-primary" to="/school/building">Edit the building</Link>
    </section>
  );
}

function Picture({ name, title, text }) {
  const { school, reload } = useSchool();
  const [error, setError] = useState(null);

  async function send(method, file) {
    try {
      const body = file && new FormData();
      body?.append('file', await shrinkPhoto(file, name === 'logo' ? 400 : 1800));
      await api(`/school/${name}`, { method, body });
      setError(null);
      await reload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <h2>{title}</h2>
      <p>{text}</p>
      <FileDrop accept=".jpg,.jpeg,.png,.webp" onFile={(file) => send('PUT', file)}>{school[name] ? 'Change' : 'Add'} the picture, JPG or PNG up to 5 MB</FileDrop>
      {school[name] && <button className="btn btn-sm btn-outline-dark" onClick={() => send('DELETE')}>Remove picture</button>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
