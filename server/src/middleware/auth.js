import jwt from 'jsonwebtoken';
import { cookiesNeedHttps } from '../config.js';
import { currentSchool, query } from '../db.js';
import { isDemoSchool } from '../demoMode.js';
import { HttpError } from '../errors.js';
import { canChange, canSeeClass, canSeeStudent } from '../access.js';
import { toId } from '../validate.js';

// Roles that see school work from the staff side, and roles that may create and change it.
export const STAFF = ['admin', 'principal', 'teacher'];
export const EDITORS = ['admin', 'teacher'];

const cookieName = () => `login_${currentSchool()}`; // one per school, so you can be logged in to two
const EIGHT_HOURS = 8 * 60 * 60; // about one school day, in seconds

// httpOnly: JavaScript in the page cannot read the token, so an XSS bug cannot steal it.
// sameSite strict: other websites cannot make the browser send it, which blocks CSRF.
const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: cookiesNeedHttps,
});

export function sendLoginCookie(res, user) {
  const token = jwt.sign({ school: currentSchool(), userId: user.id, version: user.token_version }, process.env.JWT_SECRET, { expiresIn: EIGHT_HOURS });
  res.cookie(cookieName(), token, { ...cookieOptions(), maxAge: EIGHT_HOURS * 1000 });
}

export function clearLoginCookie(res) {
  res.clearCookie(cookieName(), cookieOptions());
}

// Step 1: who is this? Sets req.user.
// The user is read from the database each time, so a deactivated account
// is locked out at once instead of when its token expires.
export async function requireLogin(req, res, next) {
  let token;
  try {
    token = jwt.verify(req.cookies[cookieName()], process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Please log in.');
  }
  // A link from an email is signed with the same secret, but it has a purpose (aud) and is not a login.
  if (token.aud) throw new HttpError(401, 'Please log in.');
  // User 5 of one school is somebody else in another school, so a token only works in its own school.
  if (token.school !== currentSchool()) throw new HttpError(401, 'Please log in.');
  // Changing a password raises token_version, which makes all older tokens useless.
  const [user] = await query(
    'SELECT id, name, email, role FROM users WHERE id = ? AND is_active AND token_version = ?',
    [token.userId, token.version]
  );
  if (!user) throw new HttpError(401, 'Please log in.');
  req.user = user;
  next();
}

// Step 2: is this kind of user allowed to do this? Example: requireRole('admin', 'teacher')
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new HttpError(403, 'Your role is not allowed to do this.');
    }
    next();
  };
}

// For changes that would spoil the public demo for the next visitor, such as a new password.
export function notInDemo(req, res, next) {
  if (isDemoSchool()) throw new HttpError(403, 'This is switched off in the public demo, because every visitor shares these accounts.');
  next();
}

// Step 3: is it THEIR class or student? A teacher must not open another teacher's class.
export async function requireClassAccess(req, res, next) {
  req.classId = toId(req.params.classId);
  await checkClassAccess(req.user, req.classId);
  next();
}

export async function requireStudentAccess(req, res, next) {
  req.studentId = toId(req.params.studentId);
  if (!(await canSeeStudent(req.user, req.studentId))) {
    throw new HttpError(403, 'You do not have access to this student.');
  }
  next();
}

export async function checkClassAccess(user, classId) {
  if (!(await canSeeClass(user, classId))) {
    throw new HttpError(403, 'You do not have access to this class.');
  }
}

// Step 4, for changes: a teacher can only change their own work, not that of the class's other teachers.
export async function checkOwnWork(user, work) {
  if (!(await canChange(user, work))) {
    throw new HttpError(403, 'Only the teacher who added this, or an admin, can change it.');
  }
}
