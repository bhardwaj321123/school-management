// Links in emails that prove who is asking, such as the one for a new password.
// The link holds a signed text, so nothing has to be stored. Nobody can make one without the server's secret.
import jwt from 'jsonwebtoken';
import { publicUrl } from './config.js';
import { HttpError } from './errors.js';

export function makeLink(page, purpose, content, minutes) {
  const token = jwt.sign(content, process.env.JWT_SECRET, { audience: purpose, expiresIn: minutes * 60 });
  // The part after # is not sent to any server, so it does not appear in the logs of a host.
  return `${publicUrl()}${page}#${token}`;
}

// The purpose is checked too. Otherwise a login cookie or a link for something else would also work here.
export function readLink(token, purpose) {
  try {
    return jwt.verify(String(token), process.env.JWT_SECRET, { audience: purpose });
  } catch {
    throw new HttpError(400, 'This link is too old or not complete. Please ask for a new one.');
  }
}
