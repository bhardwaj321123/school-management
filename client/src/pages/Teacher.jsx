import { Link, useParams } from 'react-router';
import AttendanceCalendar from '../components/AttendanceCalendar.jsx';
import Stars from '../components/Stars.jsx';
import Status from '../components/Status.jsx';
import { formatMonth } from '../format.js';
import { useFetch } from '../useFetch.js';

export default function Teacher() {
  const { teacherId } = useParams();
  const { data, error } = useFetch(`/teachers/${teacherId}`);
  if (!data) return <Status error={error} data={data} />;

  const comments = data.reviews.filter((review) => review.comment); // the averages count the others too

  return (
    <>
      <Link to="/teachers">Back to teachers</Link>
      <h1>{data.name}</h1>
      <div className="columns">
        <section>
          <h2>Ratings by students and parents</h2>
          <p>Names are never shown, so everyone can be honest.</p>
          <p className="big-line">{['student', 'parent'].map((role) => <Average key={role} role={role} reviews={data.reviews} />)}</p>
          <Status data={comments} empty="No comments yet." />
          <ul className="remarks">
            {comments.map((review, index) => (
              <li key={index}><div><Stars value={review.stars} />{review.comment}<small>A {review.written_by}, {formatMonth(review.month)}</small></div></li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Attendance</h2>
          <Status data={data.days} empty="No attendance yet." />
          <AttendanceCalendar records={data.days} />
        </section>
      </div>
    </>
  );
}

function Average({ role, reviews }) {
  const stars = reviews.filter((review) => review.written_by === role).map((review) => review.stars);
  if (stars.length === 0) return null;
  const average = stars.reduce((sum, value) => sum + value, 0) / stars.length;
  return <span className="average"><strong>{average.toFixed(1)}</strong> from {stars.length} {role} ratings</span>;
}
