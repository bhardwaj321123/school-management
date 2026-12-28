import { useState } from 'react';
import { formatDate } from '../format.js';

const WIDTH = 320;
const HEIGHT = 130;
const PADDING = 14;

// One subject: the student's percentages as a line, and the class average as a dashed line.
export default function SubjectChart({ subject, exams }) {
  const [chosen, setChosen] = useState(exams.length - 1);
  const shown = exams[Math.min(chosen, exams.length - 1)];
  const change = exams.length > 1 ? shown.percent - exams[0].percent : 0;

  const x = (index) => (exams.length === 1 ? WIDTH / 2 : PADDING + (index / (exams.length - 1)) * (WIDTH - 2 * PADDING));
  const y = (percent) => HEIGHT - PADDING - (percent / 100) * (HEIGHT - 2 * PADDING);
  const line = (field) => exams.map((exam, index) => `${x(index)},${y(exam[field])}`).join(' ');

  return (
    <figure className="subject">
      <figcaption>
        <h2>{subject}</h2>
        <strong>{shown.percent}%</strong>
        <span>
          {shown.title}, {formatDate(shown.date)}: {shown.marks} out of {shown.max_marks}. Class average {shown.class_percent}%.
          {chosen > 0 && change !== 0 && ` ${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} points since ${exams[0].title}.`}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label={`${subject} marks over time`}>
        {[0, 50, 100].map((percent) => <line key={percent} x1="0" x2={WIDTH} y1={y(percent)} y2={y(percent)} className="grid" />)}
        <polyline points={line('class_percent')} className="class-line" />
        <polyline points={line('percent')} className="own-line" />
        {exams.map((exam, index) => (
          <g key={exam.id} tabIndex={0} role="button" aria-label={`${exam.title}: ${exam.percent}%`} onMouseEnter={() => setChosen(index)} onFocus={() => setChosen(index)} onClick={() => setChosen(index)}>
            {/* A wide invisible area, so the point is easy to hit with a finger. */}
            <rect x={x(index) - 26} y="0" width="52" height={HEIGHT} fill="transparent" />
            <circle cx={x(index)} cy={y(exam.percent)} r={exam === shown ? 8 : 5} className="own-point" />
          </g>
        ))}
      </svg>
      <p className="key"><span className="key-own" /> Student <span className="key-class" /> Class average</p>
    </figure>
  );
}
