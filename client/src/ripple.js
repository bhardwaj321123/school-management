// The small wave that runs over a button from the point you touch, as in Material Design.
// It is drawn on ::after, so no page has to do anything for it. See .btn and its friends in material.css.
const TOUCHABLE = '.btn, .picker button, .menu a, .bottom-bar :is(a, button), .choice, .room, .story, .quiz-card, .options button, .chats > ul button, .storeys button, .icon-button, .fee-classes button, .add-school, .finder li a';

export function startRipples() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('pointerdown', (event) => {
    const button = event.target.closest?.(TOUCHABLE);
    if (!button || button.disabled) return;
    const { left, top, width, height } = button.getBoundingClientRect();
    const [x, y] = [event.clientX - left, event.clientY - top];
    const size = 2 * Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    button.style.setProperty('--wave-x', `${x}px`);
    button.style.setProperty('--wave-y', `${y}px`);
    button.style.setProperty('--wave-size', `${size}px`);
    button.animate(
      [{ transform: 'translate(-50%, -50%) scale(0.1)', opacity: 0.16 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 0.12, offset: 0.55 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 }],
      { duration: 550, easing: 'cubic-bezier(0.2, 0, 0, 1)', pseudoElement: '::after' }
    );
  }, { passive: true });
}
