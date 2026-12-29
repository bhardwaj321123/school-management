// The school's own name, look and home page. Everyone can read it, also before logging in.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { toDesign } from '../buildingDesign.js';
import { today } from '../dates.js';
import { query } from '../db.js';
import { isDemoSchool } from '../demoMode.js';
import { HttpError } from '../errors.js';
import { announceToAll } from '../live.js';
import { requireLogin, requireRole } from '../middleware/auth.js';
import { readSchool } from '../schools.js';
import { DAY_PLAN } from '../timetable.js';
import { deleteFile, keepFileOnlyIfSaved, sendFile, uploadPhoto } from '../uploads.js';
import { toChoice, toPattern, toText } from '../validate.js';

const router = Router();
const PICTURES = ['logo', 'cover'];

router.get('/school', async (req, res) => res.json(await readSchool()));

// The home page also shows what the school offers. Only totals and club names: nothing about a person.
router.get('/school/page', async (req, res) => {
  const [totals] = await query(
    `SELECT (SELECT COUNT(DISTINCT grade) FROM classes) AS grades, (SELECT COUNT(*) FROM classes) AS sections,
            (SELECT COUNT(*) FROM users WHERE role = 'student' AND is_active) AS students,
            (SELECT COUNT(*) FROM users WHERE role = 'teacher' AND is_active) AS teachers`
  );
  const clubs = await query('SELECT id, name, weekday, place FROM clubs ORDER BY weekday, name');
  const [film] = await query('SELECT date, title, about FROM films WHERE date >= ? ORDER BY date LIMIT 1', [today()]);
  res.json({ totals, clubs, film: film ?? null, dayPlan: DAY_PLAN });
});

router.get('/school/:picture', async (req, res) => {
  const picture = toChoice(req.params.picture, PICTURES, 'Picture');
  const school = await readSchool();
  if (!school[picture]) throw new HttpError(404, 'There is no picture here.');
  await sendFile(res, school[picture], school[picture]);
});

const onlyAdmin = [requireLogin, requireRole('admin')];

router.put('/school', onlyAdmin, async (req, res) => {
  const body = req.body ?? {};
  const optional = (name, label, length) => (body[name] ? toText(body[name], label, length) : null);
  const changes = {
    name: toText(body.name, 'Name', 80),
    tagline: optional('tagline', 'Short line', 120),
    about: optional('about', 'About', 1500),
    address: optional('address', 'Address', 200),
    phone: optional('phone', 'Phone', 30),
    email: optional('email', 'Email', 150),
    main_color: toColor(body.main_color),
    accent_color: toColor(body.accent_color),
    style: toChoice(body.style, ['classic', 'soft', 'modern'], 'Style'),
  };
  // The name and texts are the first thing the next visitor sees, so in the public demo only the look can change.
  const look = ['main_color', 'accent_color', 'style'];
  if (isDemoSchool()) for (const column of Object.keys(changes)) if (!look.includes(column)) delete changes[column];

  await query(`UPDATE school SET ${Object.keys(changes).map((column) => `${column} = ?`).join(', ')}`, Object.values(changes));
  await log(req.user, 'Changed the school’s name, look or home page');
  announceToAll(null, { schoolChanged: true }); // open pages change their colours at once
  res.status(204).end();
});

// `building` is the ready-made building that comes closest. Its picture is shown on devices without 3D.
router.put('/school/building', onlyAdmin, async (req, res) => {
  const design = toDesign(req.body?.design);
  await query('UPDATE school SET building = ?, design = ?', [design.shape === 'courtyard' ? 'courtyard' : 'redbrick', JSON.stringify(design)]);
  await log(req.user, 'Changed the school’s 3D building');
  announceToAll(null, { schoolChanged: true });
  res.status(204).end();
});

router.put('/school/:picture', onlyAdmin, uploadPhoto, async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a picture.');
  await keepFileOnlyIfSaved(req.file, () => savePicture(req.params.picture, req.file.filename));
  res.status(204).end();
});

router.delete('/school/:picture', onlyAdmin, async (req, res) => {
  await savePicture(req.params.picture, null);
  res.status(204).end();
});

async function savePicture(name, storedName) {
  const picture = toChoice(name, PICTURES, 'Picture'); // also makes it safe to use as a column name
  const old = (await readSchool())[picture];
  await query(`UPDATE school SET ${picture} = ?`, [storedName]);
  if (old) await deleteFile(old);
  announceToAll(null, { schoolChanged: true });
}

const toColor = (value) => toPattern(value, /^#[0-9a-f]{6}$/i, 'A colour must look like #0b5f58.').toLowerCase();

export default router;
