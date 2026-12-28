-- Every table for the app. `npm run db:reset` runs this file and then seed.js.

-- One row only: the school's own name, look and home page.
CREATE TABLE school (
  id           TINYINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  name         VARCHAR(80) NOT NULL,
  tagline      VARCHAR(120) NULL,
  about        VARCHAR(1500) NULL,
  address      VARCHAR(200) NULL,
  phone        VARCHAR(30) NULL,
  email        VARCHAR(150) NULL,
  main_color   CHAR(7) NOT NULL DEFAULT '#0b5f58',
  accent_color CHAR(7) NOT NULL DEFAULT '#ffb938',
  style        ENUM('classic', 'soft', 'modern') NOT NULL DEFAULT 'classic', -- the letters and corners
  building     ENUM('redbrick', 'courtyard') NOT NULL DEFAULT 'redbrick', -- the 3D model on the login page
  logo         VARCHAR(100) NULL, -- the pictures' names in uploads/
  cover        VARCHAR(100) NULL
);

-- One row per section, such as Class 9A. The grade is 'Nursery', 'LKG', 'UKG' or '1' to '12'.
CREATE TABLE classes (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  grade       VARCHAR(10) NOT NULL,
  grade_order TINYINT NOT NULL, -- 0 for Nursery up to 14 for Class 12, because '10' sorts before '9' as text
  section     CHAR(1) NOT NULL,
  stream      VARCHAR(30) NULL, -- Science or Commerce, in Class 11 and 12
  name        VARCHAR(50) NOT NULL UNIQUE,
  UNIQUE KEY one_section (grade, section)
);

-- One table for all five roles. class_id is only used by students.
CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role          ENUM('admin', 'principal', 'teacher', 'student', 'parent') NOT NULL,
  class_id      INT NULL,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  token_version INT NOT NULL DEFAULT 0, -- going up by one logs the user out everywhere
  -- The profile, which every user edits themselves.
  phone         VARCHAR(20) NULL,
  birthday      DATE NULL,
  about         VARCHAR(300) NULL,
  photo         VARCHAR(100) NULL, -- the picture's name in uploads/
  FOREIGN KEY (class_id) REFERENCES classes(id)
);

-- Which classes a teacher teaches, and which subject (many-to-many).
CREATE TABLE teacher_classes (
  teacher_id INT NOT NULL,
  class_id   INT NOT NULL,
  subject    VARCHAR(50) NOT NULL DEFAULT 'General',
  PRIMARY KEY (teacher_id, class_id),
  FOREIGN KEY (teacher_id) REFERENCES users(id),
  FOREIGN KEY (class_id)   REFERENCES classes(id)
);

-- One row per section, weekday and period. weekday: 1 = Monday to 6 = Saturday.
-- The two UNIQUE keys mean that a class has one lesson at a time and a teacher is in one room at a time.
-- The limits per day (4 lectures, 2 practicals, 1 activity) are checked in src/timetable.js.
CREATE TABLE timetable (
  class_id   INT NOT NULL,
  weekday    TINYINT NOT NULL,
  period     TINYINT NOT NULL,
  kind       ENUM('lecture', 'practical', 'activity') NOT NULL,
  subject    VARCHAR(50) NOT NULL,
  teacher_id INT NULL,
  PRIMARY KEY (class_id, weekday, period),
  UNIQUE KEY one_room_at_a_time (teacher_id, weekday, period),
  FOREIGN KEY (class_id)   REFERENCES classes(id),
  FOREIGN KEY (teacher_id) REFERENCES users(id)
);

-- After-school clubs: gym, sports, drama and so on. Each meets once a week.
CREATE TABLE clubs (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(50) NOT NULL UNIQUE,
  weekday     TINYINT NOT NULL,
  place       VARCHAR(50) NOT NULL,
  coach       VARCHAR(100) NOT NULL,
  seats       INT NOT NULL,
  first_grade TINYINT NOT NULL, -- grade_order of the youngest and oldest class that may join
  last_grade  TINYINT NOT NULL
);

CREATE TABLE club_members (
  club_id    INT NOT NULL,
  student_id INT NOT NULL,
  PRIMARY KEY (club_id, student_id),
  FOREIGN KEY (club_id)    REFERENCES clubs(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id)
);

-- The film for each weekly cinema day.
CREATE TABLE films (
  date  DATE PRIMARY KEY,
  title VARCHAR(100) NOT NULL,
  about VARCHAR(300) NULL
);

-- News that staff write. New homework, quizzes and so on are added to the feed by src/routes/news.js.
-- class_id is NULL when the news is for the whole school.
CREATE TABLE news (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  class_id   INT NULL,
  author_id  INT NOT NULL,
  topic      ENUM('notice', 'event', 'sports', 'achievement') NOT NULL,
  title      VARCHAR(150) NOT NULL,
  text       VARCHAR(2000) NOT NULL,
  photo      VARCHAR(100) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (class_id)  REFERENCES classes(id),
  FOREIGN KEY (author_id) REFERENCES users(id)
);

