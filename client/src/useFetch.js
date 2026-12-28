import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { useLive } from './LiveContext.jsx';

// Loads data when a page opens, when `path` changes, and when the server reports a change.
// Pass null as the path to wait, for example until a class is chosen.
export function useFetch(path) {
  const [result, setResult] = useState({ path: null, data: null, error: null });
  const [version, setVersion] = useState(0);
  const { changes } = useLive();
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!path) return;
    let ignore = false; // set when the path changes, so a slow old answer cannot replace a new one
    api(path)
      .then((data) => !ignore && setResult({ path, data, error: null }))
      .catch((error) => !ignore && setResult({ path, data: null, error }));
    return () => {
      ignore = true;
    };
  }, [path, version, changes]);

  // Hide the previous path's data while the new one loads.
  const isCurrent = result.path === path;
  return { data: isCurrent ? result.data : null, error: isCurrent ? result.error : null, reload };
}
