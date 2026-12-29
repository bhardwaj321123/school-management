import {
  BookOpen, CalendarCheck, CalendarDays, ChartNoAxesColumn, FileText, Flag, GraduationCap, History, House, Landmark, Hammer, LogOut, Menu as MenuIcon, MessageCircleQuestion, Moon, Newspaper,
  MessagesSquare, Palette, Presentation, ReceiptIndianRupee, School, SlidersHorizontal, Star, Sun, Trophy, UserCheck, Users, Wallet, X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import { useLive } from '../LiveContext.jsx';
import { SCHOOL } from '../school.js';
import { useSchool } from '../SchoolContext.jsx';
import { scrollTo } from '../smoothScroll.js';
import { setDark, useDark } from '../theme.js';
import { useFetch } from '../useFetch.js';
import Avatar from './Avatar.jsx';
import Crest from './Crest.jsx';
import QuickSearch from './QuickSearch.jsx';

const LINKS = {
  home: ['/', 'Home', House],
  school: ['/school', 'Our school', Landmark],
  look: ['/school/edit', 'School look', Palette],
  building: ['/school/building', 'School building', Hammer],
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
const WORK = ['attendance', 'lessons', 'homework', 'quizzes', 'race', 'marks'];
// The menu of each role, in groups. The first group has no title.
const MENUS = {
  admin: { '': ['home', 'school', 'news', 'messages'], People: ['people', 'classes', 'teachers', 'students', 'clubs'], Learning: WORK, Office: ['fees', 'salaries', 'building', 'look', 'rules', 'activity'] },
  principal: { '': ['home', 'school', 'news'], People: ['classes', 'teachers', 'students', 'clubs'], Learning: WORK, Office: ['fees'] },
  teacher: { '': ['home', 'timetable', 'news', 'messages'], Learning: WORK, School: ['classes', 'students', 'clubs', 'school', 'salaries'] },
  student: { '': ['home', 'timetable', 'news'], Learning: [...WORK, 'report'], School: ['myClass', 'clubs', 'reviews', 'fees', 'school'] },
  parent: { '': ['home', 'messages', 'report', 'fees', 'news'], Learning: WORK, School: ['timetable', 'myClass', 'clubs', 'ratings', 'school'] },
};
// On a phone these four stay at the bottom of the screen, next to the button for the whole menu.
const SHORTCUTS = {
  admin: ['home', 'people', 'attendance', 'fees'],
  principal: ['home', 'classes', 'attendance', 'news'],
  teacher: ['home', 'attendance', 'homework', 'messages'],
  student: ['home', 'timetable', 'homework', 'quizzes'],
  parent: ['home', 'messages', 'report', 'fees'],
};
const isExact = (to) => to === '/' || to === '/school';

export default function Layout() {
  const { user, logout } = useAuth();
  const { school } = useSchool();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const isDark = useDark();
  const [isOpen, setIsOpen] = useState(false); // the menu on a phone
  const groups = Object.entries(MENUS[user.role]).map(([title, names]) => [title, names.map((name) => LINKS[name])]);

  // A new page starts at its top, also if the page before was scrolled down.
  useEffect(() => {
    scrollTo(0, { atOnce: true });
    setIsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const close = (event) => { if (event.key === 'Escape') setIsOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [isOpen]);

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <div className="app">
      <header className="top-bar">
        <Crest school={school} code={SCHOOL} size={36} />
        <strong>{school.name}</strong>
        <NavLink to="/account" aria-label="Your profile"><Avatar id={user.id} name={user.name} size={36} /></NavLink>
      </header>
      <nav className={`menu ${isOpen ? 'open' : ''}`} aria-label="Main">
        <div className="menu-school">
          <Crest school={school} code={SCHOOL} size={46} />
          <Link to="/school"><strong>{school.name}</strong><small>Education Management System</small></Link>
          <button className="icon-button menu-close" onClick={() => setIsOpen(false)} aria-label="Close the menu"><X size={22} /></button>
        </div>
        <QuickSearch pages={groups.flatMap(([, links]) => links)} />
        <div className="menu-list">
          {groups.map(([title, links]) => (
            <div key={title}>
              {title && <h2>{title}</h2>}
              <ul>
                {links.map(([to, label, Icon]) => (
                  <li key={to}>
                    <NavLink to={to} end={isExact(to)} onClick={() => setIsOpen(false)}>
                      {({ isActive }) => (
                        <>
                          {isActive && <motion.span className="menu-marker" layoutId="menu-marker" transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }} />}
                          <Icon size={21} aria-hidden />
                          <span>{label}</span>
                          {to === '/messages' && <Unread />}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="menu-user">
          <NavLink className="menu-account" to="/account" title="Your profile">
            <Avatar id={user.id} name={user.name} size={40} />
            <span><strong>{user.name}</strong><small>{user.role}</small></span>
          </NavLink>
          <button className="icon-button" onClick={() => setDark(!isDark)} aria-label={isDark ? 'Light colours' : 'Dark colours'} title={isDark ? 'Light colours' : 'Dark colours'}>{isDark ? <Sun size={20} /> : <Moon size={20} />}</button>
          <button className="icon-button" onClick={handleLogout} aria-label="Log out" title="Log out"><LogOut size={20} /></button>
        </div>
      </nav>
      <button className="menu-shade" tabIndex={-1} aria-hidden onClick={() => setIsOpen(false)} />
      <motion.main key={pathname} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }}>
        <Outlet />
      </motion.main>
      <nav className="bottom-bar" aria-label="Shortcuts">
        {SHORTCUTS[user.role].map((name) => LINKS[name]).map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={isExact(to)}><i><Icon size={22} aria-hidden />{to === '/messages' && <Unread />}</i>{label}</NavLink>
        ))}
        <button onClick={() => setIsOpen(true)} aria-expanded={isOpen}><i><MenuIcon size={22} aria-hidden /></i>Menu</button>
      </nav>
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
          <motion.div key={latest.id} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}>
            {latest.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
