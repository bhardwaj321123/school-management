# School Management Web App

An education management system that several schools can use. Each school has its own address, name, logo, colours, home page and data, with separate logins for students, parents, teachers, the principal and admins. It covers every class from Nursery to Class 12 with its sections, the weekly timetable, attendance, timed quizzes, homework, lessons, exam marks, report cards, a news feed, clubs, parent-teacher chat, ratings and a salary log. Pages update by themselves when something changes.

This is a December 2026 rebuild of an earlier project whose source code was lost. All names and records in the demo data are made up. There are two demo schools, School 1 and School 2, each with 30 sections of 5 students each, 71 teachers and a parent for every student.

![The landing page, where you search for your school](docs/landing.png)

![The home pages of School 1 and School 2](docs/schools.png)

![A class with its teachers and timetable](docs/class.png)

**Stack:** React, Bootstrap, three.js, Node.js, Express, MySQL

## What each person can do

| Role | Can do |
|---|---|
| **Student** | Take timed quizzes, hand in homework and written answers as PDF or photos, open lessons, see own timetable, attendance, marks and report card, join clubs, rate own teachers |
| **Parent** | See each child's day, attendance, marks, homework, quiz results and teachers' remarks, print the report card, chat one-to-one with each teacher, choose clubs, rate the teachers and score the students of the class |
| **Teacher** | In their own classes: mark attendance, create quizzes, set homework, upload lectures and notes, enter exam marks, mark answers, write remarks and class news, chat with parents. Can read, but not change, the work of the class's other teachers. Sees the own week and checks in for the day |
| **Principal** | Read everything about classes and students, check and correct teacher attendance, read the ratings of teachers, write school news, choose the film for cinema day |
| **Admin** | Edit everything above, manage accounts, sections, the timetable and clubs, decide who may edit attendance and when, record salaries, read the activity log and the chats |

Everyone can edit their own profile and photo. Names, emails and classes are changed by an admin.

Teachers can fill in attendance and marks from a CSV, Excel, PDF or photo. The app shows what it read, and nothing is saved until the teacher checks it.

## Schools

`/` is the landing page. People search for their school there, and the camera flies to its building. `/school1` is the home page of School 1, with its login form, and the same app at `/school2` has other colours and other people.

An admin changes the name, text, logo, photo, two colours, one of two buildings and one of three styles under **School look**. Pages that are open change at once. Text stays readable: `client/src/theme.js` makes a main colour darker, or an accent colour lighter, when letters on it would be hard to read.

The buildings are 3D models made in code (`client/src/model/`), without any model files. The school's name is on the wall, and the flag and doors have its colour. The models load only on pages that show one. A device without a graphics card gets a picture of the model.

`Ctrl+K` (`⌘K` on a Mac) finds any page, class or student.

Add a school from the `server` folder. The command prints the admin's first password:

```
npm run school:add -- greenfield "Greenfield School" office@greenfield.example
```

## The school day

Every section has 7 subject teachers and 7 periods a day: 4 lectures, 2 practicals and 1 activity such as sports, gym or drama. The day also has assembly, two snack breaks, lunch, nap time, and clubs after lessons. Saturday ends with cinema day.

A teacher has at most 4 teaching periods and 1 activity a day, and cannot be in two rooms at once. The server checks this whenever an admin changes the timetable.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer and MySQL 8.

1. Create the MySQL user, in one of two ways:
   - **MySQL is installed:** open `server/db/create-user.sql` in MySQL Workbench as root and run it.
   - **You have Docker:** run `docker compose up -d`. MySQL needs about 30 seconds the first time.
2. Set up the server:
   ```
   cd server
   npm install
   cp .env.example .env
   npm run db:reset
   npm run dev
   ```
   Then change `JWT_SECRET` in `.env` to a long random string. `db:reset` deletes the data of the two demo schools and fills them again. Other schools are not touched.
3. In a second terminal, start the client:
   ```
   cd client
   npm install
   npm run dev
   ```
4. Open http://localhost:5173 and log in. Every demo account uses the password `password123`.

| Role | Email |
|---|---|
| Admin | admin@school.test |
| Principal | principal@school.test |
| Teacher | teacher@school.test |
| Student | student@school.test |
| Parent | parent@school.test |

To run it as one server, use `npm run build` in `client`, then `npm start` in `server`, and open http://localhost:4000.

### Google sign-in (optional)

The button appears once you add a client ID:

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an OAuth client ID of type "Web application".
2. Under "Authorized JavaScript origins", add the address where you open the app, such as `http://localhost:5173`, and also `http://localhost`.
3. Put the client ID in `server/.env` as `GOOGLE_CLIENT_ID` and restart the server.

Google sign-in works only for an email address that an admin has already added, so strangers cannot create accounts.

## Put it online

**A demo for everyone.** The `Dockerfile` puts the app and a small MySQL in one container, so it runs on any host that takes Docker, also one with only 512 MB of memory:

```
docker build -t school-demo .
docker run -p 4000:4000 school-demo
```

It runs with `DEMO_MODE=true`. Visitors choose a role instead of typing a password. The data is made new at every start and every 3 hours. Visitors cannot change passwords, accounts, the school's name or texts, and no files are kept, because strangers could put anything there. On a free host the first visit after a quiet time is slow, because the host has to start the container again.

**A real school.** Use a MySQL server with backups and a host with a disk that keeps `server/uploads`. Build the client, then set these in `server/.env` or on the host's settings page:

