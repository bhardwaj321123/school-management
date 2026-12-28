import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import FileDrop from '../components/FileDrop.jsx';
import Status from '../components/Status.jsx';
import { today } from '../format.js';
import { usePhoto } from '../PhotoContext.jsx';
import { useFetch } from '../useFetch.js';
import { shrinkPhoto } from '../shrinkPhoto.js';

export default function Account() {
  const { user } = useAuth();
  return (
    <>
      <h1>Your profile</h1>
      <div className="columns">
        <div><Photo user={user} /><Details /></div>
        <Password />
      </div>
    </>
  );
}

function Photo({ user }) {
  const hasPhoto = Boolean(usePhoto(user.id));
  const [message, setMessage] = useState(null);

  // The new photo then shows everywhere by itself: the server tells this page to load it.
  async function send(method, file) {
    try {
      const body = file && new FormData();
      body?.append('file', await shrinkPhoto(file, 600));
      await api('/profile/photo', { method, body });
      setMessage(file ? 'Your photo is saved.' : 'Your photo is removed.');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <section className="profile-photo">
      <Avatar id={user.id} name={user.name} size={150} />
      <div>
        <h2>{user.name}</h2>
        <p>{user.role}, {user.email}</p>
        <FileDrop accept=".jpg,.jpeg,.png,.webp" onFile={(file) => send('PUT', file)}>{hasPhoto ? 'Change your photo' : 'Add your photo'}, JPG or PNG up to 5 MB</FileDrop>
        {hasPhoto && <button className="btn btn-sm btn-outline-dark" onClick={() => send('DELETE')}>Remove photo</button>}
        {message && <p role="status">{message}</p>}
      </div>
    </section>
  );
}

function Details() {
  const { data, error } = useFetch('/profile');
  const [message, setMessage] = useState(null);
  if (!data) return <Status error={error} data={data} />;

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      await api('/profile', { method: 'PUT', body: Object.fromEntries(new FormData(event.currentTarget)) });
      setMessage('Your profile is saved.');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <form className="panel form-stack" onSubmit={handleSubmit}>
      <h2>About you</h2>
      <label>About me, shown to your class<textarea className="form-control" name="about" rows={3} maxLength={300} defaultValue={data.about ?? ''} /></label>
      <label>Phone, shown to the school admin only<input className="form-control" type="tel" name="phone" maxLength={20} defaultValue={data.phone ?? ''} /></label>
      <label>Birthday, shown to nobody else<input className="form-control" type="date" name="birthday" max={today()} defaultValue={data.birthday ?? ''} /></label>
      <button className="btn btn-primary">Save profile</button>
      {message && <p role="status">{message}</p>}
      <p>To change your name, email or class, ask the school admin.</p>
    </form>
  );
}

function Password() {
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await api('/auth/password', { method: 'PUT', body: Object.fromEntries(new FormData(form)) });
      form.reset();
      setMessage('Your password is changed. Other devices are logged out.');
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <form className="panel form-stack" onSubmit={handleSubmit}>
      <h2>Change your password</h2>
      <label>Current password<input className="form-control" type="password" name="old_password" autoComplete="current-password" required /></label>
      <label>New password, at least 8 characters<input className="form-control" type="password" name="new_password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
      <button className="btn btn-primary">Change password</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
