import { useState } from 'react';
import { api } from '../api.js';
import Crest from '../components/Crest.jsx';
import { SCHOOL } from '../school.js';
import { useSchool } from '../SchoolContext.jsx';

// The link in the email leads here: /school1/new-password#...
export default function NewPassword() {
  const { school } = useSchool();
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      const { password } = Object.fromEntries(new FormData(event.currentTarget));
      await api('/auth/new-password', { method: 'POST', body: { password, token: window.location.hash.slice(1) } });
      window.location.assign(`/${SCHOOL}`); // logged in already
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="start">
      <Crest school={school} code={SCHOOL} size={64} />
      <h1>Choose a new password</h1>
      <p>For your account at {school.name}. All other devices are logged out.</p>
      <form className="login-form" onSubmit={handleSubmit}>
        <label>New password, at least 8 characters<input className="form-control" type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={72} autoFocus /></label>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <button className="btn btn-primary">Save and log in</button>
        <a href={`/${SCHOOL}`}>Back to the login page</a>
      </form>
    </main>
  );
}
