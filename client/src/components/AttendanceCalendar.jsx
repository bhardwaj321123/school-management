import { formatDate } from '../format.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LETTERS = { present: 'P', late: 'L', absent: 'A', leave: 'Lv' };

// One block per month. Each marked day has a letter as well as a colour.
export default function AttendanceCalendar({ records }) {
  const statusOn = Object.fromEntries(records.map((record) => [record.date, record.status]));
  const months = [...new Set(records.map((record) => record.date.slice(0, 7)))]; // newest first

  return (
    <div className="calendar">
      {months.map((month) => <Month key={month} month={month} statusOn={statusOn} />)}
    </div>
  );
}

function Month({ month, statusOn }) {
  const first = new Date(`${month}-01`);
  const emptyCells = (first.getUTCDay() + 6) % 7; // how many days of the first week belong to the month before
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const title = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  return (
    <section>
      <h2>{title}</h2>
      <div className="calendar-grid">
        {DAYS.map((day) => <small key={day}>{day}</small>)}
        {Array.from({ length }, (_, index) => {
          const date = `${month}-${String(index + 1).padStart(2, '0')}`;
          const status = statusOn[date];
          return (
            <div
              key={date}
              className={`day ${status ?? ''}`}
              style={index === 0 ? { gridColumnStart: emptyCells + 1 } : undefined}
              title={`${formatDate(date)}: ${status ?? 'not marked'}`}
            >
              <span>{index + 1}</span>
              {status && <strong aria-label={status}>{LETTERS[status]}</strong>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
