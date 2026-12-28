import { useState } from 'react';
import { useFetch } from '../useFetch.js';
import { groupBy } from '../format.js';
import Status from './Status.jsx';

// ClassPicker and StudentPicker load the choices this user may see, select the first,
// and pass the selected one to `children`, which is a function that draws the page.

export function ClassPicker({ children }) {
  return <Picker path="/classes" label="Class" empty="You have no classes yet." describe={(c) => c.name}>{children}</Picker>;
}

export function StudentPicker({ children }) {
  return (
    <Picker path="/students" label="Student" empty="No student is linked to your account yet." describe={(s) => s.name}>
      {children}
    </Picker>
  );
}

function Picker({ path, label, empty, describe, children }) {
  const { data: items, error } = useFetch(path);
  // Remembered while the tab is open, so the choice stays when you go to another page.
  const [chosenId, setChosenId] = useState(() => Number(sessionStorage.getItem(path)));

  function choose(id) {
    sessionStorage.setItem(path, id);
    setChosenId(id);
  }

  if (!items?.length) return <Status error={error} data={items} empty={empty} />;
  const chosen = items.find((item) => item.id === chosenId) ?? items[0];
  const isLong = items.length > 6 && items[0].grade; // the whole school: choose the class first, then the section

  return (
    <>
      {isLong && <GradePicker items={items} chosen={chosen} onChoose={choose} />}
      {items.length > 1 && !isLong && (
        <div className="picker" role="group" aria-label={label}>
          {items.map((item) => (
            <button key={item.id} aria-pressed={item.id === chosen.id} onClick={() => choose(item.id)}>{describe(item)}</button>
          ))}
        </div>
      )}
      {/* The key resets the page's state when another class or student is chosen. */}
      <div key={chosen.id}>{children(chosen)}</div>
    </>
  );
}

function GradePicker({ items, chosen, onChoose }) {
  const grades = groupBy(items, 'grade');
  return (
    <>
      <div className="picker grades" role="group" aria-label="Class">
        {[...new Set(items.map((item) => item.grade))].map((grade) => (
          <button key={grade} aria-pressed={grade === chosen.grade} onClick={() => onChoose(grades[grade][0].id)}>{grade}</button>
        ))}
      </div>
      <div className="picker" role="group" aria-label="Section">
        {grades[chosen.grade].map((item) => (
          <button key={item.id} aria-pressed={item.id === chosen.id} onClick={() => onChoose(item.id)}>Section {item.section}</button>
        ))}
      </div>
    </>
  );
}
