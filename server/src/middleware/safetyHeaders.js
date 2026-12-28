// Tells the browser what this site may do, so that a mistake elsewhere does less harm.
import { cookiesNeedHttps } from '../config.js';

const GOOGLE = 'https://accounts.google.com/gsi/'; // the Google sign-in button

// Only our own scripts run. Even if someone managed to put a <script> into a page, the browser would ignore it.
const CONTENT_RULES = [
  "default-src 'self'",
  `script-src 'self' ${GOOGLE}client`,
  `style-src 'self' 'unsafe-inline' ${GOOGLE}style`, // React sets style="..." for bars and colours
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  `connect-src 'self' ${GOOGLE}`,
  `frame-src ${GOOGLE}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

export function safetyHeaders(req, res, next) {
  res.set({
    'X-Content-Type-Options': 'nosniff', // the browser must believe our file types instead of guessing
    'X-Frame-Options': 'SAMEORIGIN', // no other site may show the app in a frame
    'Referrer-Policy': 'same-origin', // other sites do not learn which page a visitor came from
  });
  // Uploaded files are left out, because the rules would stop some browsers from showing a PDF.
  if (!req.path.startsWith('/api')) res.set('Content-Security-Policy', CONTENT_RULES);
  if (cookiesNeedHttps) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
}
