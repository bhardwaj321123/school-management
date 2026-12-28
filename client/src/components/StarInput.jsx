import { Star } from 'lucide-react';

export default function StarInput({ label, value, onChange, size = 34 }) {
  return (
    <div className="star-row" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} aria-label={`${n} star${n === 1 ? '' : 's'}`} aria-pressed={value === n} onClick={() => onChange(n)}>
          <Star size={size} className={n <= value ? 'full' : ''} aria-hidden />
        </button>
      ))}
    </div>
  );
}