CREATE TABLE news_likes (
  news_id INT NOT NULL,
  user_id INT NOT NULL,
  PRIMARY KEY (news_id, user_id),
  FOREIGN KEY (news_id) REFERENCES news(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Which students a parent can see (many-to-many, so siblings and two parents work).
CREATE TABLE parent_students (
  parent_id  INT NOT NULL,
  student_id INT NOT NULL,
  PRIMARY KEY (parent_id, student_id),
  FOREIGN KEY (parent_id)  REFERENCES users(id),
  FOREIGN KEY (student_id) REFERENCES users(id)
);

-- One row per student, class and day. The UNIQUE key stops duplicates.
-- class_id is stored here too, so old records stay correct if a student changes class.
CREATE TABLE attendance (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  class_id   INT NOT NULL,
  date       DATE NOT NULL,
  status     ENUM('present', 'absent', 'late') NOT NULL,
  marked_by  INT NOT NULL,
  UNIQUE KEY one_per_day (student_id, class_id, date),
  KEY class_day (class_id, date),
  FOREIGN KEY (student_id) REFERENCES users(id),
  FOREIGN KEY (class_id)   REFERENCES classes(id),
  FOREIGN KEY (marked_by)  REFERENCES users(id)
);

-- Audit log: one row each time a saved attendance status is changed.
CREATE TABLE attendance_changes (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  attendance_id INT NOT NULL,
  old_status    ENUM('present', 'absent', 'late') NOT NULL,
  new_status    ENUM('present', 'absent', 'late') NOT NULL,
  changed_by    INT NOT NULL,
  reason        VARCHAR(200) NOT NULL,
  changed_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (attendance_id) REFERENCES attendance(id),
  FOREIGN KEY (changed_by)    REFERENCES users(id)
);

-- The time limit starts when a student opens the quiz.
CREATE TABLE quizzes (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  class_id           INT NOT NULL,
  title              VARCHAR(150) NOT NULL,
  time_limit_minutes INT NOT NULL,
  created_by         INT NOT NULL,
  created_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (class_id)   REFERENCES classes(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 'choice' questions are scored by the server and use the four options.
-- 'written' questions are answered on paper, handed in as PDF or photos and marked by the teacher.
CREATE TABLE questions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id        INT NOT NULL,
  type           ENUM('choice', 'written') NOT NULL,
  text           VARCHAR(500) NOT NULL,
  max_marks      INT NOT NULL DEFAULT 1,
  option_a       VARCHAR(200) NULL,
  option_b       VARCHAR(200) NULL,
  option_c       VARCHAR(200) NULL,
  option_d       VARCHAR(200) NULL,
  correct_option ENUM('a', 'b', 'c', 'd') NULL,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
);

-- Created when a student starts. The UNIQUE key allows only one attempt.
-- submitted_at stays NULL while the student is working.
-- written_score stays NULL until the teacher has marked the written answers.
CREATE TABLE quiz_attempts (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id       INT NOT NULL,
  student_id    INT NOT NULL,
  started_at    DATETIME NOT NULL,
  ends_at       DATETIME NOT NULL,
  submitted_at  DATETIME NULL,
  choice_score  INT NULL,
  written_score INT NULL,
  feedback      VARCHAR(500) NULL,
  times_left    INT NOT NULL DEFAULT 0, -- how often the student switched to another tab or app
  UNIQUE KEY one_attempt (quiz_id, student_id),
  KEY still_open (submitted_at, ends_at), -- finds the quizzes whose time ran out
  FOREIGN KEY (quiz_id)    REFERENCES quizzes(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id)
);

-- Saved after every click, so nothing is lost if the time runs out or the browser closes.
CREATE TABLE attempt_answers (
  attempt_id  INT NOT NULL,
  question_id INT NOT NULL,
  choice      ENUM('a', 'b', 'c', 'd') NOT NULL,
  PRIMARY KEY (attempt_id, question_id),
  FOREIGN KEY (attempt_id)  REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

CREATE TABLE attempt_files (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  attempt_id  INT NOT NULL,
  file_name   VARCHAR(255) NOT NULL,
  stored_name VARCHAR(100) NOT NULL,
  FOREIGN KEY (attempt_id) REFERENCES quiz_attempts(id) ON DELETE CASCADE
);

-- file_name is what the user called the file. stored_name is its name in uploads/.
CREATE TABLE homework (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  class_id    INT NOT NULL,
  title       VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  due_date    DATE NOT NULL,
  file_name   VARCHAR(255) NULL,
  stored_name VARCHAR(100) NULL,
  created_by  INT NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (class_id)   REFERENCES classes(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE homework_submissions (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  homework_id  INT NOT NULL,
  student_id   INT NOT NULL,
  file_name    VARCHAR(255) NOT NULL,
  stored_name  VARCHAR(100) NOT NULL,
  is_late      BOOLEAN NOT NULL,
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  grade        VARCHAR(10) NULL,
  feedback     VARCHAR(500) NULL,
  UNIQUE KEY one_submission (homework_id, student_id),
  FOREIGN KEY (homework_id) REFERENCES homework(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id)  REFERENCES users(id)
);

-- A log, so rows are only ever added. A mistake is fixed with a second row
-- for the difference, which may be negative. The history stays complete.
-- DECIMAL, not FLOAT, because money must be exact.
CREATE TABLE salary_payments (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id  INT NOT NULL,
  month       CHAR(7) NOT NULL, -- the month the salary is for, such as '2026-01'
  amount      DECIMAL(10, 2) NOT NULL,
  paid_on     DATE NOT NULL,
  note        VARCHAR(200) NULL,
  recorded_by INT NOT NULL,
  FOREIGN KEY (teacher_id)  REFERENCES users(id),
  FOREIGN KEY (recorded_by) REFERENCES users(id)
);

-- A written exam or class test. Marks can be typed in or imported from a file.
CREATE TABLE exams (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  class_id   INT NOT NULL,
  subject    VARCHAR(50) NOT NULL,
  title      VARCHAR(100) NOT NULL,
  date       DATE NOT NULL,
  max_marks  INT NOT NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (class_id)   REFERENCES classes(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- One row per student and exam. A student who missed the exam has no row.
CREATE TABLE exam_marks (
  exam_id    INT NOT NULL,
  student_id INT NOT NULL,
  marks      DECIMAL(5, 2) NOT NULL,
  PRIMARY KEY (exam_id, student_id),
  FOREIGN KEY (exam_id)    REFERENCES exams(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id)
);

-- Lectures and notes: an uploaded file, a link (for example to a video), or both.
CREATE TABLE materials (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  class_id    INT NOT NULL,
  type        ENUM('lecture', 'notes') NOT NULL,
  subject     VARCHAR(50) NOT NULL,
  title       VARCHAR(150) NOT NULL,
  link        VARCHAR(500) NULL,
  file_name   VARCHAR(255) NULL,
  stored_name VARCHAR(100) NULL,
  created_by  INT NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (class_id)   REFERENCES classes(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- What teachers write about a student, for the report card.
CREATE TABLE remarks (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  author_id  INT NOT NULL,
  type       ENUM('praise', 'concern') NOT NULL,
  text       VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES users(id),
  FOREIGN KEY (author_id)  REFERENCES users(id)
);

-- One-to-one chat. Each conversation is between one parent and one teacher, about one student.
CREATE TABLE messages (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  parent_id  INT NOT NULL,
  teacher_id INT NOT NULL,
  sender_id  INT NOT NULL,
  text       VARCHAR(1000) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at    TIMESTAMP NULL,
  KEY conversation (student_id, parent_id, teacher_id),
  FOREIGN KEY (student_id) REFERENCES users(id),
  FOREIGN KEY (parent_id)  REFERENCES users(id),
  FOREIGN KEY (teacher_id) REFERENCES users(id),
  FOREIGN KEY (sender_id)  REFERENCES users(id)
);

-- Stars from 1 to 5, once a month. Students rate their teachers. Parents rate the teachers
-- and score all students in their child's class. author_id is only used to enforce "once a month"
-- and to leave out a parent's score for their own child: no page or API answer shows who gave a rating.
CREATE TABLE ratings (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  author_id INT NOT NULL,
  about_id  INT NOT NULL, -- a teacher or a student
  month     CHAR(7) NOT NULL,
  stars     TINYINT NOT NULL,
  comment   VARCHAR(500) NULL,
  UNIQUE KEY once_a_month (author_id, about_id, month),
  KEY about (about_id),
  FOREIGN KEY (author_id) REFERENCES users(id),
  FOREIGN KEY (about_id)  REFERENCES users(id)
);

-- Teachers check in themselves (check_in_at is the server's time). The principal can correct it.
CREATE TABLE teacher_attendance (
  teacher_id  INT NOT NULL,
  date        DATE NOT NULL,
  status      ENUM('present', 'late', 'absent', 'leave') NOT NULL,
  check_in_at TIMESTAMP NULL,
  PRIMARY KEY (teacher_id, date),
  FOREIGN KEY (teacher_id) REFERENCES users(id)
);

-- The school rules that an admin can change. See src/rules.js.
CREATE TABLE settings (
  name  VARCHAR(50) PRIMARY KEY,
  value VARCHAR(50) NOT NULL
);

-- A special permission: this teacher may edit this class's attendance for this date for a while.
CREATE TABLE attendance_unlocks (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id INT NOT NULL,
  class_id   INT NOT NULL,
  date       DATE NOT NULL,
  expires_at DATETIME NOT NULL,
  granted_by INT NOT NULL,
  FOREIGN KEY (teacher_id) REFERENCES users(id),
  FOREIGN KEY (class_id)   REFERENCES classes(id),
  FOREIGN KEY (granted_by) REFERENCES users(id)
);

-- Who did what, and when. Rows are only ever added.
CREATE TABLE activity_log (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  text       VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
