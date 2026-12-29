// The surfaces of the school models. Every picture on them (bricks, stone, leaves, grass) is drawn here
// with code, so there are no image files to load.
import * as THREE from 'three';

// Always the same "random" numbers, so a model looks the same each time.
export function makeRandom(seed = 7) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

function draw(width, height, paint, { repeat = true, color = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Two pictures from the same bricks: the colours, and the heights that light and shadow follow.
function bricks([hue, saturation, light], mortar) {
  const random = makeRandom(11);
  const rows = 16;
  const list = [];
  for (let row = 0; row < rows; row++) {
    for (let column = -1; column < 8; column++) list.push({ x: (column + (row % 2) / 2) * 64, y: row * 32, tone: random(), warm: random() });
  }
  const paint = (background, fill) => (ctx, width, height) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    for (const brick of list) {
      ctx.fillStyle = fill(brick);
      ctx.fillRect(brick.x + 2, brick.y + 2, 60, 28);
      if (brick.x < 0) ctx.fillRect(brick.x + 514, brick.y + 2, 60, 28);
    }
  };
  const map = draw(512, 512, paint(mortar, ({ tone, warm }) => `hsl(${hue + warm * 8 - 4} ${saturation - tone * 12}% ${light + tone * 11 - 5}%)`));
  const bumpMap = draw(512, 512, paint('#333', ({ tone }) => `hsl(0 0% ${78 + tone * 20}%)`), { color: false });
  for (const texture of [map, bumpMap]) texture.repeat.set(1 / 1.9, 1 / 1.3); // one picture covers 1.9 x 1.3 metres
  return { map, bumpMap, bumpScale: 1.1, roughness: 0.92 };
}

function stonePanels() {
  const random = makeRandom(5);
  const map = draw(512, 512, (ctx) => {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 4; x++) {
        ctx.fillStyle = `hsl(${33 + random() * 5} ${26 + random() * 8}% ${72 + random() * 6}%)`;
        ctx.fillRect(x * 128, y * 64, 128, 64);
        ctx.fillStyle = 'rgb(96 78 58 / 0.55)';
        ctx.fillRect(x * 128, y * 64, 128, 2.5);
        ctx.fillRect(x * 128, y * 64, 2.5, 64);
      }
    }
  });
  map.repeat.set(1 / 4.8, 1 / 3.6);
  return { map, roughness: 0.62 };
}

function speckled(base, spread, size, metres) {
  const random = makeRandom(3);
  const [hue, saturation, light] = base;
  const map = draw(512, 512, (ctx) => {
    ctx.fillStyle = `hsl(${hue} ${saturation}% ${light}%)`;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26_000; i++) {
      ctx.fillStyle = `hsl(${hue + random() * 14 - 7} ${saturation}% ${light + (random() - 0.5) * spread}% / 0.5)`;
      ctx.fillRect(random() * 512, random() * 512, size * random() + 0.6, size * random() + 0.6);
    }
  });
  map.repeat.set(1 / metres, 1 / metres);
  return { map, roughness: 1 };
}

