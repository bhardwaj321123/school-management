import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';

// A number that counts up to its value, and moves on from there when the value changes.
export default function CountUp({ to }) {
  const text = useRef(null);
  const last = useRef(0);
  const calm = useReducedMotion();

  useEffect(() => {
    const element = text.current; // the last step can come after the page has gone
    const decimals = Number.isInteger(Number(to)) ? 0 : 1;
    const counting = animate(last.current, Number(to), {
      duration: calm ? 0 : 0.9,
      ease: 'easeOut',
      onUpdate: (value) => { last.current = value; element.textContent = value.toFixed(decimals); },
    });
    return () => counting.stop();
  }, [to, calm]);

  return <span ref={text}>{to}</span>;
}
