// Settings that depend on where the app runs. They come from server/.env, or from the host's settings page.
const {
  HOST, JWT_SECRET, NODE_ENV, COOKIE_SECURE, REQUESTS_PER_MINUTE, MAX_UPLOAD_MB, MAX_PHOTO_MEGAPIXELS,
  ALLOW_SIGNUP, MAX_SCHOOLS, STORE_FILES, MAX_SCHOOL_MB,
} = process.env;

const isProduction = NODE_ENV === 'production';

// "Secure" cookies are only sent over HTTPS, so on a plain http://localhost they would never arrive.
export const cookiesNeedHttps = COOKIE_SECURE ? COOKIE_SECURE === 'true' : isProduction;

export const requestsPerMinute = Number(REQUESTS_PER_MINUTE) || 3000; // from one address, which can be a whole school
export const maxUploadMegabytes = Number(MAX_UPLOAD_MB) || Infinity; // for a host with a small disk

// Reading marks from a photo needs about 10 MB of memory for each megapixel.
export const maxPhotoMegapixels = Number(MAX_PHOTO_MEGAPIXELS) || 25;

// True if only this computer can open the app, as in .env.example. Then nobody has to prove who they are by email.
export const isOnOwnComputer = !isProduction && ['127.0.0.1', 'localhost'].includes(HOST);

// Visitors can add their own school. The limits keep a free database from filling up.
export const allowsSignup = ALLOW_SIGNUP ? ALLOW_SIGNUP === 'true' : isOnOwnComputer;
export const maxSchools = Number(MAX_SCHOOLS) || 25;
export const storesFilesInDatabase = STORE_FILES === 'database';
export const maxSchoolMegabytes = Number(MAX_SCHOOL_MB) || 150;

// The address of the app, for links in emails. It is never taken from the request, because a stranger can fake that
// and get the link sent to a site of their own. Render sets RENDER_EXTERNAL_URL by itself.
export const publicUrl = () =>
  (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT || 4000}`).replace(/\/+$/, '');

// Anyone who knows the secret can log in as anyone, so an easy one must never go online.
export function whySecretIsUnsafe() {
  if (!JWT_SECRET) return 'JWT_SECRET is missing.';
  if (JWT_SECRET === 'change-me' || JWT_SECRET.length < 32) return 'JWT_SECRET is too easy to guess.';
  return null;
}
