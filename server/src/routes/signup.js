// Anyone can add their own school: always on your own computer, and online if ALLOW_SIGNUP=true.
// Online, an email proves that the address is real, and the school is only made when its link is opened.
// On your own computer the school is made at once.
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createDatabase } from '../../db/recreate.js';
import { allowsSignup, isOnOwnComputer, maxSchools } from '../config.js';
import { inSchool, isSchoolCode, query } from '../db.js';
import { makeLink, readLink } from '../emailLinks.js';
import { HttpError } from '../errors.js';
import { canSendMail, sendMail } from '../mail.js';
import { sendLoginCookie } from '../middleware/auth.js';
import { hashPassword } from '../passwords.js';
import { forgetSchoolList, listSchools } from '../schools.js';
import { toEmail, toText } from '../validate.js';

const router = Router();
const PURPOSE = 'start-school';

const isOpen = () => allowsSignup && canSendMail;
router.get('/', (req, res) => res.json({ isOpen: isOpen(), needsEmail: !isOnOwnComputer }));
router.use((req, res, next) => {
  if (!isOpen()) throw new HttpError(403, 'New schools cannot be started here.');
  next();
});

const fewTries = (limit) => rateLimit({ windowMs: 60 * 60 * 1000, limit, skip: () => isOnOwnComputer, message: { error: 'Too many tries. Please wait an hour.' } });

router.post('/', fewTries(5), async (req, res) => {
  const name = toText(req.body?.name, 'School name', 80);
  const email = toEmail(req.body.email);
  const code = await freeCode(name);
  if (isOnOwnComputer) {
    await makeSchool(res, { name, email, code, password: req.body.password });
    return;
  }

  const link = makeLink('/start', PURPOSE, { name, email, code }, 24 * 60);
  // The school's name is left out, because a stranger could use it to send any text to other people.
  await sendMail({
    to: email,
    subject: 'Start your school',
    text: `Hello,\n\nopen this link to choose your password and start your school. It works for 24 hours:\n\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
  });
  res.status(204).end();
});

router.post('/finish', fewTries(20), async (req, res) => {
  await makeSchool(res, { ...readLink(req.body?.token, PURPOSE), password: req.body.password });
});

// Makes an empty school with one admin, who is logged in at once.
async function makeSchool(res, { name, email, code, password }) {
  const passwordHash = await hashPassword(password);
  if ((await listSchools()).includes(code)) throw new HttpError(409, `This school is already there. Log in at /${code}, or start again with another name.`);
  await refuseIfFull();

  await createDatabase(code);
  await inSchool(code, async () => {
    // Online, strangers choose the names, so their schools are not shown on the first page.
    await query('INSERT INTO school (name, is_listed) VALUES (?, ?)', [name, isOnOwnComputer]);
    await query("INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', ?, ?, 'admin')", [email, passwordHash]);
    const [admin] = await query('SELECT * FROM users');
    sendLoginCookie(res, admin);
  });
  forgetSchoolList();
  res.status(201).json({ code });
}

async function refuseIfFull() {
  if ((await listSchools()).length >= maxSchools) throw new HttpError(403, 'This server is full at the moment. Please try again another day.');
}

// "Green Field School" -> greenfieldschool, or greenfieldschool2 if that is taken.
async function freeCode(name) {
  await refuseIfFull();
  const taken = await listSchools();
  const letters = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').replace(/^\d+/, '').slice(0, 24);
  const start = letters.length >= 2 ? letters : 'school';
  for (let number = 1; ; number++) {
    const code = number === 1 ? start : `${start}${number}`;
    if (isSchoolCode(code) && !taken.includes(code)) return code;
  }
}

export default router;
