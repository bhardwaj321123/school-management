import { csvLink } from '../csv.js';

// Shows new passwords this one time. The server only keeps their hashes.
export default function NewLogins({ logins, onClose }) {
  const hasClass = logins.some((login) => login.class);
  const columns = [['Name', 'name'], ...(hasClass ? [['Class', 'class'], ['Role', 'role']] : []), ['Login', 'email'], ['Password', 'password']];
  return (
    <section className="panel">
      <h2>{logins.length} accounts created</h2>
      <p>Save these passwords now. They cannot be shown again.</p>
      <div className="toolbar">
        <a className="btn btn-primary" download="new-logins.csv" href={csvLink([columns.map(([title]) => title), ...logins.map((row) => columns.map(([, field]) => row[field]))])}>Download as CSV</a>
        <button className="btn btn-outline-dark" onClick={onClose}>I have saved them</button>
      </div>
      <div className="table-responsive new-logins">
        <table className="table">
          <thead><tr>{columns.map(([title]) => <th key={title}>{title}</th>)}</tr></thead>
          <tbody>
            {logins.map((row) => <tr key={row.email}>{columns.map(([title, field]) => <td key={title}>{field === 'password' ? <code>{row[field]}</code> : row[field]}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </section>
  );
}
