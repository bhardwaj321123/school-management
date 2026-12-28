// Shows an error, a loading message, or an "empty" message. Shows nothing once there is data.
export default function Status({ error, data, empty }) {
  if (error) return <div className="alert alert-danger" role="alert">{error.message}</div>;
  if (!data) return <p className="text-secondary">Loading…</p>;
  if (data.length === 0) return <p className="text-secondary">{empty}</p>;
  return null;
}
