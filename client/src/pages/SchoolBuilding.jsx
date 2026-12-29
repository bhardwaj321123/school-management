import { Dices, Minus, Plus, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api } from '../api.js';
import SchoolModel, { DayNight } from '../components/SchoolModel.jsx';
import { BAYS, CHOICES, designOf, FLOORS, surprise, SWITCHES } from '../model/designs.js';
import { useSchool } from '../SchoolContext.jsx';

const TABS = { shape: 'Shape', walls: 'Walls', roof: 'Roof', grounds: 'Grounds' };
const PAINTS = ['#efd9b4', '#f6f1e7', '#d9e4dc', '#f0c9a8', '#c9d8e6', '#e7b9b0', '#b9c7a6'];
const TRIMS = ['#eeeae2', '#ffffff', '#d8c8a8', '#8b8f94', '#5a3a2a'];
const TILES = ['#9c4a32', '#5b6470', '#3f6b5e', '#7a3b3b', '#35506e'];

// The building editor. Every choice changes the 3D model at once; the school sees it after saving.
// A click on the model opens the part that was clicked.
export default function SchoolBuilding() {
  const { school, reload } = useSchool();
  const saved = useMemo(() => designOf(school), [school]);
  const [design, setDesign] = useState(saved);
  const [tab, setTab] = useState('shape');
  const [night, setNight] = useState(false);
  const [message, setMessage] = useState(null);
  const model = useMemo(() => [{ name: school.name, building: design.shape === 'courtyard' ? 'courtyard' : 'redbrick', design, color: school.main_color }], [school, design]);
  const isChanged = JSON.stringify(design) !== JSON.stringify(saved);

  const set = (changes) => { setDesign({ ...design, ...changes }); setMessage(null); };
  const choice = (part, title) => <Choice title={title} options={CHOICES[part]} value={design[part]} onChange={(value) => set({ [part]: value })} />;
  const color = (part, title, colors) => <Colors title={title} colors={colors} value={design[part]} onChange={(value) => set({ [part]: value })} />;

  async function save() {
    try {
      await api('/school/building', { method: 'PUT', body: { design } });
      await reload();
      setMessage('Saved. Everyone at the school sees the new building.');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <>
      <h1>School building</h1>
      <div className="editor">
        <div className={`editor-view ${night ? 'night' : ''}`}>
          <SchoolModel schools={model} night={night} intro={false} onPick={setTab} onFail={() => setMessage('This browser cannot show 3D, so you see an older picture. Your choices can still be saved.')} />
          <DayNight night={night} onChange={setNight} />
        </div>

        <div className="editor-panel">
          <div className="editor-tabs" role="tablist" aria-label="Part of the building">
            {Object.entries(TABS).map(([name, label]) => <button key={name} role="tab" aria-selected={name === tab} onClick={() => setTab(name)}>{label}</button>)}
          </div>

          <div className="editor-choices" role="tabpanel" aria-label={TABS[tab]}>
            {tab === 'shape' && (
              <>
                {choice('shape', 'Shape')}
                <Stepper title="Floors" range={FLOORS} value={design.floors} onChange={(floors) => set({ floors })} />
                {design.shape !== 'courtyard' && <Stepper title="Rooms along the front" range={BAYS} value={design.bays} onChange={(bays) => set({ bays })} />}
                {choice('tower', 'Tower')}
              </>
            )}
            {tab === 'walls' && (
              <>
                {choice('wall', 'Walls')}
                {design.wall === 'paint' && color('paintColor', 'Paint', PAINTS)}
                {choice('windows', 'Windows')}
                {color('trimColor', 'Edges and columns', TRIMS)}
              </>
            )}
            {tab === 'roof' && (
              <>
                {choice('roof', 'Roof')}
                {(design.roof === 'tiles' || design.tower !== 'none') && color('tilesColor', 'Tiles', TILES)}
                <Switch title={SWITCHES.solar} value={design.solar} onChange={(solar) => set({ solar })} />
              </>
            )}
            {tab === 'grounds' && (
              <>
                {choice('trees', 'Trees')}
                {['court', 'bus', 'flag'].map((name) => <Switch key={name} title={SWITCHES[name]} value={design[name]} onChange={(value) => set({ [name]: value })} />)}
              </>
            )}
          </div>

          <div className="editor-end">
            <button className="btn btn-primary" onClick={save} disabled={!isChanged}>Save building</button>
            <button className="btn btn-outline-dark" onClick={() => set(surprise())}><Dices size={20} aria-hidden /> Surprise me</button>
            {isChanged && <button className="btn btn-link" onClick={() => set(saved)}><RotateCcw size={18} aria-hidden /> Undo all</button>}
            {message && <p role="status">{message}</p>}
          </div>
        </div>
      </div>
      <p>Drag the building to turn it, or click on its walls, roof or garden to change that part. The doors and the flag take your school’s main colour.</p>
    </>
  );
}

function Choice({ title, options, value, onChange }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="picker">
        {Object.entries(options).map(([name, label]) => <button key={name} aria-pressed={name === value} onClick={() => onChange(name)}>{label}</button>)}
      </div>
    </fieldset>
  );
}

function Colors({ title, colors, value, onChange }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="swatches">
        {colors.map((color) => <button key={color} style={{ background: color }} aria-label={`${title} ${color}`} aria-pressed={color === value} onClick={() => onChange(color)} />)}
        <label title="Any other colour"><input type="color" aria-label={`${title}: any other colour`} value={value} onChange={(event) => onChange(event.target.value)} /><Plus size={20} aria-hidden /></label>
      </div>
    </fieldset>
  );
}

function Stepper({ title, range: [least, most], value, onChange }) {
  return (
    <div className="editor-row">
      <span>{title}</span>
      <button className="icon-button" aria-label={`Fewer: ${title}`} disabled={value <= least} onClick={() => onChange(value - 1)}><Minus size={20} /></button>
      <output>{value}</output>
      <button className="icon-button" aria-label={`More: ${title}`} disabled={value >= most} onClick={() => onChange(value + 1)}><Plus size={20} /></button>
    </div>
  );
}

function Switch({ title, value, onChange }) {
  return <label className="editor-row"><span>{title}</span><input className="switch" type="checkbox" role="switch" checked={value} onChange={(event) => onChange(event.target.checked)} /></label>;
}
