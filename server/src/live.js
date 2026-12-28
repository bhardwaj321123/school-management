// Live updates with Server-Sent Events: the browser keeps one request open,
// and the server writes a line to it whenever something changes in a class.
// It is simpler than WebSockets, and enough here because only the server needs to push.
import { visibleClasses } from './access.js';
import { currentSchool } from './db.js';
import { HttpError } from './errors.js';
import { STAFF } from './middleware/auth.js';

const viewers = new Set(); // everyone who has the app open: { res, school, userId, isStaff, classIds }
const MAX_VIEWERS = 2000; // each one takes some memory

// The login is only checked when a stream opens. So each stream ends after a while,
// and the browser opens a new one by itself, if the login is still valid.
const STREAM_LASTS = 30 * 60_000;

export async function openLiveStream(req, res) {
  if (viewers.size >= MAX_VIEWERS) throw new HttpError(503, 'Too many people are online for live updates.');
  const viewer = {
    res,
    school: currentSchool(),
    userId: req.user.id,
    isStaff: STAFF.includes(req.user.role),
    classIds: (await visibleClasses(req.user)).map((schoolClass) => schoolClass.id),
  };
  if (res.destroyed) return; // the page was closed in the meantime
  // X-Accel-Buffering tells the servers of a host to pass every line on at once.
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
  res.write('retry: 1000\n\n'); // after a break, the browser tries again in one second
  viewers.add(viewer);

  // A comment line now and then stops proxies from closing a quiet connection.
  const heartbeat = setInterval(() => res.write(':still here\n\n'), 25_000);
  const end = setTimeout(() => res.end(), STREAM_LASTS);
  res.on('close', () => {
    clearInterval(heartbeat);
    clearTimeout(end);
    viewers.delete(viewer);
  });
}

// Only the people of the school that this request belongs to.
const viewersHere = () => [...viewers].filter((viewer) => viewer.school === currentSchool());

// Called when an account is switched off or its password or classes change.
export function disconnect(userId) {
  for (const { res, userId: id } of viewersHere()) if (id === userId) res.end();
}

export function closeLiveStreams() {
  for (const { res } of viewers) res.end();
}

// Tells everyone in the class to load fresh data. The data itself is not sent here:
// each browser asks for it, so the usual permission checks still apply.
// Only staff get the message, because it can name a student.
export function announce(classId, staffMessage) {
  for (const { res, isStaff, classIds } of viewersHere()) {
    if (!classIds.includes(classId)) continue;
    const event = { classId, message: isStaff ? staffMessage : null };
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }
}

// The same for one person, for example when a chat message arrives.
export function announceTo(userId, message) {
  for (const viewer of viewersHere()) {
    if (viewer.userId === userId) viewer.res.write(`data: ${JSON.stringify({ message })}\n\n`);
  }
}

// For news that is for the whole school.
export function announceToAll(message, more = {}) {
  for (const viewer of viewersHere()) viewer.res.write(`data: ${JSON.stringify({ message, ...more })}\n\n`);
}
