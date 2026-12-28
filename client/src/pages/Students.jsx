import { useState } from 'react';
import { Link } from 'react-router';
import Avatar from '../components/Avatar.jsx';
import Status from '../components/Status.jsx';
import { useFetch } from '../useFetch.js';

export default function Students() {
  const { data, error } = useFetch('/students');
  const [search, setSearch] = useState('');
  const shown = data?.filter((student) => `${student.name} ${student.class_name}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <h1>Students</h1>
      <p>Open a student to see the report card and write a remark.</p>
      <div className="toolbar"><input className="form-control" type="search" aria-label="Search students" placeholder="Search by name or class" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <Status error={error} data={shown} empty="No students found." />
      <ul className="people">
        {shown?.map((student) => (
          <li key={student.id}>
            <Avatar id={student.id} name={student.name} />
            <div><strong>{student.name}</strong><small>{student.class_name}</small></div>
            <Link className="btn btn-sm btn-outline-dark" to={`/students/${student.id}`}>Report card</Link>
          </li>
        ))}
      </ul>
    </>
  );
}
