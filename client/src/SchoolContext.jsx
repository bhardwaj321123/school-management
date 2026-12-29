import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';
import { showTabIcon } from './schoolIcon.js';
import { applyTheme, useDark } from './theme.js';

const SchoolContext = createContext(null);

// Loads the school's name and look before anything else is shown. useSchool() gives { school, reload }.
export function SchoolProvider({ children }) {
  const [school, setSchool] = useState(null);
  const [error, setError] = useState(null);
  const isDark = useDark();

  const reload = useCallback(() => api('/school').then(setSchool).catch(setError), []);
  useEffect(() => { reload(); }, [reload]);

  useEffect(() => {
    if (school) applyTheme(school, isDark);
  }, [school, isDark]);

  useEffect(() => {
    if (!school) return;
    document.title = school.name;
    showTabIcon(school);
  }, [school]);

  if (!school && error) {
    return (
      <main className="start">
        <h1>{error.status === 404 ? 'There is no school at this address' : 'The school could not be opened'}</h1>
        <p>{error.status === 404 ? 'Check the link you were given, or pick a school from the list.' : error.message}</p>
        <a className="btn btn-dark" href="/">See all schools</a>
      </main>
    );
  }
  return school && <SchoolContext value={{ school, reload }}>{children}</SchoolContext>;
}

export const useSchool = () => useContext(SchoolContext);
