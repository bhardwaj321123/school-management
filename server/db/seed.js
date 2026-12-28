// Fills the app with a demo school: Nursery to Class 12, two sections each, 5 students per section.
// The words are in demoContent.js. All names are made up.
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { addDays, timeNow, today, weekdayOf } from '../src/dates.js';
import { query } from '../src/db.js';
import { hasDemo } from '../src/demoMode.js';
import { describeClass } from '../src/grades.js';
import { CINEMA_WEEKDAY } from '../src/timetable.js';
import { storesFilesInDatabase } from '../src/config.js';
import { uploadFolder } from '../src/uploads.js';
import {
  ABOUT_ME, CLUBS, FILMS, FIRST_NAMES, LAST_NAMES, LEVELS, PARENT_COMMENTS, SCHOOL_NEWS, TEACHER_COMMENTS,
} from './demoContent.js';
import { makeTimetable } from './makeTimetable.js';
import { simplePdf } from './simplePdf.js';

// Always gives the same "random" numbers, so the demo data is the same after every reset.
let randomState;
function random() {
  randomState = (randomState * 16807) % 2147483647;
  return randomState / 2147483647;
}
const pick = (list) => list[Math.floor(random() * list.length)];

// One INSERT for many rows is much faster than one INSERT per row. Returns the new ids.
async function insertMany(target, rows) {
  const ids = [];
  for (let start = 0; start < rows.length; start += 1000) {
    const part = rows.slice(start, start + 1000);
    const row = `(${part[0].map(() => '?').join(', ')})`;
    const result = await query(`INSERT INTO ${target} VALUES ${part.map(() => row).join(', ')}`, part.flat());
    ids.push(...part.map((_, index) => result.insertId + index)); // MySQL gives one INSERT ids in a row
  }
  return ids;
}

const hoursAgo = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');

let uploads; // [name, content]
async function saveUpload(extension, content) {
  const storedName = `${randomUUID()}${extension}`;
  await writeFile(path.join(uploadFolder(), storedName), content);
  uploads.push([storedName, content]);
  return storedName;
}

