// A still picture of a building that an admin has changed. The browser draws it once and keeps it.
import { createStage } from './stage.js';

const made = new Map();
const STORE = 'building-pictures-1'; // a new number here makes all pictures new, for example after the models change

export function pictureOf({ building, design, main_color, name }) {
  const key = JSON.stringify([building, design, main_color, name]);
  if (!made.has(key)) made.set(key, findOrDraw(key, { building, design, name, color: main_color }));
  return made.get(key);
}

async function findOrDraw(key, school) {
  const address = `/building/${encodeURIComponent(key)}`;
  const store = await window.caches?.open(STORE).catch(() => null);
  const kept = await store?.match(address);
  const picture = kept ? await kept.blob() : await draw(school);
  if (store && !kept) {
    for (const old of (await store.keys()).slice(0, -5)) await store.delete(old);
    await store.put(address, new Response(picture)).catch(() => {});
  }
  return URL.createObjectURL(picture);
}

function draw(school) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const stage = createStage(canvas, {
      schools: [school], intro: false, still: { width: 1300, height: 800 }, distance: 0.8,
      onReady: () => canvas.toBlob((blob) => { stage.stop(); if (blob) resolve(blob); else reject(new Error('No picture')); }, 'image/webp', 0.88),
    });
  });
}
