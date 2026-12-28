import { lazy, Suspense, useEffect } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from './AuthContext.jsx';
import NewPassword from './pages/NewPassword.jsx';
import SchoolPage from './pages/SchoolPage.jsx';

const loadPages = () => import('./LoggedIn.jsx');
const LoggedIn = lazy(loadPages);

export default function App() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  // Visitors get the login page first. The other pages load while they type.
  useEffect(() => { if (user === null) loadPages().catch(() => {}); }, [user]);

  if (pathname === '/new-password') return <NewPassword />;
  if (user === undefined) return null; // still checking the cookie
  if (user === null) return <SchoolPage />;
  return <Suspense fallback={null}><LoggedIn user={user} /></Suspense>;
}
