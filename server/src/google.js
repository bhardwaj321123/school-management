// Google sign-in. Google's button gives the browser a signed token ("credential").
// This checks the signature and that the token was made for THIS app.
import { HttpError } from './errors.js';

let client;

export async function emailFromGoogle(credential) {
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience) throw new HttpError(404, 'Google sign-in is not set up.');

  if (!client) {
    // Loaded only when it is needed, because the package is large and most schools do not use it.
    const { OAuth2Client } = await import('google-auth-library');
    client = new OAuth2Client();
  }
  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'Google could not confirm this sign-in. Please try again.');
  }
  if (!payload.email_verified) throw new HttpError(401, 'This Google email address is not verified.');
  return payload.email;
}
