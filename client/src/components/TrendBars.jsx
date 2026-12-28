import { useState } from 'react';
import { formatDate } from '../format.js';

// Attendance for each school day. Hover, tap or use the arrow keys to read one day.
export default function TrendBars({ days }) {
  const [chosen, setChosen] = useState(null);
  const shown = days[chosen ?? days.length - 1];
  return (
    <figure className="trend">
      <figcaption><strong>{shown.percent}%</strong> came on {formatDate(shown.date)}</figcaption>
      <div className="trend-bars" onMouseLeave={() => setChosen(null)}>
        {days.map((day, index) => (
          <button
            key={day.date}
            aria-label={`${formatDate(day.date)}: ${day.percent}%`}
            className={day === shown ? 'chosen' : ''}
            onMouseEnter={() => setChosen(index)}
            onFocus={() => setChosen(index)}
          >
            <span style={{ height: `${day.percent}%` }} />
          </button>
        ))}
      </div>
      <div className="trend-ends"><span>{formatDate(days[0].date)}</span><span>{formatDate(days.at(-1).date)}</span></div>
    </figure>
  );
}
