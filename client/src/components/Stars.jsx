import { Star } from 'lucide-react';

export default function Stars({ value }) {
  return (
    <span className="star-row" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={20} className={n <= Math.round(value) ? 'full' : ''} aria-hidden />)}
    </span>
  );
}
