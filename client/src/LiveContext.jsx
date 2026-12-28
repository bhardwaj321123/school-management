import { createContext, useContext, useEffect, useState } from 'react';
import { serverUrl } from './school.js';
import { useSchool } from './SchoolContext.jsx';

const LiveContext = createContext({ changes: 0, news: [] });
export const useLive = () => useContext(LiveContext);

// Keeps one connection to the server open. Each event means "something changed in your class",
// which makes every useFetch() on the page load again. That is why the race moves by itself.
export function LiveProvider({ children }) {
  const { reload: reloadSchool } = useSchool();
  const [changes, setChanges] = useState(0);
  const [news, setNews] = useState([]); // newest first: { id, text, time }

  useEffect(() => {
    let nextId = 1;
    let wasOpen = false;
    const source = new EventSource(serverUrl('/live')); // reconnects by itself if the connection drops
    // After a break, something may have changed in the meantime.
    source.onopen = () => {
      if (wasOpen) setChanges((count) => count + 1);
      wasOpen = true;
    };
    source.onmessage = (event) => {
      const { message, schoolChanged } = JSON.parse(event.data);
      if (schoolChanged) reloadSchool(); // the admin changed the name or the look
      setChanges((count) => count + 1);
      if (message) {
        const item = { id: nextId++, text: message, time: new Date() };
        setNews((old) => [item, ...old].slice(0, 8));
      }
    };
    return () => source.close();
  }, [reloadSchool]);

  return <LiveContext value={{ changes, news }}>{children}</LiveContext>;
}
