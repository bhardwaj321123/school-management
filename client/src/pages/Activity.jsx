import { useState } from 'react';
import Avatar from '../components/Avatar.jsx';
import Status from '../components/Status.jsx';
import { formatDateTime } from '../format.js';
import { useFetch } from '../useFetch.js';

export default function Activity() {
  const { data, error } = useFetch('/admin/activity');
  const [search, setSearch] = useState('');
  const shown = data?.filter((row) => `${row.name} ${row.text}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <h1>Activity log</h1>
      <p>Edits, deletions and changed marks, newest first. Nobody can change this list. Changes to saved attendance are on the Attendance page.</p>
      <div className="toolbar"><input className="form-control" type="search" aria-label="Search the log" placeholder="Search by person or text" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <Status error={error} data={shown} empty="Nothing here yet." />
      <ul className="log">
        {shown?.map((row) => (
          <li key={row.id} className="with-avatar">
            <Avatar id={row.user_id} name={row.name} size={40} />
            <div>{row.text}<small>{row.name} ({row.role}), {formatDateTime(row.created_at)}</small></div>
          </li>
        ))}
      </ul>
    </>
  );
}
