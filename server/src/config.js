// Settings that depend on where the app runs. They come from server/.env, or from the host's settings page.
const { JWT_SECRET, NODE_ENV, COOKIE_SECURE, DEMO_MODE, REQUESTS_PER_MINUTE, MAX_UPLOAD_MB, MAX_PHOTO_MEGAPIXELS } = process.env;

const isProduction = NODE_ENV === 'production';

// A public site that anyone may try, with the two demo schools. See demo.js.
export const isDemo = DEMO_MODE === 'true';

// "Secure" cookies are only sent over HTTPS, so on a plain http://localhost they would never arrive.
export const cookiesNeedHttps = COOKIE_SECURE ? COOKIE_SECURE === 'true' : isProduction;

export const requestsPerMinute = Number(REQUESTS_PER_MINUTE) || 3000; // from one address, which can be a whole school
export const maxUploadMegabytes = Number(MAX_UPLOAD_MB) || Infinity; // for a host with a small disk

// Reading marks from a photo needs about 10 MB of memory for each megapixel.
export const maxPhotoMegapixels = Number(MAX_PHOTO_MEGAPIXELS) || 25;

// Anyone who knows the secret can log in as anyone, so an easy one must never go online.
export function whySecretIsUnsafe() {
  if (!JWT_SECRET) return 'JWT_SECRET is missing.';
  if (JWT_SECRET === 'change-me' || JWT_SECRET.length < 32) return 'JWT_SECRET is too easy to guess.';
  return null;
}
