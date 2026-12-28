import { useState } from 'react';
import { api } from '../api.js';

// Used for both new and existing users. An existing user has an id.
export default function UserForm({ user, classes, students, onSaved, onCancel }) {
  const isNew = !user.id;
  const [form, setForm] = useState({
    name: user.name ?? '',
    email: user.email ?? '',
    password: '',
    role: user.role ?? 'student',
    class_id: user.class_id ?? classes[0]?.id ?? '',
    class_ids: user.class_ids ?? [],
    subject: user.subject ?? '',
    student_ids: user.student_ids ?? [],
  });
  const [error, setError] = useState(null);
  const change = (field, value) => setForm({ ...form, [field]: value });

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      await api(isNew ? '/users' : `/users/${user.id}`, { method: isNew ? 'POST' : 'PUT', body: form });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      <h2>{isNew ? 'Add person' : `Edit ${user.name}`}</h2>
      <div className="row">
        <label className="col-md-6 mb-3">Name<input className="form-control" required maxLength={100} value={form.name} onChange={(e) => change('name', e.target.value)} /></label>
        <label className="col-md-6 mb-3">Email<input className="form-control" type="email" required maxLength={150} value={form.email} onChange={(e) => change('email', e.target.value)} /></label>
        <label className="col-md-6 mb-3">
          {isNew ? 'Password (at least 8 characters)' : 'New password (leave empty to keep the old one)'}
          <input className="form-control" type="password" autoComplete="new-password" required={isNew} minLength={8} value={form.password} onChange={(e) => change('password', e.target.value)} />
        </label>
        {isNew && (
          <label className="col-md-6 mb-3">
            Role
            <select className="form-select" value={form.role} onChange={(e) => change('role', e.target.value)}>
              <option>student</option>
              <option>parent</option>
              <option>teacher</option>
              <option>principal</option>
              <option>admin</option>
            </select>
          </label>
        )}
        {form.role === 'student' && (
          <label className="col-md-6 mb-3">
            Class
            <select className="form-select" required value={form.class_id} onChange={(e) => change('class_id', Number(e.target.value))}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
      </div>
      {form.role === 'teacher' && (
        <label className="mb-3">Subject<input className="form-control" required maxLength={50} value={form.subject} onChange={(e) => change('subject', e.target.value)} /></label>
      )}
      {form.role === 'teacher' && <CheckList title="Classes" items={classes} selected={form.class_ids} onChange={(ids) => change('class_ids', ids)} />}
      {form.role === 'parent' && <CheckList title="Children" items={students} selected={form.student_ids} onChange={(ids) => change('student_ids', ids)} />}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="d-flex gap-2">
        <button className="btn btn-primary">Save person</button>
        <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function CheckList({ title, items, selected, onChange }) {
  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const [search, setSearch] = useState('');
  const isLong = items.length > 40;
  // A long list shows the chosen ones, and the others once you search.
  const shown = isLong
    ? items.filter((item) => selected.includes(item.id) || (search.length > 1 && item.name.toLowerCase().includes(search.toLowerCase())))
    : items;
  return (
    <fieldset className="mb-3">
      <legend className="fs-6">{title}</legend>
      {isLong && <input className="form-control mb-2" type="search" aria-label={`Search ${title}`} placeholder="Type a name to find and add" value={search} onChange={(e) => setSearch(e.target.value)} />}
      {shown.map((item) => (
        <label className="form-check form-check-inline" key={item.id}>
          <input className="form-check-input" type="checkbox" checked={selected.includes(item.id)} onChange={() => toggle(item.id)} />
          {item.name}
        </label>
      ))}
    </fieldset>
  );
}
