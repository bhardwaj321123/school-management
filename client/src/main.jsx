import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { BrowserRouter } from 'react-router';
import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/source-serif-4';
import 'bootstrap/dist/css/bootstrap.min.css';
import './material.css';
import './styles.css';
import App from './App.jsx';
import { AuthProvider } from './AuthContext.jsx';
import { startRipples } from './ripple.js';
import { SCHOOL } from './school.js';
import { SchoolProvider } from './SchoolContext.jsx';
import { startSmoothScroll } from './smoothScroll.js';

const Landing = lazy(() => import('./pages/Landing.jsx'));
const StartSchool = lazy(() => import('./pages/StartSchool.jsx'));

startRipples();
startSmoothScroll();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* "user" turns animations off for people who ask their device for less motion. */}
    <MotionConfig reducedMotion="user">
      {SCHOOL === 'start' && <Suspense fallback={null}><StartSchool /></Suspense>}
      {SCHOOL && SCHOOL !== 'start' && (
        <BrowserRouter basename={`/${SCHOOL}`}>
          <SchoolProvider>
            <AuthProvider>
              <App />
            </AuthProvider>
          </SchoolProvider>
        </BrowserRouter>
      )}
      {!SCHOOL && <Suspense fallback={null}><Landing /></Suspense>}
    </MotionConfig>
  </StrictMode>
);
