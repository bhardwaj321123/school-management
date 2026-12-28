// Turns the school's two colours and its style into the look of the whole app.
// The admin can pick any colour. If white letters would be hard to read on the main colour,
// it is made darker; if dark letters would be hard to read on the accent colour, it is made lighter.
const INK = [20, 22, 31];
const WHITE = [255, 255, 255];
const EASY_TO_READ = 4.5; // the contrast that the web accessibility rules (WCAG) ask for

export const STYLES = {
  classic: 'Classic: book letters, small corners',
  soft: 'Soft: plain letters, round corners',
  modern: 'Modern: wide letters, sharp corners',
};

const toRgb = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const mix = (color, other, part) => color.map((value, index) => value + (other[index] - value) * part);

function brightness(rgb) {
  const [r, g, b] = rgb.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one, two) {
  const [dark, light] = [brightness(one), brightness(two)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

// Moves the color step by step towards `goal` until `letters` are easy to read on it.
function readable(hex, letters, goal) {
  let color = toRgb(hex);
  while (contrast(color, letters) < EASY_TO_READ) color = mix(color, goal, 0.06);
  return `rgb(${color.map(Math.round).join(' ')})`;
}

export function themeOf(school) {
  return {
    '--main': readable(school.main_color, WHITE, INK),
    '--accent': readable(school.accent_color, INK, WHITE),
  };
}

export function applyTheme(school) {
  const page = document.documentElement;
  page.dataset.style = school.style;
  for (const [name, value] of Object.entries(themeOf(school))) page.style.setProperty(name, value);
}
