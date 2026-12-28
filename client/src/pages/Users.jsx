import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import Status from '../components/Status.jsx';
import { useFetch } from '../useFetch.js';
import UserForm from './UserForm.jsx';

export default function Users() {
  const { user: me } = useAuth();
  const users = useFetch('/users');
  const classes = useFetch('/classes');
  const [editing, setEditing] = useState(null); // null = closed, {} = new user, or the user being edited
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [limit, setLimit] = useState(40); // drawing hundreds of people at once is slow

  if (!users.data || !classes.data) {
    return <Status error={users.error ?? classes.error} data={null} />;
  }

  const className = (id) => classes.data.find((c) => c.id === id)?.name;
  const userName = (id) => users.data.find((u) => u.id === id)?.name;

  function describeLinks(user) {
    if (user.role === 'student') return className(user.class_id);
    if (user.role === 'teacher') return `${user.subject}: ` + user.class_ids.map(className).join(', ');
    if (user.role === 'parent') return `of ${user.student_ids.map(userName).join(', ') || 'nobody yet'}`;
    return '';
  }

  const words = search.toLowerCase();
  const shown = users.data.filter(
    (user) => (role === 'all' || user.role === role) && `${user.name} ${user.email}`.toLowerCase().includes(words)
  );

  async function toggleActive(user) {
    try {
      await api(`/users/${user.id}/active`, { method: 'PUT', body: { is_active: !user.is_active } });
      setError(null);
      users.reload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <h1>Accounts</h1>
      {editing ? (
        <UserForm
          key={editing.id ?? 'new'}
          user={editing}
          classes={classes.data}
          students={users.data.filter((u) => u.role === 'student')}
          onSaved={() => { setEditing(null); users.reload(); }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <div className="toolbar">
          <button className="btn btn-primary" onClick={() => setEditing({})}>Add person</button>
          <Link className="btn btn-outline-dark" to="/users/import">Add the school from a file</Link>
        </div>
      )}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="toolbar">
        <input className="form-control" type="search" aria-label="Search people" placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="picker" role="group" aria-label="Role">
          {['all', 'student', 'parent', 'teacher', 'principal', 'admin'].map((name) => (
            <button key={name} aria-pressed={role === name} onClick={() => setRole(name)}>{name}</button>
          ))}
        </div>
      </div>
      {shown.length === 0 && <p className="text-secondary">Nobody matches this search.</p>}
      <ul className="people">
        {shown.slice(0, limit).map((user) => (
          <li key={user.id} className={user.is_active ? '' : 'inactive'}>
            <Avatar id={user.id} name={user.name} />
            <div>
              <strong>{user.name}{!user.is_active && ' (inactive)'}</strong>
              <small>{user.role}{describeLinks(user) && `, ${describeLinks(user)}`}</small>
              <small>{user.email}{user.phone && `, ${user.phone}`}</small>
            </div>
            <span>
              <button className="btn btn-sm btn-outline-dark" onClick={() => setEditing(user)}>Edit</button>
              {user.id !== me.id && (
                <button className="btn btn-sm btn-outline-dark" onClick={() => toggleActive(user)}>
                  {user.is_active ? 'Deactivate' : 'Activate'}
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {shown.length > limit && <button className="btn btn-outline-dark" onClick={() => setLimit(limit + 100)}>Show more ({shown.length - limit} left)</button>}
    </>
  );
}
