import { CornerDownLeft, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import { isStaff } from '../roles.js';
import { useFetch } from '../useFetch.js';

// Jumps to any page, class or student. It opens with Ctrl+K, or Command+K on a Mac.
export default function QuickSearch({ pages }) {
  const dialog = useRef(null);
  const [isOpen, setIsOpen] = useState(false);

  const open = () => { dialog.current.showModal(); setIsOpen(true); };
  const close = () => dialog.current.close();

  useEffect(() => {
    const listen = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (dialog.current.open) close();
        else open();
      }
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  return (
    <>
      <button className="quick-button" onClick={open}><Search size={18} aria-hidden /> Search <kbd>{navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl'} K</kbd></button>
      <dialog className="quick" ref={dialog} aria-label="Search" onClose={() => setIsOpen(false)} onClick={(event) => event.target === dialog.current && close()}>
        {isOpen && <Results pages={pages} onDone={close} />}
      </dialog>
    </>
  );
}

function Results({ pages, onDone }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: classes } = useFetch('/classes');
  const { data: students } = useFetch(isStaff(user) ? '/students' : null);
  const [text, setText] = useState('');
  const [place, setPlace] = useState(0);

  const all = [
    ...pages.map(([to, label]) => ({ to, label, kind: 'Page' })),
    ...(classes ?? []).map((row) => ({ to: `/classes/${row.id}`, label: row.name, kind: 'Class' })),
    ...(students ?? []).map((row) => ({ to: `/students/${row.id}`, label: row.name, kind: row.class_name })),
  ];
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const found = all.filter((item) => words.every((word) => `${item.label} ${item.kind}`.toLowerCase().includes(word))).slice(0, 8);

  function go(item) {
    onDone();
    navigate(item.to);
  }

  function handleKey(event) {
    if (event.key === 'Enter' && found[place]) { event.preventDefault(); go(found[place]); }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setPlace((place + (event.key === 'ArrowDown' ? 1 : found.length - 1)) % (found.length || 1));
    }
  }

  return (
    <>
      <input
        autoFocus type="search" aria-label="Search pages, classes and students" placeholder={isStaff(user) ? 'A page, class or student' : 'A page or class'}
        value={text} onChange={(event) => { setText(event.target.value); setPlace(0); }} onKeyDown={handleKey}
      />
      <ul>
        {found.map((item, index) => (
          <li key={item.to}>
            <button className={index === place ? 'on' : ''} onPointerEnter={() => setPlace(index)} onClick={() => go(item)}>
              <strong>{item.label}</strong> <small>{item.kind}</small>{index === place && <CornerDownLeft size={17} aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      {found.length === 0 && <p>Nothing has that name.</p>}
    </>
  );
}
