// Everyone can edit their own profile. The name, email, role and class stay with the admin,
// because report cards and logins depend on them.
import { Router } from 'express';
import { visiblePhotos } from '../access.js';
import { today } from '../dates.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { announceTo } from '../live.js';
import { deleteFile, keepFileOnlyIfSaved, sendFile, uploadPhoto } from '../uploads.js';
import { toDate, toId, toPattern, toText } from '../validate.js';

const router = Router();

router.get('/profile', async (req, res) => {
  const [profile] = await query('SELECT phone, birthday, about FROM users WHERE id = ?', [req.user.id]);
  res.json(profile);
});

router.put('/profile', async (req, res) => {
  const { phone, birthday, about } = req.body ?? {};
  if (phone) toPattern(phone, /^\+?[0-9 -]{7,20}$/, 'The phone number can have digits, spaces and a + at the start.');
  if (birthday && toDate(birthday) >= today()) throw new HttpError(400, 'The birthday must be in the past.');
  await query('UPDATE users SET phone = ?, birthday = ?, about = ? WHERE id = ?', [
    phone || null, birthday || null, about ? toText(about, 'About me', 300) : null, req.user.id,
  ]);
  res.status(204).end();
});

router.put('/profile/photo', uploadPhoto, async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a photo.');
  await keepFileOnlyIfSaved(req.file, () => savePhoto(req.user.id, req.file.filename));
  res.status(204).end();
});

router.delete('/profile/photo', async (req, res) => {
  await savePhoto(req.user.id, null);
  res.status(204).end();
});

async function savePhoto(userId, storedName) {
  const [old] = await query('SELECT photo FROM users WHERE id = ?', [userId]);
  await query('UPDATE users SET photo = ? WHERE id = ?', [storedName, userId]);
  if (old.photo) await deleteFile(old.photo);
  announceTo(userId); // loads the new photo everywhere on the page
}

// Which people have a photo: { "12": "photo-name.jpg" }. The name changes with the photo, so the browser never shows an old one.
router.get('/photos', async (req, res) => {
  res.json(Object.fromEntries((await visiblePhotos(req.user)).map((row) => [row.id, row.photo])));
});

router.get('/photos/:userId', async (req, res) => {
  const id = toId(req.params.userId);
  const found = (await visiblePhotos(req.user)).find((row) => row.id === id);
  if (!found) throw new HttpError(404, 'There is no photo to show.');
  await sendFile(res, found.photo, found.photo);
});

export default router;
