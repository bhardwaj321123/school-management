// Lectures and notes. Teachers add a file, a link, or both, and the class can open them.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { withCanEdit } from '../access.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { announce } from '../live.js';
import { checkClassAccess, checkOwnWork, EDITORS, requireClassAccess, requireRole } from '../middleware/auth.js';
import { deleteFile, keepFileOnlyIfSaved, sendFile, uploadMaterial } from '../uploads.js';
import { toChoice, toId, toText } from '../validate.js';

const router = Router();

router.get('/classes/:classId/materials', requireClassAccess, async (req, res) => {
  const materials = await query(
    `SELECT m.id, m.type, m.subject, m.title, m.link, m.file_name, m.created_at, m.created_by, u.name AS teacher_name
     FROM materials m JOIN users u ON u.id = m.created_by
     WHERE m.class_id = ? ORDER BY m.id DESC`,
    [req.classId]
  );
  res.json(await withCanEdit(req.user, req.classId, materials));
});

router.post(
  '/classes/:classId/materials',
  requireRole(...EDITORS),
  requireClassAccess,
  uploadMaterial,
  async (req, res) => {
    const id = await keepFileOnlyIfSaved(req.file, async () => {
      const type = toChoice(req.body?.type, ['lecture', 'notes'], 'Type');
      const subject = toText(req.body.subject, 'Subject', 50);
      const title = toText(req.body.title, 'Title', 150);
      const link = req.body.link ? toLink(req.body.link) : null;
      if (!link && !req.file) throw new HttpError(400, 'Add a file or a link.');
      const result = await query(
        `INSERT INTO materials (class_id, type, subject, title, link, file_name, stored_name, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.classId, type, subject, title, link, req.file?.originalname ?? null, req.file?.filename ?? null, req.user.id]
      );
      return result.insertId;
    });
    announce(req.classId, `New for ${req.body.subject}: ${req.body.title}`);
    res.status(201).json({ id });
  }
);

router.get('/materials/:materialId/file', async (req, res) => {
  const material = await findMaterial(req);
  if (!material.stored_name) throw new HttpError(404, 'There is no file here.');
  await sendFile(res, material.stored_name, material.file_name);
});

router.delete('/materials/:materialId', requireRole(...EDITORS), async (req, res) => {
  const material = await findMaterial(req);
  await checkOwnWork(req.user, material);
  await query('DELETE FROM materials WHERE id = ?', [material.id]);
  if (material.stored_name) await deleteFile(material.stored_name);
  await log(req.user, `Deleted the ${material.type} “${material.title}”`);
  announce(material.class_id, `Deleted: ${material.title}`);
  res.status(204).end();
});

async function findMaterial(req) {
  const [material] = await query('SELECT * FROM materials WHERE id = ?', [toId(req.params.materialId)]);
  if (!material) throw new HttpError(404, 'Not found.');
  await checkClassAccess(req.user, material.class_id);
  return material;
}

// Only web links: a "javascript:" link would run code when someone clicks it.
function toLink(value) {
  const text = toText(value, 'Link', 500);
  if (!URL.canParse(text) || !['http:', 'https:'].includes(new URL(text).protocol)) {
    throw new HttpError(400, 'The link must start with https:// or http://.');
  }
  return text;
}

export default router;
