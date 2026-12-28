import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { requestsPerMinute } from './config.js';
import { handleErrors, HttpError } from './errors.js';
import { openLiveStream } from './live.js';
import { safetyHeaders } from './middleware/safetyHeaders.js';
import { requireLogin } from './middleware/auth.js';
import { inSchool } from './db.js';
import { chooseSchool, listSchools, readSchool, waitForSchools } from './schools.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import classRoutes from './routes/classes.js';
import studentRoutes from './routes/students.js';
import attendanceRoutes from './routes/attendance.js';
import quizRoutes from './routes/quizzes.js';
import homeworkRoutes from './routes/homework.js';
import examRoutes from './routes/exams.js';
import importRoutes from './routes/imports.js';
import insightRoutes from './routes/insights.js';
import adminRoutes from './routes/admin.js';
import materialRoutes from './routes/materials.js';
import messageRoutes from './routes/messages.js';
import remarkRoutes from './routes/remarks.js';
import teacherRoutes from './routes/teachers.js';
import salaryRoutes from './routes/salaries.js';
import schoolRoutes from './routes/school.js';
import timetableRoutes from './routes/timetable.js';
import clubRoutes from './routes/clubs.js';
import newsRoutes from './routes/news.js';
import profileRoutes from './routes/profile.js';
import ratingRoutes from './routes/ratings.js';

// Compressing collects text before sending it, but live updates must arrive at once.
const isLiveStream = (res) => String(res.getHeader('Content-Type')).startsWith('text/event-stream');

export const app = express();
app.disable('x-powered-by');
// Behind the servers of a host, every request seems to come from them. This tells Express how many there are,
// so that req.ip is the visitor's own address. The login limit counts by address.
app.set('trust proxy', Number(process.env.TRUST_PROXY) || false);

app.use(safetyHeaders);
app.use(compression({ filter: (req, res) => !isLiveStream(res) && compression.filter(req, res) }));
app.use('/api', rateLimit({
  windowMs: 60_000,
  limit: requestsPerMinute,
  message: { error: 'Too many requests. Wait a minute and try again.' },
}));
app.use(express.json());
app.use(cookieParser());
app.use('/api', waitForSchools);

// The start page lists the schools, so that people can pick their own.
app.get('/api/schools', async (req, res) => {
  const codes = await listSchools();
  res.json(await Promise.all(codes.map((code) => inSchool(code, async () => ({ code, ...(await readSchool()) })))));
});

// Everything else belongs to one school: /api/school1/students, /api/school2/students, ...
const school = express.Router();
app.use('/api/:school', chooseSchool, school);

school.use('/auth', authRoutes);
school.use(schoolRoutes);

// Everything below needs a logged-in user.
school.use(requireLogin);
school.use('/users', userRoutes);
school.use('/classes', classRoutes);
school.use('/students', studentRoutes);
school.use('/salaries', salaryRoutes);
school.use(attendanceRoutes);
school.use(quizRoutes);
school.use(homeworkRoutes);
school.use(examRoutes);
school.use(importRoutes);
school.use(insightRoutes);
school.use(materialRoutes);
school.use(messageRoutes);
school.use(remarkRoutes);
school.use(teacherRoutes);
school.use(timetableRoutes);
school.use(clubRoutes);
school.use(newsRoutes);
school.use(profileRoutes);
school.use(ratingRoutes);
school.use('/admin', adminRoutes);
school.get('/live', openLiveStream);
school.use(() => {
  throw new HttpError(404, 'Not found.');
});

// In production the same server also sends the built React app.
const clientDir = fileURLToPath(new URL('../../client/dist', import.meta.url));
if (existsSync(clientDir)) {
  // The names in assets/ change with their content, so a browser can keep these files. It asks for all others again.
  app.use('/assets', express.static(path.join(clientDir, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(clientDir));
  app.get('/{*path}', (req, res) => res.sendFile(path.join(clientDir, 'index.html')));
}

app.use(handleErrors);