| Setting | Value |
|---|---|
| `NODE_ENV` | `production`: cookies are only sent over HTTPS |
| `HOST` | empty, so that the host can reach the app |
| `JWT_SECRET` | a long random text. The server does not start with an easy one |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` | your database, with a password of your own |
| `DB_SSL` | `true` if the database is on another machine |
| `TRUST_PROXY` | how many servers of the host pass each request on, often `1`. If it is too low, all visitors look like one to the login limit. If it is too high, a visitor can fake an address |

Do not run `db:reset` there. Add the school with `npm run school:add`. The accounts of the demo schools all have the same public password.

## Tests

With MySQL running, use `npm test` in `server`. The tests send real requests to the API and use their own `school_test` database. Most of them check permissions and time limits, for example that a teacher cannot open another teacher's class, or that a quiz accepts no answers after its time is up. `security.test.js` tries what a stranger could do.

## How it works

```
React (client)  →  Express REST API (server)  →  MySQL
       ↑                      ↓
       └── live updates ──────┤
                   server/uploads (files)
```

A request passes three checks:

1. `requireLogin`: who is this? It verifies the JWT and loads the user from the database.
2. `requireRole`: may this kind of user do this?
3. `requireClassAccess` or `requireStudentAccess`: is it their own class or student?

| To read about | Open |
|---|---|
| The tables | `server/db/schema.sql` |
| The API | `server/src/routes/` |
| Who can see which class and student | `server/src/access.js` |
| Which school a request belongs to | `server/src/db.js` and `server/src/schools.js` |
| When attendance is locked | `server/src/rules.js` |
| The school day and the limits for teachers | `server/src/timetable.js` |
| How the demo timetable avoids clashes | `server/db/makeTimetable.js` |
| Warnings, such as falling marks | `server/src/warnings.js` |
| The public demo | `server/src/demo.js`, `Dockerfile`, `demo/` |
| Reading names and marks from a file | `server/src/readTable.js`, `server/src/understandTable.js` |
| The pages | `client/src/pages/` |
| The 3D schools: walls and trees, then light and camera | `client/src/model/buildings.js`, `client/src/model/stage.js` |

## Design decisions

- **MySQL.** The data is made of links: students to classes, parents to children, scores to quizzes. Foreign keys and unique keys keep those links correct.
- **The login token is in an httpOnly, SameSite=Strict cookie.** Scripts on the page cannot read it, and other sites cannot make the browser send it. Changing a password logs out every other device.
- **Attendance is locked by rules the admin sets.** By default a teacher can edit today and yesterday. The admin can unlock one older day for one teacher for a few hours. Changing a saved mark needs a reason, and the old mark, the new mark, the person and the time are kept.
- **The server keeps the quiz clock.** It stores when the student started, so reloading the page or changing the computer's clock gives no extra time. Answers are saved one by one. When time is up, the saved answers are handed in.
- **Quizzes are scored on the server.** The correct answers are never sent to a student who is taking the quiz. The teacher also sees how often a student left the page, which is a hint and not proof.
- **Live updates use Server-Sent Events.** Only the server needs to push, so WebSockets are not needed. The event only says that something changed. The browser then asks for the data, so the usual permission checks still apply.
- **Warnings are simple rules, not AI.** Each one can be explained by the numbers in its text, for example "English fell to 56%, usually 79%".
- **Every school has its own MySQL database.** The other way is one database with a `school_id` in every table, but then one forgotten `WHERE` would show a school another school's children. The server reads the school from the address and picks the database once, in `chooseSchool`. The login cookie names its school, so it does not work in another one. The price is that a change to the tables must be made in every database.
- **The timetable is saved one whole day at a time.** So the mix of 4 lectures, 2 practicals and 1 activity can be checked at once. Two unique keys in the database also stop double bookings: one for the class and one for the teacher.
- **Ratings are shown without names.** The database keeps the writer's id, so that each person rates once a month, but no page or API response shows it. A student's score needs at least 3 parents before it is shown, and a parent's score for their own child is not counted. Only the student, their parents and the staff see it, and there are no comments about children.
- **The news feed is put together when it is opened.** Written news comes from its own table. New homework, quizzes, lessons and marks are read from the tables they already have, so nothing is stored twice.
- **Important changes go to an activity log** that nobody can edit in the app.
- **Uploaded files have random names on the server's disk.** Downloads go through a route that checks permission.
- **Salary entries cannot be edited or deleted.** A mistake is fixed by adding an entry for the difference. Amounts use `DECIMAL`, because floating-point numbers are not exact.
- **Password guessing is slowed down.** After 10 wrong passwords, an account is locked for that internet address for 15 minutes. The answer to a wrong password is the same, and takes as long, when the email does not exist, so nobody can find out who has an account.
- **Uploaded lists are read in a separate thread** (`server/src/readUpload.js`) with a limit on time and memory, one at a time. A file made to do harm can stop that thread, but not the server.
- **The browser runs only the app's own scripts.** `server/src/middleware/safetyHeaders.js` sends that rule with each page. It is a second wall: React already shows everything that people type as plain text.
- **Photos are made smaller in the browser before they are sent.** A phone photo of 4 MB becomes a few hundred KB.
- **Accounts are deactivated, not deleted,** so old attendance and grades are kept.

## Limits

- Photos of printed lists are read well enough to check and correct. Handwriting is not. Old `.xls` files must be saved as `.xlsx` first.
- The times of the periods and breaks are fixed in `server/src/timetable.js`. An admin can change what happens in a period, but not when it starts.
- When a teacher is absent, the app does not find a substitute by itself.
- There is no password reset by email. An admin sets a new password.
- Uploaded files are not scanned for viruses.
- Files are on local disk and live updates are kept in memory, so the app runs on one server, not several.
