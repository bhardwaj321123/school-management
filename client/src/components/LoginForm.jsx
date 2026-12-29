import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

const ROLES = ['student', 'parent', 'teacher', 'principal', 'admin'];

// The password form, or one button for each role if this server is the public demo.
export default function LoginForm() {
  const [config, setConfig] = useState(null);
  useEffect(() => { api('/auth/config').then(setConfig).catch(() => {}); }, []); // the password form works without it
  const [hasForgotten, setHasForgotten] = useState(false);
  if (hasForgotten) return <ForgotPassword canSendMail={config?.canResetPassword} isInLog={config?.showsMailInLog} onBack={() => setHasForgotten(false)} />;
  return config?.isDemo ? <DemoLogin /> : <PasswordLogin googleClientId={config?.googleClientId} onForgot={() => setHasForgotten(true)} />;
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

function PasswordLogin({ googleClientId, onForgot }) {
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
      <button type="button" className="btn btn-link" onClick={onForgot}>Forgot your password?</button>
      {googleClientId && <GoogleButton clientId={googleClientId} onCredential={(credential) => tryLogin(() => loginWithGoogle(credential))} />}
    </form>
  );
}

function ForgotPassword({ canSendMail, isInLog, onBack }) {
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      const { email } = Object.fromEntries(new FormData(event.currentTarget));
      await api('/auth/forgot', { method: 'POST', body: { email } });
      setMessage(isInLog
        ? `Emails are not set up on this computer. If ${email} has an account here, the link is in the server's window or log file.`
        : `If ${email} has an account here, a link is on its way. It works for 30 minutes. Look in the spam folder too.`);
    } catch (err) {
      setMessage(err.message);
    }
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <h2>New password</h2>
      {canSendMail && !message && (
        <>
          <label>Your email<input className="form-control" type="email" name="email" autoComplete="username" required autoFocus /></label>
          <button className="btn btn-primary">Send me a link</button>
        </>
      )}
      {message && <p role="status">{message}</p>}
      <p>{canSendMail ? 'Your login ends with .local? Then the school office gives you a new password.' : 'Please ask the school office. An admin can give you a new password.'}</p>
      <button type="button" className="btn btn-link" onClick={onBack}>Back to the login</button>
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
