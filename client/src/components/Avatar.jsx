import { usePhoto } from '../PhotoContext.jsx';
import { serverUrl } from '../school.js';

// The person's photo, or their initials. The same person always gets the same shade of the school's colour.
export default function Avatar({ id, name, size = 48 }) {
  const photo = usePhoto(id);
  if (photo) return <img className="avatar photo" width={size} height={size} src={serverUrl(`/photos/${id}?${photo}`)} alt="" />;

  const words = name.split(' ');
  return (
    <span className={`avatar shade-${id % 4}`} style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {words[0][0]}{words.length > 1 && words.at(-1)[0]}
    </span>
  );
}
