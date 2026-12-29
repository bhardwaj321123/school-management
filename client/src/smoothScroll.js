// Lenis evens out the steps of a mouse wheel, so that the page glides. Lists inside the page scroll as usual.
import Lenis from 'lenis';

let lenis = null;

export function startSmoothScroll() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  lenis = new Lenis({ autoRaf: true, lerp: 0.12, allowNestedScroll: true, prevent: (node) => node.tagName === 'DIALOG' });
}

export function scrollTo(target, { atOnce = false } = {}) {
  if (lenis) lenis.scrollTo(target, { immediate: atOnce, force: true });
  else if (typeof target === 'number') window.scrollTo(0, target);
  else target.scrollIntoView();
}
