// Makes the look of the whole app from the school's two colours, the way Material Design 3 does it:
// each colour becomes a palette of tones from black to white, and every surface, button and text takes a fixed tone.
// So any colour the admin picks gives a page that is easy to read, by day and in dark mode.
import { argbFromHex, Hct, hexFromArgb, TonalPalette } from '@material/material-color-utilities';
import { useSyncExternalStore } from 'react';

export const STYLES = {
  classic: 'Classic: book letters in the titles',
  soft: 'Soft: plain letters, very round corners',
  modern: 'Modern: wide letters, small corners',
};

const EASY_TO_READ = 49; // two tones that lie this far apart always have a contrast of at least 4.5

export function themeOf(school, isDark = false) {
  const main = Hct.fromInt(argbFromHex(school.main_color));
  const accent = Hct.fromInt(argbFromHex(school.accent_color));
  const tones = (hue, chroma) => {
    const palette = TonalPalette.fromHueAndChroma(hue, chroma);
    return (tone) => hexFromArgb(palette.tone(tone));
  };
  const strong = tones(main.hue, main.chroma);
  const calm = tones(main.hue, Math.min(main.chroma, 13));
  const second = tones(accent.hue, Math.max(accent.chroma, 24));
  const grey = tones(main.hue, Math.min(main.chroma, 3));
  const pick = (light, dark) => (isDark ? dark : light);

  // By day the main colour is the school's own, made darker only if white letters would be hard to read on it.
  return {
    '--main': pick(strong(Math.min(main.tone, 100 - EASY_TO_READ)), strong(80)),
    '--on-main': pick('#ffffff', strong(20)),
    '--main-dark': pick(strong(Math.max(8, Math.min(main.tone, 100 - EASY_TO_READ) - 8)), strong(88)),
    '--main-light': pick(strong(70), strong(50)),
    '--main-soft': pick(strong(92), strong(28)),
    '--on-main-soft': pick(strong(12), strong(92)),
    '--accent': second(Math.max(accent.tone, 60)),
    '--on-accent': second(10),
    '--highlight': pick(second(92), second(26)),
    '--on-highlight': pick(second(12), second(92)),
    '--tint': pick(calm(90), calm(28)),
    '--on-tint': pick(calm(12), calm(92)),
    '--page': pick(grey(98), grey(6)),
    '--card': pick('#ffffff', grey(12)),
    '--softer': pick(grey(97), grey(10)),
    '--soft': pick(grey(95), grey(15)),
    '--field': pick(grey(92), grey(20)),
    '--ink': pick(grey(10), grey(91)),
    '--quiet': pick(calm(34), calm(80)),
    '--outline': pick(calm(52), calm(60)),
    '--line': pick(calm(86), calm(28)),
    '--inverse': pick(grey(18), grey(90)),
    '--on-inverse': pick(grey(96), grey(16)),
  };
}

// The software's own pages, where no school is chosen yet.
const OWN_LOOK = { main_color: '#23518f', accent_color: '#ffb938', style: 'soft' };

export function applyTheme(school = OWN_LOOK, isDark = false) {
  const page = document.documentElement;
  page.dataset.style = school.style;
  page.dataset.bsTheme = isDark ? 'dark' : 'light'; // Bootstrap's fields and tables follow this
  for (const [name, value] of Object.entries(themeOf(school, isDark))) page.style.setProperty(name, value);
}

applyTheme(); // until a school is loaded

// Light or dark is the choice of each person, so the browser remembers it.
const listeners = new Set();
const saved = () => { try { return localStorage.getItem('dark') === 'yes'; } catch { return false; } };
let isDarkNow = saved();
export function setDark(isDark) {
  isDarkNow = isDark;
  try { localStorage.setItem('dark', isDark ? 'yes' : 'no'); } catch { /* some browsers do not remember anything */ }
  listeners.forEach((tell) => tell());
}
export const useDark = () => useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell); }, () => isDarkNow);
