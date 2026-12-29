import { useEffect, useState } from 'react';

async function send(path, body) {
  const response = await fetch(`/api/signup${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'The server could not be reached.');
  return data;
}

// /start adds a school. On your own computer it is made at once.
// Online it asks for an email first, and the link in that email leads back here, with a # part.
export default function StartSchool() {
  const token = window.location.hash.slice(1);
  const [server, setServer] = useState(null);
  useEffect(() => {
    document.title = 'Add a school';
    fetch('/api/signup').then((response) => response.json()).then(setServer).catch(() => setServer({ isOpen: false }));
  }, []);

  if (!server) return null;
  return (
    <main className="start">
      {!server.isOpen && <><h1>New schools cannot be added here</h1><p>The person who runs this server has turned it off.</p><p><a href="/">See all schools</a></p></>}
      {server.isOpen && token && <ChoosePassword token={token} />}
      {server.isOpen && !token && (server.needsEmail ? <AskForLink /> : <AddAtOnce />)}
    </main>
  );
}

function AddAtOnce() {
  const [code, setCode] = useState(null);
  if (code) return <Ready code={code} />;
  return (
    <>
      <h1>Add a new school</h1>
      <p>You get an empty school with its own address, colours and people. You will be its admin.</p>
      <Form button="Add the school" onSubmit={async (values) => setCode((await send('', values)).code)}>
        <label>School name<input className="form-control" name="name" required autoFocus maxLength={80} /></label>
        <label>Your email, for the login<input className="form-control" type="email" name="email" autoComplete="email" required maxLength={150} /></label>
        <label>Password, at least 8 characters<input className="form-control" type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
      </Form>
      <p><a href="/">Back to all schools</a></p>
    </>
  );
}

function AskForLink() {
  const [sentTo, setSentTo] = useState(null);
  if (sentTo) return <><h1>Look in your mailbox</h1><p>We sent a link to {sentTo}. Open it to choose your password. If it is not there in a few minutes, look in the spam folder.</p></>;
  return (
    <>
      <h1>Add a new school</h1>
      <p>You get an empty school with its own address, colours and people. This is a test version, so please do not enter details of real children.</p>
      <Form button="Send me the link" onSubmit={async (values) => { await send('', values); setSentTo(values.email); }}>
        <label>School name<input className="form-control" name="name" required maxLength={80} /></label>
        <label>Your email<input className="form-control" type="email" name="email" autoComplete="email" required maxLength={150} /></label>
      </Form>
      <p><a href="/">See the demo schools first</a></p>
    </>
  );
}

function ChoosePassword({ token }) {
  const [code, setCode] = useState(null);
  if (code) return <Ready code={code} />;
  return (
    <>
      <h1>Choose your password</h1>
      <p>You will be the admin of your school. Making it takes a few seconds.</p>
      <Form button="Make my school" onSubmit={async ({ password }) => setCode((await send('/finish', { token, password })).code)}>
        <label>Password, at least 8 characters<input className="form-control" type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
      </Form>
    </>
  );
}

function Ready({ code }) {
  const address = `${window.location.origin}/${code}`;
  return (
    <>
      <h1>Your school is ready</h1>
      <p>This is its address. Save it, and give it to your teachers, students and parents:</p>
      <p className="big-line"><a href={`/${code}`}>{address}</a></p>
      <a className="btn btn-primary" href={`/${code}`}>Go to your school</a>
    </>
  );
}

function Form({ button, onSubmit, children }) {
  const [error, setError] = useState(null);
  const [isBusy, setIsBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setIsBusy(true);
    setError(null);
    await onSubmit(values).catch((err) => setError(err.message));
    setIsBusy(false);
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      {children}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <button className="btn btn-primary" disabled={isBusy}>{isBusy ? 'One moment…' : button}</button>
    </form>
  );
}
