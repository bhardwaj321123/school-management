import { serverUrl } from './school.js';
import { themeOf } from './theme.js';

// The first letters of the school's name, for places without a logo.
export const lettersOf = (name) => name.split(/\s+/).map((word) => word[0]).join('').slice(0, 2).toUpperCase();

// The small picture in the browser tab: the school's logo, or a shield in its colour with its letters.
export function showTabIcon(school) {
  const letters = lettersOf(school.name).replace(/[&<]/g, (sign) => `&#${sign.charCodeAt(0)};`);
  const shield = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <path d="M1 1h30v16c0 8-6 12-15 15C7 29 1 25 1 17z" fill="${themeOf(school)['--main']}"/>
    <text x="16" y="21" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" font-weight="700" fill="#fff">${letters}</text>
  </svg>`;
  const icon = document.querySelector('link[rel=icon]');
  icon.href = school.logo ? serverUrl(`/school/logo?${school.logo}`) : `data:image/svg+xml,${encodeURIComponent(shield)}`;
}
