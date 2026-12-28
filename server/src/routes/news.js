// The news feed: what staff write, together with new homework, quizzes, lessons and marks.
import { Router } from 'express';
import { log } from '../activityLog.js';
import { visibleClasses } from '../access.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { announce, announceToAll } from '../live.js';
import { checkClassAccess, requireRole, STAFF } from '../middleware/auth.js';
import { deleteFile, keepFileOnlyIfSaved, sendFile, uploadPhoto } from '../uploads.js';
import { toChoice, toId, toText } from '../validate.js';

const router = Router();
const FEED_LENGTH = 40;

// Each part of the feed that comes from school work: the topic, the table, and the title to show.
const SCHOOL_WORK = [
  ['homework', 'homework', 'x.title'],
  ['quiz', 'quizzes', 'x.title'],
  ['lesson', 'materials', "CONCAT(x.subject, ': ', x.title)"],
  ['marks', 'exams', "CONCAT(x.subject, ', ', x.title)"],
];

router.get('/news', async (req, res) => {
  const classIds = (await visibleClasses(req.user)).map((schoolClass) => schoolClass.id);
  const inMyClasses = classIds.length ? `x.class_id IN (${classIds.map(() => '?').join(', ')})` : 'FALSE';

  const written = await query(
    `SELECT x.id, x.topic, x.title, x.text, x.photo IS NOT NULL AS has_photo, x.created_at, x.author_id,
            u.name AS author_name, u.role AS author_role, c.name AS class_name,
            (SELECT COUNT(*) FROM news_likes WHERE news_id = x.id) AS likes,
            EXISTS (SELECT 1 FROM news_likes WHERE news_id = x.id AND user_id = ?) AS liked
     FROM news x
     JOIN users u ON u.id = x.author_id
     LEFT JOIN classes c ON c.id = x.class_id
     WHERE x.class_id IS NULL OR ${inMyClasses}
     ORDER BY x.created_at DESC LIMIT ${FEED_LENGTH}`,
    [req.user.id, ...classIds]
  );
  const work = await Promise.all(
    SCHOOL_WORK.map(([topic, table, title]) =>
      query(
        `SELECT '${topic}' AS topic, x.id, ${title} AS title, x.created_at, x.created_by AS author_id,
                u.name AS author_name, u.role AS author_role, c.name AS class_name
         FROM ${table} x JOIN users u ON u.id = x.created_by JOIN classes c ON c.id = x.class_id
         WHERE ${inMyClasses} ORDER BY x.created_at DESC, x.id DESC LIMIT ${FEED_LENGTH}`,
        classIds
      )
    )
  );
  const feed = [...written.map((item) => ({ ...item, has_photo: Boolean(item.has_photo), liked: Boolean(item.liked) })), ...work.flat()];
  feed.sort((a, b) => b.created_at - a.created_at);
  res.json(feed);
});

// Teachers write for their own classes. The principal and admin can also write for the whole school.
router.post('/news', requireRole(...STAFF), uploadPhoto, async (req, res) => {
  const post = await keepFileOnlyIfSaved(req.file, async () => {
    const classId = req.body?.class_id ? toId(req.body.class_id) : null;
    if (classId) await checkClassAccess(req.user, classId);
    else if (req.user.role === 'teacher') throw new HttpError(403, 'Choose one of your classes.');
    const topic = toChoice(req.body?.topic, ['notice', 'event', 'sports', 'achievement'], 'Topic');
    const title = toText(req.body.title, 'Title', 150);
    const text = toText(req.body.text, 'Text', 2000);
    const result = await query(
      'INSERT INTO news (class_id, author_id, topic, title, text, photo) VALUES (?, ?, ?, ?, ?, ?)',
      [classId, req.user.id, topic, title, text, req.file?.filename ?? null]
    );
    return { id: result.insertId, classId, title };
  });
  if (post.classId) announce(post.classId, `News: ${post.title}`);
  else announceToAll(`News: ${post.title}`);
  res.status(201).json({ id: post.id });
});

router.get('/news/:newsId/photo', async (req, res) => {
  const post = await findNews(req);
  if (!post.photo) throw new HttpError(404, 'There is no photo here.');
  await sendFile(res, post.photo, post.photo);
});

router.put('/news/:newsId/like', async (req, res) => {
  const post = await findNews(req);
  if (req.body?.liked) await query('INSERT IGNORE INTO news_likes (news_id, user_id) VALUES (?, ?)', [post.id, req.user.id]);
  else await query('DELETE FROM news_likes WHERE news_id = ? AND user_id = ?', [post.id, req.user.id]);
  res.status(204).end();
});

router.delete('/news/:newsId', requireRole(...STAFF), async (req, res) => {
  const post = await findNews(req);
  if (post.author_id !== req.user.id && req.user.role !== 'admin') {
    throw new HttpError(403, 'Only the writer or an admin can delete this.');
  }
  await query('DELETE FROM news WHERE id = ?', [post.id]);
  if (post.photo) await deleteFile(post.photo);
  await log(req.user, `Deleted the news “${post.title}”`);
  if (post.class_id) announce(post.class_id);
  else announceToAll();
  res.status(204).end();
});

async function findNews(req) {
  const [post] = await query('SELECT * FROM news WHERE id = ?', [toId(req.params.newsId)]);
  if (!post) throw new HttpError(404, 'Not found.');
  if (post.class_id) await checkClassAccess(req.user, post.class_id);
  return post;
}

export default router;
