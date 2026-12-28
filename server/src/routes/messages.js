// One-to-one chat between a parent and one of their child's teachers.
// An admin can read chats but cannot write in them, and the chat page says so.
import { Router } from 'express';
import { canSeeStudent } from '../access.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';
import { announceTo } from '../live.js';
import { requireRole } from '../middleware/auth.js';
import { toId, toText } from '../validate.js';

const router = Router();
router.use('/chats', requireRole('parent', 'teacher', 'admin'));

// Every possible conversation: a parent, their child, and a teacher of the child's class.
router.get('/chats', async (req, res) => {
  const { id, role } = req.user;
  const who = { parent: 'p.id = ?', teacher: 't.id = ?', admin: 'TRUE' }[role];
  const chats = await query(
    `SELECT s.id AS student_id, s.name AS student_name, p.id AS parent_id, p.name AS parent_name,
            t.id AS teacher_id, t.name AS teacher_name,
            (SELECT text FROM messages WHERE student_id = s.id AND parent_id = p.id AND teacher_id = t.id
             ORDER BY id DESC LIMIT 1) AS last_text,
            (SELECT MAX(id) FROM messages WHERE student_id = s.id AND parent_id = p.id AND teacher_id = t.id) AS last_id,
            (SELECT COUNT(*) FROM messages WHERE student_id = s.id AND parent_id = p.id AND teacher_id = t.id
             AND sender_id <> ? AND read_at IS NULL) AS unread
     FROM parent_students ps
     JOIN users p ON p.id = ps.parent_id AND p.is_active
     JOIN users s ON s.id = ps.student_id AND s.is_active
     JOIN teacher_classes tc ON tc.class_id = s.class_id
     JOIN users t ON t.id = tc.teacher_id AND t.is_active
     WHERE ${who}
     ORDER BY last_id IS NULL, last_id DESC, s.name, t.name`,
    role === 'admin' ? [id] : [id, id]
  );
  // An admin only looks at chats that exist, and has no unread messages of their own.
  res.json(role === 'admin' ? chats.filter((chat) => chat.last_id).map((chat) => ({ ...chat, unread: 0 })) : chats);
});

router.get('/chats/:studentId/:parentId/:teacherId', async (req, res) => {
  const chat = await findChat(req);
  // Opening the chat marks the other person's messages as read.
  if (req.user.role !== 'admin') {
    const result = await query(
      `UPDATE messages SET read_at = NOW()
       WHERE student_id = ? AND parent_id = ? AND teacher_id = ? AND sender_id <> ? AND read_at IS NULL`,
      [...chat, req.user.id]
    );
    // Clears the reader's unread badge and shows "read" to the sender.
    if (result.affectedRows > 0) chat.slice(1).forEach((userId) => announceTo(userId));
  }
  const messages = await query(
    `SELECT id, sender_id, text, created_at, read_at FROM messages
     WHERE student_id = ? AND parent_id = ? AND teacher_id = ? ORDER BY id DESC LIMIT 200`,
    chat
  );
  res.json(messages.reverse());
});

router.post('/chats/:studentId/:parentId/:teacherId', requireRole('parent', 'teacher'), async (req, res) => {
  const [studentId, parentId, teacherId] = await findChat(req);
  const text = toText(req.body?.text, 'Message', 1000);
  await query('INSERT INTO messages (student_id, parent_id, teacher_id, sender_id, text) VALUES (?, ?, ?, ?, ?)', [
    studentId, parentId, teacherId, req.user.id, text,
  ]);
  announceTo(req.user.id === parentId ? teacherId : parentId, `New message from ${req.user.name}`);
  res.status(201).end();
});

// Checks that the user is part of this chat, and that parent, child and teacher still belong together.
async function findChat(req) {
  const [studentId, parentId, teacherId] = [req.params.studentId, req.params.parentId, req.params.teacherId].map(toId);
  const isInChat = { parent: req.user.id === parentId, teacher: req.user.id === teacherId, admin: true }[req.user.role];
  const belongTogether =
    (await canSeeStudent({ id: parentId, role: 'parent' }, studentId)) &&
    (await canSeeStudent({ id: teacherId, role: 'teacher' }, studentId));
  if (!isInChat || !belongTogether) throw new HttpError(403, 'You do not have access to this chat.');
  return [studentId, parentId, teacherId];
}

export default router;
