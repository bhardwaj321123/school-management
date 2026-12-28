import {
  BookOpen, CalendarCheck, CalendarDays, ChartNoAxesColumn, FileText, Flag, GraduationCap, History, House, Landmark, LogOut, MessageCircleQuestion, Newspaper,
  MessagesSquare, Palette, Presentation, ReceiptIndianRupee, School, SlidersHorizontal, Star, Trophy, UserCheck, Users, Wallet,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import { useLive } from '../LiveContext.jsx';
import { SCHOOL } from '../school.js';
import { useSchool } from '../SchoolContext.jsx';
import { useFetch } from '../useFetch.js';
import Avatar from './Avatar.jsx';
import Crest from './Crest.jsx';
import QuickSearch from './QuickSearch.jsx';

const LINKS = {
  home: ['/', 'Home', House],
  school: ['/school', 'Our school', Landmark],
  look: ['/school/edit', 'School look', Palette],
  news: ['/news', 'News', Newspaper],
  classes: ['/classes', 'Classes', School],
  myClass: ['/classes', 'My class', School],
  timetable: ['/timetable', 'Timetable', CalendarDays],
  clubs: ['/clubs', 'Clubs and cinema', Trophy],
  attendance: ['/attendance', 'Attendance', CalendarCheck],
  lessons: ['/lessons', 'Lessons', Presentation],
  homework: ['/homework', 'Homework', BookOpen],
  quizzes: ['/quizzes', 'Quizzes', MessageCircleQuestion],
  race: ['/leaderboard', 'Quiz race', Flag],
  marks: ['/marks', 'Marks', ChartNoAxesColumn],
  report: ['/report', 'Report card', FileText],
  students: ['/students', 'Students', GraduationCap],
  teachers: ['/teachers', 'Teachers', UserCheck],
  reviews: ['/ratings', 'My teachers', Star],
  ratings: ['/ratings', 'Ratings', Star],
  messages: ['/messages', 'Messages', MessagesSquare],
  people: ['/users', 'Accounts', Users],
  salaries: ['/salaries', 'Salaries', Wallet],
  fees: ['/fees', 'Fees', ReceiptIndianRupee],
  rules: ['/rules', 'School rules', SlidersHorizontal],
  activity: ['/activity', 'Activity log', History],
};
const SCHOOL_WORK = ['attendance', 'lessons', 'homework', 'quizzes', 'race', 'marks'];
const MENUS = {
  admin: ['home', 'school', 'news', 'classes', 'teachers', 'students', ...SCHOOL_WORK, 'clubs', 'messages', 'people', 'fees', 'salaries', 'look', 'rules', 'activity'],
  principal: ['home', 'school', 'news', 'classes', 'teachers', 'students', ...SCHOOL_WORK, 'clubs', 'fees'],
  teacher: ['home', 'school', 'news', 'timetable', 'classes', ...SCHOOL_WORK, 'students', 'clubs', 'messages', 'salaries'],
  student: ['home', 'school', 'news', 'timetable', 'myClass', ...SCHOOL_WORK, 'clubs', 'report', 'reviews', 'fees'],
  parent: ['home', 'school', 'news', 'report', 'messages', 'fees', 'ratings', 'timetable', 'myClass', ...SCHOOL_WORK, 'clubs'],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const { school } = useSchool();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // A new page starts at its top, also if the page before was scrolled down.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <div className="app">
      <nav className="menu" aria-label="Main">
        <div className="menu-school">
          <Crest school={school} code={SCHOOL} size={52} />
          <strong>{school.name}</strong>
          <small>Education Management System</small>
        </div>
        <QuickSearch pages={MENUS[user.role].map((name) => LINKS[name])} />
        <ul>
          {MENUS[user.role].map((name) => LINKS[name]).map(([to, label, Icon]) => (
            <li key={to}>
              <NavLink to={to} end={to === '/' || to === '/school'}>
                {({ isActive }) => (
                  <>
                    {isActive && <motion.span className="menu-marker" layoutId="menu-marker" />}
                    <Icon size={20} aria-hidden />
                    <span>{label}</span>
                    {to === '/messages' && <Unread />}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="menu-user">
          <Avatar id={user.id} name={user.name} size={40} />
          <NavLink className="menu-account" to="/account" title="Your profile">
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </NavLink>
          <button onClick={handleLogout} aria-label="Log out" title="Log out"><LogOut size={20} /></button>
        </div>
      </nav>
      <motion.main key={pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <Outlet />
      </motion.main>
      <NewsPopup />
    </div>
  );
}

function Unread() {
  const { data } = useFetch('/chats');
  const total = data?.reduce((sum, chat) => sum + chat.unread, 0);
  return total > 0 && <b className="unread" aria-label={`${total} unread`}>{total}</b>;
}

// Shows the newest live message to staff for a few seconds.
function NewsPopup() {
  const { news } = useLive();
  const [hiddenId, setHiddenId] = useState(null);
  const latest = news[0];

  useEffect(() => {
    if (!latest) return;
    const timer = setTimeout(() => setHiddenId(latest.id), 5000);
    return () => clearTimeout(timer);
  }, [latest]);

  return (
    <div className="news-popup" role="status">
      <AnimatePresence mode="wait">
        {latest && latest.id !== hiddenId && (
          <motion.div key={latest.id} initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -60, opacity: 0 }}>
            {latest.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
