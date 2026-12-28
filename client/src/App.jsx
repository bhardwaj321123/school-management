import { lazy, Suspense, useEffect } from 'react';
import { useAuth } from './AuthContext.jsx';
import SchoolPage from './pages/SchoolPage.jsx';

const loadPages = () => import('./LoggedIn.jsx');
const LoggedIn = lazy(loadPages);

export default function App() {
  const { user } = useAuth();
  // Visitors get the login page first. The other pages load while they type.
  useEffect(() => { if (user === null) loadPages().catch(() => {}); }, [user]);

  if (user === undefined) return null; // still checking the cookie
  if (user === null) return <SchoolPage />;
  return <Suspense fallback={null}><LoggedIn user={user} /></Suspense>;
}