// A small bunch of leaves on a see-through card. Many of them together make a tree or a hedge.
function leafCard() {
  const random = makeRandom(21);
  return draw(128, 128, (ctx) => {
    for (let i = 0; i < 120; i++) {
      const angle = random() * Math.PI * 2;
      const away = Math.sqrt(random()) * 56;
      ctx.save();
      ctx.translate(64 + Math.cos(angle) * away, 64 + Math.sin(angle) * away);
      ctx.rotate(random() * Math.PI * 2);
      ctx.fillStyle = `hsl(${82 + random() * 24} ${26 + random() * 14}% ${27 + random() * 20}%)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, { repeat: false });
}

// The sky that windows reflect and that lights the shadows softly.
export function skyPicture() {
  const random = makeRandom(9);
  const sky = draw(1024, 512, (ctx) => {
    const air = ctx.createLinearGradient(0, 0, 0, 512);
    for (const [stop, color] of [[0, '#3d7fc4'], [0.34, '#8fbde4'], [0.49, '#eaf2f8'], [0.5, '#9a9a86'], [1, '#5f6450']]) air.addColorStop(stop, color);
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, 1024, 512);
    for (let cloud = 0; cloud < 16; cloud++) {
      const x = random() * 1024;
      const y = 70 + random() * 140;
      for (let puff = 0; puff < 22; puff++) {
        const px = x + (random() - 0.5) * 170;
        const py = y + (random() - 0.5) * 30;
        const size = 12 + random() * 30;
        const soft = ctx.createRadialGradient(px, py, 0, px, py, size);
        soft.addColorStop(0, 'rgb(255 255 255 / 0.4)');
        soft.addColorStop(1, 'rgb(255 255 255 / 0)');
        ctx.fillStyle = soft;
        ctx.fillRect(px - size, py - size, size * 2, size * 2);
      }
    }
  }, { repeat: false });
  sky.mapping = THREE.EquirectangularReflectionMapping;
  return sky;
}

// A long name goes on up to `lines` lines, and gets smaller until it fits.
export function signPicture(text, color, lines = 1) {
  return draw(1024, 160 * lines, (ctx, width, height) => {
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = lines > 1 ? 190 : 104;
    let rows;
    do {
      ctx.font = `600 ${size}px 'Source Serif 4 Variable', Georgia, serif`;
      rows = [];
      for (const word of text.split(/\s+/)) {
        const longer = rows.length ? `${rows.at(-1)} ${word}` : word;
        if (rows.length && ctx.measureText(longer).width > width - 40) rows.push(word);
        else rows[Math.max(0, rows.length - 1)] = longer;
      }
      size -= 2;
    } while (size > 20 && (rows.length > lines || rows.length * size * 1.05 > height || rows.some((row) => ctx.measureText(row).width > width - 40)));
    rows.forEach((row, index) => ctx.fillText(row, width / 2, height / 2 + (index - (rows.length - 1) / 2) * size * 1.05));
  }, { repeat: false });
}

// Rows of round tiles. They are drawn in grey, and the colour of the material makes them red, blue or green.
function roofTiles() {
  const random = makeRandom(13);
  const map = draw(256, 256, (ctx) => {
    for (let row = 0; row < 8; row++) {
      for (let column = -1; column < 8; column++) {
        const x = (column + (row % 2) / 2) * 32;
        const shade = ctx.createLinearGradient(x, 0, x + 32, 0);
        const light = 74 + random() * 16;
        for (const [stop, change] of [[0, -26], [0.4, 8], [1, -30]]) shade.addColorStop(stop, `hsl(0 0% ${light + change}%)`);
        ctx.fillStyle = shade;
        ctx.fillRect(x, row * 32, 32, 32);
        ctx.fillStyle = 'rgb(0 0 0 / 0.35)';
        ctx.fillRect(x, row * 32 + 28, 32, 4);
      }
    }
  });
  map.repeat.set(1 / 3.2, 1 / 3.6);
  return { map, bumpMap: map, bumpScale: 1.2, roughness: 0.8 };
}

function clockFace() {
  return draw(256, 256, (ctx) => {
    ctx.fillStyle = '#fbf7ec';
    ctx.fillRect(0, 0, 256, 256);
    ctx.translate(128, 128);
    ctx.fillStyle = '#26231f';
    const hand = (turn, from, to, width) => { ctx.save(); ctx.rotate(turn); ctx.fillRect(-width / 2, -to, width, to - from); ctx.restore(); };
    for (let hour = 0; hour < 12; hour++) hand((hour / 12) * Math.PI * 2, hour % 3 ? 100 : 88, 114, hour % 3 ? 6 : 10);
    hand(((8 + 0.5) / 12) * Math.PI * 2, -14, 62, 12); // half past eight, when the first lesson starts
    hand(Math.PI, -14, 92, 8);
  }, { repeat: false });
}

export function makeMaterials(schoolColor, { paintColor, trimColor, tilesColor }) {
  const standard = (options) => new THREE.MeshStandardMaterial(options);
  return {
    redBrick: standard(bricks([4, 52, 40], '#a08d80')),
    brownBrick: standard(bricks([12, 40, 37], '#9b8878')),
    stone: standard(stonePanels()),
    paint: standard({ color: paintColor, roughness: 0.85 }),
    trim: standard({ color: trimColor, roughness: 0.75 }),
    tiles: standard({ ...roofTiles(), color: tilesColor }),
    white: standard({ color: '#eeeae2', roughness: 0.75 }),
    concrete: standard(speckled([40, 6, 68], 14, 3, 5)),
    paving: standard(speckled([36, 10, 66], 16, 2.4, 4)),
    grass: standard(speckled([80, 27, 36], 26, 2.4, 9)),
    hedge: standard({ color: '#3c4f28', roughness: 1 }),
    busYellow: standard({ color: '#f2b01e', roughness: 0.32, metalness: 0.1 }),
    busGlass: standard({ color: '#1f2a33', roughness: 0.08, metalness: 0.6 }),
    base: standard({ color: '#d9d6ce', roughness: 0.6 }),
    frame: standard({ color: '#f4f2ee', roughness: 0.5 }),
    darkFrame: standard({ color: '#3b3733', roughness: 0.5, metalness: 0.3 }),
    glass: standard({ color: '#9fb6c6', roughness: 0.04, metalness: 0.55, transparent: true, opacity: 0.42, envMapIntensity: 1.7 }),
    room: standard({ color: '#2a2c30', roughness: 1, emissive: '#ffc46b', emissiveIntensity: 0 }),
    darkRoom: standard({ color: '#212328', roughness: 1 }),
    curtain: standard({ color: '#d8cdb8', roughness: 1, emissive: '#ffb75e', emissiveIntensity: 0 }),
    metal: standard({ color: '#c9ccce', roughness: 0.35, metalness: 0.7 }),
    tank: standard({ color: '#1b1c1e', roughness: 0.45 }),
    wood: standard({ color: '#b98a58', roughness: 0.7 }),
    bark: standard({ color: '#6a5138', roughness: 1 }),
    clay: standard({ color: '#a4532f', roughness: 0.9 }),
    school: standard({ color: schoolColor, roughness: 0.55 }), // doors and the flag, in the school's own colour
    leaves: standard({ map: leafCard(), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9 }),
    flag: standard({ color: schoolColor, roughness: 0.55, side: THREE.DoubleSide }),
    court: standard({ color: '#2f6f8f', roughness: 0.8 }),
    solar: standard({ color: '#16294d', roughness: 0.12, metalness: 0.7 }),
    clock: standard({ map: clockFace(), roughness: 0.6, emissive: '#ffe9bd', emissiveIntensity: 0 }),
    lamp: standard({ color: '#fff3da', emissive: '#ffd08a', emissiveIntensity: 0 }),
  };
}
