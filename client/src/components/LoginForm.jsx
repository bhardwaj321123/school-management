import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

const ROLES = ['student', 'parent', 'teacher', 'principal', 'admin'];

// The password form, or one button for each role if this server is the public demo.
export default function LoginForm() {
  const [config, setConfig] = useState(null);
  useEffect(() => { api('/auth/config').then(setConfig).catch(() => {}); }, []); // the password form works without it
  return config?.isDemo ? <DemoLogin /> : <PasswordLogin googleClientId={config?.googleClientId} />;
}

function DemoLogin() {
  const { login } = useAuth();
  const [error, setError] = useState(null);
  return (
    <div className="login-form demo-login">
      <h2>Look around as</h2>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {ROLES.map((role) => (
        <button key={role} type="button" className="btn btn-primary" onClick={() => login(`${role}@school.test`, 'password123').catch((err) => setError(err.message))}>
          {role[0].toUpperCase() + role.slice(1)}
        </button>
      ))}
      <p>All people here are made up, and every visitor shares them. The data starts fresh every few hours.</p>
    </div>
  );
}

function PasswordLogin({ googleClientId }) {
  const { login, loginWithGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);

  async function tryLogin(action) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="login-form" id="login" onSubmit={(event) => { event.preventDefault(); tryLogin(() => login(email, password)); }}>
      <h2>Log in</h2>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <label>
        Email
        <input className="form-control" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Password
        <input className="form-control" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <button className="btn btn-primary">Log in</button>
      {googleClientId && <GoogleButton clientId={googleClientId} onCredential={(credential) => tryLogin(() => loginWithGoogle(credential))} />}
    </form>
  );
}

// Google draws this button itself. It appears only if the server has a GOOGLE_CLIENT_ID.
function GoogleButton({ clientId, onCredential }) {
  const box = useRef(null);
  const latest = useRef(onCredential);
  useEffect(() => { latest.current = onCredential; });

  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: ({ credential }) => latest.current(credential),
      });
      if (box.current) window.google.accounts.id.renderButton(box.current, { size: 'large', width: 320 });
    };
    document.head.append(script);
  }, [clientId]);

  return <div ref={box} />;
}
