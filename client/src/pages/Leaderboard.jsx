import { motion } from 'motion/react';
import { useAuth } from '../AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import CountUp from '../components/CountUp.jsx';
import { ClassPicker } from '../components/Picker.jsx';
import Status from '../components/Status.jsx';
import { useFetch } from '../useFetch.js';

const SPRING = { type: 'spring', bounce: 0.12, duration: 1.1 };

export default function Leaderboard() {
  const { user } = useAuth();
  return (
    <>
      <h1>Quiz race</h1>
      <p>
        Every correct answer makes a bar longer. If points are equal, whoever got there first is ahead.
        {user.role === 'parent' && ' Only your own child is shown.'}
      </p>
      <ClassPicker>{(schoolClass) => <Track classId={schoolClass.id} />}</ClassPicker>
    </>
  );
}

// Each row is one student. The page loads new data by itself after every quiz (see LiveContext),
// and `layout` makes the rows slide to their new order.
function Track({ classId }) {
  const { user } = useAuth();
  const { data, error } = useFetch(`/classes/${classId}/leaderboard`);
  if (!data?.length) return <Status error={error} data={data} empty="No quizzes have been taken yet." />;

  const pointsPossible = data[0].points_possible;
  return (
    <ol className="race">
      {data.map((row) => (
        <motion.li key={row.student_id} layout transition={SPRING} className={row.student_id === user.id ? 'me' : ''}>
          <b>{row.position}</b>
          <Avatar id={row.student_id} name={row.name} size={44} />
          <div>
            <strong>{row.name}{row.student_id === user.id && ' (you)'}</strong>
            <span className="bar"><motion.i initial={{ width: 0 }} animate={{ width: `${(row.points / pointsPossible) * 100}%` }} transition={SPRING} /></span>
          </div>
          <span><strong><CountUp to={row.points} /></strong> of {pointsPossible}</span>
        </motion.li>
      ))}
    </ol>
  );
}