// The argument is one of the schools in demoSchools.js.
export async function seed({ school, randomStart, people }) {
  randomState = randomStart;
  uploads = [];
  await mkdir(uploadFolder(), { recursive: true });
  const passwordHash = await bcrypt.hash('password123', 10);
  const firstName = (name) => name.split(' ')[0];
  const lastMonth = addDays(`${today().slice(0, 7)}-01`, -1).slice(0, 7);

  await insertMany(`school (${Object.keys(school).join(', ')})`, [Object.values(school)]);

  // ---- People ----
  const usedNames = new Set();
  function newName(lastName) {
    for (;;) {
      const name = `${pick(FIRST_NAMES)} ${lastName ?? pick(LAST_NAMES)}`;
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return name;
      }
    }
  }
  const emailOf = (name) => `${name.toLowerCase().replace(/ /g, '.')}@school.test`;
  const addUsers = (role, people) =>
    insertMany(
      'users (name, email, password_hash, role, class_id, about)',
      people.map(({ name, email = emailOf(name), classId = null, about = null }) => [name, email, passwordHash, role, classId, about])
    );

  const [admin] = await addUsers('admin', [{ name: people.admin, email: 'admin@school.test' }]);
  const [principal] = await addUsers('principal', [{ name: people.principal, email: 'principal@school.test' }]);

  // ---- Classes, their teachers and the timetable ----
  const sections = []; // { id, name, level, gradeOrder, teachers, students, parents }
  const timetable = [];
  for (const level of LEVELS) {
    for (const grades of level.blocks) {
      const names = grades.flatMap((grade) => (level.section ? [level.section] : ['A', 'B']).map((section) => describeClass(grade, section)));
      const classIds = await insertMany(
        'classes (grade, grade_order, section, stream, name)',
        names.map((c) => [c.grade, c.gradeOrder, c.section, level.stream ?? null, c.name])
      );
      const isDemoBlock = grades.includes('9');
      const teacherIds = await addUsers(
        'teacher',
        level.subjects.map((subject) =>
          isDemoBlock && subject === 'Maths'
            ? { name: people.maths, email: 'teacher@school.test', about: 'Maths is a game with good rules. Ask me anything.' }
            : { name: newName(), about: `I teach ${subject}.` }
        )
      );
      const teachers = level.subjects.map((subject, index) => ({ id: teacherIds[index], subject }));

      const block = names.map((schoolClass, index) => ({ id: classIds[index], ...schoolClass, level, teachers }));
      if (isDemoBlock) {
        // Sunita teaches only Class 9B, to show that a teacher sees only their own classes.
        const [sunita] = await addUsers('teacher', [{ name: people.english, email: 'teacher2@school.test', about: 'I teach English.' }]);
        const class9B = block.find((section) => section.name === 'Class 9B');
        class9B.teachers = teachers.map((teacher) => (teacher.subject === 'English' ? { id: sunita, subject: 'English' } : teacher));
      }
      sections.push(...block);
      timetable.push(...makeTimetable({ activities: level.activities, sections: block }));
    }
  }
  await insertMany(
    'teacher_classes (teacher_id, class_id, subject)',
    sections.flatMap((section) => section.teachers.map((teacher) => [teacher.id, section.id, teacher.subject]))
  );
  await insertMany(
    'timetable (class_id, weekday, period, kind, subject, teacher_id)',
    timetable.map((lesson) => [lesson.classId, lesson.day, lesson.period, lesson.kind, lesson.subject, lesson.teacherId])
  );
  const section = (name) => sections.find((row) => row.name === name);
  const class9A = section('Class 9A');
  const class9B = section('Class 9B');
  const teacherOf = (schoolClass, subject) => schoolClass.teachers.find((teacher) => teacher.subject === subject).id;
  const rahul = teacherOf(class9A, 'Maths');
  const sunita = teacherOf(class9B, 'English');

  // ---- Students and parents. The comments below use the names of School 1. Kabir is the demo student. ----
  const NAMED = { 'Class 9A': people.class9A, 'Class 9B': people.class9B };
  const kabirsName = people.class9A[0];
  const ishasName = people.class9B[0];
  for (const schoolClass of sections) {
    const names = NAMED[schoolClass.name] ?? Array.from({ length: 5 }, () => newName());
    const shortEmail = (name) => `${name === kabirsName ? 'student' : firstName(name).toLowerCase()}@school.test`;
    schoolClass.students = await addUsers(
      'student',
      names.map((name) => ({ name, classId: schoolClass.id, about: pick(ABOUT_ME), ...(NAMED[schoolClass.name] && { email: shortEmail(name) }) }))
    );
    // One parent for each student. Neha is the parent of both Kabir in 9A and Isha in 9B.
    schoolClass.parents = await addUsers(
      'parent',
      names
        .filter((name) => name !== ishasName)
        .map((name) => (name === kabirsName ? { name: people.parent, email: 'parent@school.test' } : { name: newName(name.split(' ')[1]) }))
    );
    if (schoolClass === class9B) schoolClass.parents.unshift(class9A.parents[0]);
    await insertMany('parent_students (parent_id, student_id)', schoolClass.students.map((id, index) => [schoolClass.parents[index], id]));
  }
  const [kabir, ananya, rohan, zoya, dev] = class9A.students;
  const isha = class9B.students[0];
  const neha = class9A.parents[0];

  // ---- Attendance for the last 40 school days, and for today once the school day has started (in the public demo, always) ----
  const attendance = [];
  const teacherDays = [];
  const allTeachers = [...new Set(sections.flatMap((row) => row.teachers.map((teacher) => teacher.id)))];
  const schoolIsOpen = weekdayOf(today()) !== 7 && (hasDemo || timeNow() > '08:45');
  let date = addDays(today(), 1);
  for (let daysAgo = 0; daysAgo <= 40; daysAgo++) {
    if (daysAgo === 0) date = today();
    else {
      do date = addDays(date, -1);
      while (weekdayOf(date) === 7); // no school on Sunday
    }
    if (daysAgo === 0 && !schoolIsOpen) continue;

    for (const schoolClass of sections) {
      // Rahul's classes are left open today, so attendance can be marked in a demo.
      if (daysAgo === 0 && (schoolClass.teachers.some((teacher) => teacher.id === rahul) || random() < 0.15)) continue;
      for (const studentId of schoolClass.students) {
        const dice = random();
        let status = dice < 0.05 ? 'absent' : dice < 0.1 ? 'late' : 'present';
        if (studentId === dev && daysAgo <= 4) status = 'absent'; // Dev has been away for four days
        attendance.push([studentId, schoolClass.id, date, status, schoolClass.teachers[0].id]);
      }
    }
    if (daysAgo > 24) continue;
    for (const teacherId of allTeachers) {
      if (daysAgo === 0 && [rahul, sunita].includes(teacherId)) continue; // they can check in during a demo
      const dice = random();
      const status = dice < 0.03 ? 'leave' : dice < 0.05 ? 'absent' : dice < 0.12 ? 'late' : 'present';
      const cameToday = daysAgo === 0 && ['present', 'late'].includes(status);
      const minute = status === 'late' ? 31 + Math.floor(random() * 10) : 5 + Math.floor(random() * 25);
      teacherDays.push([teacherId, date, status, cameToday ? new Date(`${date}T08:${String(minute).padStart(2, '0')}:00+05:30`) : null]);
    }
  }
  await insertMany('attendance (student_id, class_id, date, status, marked_by)', attendance);
  await insertMany('teacher_attendance (teacher_id, date, status, check_in_at)', teacherDays);

  // ---- Exams in every subject ----
  const exams = [];
  const examMarks = []; // [index in exams, student, marks]
  for (const schoolClass of sections) {
    const ability = schoolClass.students.map(() => 55 + random() * 32);
    for (const [round, title] of schoolClass.level.exams.entries()) {
      for (const teacher of schoolClass.teachers) {
        const maxMarks = title === 'Half-yearly' ? 80 : 25;
        const daysAgo = 11 + (schoolClass.level.exams.length - 1 - round) * 28;
        exams.push([schoolClass.id, teacher.subject, title, addDays(today(), -daysAgo), maxMarks, teacher.id, hoursAgo(daysAgo * 24 - 70)]);
        for (const [index, studentId] of schoolClass.students.entries()) {
          let percent = ability[index] + random() * 16 - 8;
          if (studentId === kabir && teacher.subject === 'Maths') percent = [58, 66, 74, 86][round]; // Kabir improves
          if (studentId === kabir && teacher.subject === 'English') percent = [78, 80, 76, 56][round]; // and slips here
          examMarks.push([exams.length - 1, studentId, Math.round((percent / 100) * maxMarks)]);
        }
      }
    }
  }
  const examIds = await insertMany('exams (class_id, subject, title, date, max_marks, created_by, created_at)', exams);
  await insertMany('exam_marks (exam_id, student_id, marks)', examMarks.map(([exam, ...rest]) => [examIds[exam], ...rest]));

  // ---- Quizzes ----
  // Puts the right answer at a different place each time.
  function shuffled([text, right, ...wrong]) {
    const place = Math.floor(random() * 4);
    const options = wrong.toSpliced(place, 0, right);
    return [text, ...options, 'abcd'[place]];
  }
  async function addQuiz(schoolClass, subject, title, questions, createdHoursAgo) {
    const [id] = await insertMany('quizzes (class_id, title, time_limit_minutes, created_by, created_at)', [
      [schoolClass.id, `${subject}: ${title}`, 10, teacherOf(schoolClass, subject), hoursAgo(createdHoursAgo)],
    ]);
    await insertMany(
      'questions (quiz_id, type, text, option_a, option_b, option_c, option_d, correct_option)',
      questions.map((question) => [id, 'choice', ...shuffled(question)])
    );
    return id;
  }
  const attempts = []; // [quiz, student, score, hours ago]
  for (const schoolClass of sections.filter((row) => row !== class9A)) {
    for (const [index, [subject, title, questions]] of schoolClass.level.quizzes.entries()) {
      const quiz = await addQuiz(schoolClass, subject, title, questions, 120 - index * 90 + random() * 12);
      if (index > 0) continue; // the second quiz is new, and nobody has taken it yet
      for (const studentId of schoolClass.students) attempts.push([quiz, studentId, 1 + Math.floor(random() * 3), 20 + random() * 70]);
    }
  }
  const science = await addQuiz(class9A, 'Science', 'Cells', [
    ['Which part of the cell contains DNA?', 'Nucleus', 'Cell wall', 'Vacuole', 'Cytoplasm'],
    ['Which organelle releases energy from food?', 'Mitochondrion', 'Ribosome', 'Chloroplast', 'Nucleus'],
    ['Which of these is found in plant cells but not in animal cells?', 'Cell wall', 'Cell membrane', 'Nucleus', 'Ribosome'],
    ['What do ribosomes make?', 'Proteins', 'Sugars', 'Fats', 'Water'],
  ], 120);
  const maths = (await insertMany('quizzes (class_id, title, time_limit_minutes, created_by, created_at)', [
    [class9A.id, 'Maths: Triangles', 10, rahul, hoursAgo(72)],
  ]))[0];
  await insertMany('questions (quiz_id, type, text, option_a, option_b, option_c, option_d, correct_option)', [
    [maths, 'choice', 'What do the angles of a triangle add up to?', '90°', '180°', '270°', '360°', 'b'],
    [maths, 'choice', 'A right triangle has legs of 3 and 4. How long is the hypotenuse?', '5', '6', '7', '12', 'a'],
    [maths, 'choice', 'What is a triangle with three equal sides called?', 'Scalene', 'Isosceles', 'Equilateral', 'Obtuse', 'c'],
  ]);
  await addQuiz(class9A, 'Social science', 'The French Revolution', [
    ['In which year did the French Revolution begin?', '1789', '1776', '1804', '1815'],
    ['Which prison was stormed on 14 July 1789?', 'The Bastille', 'The Tower of London', 'Alcatraz', 'Robben Island'],
  ], 30);
  // A quiz with written answers, for trying out PDF and photo answers.
  const speed = await addQuiz(class9A, 'Maths', 'Speed and graphs', [
    ['What is the unit of speed?', 'm/s', 'kg', 'newton', 'joule'],
    ['Which graph shows a body at rest?', 'A flat distance-time line', 'A rising distance-time line', 'A curve', 'A falling line'],
  ], 8);
  await query("INSERT INTO questions (quiz_id, type, text, max_marks) VALUES (?, 'written', ?, 5), (?, 'written', ?, 5)", [
    speed, 'A train covers 150 km in 2.5 hours. Find its average speed in km/h and in m/s. Show your steps.',
    speed, 'Draw a distance-time graph for a bus that moves for 10 minutes, stops for 5, and moves again.',
  ]);
  // Rohan and Zoya both end on 5 points. Rohan finished first, so Rohan ranks higher.
  attempts.push(
    [science, ananya, 4, 96], [maths, ananya, 3, 48], [science, rohan, 3, 95], [maths, rohan, 2, 47],
    [science, zoya, 2, 94], [maths, zoya, 3, 30], [science, dev, 2, 90], [science, kabir, 4, 93]
  );
  await insertMany(
    'quiz_attempts (quiz_id, student_id, choice_score, started_at, ends_at, submitted_at)',
    attempts.map(([quiz, studentId, score, hours]) => [quiz, studentId, score, hoursAgo(hours + 0.1), hoursAgo(hours - 0.06), hoursAgo(hours)])
  );

  // ---- Homework, with a real PDF from each student ----
  const submissions = [];
  const addHomework = async (schoolClass, subject, title, description, dueInDays, createdHoursAgo) =>
    (await insertMany('homework (class_id, title, description, due_date, created_by, created_at)', [
      [schoolClass.id, title, description, addDays(today(), dueInDays), teacherOf(schoolClass, subject), hoursAgo(createdHoursAgo)],
    ]))[0];
  async function handIn(homeworkId, studentId, title, grade, feedback, hours) {
    const storedName = await saveUpload('.pdf', simplePdf([title, '', 'This is a sample answer for the demo.', 'Step 1: I read the question.', 'Step 2: I wrote my answer.']));
    const fileName = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
    submissions.push([homeworkId, studentId, fileName, storedName, false, hoursAgo(hours), grade, feedback]);
  }
  const GRADES = [['A', 'Neat and complete.'], ['A', 'Very good work.'], ['B', 'Good. Check the last part again.'], ['B', null], ['C', 'Please redo question 2.']];
  for (const schoolClass of sections) {
    const [[s1, t1, d1], [s2, t2, d2], [s3, t3, d3]] = schoolClass.level.homework;
    if (schoolClass !== class9A) {
      const checked = await addHomework(schoolClass, s1, t1, d1, -3, 200);
      for (const studentId of schoolClass.students) await handIn(checked, studentId, t1, ...pick(GRADES), 80 + random() * 40);
      const open = await addHomework(schoolClass, s2, t2, d2, 2, 60 + random() * 10);
      for (const studentId of schoolClass.students.slice(0, 3)) await handIn(open, studentId, t2, null, null, 2 + random() * 40);
      await addHomework(schoolClass, s3, t3, d3, 5, 4 + random() * 18);
    }
  }
  const essay = await addHomework(class9A, 'English', 'Essay: My favourite book', 'Write about 300 words on a book you enjoyed and why.', -2, 200);
  await handIn(essay, kabir, 'My favourite book', 'A', 'Clear and well structured.', 72);
  for (const studentId of [ananya, rohan, zoya]) await handIn(essay, studentId, 'My favourite book', null, null, 70 + random() * 10);
  // The demo teacher (Maths) can mark these. Kabir's is marked already.
  const equations = await addHomework(class9A, 'Maths', 'Linear equations', 'Solve the 6 equations on page 48 and check each answer.', -1, 150);
  await handIn(equations, kabir, 'Linear equations', 'B', 'Good. Check number 5 again.', 40);
  for (const [index, studentId] of [ananya, rohan, zoya].entries()) await handIn(equations, studentId, 'Linear equations', null, null, 30 + index);
  await addHomework(class9A, 'Maths', 'Triangle problems', 'Solve questions 1 to 10 from chapter 7. Upload a photo or PDF of your work.', 5, 6);
  await insertMany(
    'homework_submissions (homework_id, student_id, file_name, stored_name, is_late, submitted_at, grade, feedback)',
    submissions
  );

  // ---- Lectures and notes ----
  const materials = [];
  for (const schoolClass of sections) {
    const [subject, title, text] = schoolClass.level.lesson;
    const storedName = await saveUpload('.txt', `${title}\n\n${text}\n`);
    materials.push([schoolClass.id, 'notes', subject, title, null, 'notes.txt', storedName, teacherOf(schoolClass, subject), hoursAgo(90 + random() * 9)]);
  }
  const triangles = await saveUpload('.txt', 'Triangles\n\nThe three angles add up to 180 degrees.\nPythagoras: a² + b² = c² in a right triangle.\n');
  materials.push(
    [class9A.id, 'notes', 'Maths', 'Triangles: the main rules', null, 'triangles.txt', triangles, rahul, hoursAgo(80)],
    [class9A.id, 'lecture', 'Science', 'Crash Course Biology', 'https://www.youtube.com/@crashcourse', null, null, teacherOf(class9A, 'Science'), hoursAgo(100)]
  );
  await insertMany('materials (class_id, type, subject, title, link, file_name, stored_name, created_by, created_at)', materials);

  // ---- Ratings: students rate teachers, parents rate teachers and score every student in the class ----
  const ratings = new Map(); // one rating per writer and person, because teachers share several classes
  for (const schoolClass of sections) {
    const rate = (author, about, comment) => ratings.set(`${author}-${about}`, [author, about, lastMonth, pick([3, 4, 4, 5, 5]), comment]);
    for (const teacher of schoolClass.teachers) {
      for (const studentId of schoolClass.students) rate(studentId, teacher.id, pick(TEACHER_COMMENTS));
      for (const parentId of schoolClass.parents) rate(parentId, teacher.id, pick(PARENT_COMMENTS));
    }
    for (const parentId of schoolClass.parents) for (const studentId of schoolClass.students) rate(parentId, studentId, null);
  }
  await insertMany('ratings (author_id, about_id, month, stars, comment)', [...ratings.values()]);

  // ---- Remarks and chat ----
  await insertMany('remarks (student_id, author_id, type, text)', [
    ...sections.filter((row) => row !== class9A).map((row) => [row.students[1], row.teachers[1].id, 'praise', 'Takes part in every lesson and helps classmates.']),
    [kabir, rahul, 'praise', `${firstName(kabirsName)} has worked hard on maths this term, and it shows in the marks.`],
    [kabir, teacherOf(class9A, 'English'), 'concern', 'The last English test was below the usual level. Twenty minutes of reading a day would help.'],
    [isha, sunita, 'praise', `${firstName(ishasName)} helps classmates and asks good questions.`],
  ]);
  await insertMany('messages (student_id, parent_id, teacher_id, sender_id, text)', [
    [kabir, neha, rahul, neha, `Good evening. Can ${firstName(kabirsName)} get some extra maths practice?`],
    [kabir, neha, rahul, rahul, 'Good evening. Yes, I will send a practice sheet tomorrow.'],
  ]);

  // ---- Clubs and cinema day ----
  const clubIds = await insertMany('clubs (name, weekday, place, coach, seats, first_grade, last_grade)', CLUBS);
  const members = [];
  const membersIn = CLUBS.map(() => 0);
  for (const schoolClass of sections) {
    for (const studentId of schoolClass.students) {
      for (const weekday of [1, 2, 3, 4, 5]) {
        const choices = CLUBS.map((club, index) => ({ club, index })).filter(({ club, index }) =>
          club[1] === weekday && schoolClass.gradeOrder >= club[5] && schoolClass.gradeOrder <= club[6] && membersIn[index] < club[4]);
        // Kabir has no club on Friday, so there is one to join in a demo.
        if (choices.length === 0 || random() < 0.45 || (studentId === kabir && weekday === 5)) continue;
        const { index } = pick(choices);
        membersIn[index] += 1;
        members.push([clubIds[index], studentId]);
      }
    }
  }
  await insertMany('club_members (club_id, student_id)', members);
  const nextCinemaDay = addDays(today(), (CINEMA_WEEKDAY - weekdayOf(today()) + 7) % 7);
  await insertMany('films (date, title, about)', FILMS.map(([title, about], week) => [addDays(nextCinemaDay, week * 7), title, about]));

  // ---- News ----
  const newsIds = await insertMany('news (class_id, author_id, topic, title, text, created_at)', [
    ...SCHOOL_NEWS.map(([topic, title, text, hours]) => [null, principal, topic, title, text, hoursAgo(hours)]),
    [class9A.id, rahul, 'achievement', '9A solved the puzzle of the week', 'Nine squares, eight matches and one very loud cheer. Well done, everyone.', hoursAgo(12)],
  ]);
  const readers = sections.flatMap((row) => [...row.students, ...row.parents]);
  const likes = new Set();
  for (const newsId of newsIds.slice(0, -1)) for (let i = 0; i < 60; i++) if (random() < 0.6) likes.add(`${newsId} ${pick(readers)}`);
  for (const studentId of [ananya, zoya]) likes.add(`${newsIds.at(-1)} ${studentId}`);
  await insertMany('news_likes (news_id, user_id)', [...likes].map((like) => like.split(' ').map(Number)));

  // ---- Salary log ----
  const paidOn = addDays(`${today().slice(0, 7)}-01`, -1); // the last day of last month
  await insertMany('salary_payments (teacher_id, month, amount, paid_on, note, recorded_by)', [
    ...allTeachers.map((id) => [id, lastMonth, id === sunita ? '45000.00' : `${38 + Math.floor(random() * 14)}000.00`, paidOn, null, admin]),
    [sunita, lastMonth, '-500.00', paidOn, 'Correction: overpaid', admin],
  ]);

  // ---- Fees: last term is mostly paid, the next one has just been asked for ----
  const dues = []; // [student, title, amount, due date, admin]
  const paid = []; // [index in dues, amount, paid on, method, note, admin]
  const pay = (amount, daysAgo, method = pick(['upi', 'upi', 'cash', 'bank', 'card'])) => paid.push([dues.length - 1, amount, addDays(today(), -daysAgo), method, null, admin]);
  for (const schoolClass of sections) {
    const tuition = 9000 + schoolClass.gradeOrder * 500;
    for (const studentId of schoolClass.students) {
      dues.push([studentId, 'Tuition, last term', tuition, addDays(today(), -40), admin]);
      const dice = random();
      if (studentId === kabir || dice < 0.86) pay(tuition, 41 + Math.floor(random() * 15));
      else if (dice < 0.94) pay(tuition / 2, 30 + Math.floor(random() * 8));
      dues.push([studentId, 'Tuition, this term', tuition, addDays(today(), 12), admin]);
      if (studentId !== kabir && random() < 0.35) pay(tuition, Math.floor(random() * 9));
    }
  }
  for (const studentId of class9A.students) {
    dues.push([studentId, 'Science museum trip', 850, addDays(today(), -2), admin]);
    if (studentId === kabir) pay(400, 6, 'cash');
    else if (random() < 0.7) pay(850, 5);
  }
  const dueIds = await insertMany('fee_dues (student_id, title, amount, due_date, created_by)', dues);
  await insertMany('fee_payments (due_id, amount, paid_on, method, note, recorded_by)', paid.map(([due, ...rest]) => [dueIds[due], ...rest]));

  if (storesFilesInDatabase) {
    await insertMany('files (name, size)', uploads.map(([name, content]) => [name, Buffer.byteLength(content)]));
    await insertMany('file_parts (name, part, data)', uploads.map(([name, content]) => [name, 0, Buffer.from(content)]));
  }
}
