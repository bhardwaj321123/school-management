import bcrypt from 'bcryptjs';
import { HttpError } from './errors.js';
import { toText } from './validate.js';

export function hashPassword(password) {
  const text = toText(password, 'Password', 72); // bcrypt ignores anything after 72 bytes
  if (text.length < 8) throw new HttpError(400, 'Password must have at least 8 characters.');
  return bcrypt.hash(text, 10);
}
