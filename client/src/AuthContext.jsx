import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

// Gives every component the logged-in user through useAuth().
export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still checking, null = logged out

  // After a page refresh, ask the server who the cookie belongs to.
  useEffect(() => {
    api('/auth/me')
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  // A login lasts 8 hours. When it ends, or the account is switched off, the login page appears.
  useEffect(() => {
    const showLogin = () => setUser(null);
    window.addEventListener('logged-out', showLogin);
    return () => window.removeEventListener('logged-out', showLogin);
  }, []);

  async function login(email, password) {
    setUser(await api('/auth/login', { method: 'POST', body: { email, password } }));
  }

  async function loginWithGoogle(credential) {
    setUser(await api('/auth/google', { method: 'POST', body: { credential } }));
  }

  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
  }

  return <AuthContext value={{ user, login, loginWithGoogle, logout }}>{children}</AuthContext>;
}

export const useAuth = () => useContext(AuthContext);
