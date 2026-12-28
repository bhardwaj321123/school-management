import { useEffect, useState } from 'react';

// Asks once more before it does something that cannot be undone.
export default function ConfirmButton({ onConfirm, children }) {
  const [isAsking, setIsAsking] = useState(false);

  useEffect(() => {
    if (!isAsking) return;
    const timer = setTimeout(() => setIsAsking(false), 4000);
    return () => clearTimeout(timer);
  }, [isAsking]);

  function handleClick() {
    if (isAsking) onConfirm();
    setIsAsking(!isAsking);
  }

  return (
    <button type="button" className={`btn btn-sm ${isAsking ? 'btn-danger' : 'btn-outline-danger'}`} onClick={handleClick}>
      {isAsking ? 'Press again to confirm' : children}
    </button>
  );
}
