import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { isDemo } from '../config.js';
import { currentSchool, query } from '../db.js';
import { HttpError } from '../errors.js';
import { emailFromGoogle } from '../google.js';
import { disconnect } from '../live.js';
import { clearLoginCookie, notInDemo, requireLogin, sendLoginCookie } from '../middleware/auth.js';
import { hashPassword } from '../passwords.js';
import { toText } from '../validate.js';

const router = Router();

// Slows down password guessing. A whole school can share one internet address, so there are two limits
// for 15 minutes: 10 failed logins for one account, and 100 for one address.
const failedLogins = (limit, keyGenerator) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  keyGenerator,
  skipSuccessfulRequests: true,
  skip: () => isDemo, // everyone knows the demo's password, and a joker could lock the others out
  message: { error: 'Too many failed logins. Try again in 15 minutes.' },
});
const address = (req) => ipKeyGenerator(req.ip);
const account = (req) => req.user?.email ?? String(req.body?.email ?? '').trim().toLowerCase().slice(0, 150);
const loginLimit = [
  failedLogins(100, address),
  failedLogins(10, (req) => `${address(req)} ${currentSchool()} ${account(req)}`),
];

// Checked when the email is unknown. Otherwise the quicker answer would show which emails exist.
const nobodysHash = bcrypt.hash(randomUUID(), 10);

router.post('/login', loginLimit, async (req, res) => {
  const email = toText(req.body?.email, 'Email', 150);
  const password = toText(req.body?.password, 'Password', 72);

  const [user] = await query('SELECT * FROM users WHERE email = ? AND is_active', [email]);
  const isRightPassword = await bcrypt.compare(password, user?.password_hash ?? (await nobodysHash));
  // The same message for both cases, so nobody can find out which emails exist.
  if (!user || !isRightPassword) throw new HttpError(401, 'Wrong email or password.');

  sendLoginCookie(res, user);
  res.json(publicFields(user));
});

// The login page asks for this to know whether to show the Google button, or the buttons of the public demo.
router.get('/config', (req, res) => res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null, isDemo }));

// Google proves the email address. The account itself must already exist:
// a stranger with a Google account cannot sign up to the school.
router.post('/google', loginLimit, async (req, res) => {
  const email = await emailFromGoogle(toText(req.body?.credential, 'Google credential', 5000));
  const [user] = await query('SELECT * FROM users WHERE email = ? AND is_active', [email]);
  if (!user) throw new HttpError(403, `${email} has no account at this school. Ask the school office to add it.`);

  sendLoginCookie(res, user);
  res.json(publicFields(user));
});

router.post('/logout', (req, res) => {
  clearLoginCookie(res);
  res.status(204).end();
});

router.get('/me', requireLogin, (req, res) => res.json(req.user));

// Changing the password logs out every other device, in case someone else knew the old one.
router.put('/password', requireLogin, notInDemo, loginLimit, async (req, res) => {
  const [user] = await query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  const oldPassword = toText(req.body?.old_password, 'Current password', 72);
  if (!(await bcrypt.compare(oldPassword, user.password_hash))) throw new HttpError(400, 'The current password is wrong.');

  const passwordHash = await hashPassword(req.body.new_password);
  await query('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [passwordHash, user.id]);
  disconnect(user.id);
  sendLoginCookie(res, { ...user, token_version: user.token_version + 1 });
  res.status(204).end();
});

// Never send the whole row: it holds the password hash.
const publicFields = ({ id, name, email, role }) => ({ id, name, email, role });

export default router;
