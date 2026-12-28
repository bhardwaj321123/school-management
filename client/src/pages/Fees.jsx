import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import FeeSheet from '../components/FeeSheet.jsx';
import { StudentPicker } from '../components/Picker.jsx';
import Status from '../components/Status.jsx';
import { csvLink } from '../csv.js';
import { formatMoney, plural, today } from '../format.js';
import { isLeader } from '../roles.js';
import { useFetch } from '../useFetch.js';

export default function Fees() {
  const { user } = useAuth();
  if (isLeader(user)) return <SchoolFees isAdmin={user.role === 'admin'} />;
  return <><h1>Fees</h1><StudentPicker>{(student) => <FeeSheet student={student} />}</StudentPicker></>;
}

const FILTERS = {
  overdue: ['Overdue', (row) => Number(row.overdue) > 0],
  owes: ['Not fully paid', (row) => Number(row.owed) > 0],
  all: ['Everyone', () => true],
};
const sum = (rows, field) => rows.reduce((total, row) => total + Number(row[field]), 0);

function SchoolFees({ isAdmin }) {
  const { data, error, reload } = useFetch('/fees');
  const [isAsking, setIsAsking] = useState(false);
  const [filter, setFilter] = useState('overdue');
  const [className, setClassName] = useState(null); // null = the whole school
  const [search, setSearch] = useState('');
  if (!data) return <Status error={error} data={null} />;

  const { students } = data;
  const classes = Object.entries(Object.groupBy(students, (row) => row.class_name));
  const shown = students.filter((row) =>
    FILTERS[filter][1](row) && (!className || row.class_name === className) && row.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <h1>Fees</h1>
      {isAdmin && (isAsking
        ? <NewFee onClose={() => setIsAsking(false)} onSaved={reload} />
        : <p><button className="btn btn-primary" onClick={() => setIsAsking(true)}>Ask for a fee</button></p>)}

      {students.length === 0 ? <p className="text-secondary">No fee has been asked for yet.</p> : (
        <>
          <div className="facts">
            <div><strong>{formatMoney(data.paid_this_month)}</strong>received this month</div>
            <div><strong>{formatMoney(sum(students, 'owed'))}</strong>still to come</div>
            <div><strong>{formatMoney(sum(students, 'overdue'))}</strong>of that is overdue, from {plural(students.filter(FILTERS.overdue[1]).length, 'student')}</div>
          </div>

          <h2 className="space-above">By class</h2>
          <p className="fee-key"><i className="paid" /> paid <i className="overdue" /> overdue <i /> not due yet. Choose a class to see its students.</p>
          <div className="fee-classes">
            {classes.map(([name, rows]) => {
              const share = (field) => `${(sum(rows, field) / sum(rows, 'asked')) * 100 || 0}%`;
              return (
                <button key={name} aria-pressed={name === className} onClick={() => setClassName(name === className ? null : name)}>
                  <span><strong>{name}</strong> <small>{sum(rows, 'owed') > 0 ? `${formatMoney(sum(rows, 'owed'))} to come` : 'all paid'}</small></span>
                  <span className="fee-bar"><i className="paid" style={{ width: share('paid') }} /><i className="overdue" style={{ width: share('overdue') }} /></span>
                </button>
              );
            })}
          </div>

          <h2 className="space-above">{className ?? 'All classes'}</h2>
          <div className="toolbar">
            <div className="picker" role="group" aria-label="Which students">
              {Object.entries(FILTERS).map(([name, [label]]) => <button key={name} aria-pressed={name === filter} onClick={() => setFilter(name)}>{label}</button>)}
            </div>
            <input className="form-control" type="search" aria-label="Search students" placeholder="Search by name" value={search} onChange={(event) => setSearch(event.target.value)} />
            <a className="btn btn-outline-dark" download={`fees-${today()}.csv`} href={csvLink([['Student', 'Class', 'Asked', 'Paid', 'Still owed', 'Overdue'], ...shown.map((row) => [row.name, row.class_name, row.asked, row.paid, row.owed, row.overdue])])}>Download this list</a>
          </div>
          <Status data={shown} empty="Nobody. That is good news." />
          <ul className="people">
            {shown.slice(0, 60).map((row) => (
              <li key={row.id}>
                <Avatar id={row.id} name={row.name} />
                <div>
                  <strong>{row.name}</strong>
                  <small>{row.class_name}, {Number(row.owed) > 0 ? `${formatMoney(row.owed)} to pay` : 'all paid'}{Number(row.overdue) > 0 && <b className="danger">, {formatMoney(row.overdue)} overdue</b>}</small>
                </div>
                <Link className="btn btn-sm btn-outline-dark" to={`/fees/${row.id}`}>Open fees</Link>
              </li>
            ))}
          </ul>
          {shown.length > 60 && <p>These are the first 60 of {shown.length}. Choose a class or search for a name.</p>}
        </>
      )}
    </>
  );
}

function NewFee({ onClose, onSaved }) {
  const { data: classes } = useFetch('/classes');
  const [chosen, setChosen] = useState([]);
  const [message, setMessage] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  if (!classes) return null;
  const all = classes.map((row) => row.id);
  const toggle = (id) => setChosen(chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id]);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setIsSaving(true);
    try {
      const { count } = await api('/fees', { method: 'POST', body: { ...form, class_ids: chosen } });
      setMessage(`${plural(count, 'student')} now ${count === 1 ? 'has' : 'have'} this fee.`);
      onSaved();
    } catch (err) {
      setMessage(err.message);
    }
    setIsSaving(false);
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      <div className="panel-head"><h2>Ask for a fee</h2><button type="button" className="btn btn-outline-dark btn-sm" onClick={onClose}>Close</button></div>
      <div className="row">
        <label className="col-md-6 mb-3">What for<input className="form-control" name="title" required maxLength={100} placeholder="Tuition, April to June" /></label>
        <label className="col-md-3 mb-3">Amount for each student (₹)<input className="form-control" name="amount" type="number" min="0.01" step="0.01" required /></label>
        <label className="col-md-3 mb-3">Pay until<input className="form-control" name="due_date" type="date" required /></label>
      </div>
      <p>For which classes?</p>
      <div className="picker" role="group" aria-label="Classes">
        <button type="button" aria-pressed={chosen.length === all.length} onClick={() => setChosen(chosen.length === all.length ? [] : all)}>All</button>
        {classes.map((row) => <button key={row.id} type="button" aria-pressed={chosen.includes(row.id)} onClick={() => toggle(row.id)}>{row.name.replace('Class ', '')}</button>)}
      </div>
      <button className="btn btn-primary" disabled={isSaving || chosen.length === 0}>Ask {chosen.length} {chosen.length === 1 ? 'class' : 'classes'}</button>
      {message && <p role="status" className="mt-3 mb-0">{message}</p>}
    </form>
  );
}
