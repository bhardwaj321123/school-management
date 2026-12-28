import { Upload } from 'lucide-react';
import { useState } from 'react';

// A box to drop a file on. Clicking it opens the normal file window.
export default function FileDrop({ accept, onFile, isBusy, busyText, children }) {
  const [isOver, setIsOver] = useState(false);

  function take(files) {
    setIsOver(false);
    if (files[0] && !isBusy) onFile(files[0]);
  }

  return (
    <label
      className={`file-drop ${isOver ? 'over' : ''} ${isBusy ? 'busy' : ''}`}
      onDragOver={(event) => { event.preventDefault(); setIsOver(true); }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(event) => { event.preventDefault(); take(event.dataTransfer.files); }}
    >
      <Upload size={26} aria-hidden />
      <span>{isBusy ? busyText : children}</span>
      <input type="file" accept={accept} disabled={isBusy} onChange={(event) => { take(event.target.files); event.target.value = ''; }} />
    </label>
  );
}
