import { Navigate, Route, Routes } from 'react-router';
import Layout from './components/Layout.jsx';
import { LiveProvider } from './LiveContext.jsx';
import { PhotoProvider } from './PhotoContext.jsx';
import Account from './pages/Account.jsx';
import Activity from './pages/Activity.jsx';
import Attendance from './pages/Attendance.jsx';
import ClassPage from './pages/ClassPage.jsx';
import Classes from './pages/Classes.jsx';
import Clubs from './pages/Clubs.jsx';
import ExamForm from './pages/ExamForm.jsx';
import Fees from './pages/Fees.jsx';
import Home from './pages/Home.jsx';
import Homework from './pages/Homework.jsx';
import HomeworkSubmissions from './pages/HomeworkSubmissions.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Lessons from './pages/Lessons.jsx';
import Marks from './pages/Marks.jsx';
import Messages from './pages/Messages.jsx';
import News from './pages/News.jsx';
import NewQuiz from './pages/NewQuiz.jsx';
import Quizzes from './pages/Quizzes.jsx';
import QuizResults from './pages/QuizResults.jsx';
import Ratings from './pages/Ratings.jsx';
import { FamilyReport, StudentReport } from './pages/Report.jsx';
import Rules from './pages/Rules.jsx';
import Salaries from './pages/Salaries.jsx';
import SchoolBuilding from './pages/SchoolBuilding.jsx';
import SchoolList from './pages/SchoolList.jsx';
import SchoolPage from './pages/SchoolPage.jsx';
import SchoolSettings from './pages/SchoolSettings.jsx';
import { FeeReceipt, StudentFees } from './pages/StudentFees.jsx';
import Students from './pages/Students.jsx';
import Teacher from './pages/Teacher.jsx';
import Teachers from './pages/Teachers.jsx';
import TakeQuiz from './pages/TakeQuiz.jsx';
import Timetable from './pages/Timetable.jsx';
import Users from './pages/Users.jsx';
import { canEdit, isLeader, isStaff } from './roles.js';

// Everything behind the login. It is a file of its own, so that the login page opens quickly.
export default function LoggedIn({ user }) {
  // Hiding pages by role keeps the menu tidy. It is not the security:
  // the server checks the role again on every request.
  return (
    <LiveProvider>
      <PhotoProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/attendance" element={<Attendance />} />
            <Route path="/marks" element={<Marks />} />
            <Route path="/quizzes" element={<Quizzes />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/homework" element={<Homework />} />
            <Route path="/school" element={<SchoolPage />} />
            <Route path="/news" element={<News />} />
            <Route path="/timetable" element={<Timetable />} />
            <Route path="/clubs" element={<Clubs />} />
            <Route path="/classes" element={<Classes />} />
            <Route path="/classes/:classId" element={<ClassPage />} />
            <Route path="/lessons" element={<Lessons />} />
            <Route path="/account" element={<Account />} />

            {user.role !== 'teacher' && (
              <>
                <Route path="/fees" element={<Fees />} />
                <Route path="/fees/:studentId/receipts/:paymentId" element={<FeeReceipt />} />
              </>
            )}
            {user.role === 'student' && <Route path="/quizzes/:quizId" element={<TakeQuiz />} />}
            {!isStaff(user) && <Route path="/report" element={<FamilyReport />} />}
            {!isStaff(user) && <Route path="/ratings" element={<Ratings />} />}
            {user.role !== 'student' && user.role !== 'principal' && <Route path="/messages" element={<Messages />} />}

            {isStaff(user) && (
              <>
                <Route path="/students" element={<Students />} />
                <Route path="/students/:studentId" element={<StudentReport />} />
                <Route path="/marks/:examId" element={<ExamForm />} />
                <Route path="/quizzes/:quizId/results" element={<QuizResults />} />
                <Route path="/homework/:homeworkId/submissions" element={<HomeworkSubmissions />} />
              </>
            )}
            {canEdit(user) && (
              <>
                <Route path="/quizzes/new/:classId" element={<NewQuiz />} />
                <Route path="/marks/new/:classId" element={<ExamForm />} />
                <Route path="/salaries" element={<Salaries />} />
              </>
            )}
            {isLeader(user) && (
              <>
                <Route path="/fees/:studentId" element={<StudentFees />} />
                <Route path="/teachers" element={<Teachers />} />
                <Route path="/teachers/:teacherId" element={<Teacher />} />
              </>
            )}
            {user.role === 'admin' && (
              <>
                <Route path="/users" element={<Users />} />
                <Route path="/users/import" element={<SchoolList />} />
                <Route path="/school/edit" element={<SchoolSettings />} />
                <Route path="/school/building" element={<SchoolBuilding />} />
                <Route path="/rules" element={<Rules />} />
                <Route path="/activity" element={<Activity />} />
              </>
            )}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </PhotoProvider>
    </LiveProvider>
  );
}
