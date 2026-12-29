// The school buildings, made from a design: its shape, walls, windows, roof and grounds. Sizes are in metres.
// The front looks towards +z. designs.js lists what an admin can choose.
import * as THREE from 'three';
import { designOf } from './designs.js';
import { Kit, STOREY } from './kit.js';
import { signPicture } from './materials.js';

const QUARTER = Math.PI / 2;
const BAY = 5; // one room of the front

// The ground floor of a stone building is brick. All others have the same wall everywhere.
const groundWall = (design) => (design.wall === 'stone' ? 'brownBrick' : design.wall);

// One side of a building, from the ground to the roof. `doors` are the bays where the entrance goes.
function facade(kit, design, width, bays, { doors = [] } = {}) {
  const bay = width / bays;
  const { floors, windows, roof } = design;
  const top = floors * STOREY;
  for (let storey = 0; storey < floors; storey++) {
    const y = storey * STOREY;
    const wall = storey === 0 ? groundWall(design) : design.wall;
    for (let index = 0; index < bays; index++) {
      if (storey === 0 && doors.includes(index)) continue;
      const x = index * bay;
      if (windows === 'pairs') {
        for (const half of [0, bay / 2]) kit.windowBay(storey, wall, x + half, bay / 2, { windowWidth: bay * 0.33, panes: 2 });
        if (kit.random() < 0.2) kit.box(storey, 'white', x + bay * 0.5, y + 0.25, 0.3, 0.95, 0.65, 0.45); // air conditioner
      } else if (windows === 'wide') {
        const isGround = storey === 0;
        kit.windowBay(storey, wall, x, bay, { windowWidth: bay * (isGround ? 0.62 : 0.72), sill: isGround ? 0.7 : 1.05, tall: isGround ? 2.1 : 1.6, panes: 4, frame: 'darkFrame', ledge: false });
      } else {
        for (const half of [0, bay / 2]) kit.archBay(storey, wall, x + half, bay / 2);
      }
    }
    if (windows === 'pairs') {
      for (let index = 0; index <= bays; index++) kit.box(storey, 'trim', index * bay, y, 0.1, 0.55, STOREY, 0.5);
      kit.box(storey, 'trim', width / 2, y + STOREY - 0.5, 0.14, width + 0.5, 0.5, 0.56);
    } else {
      kit.box(storey, storey === 0 || windows === 'arched' ? 'trim' : wall, width / 2, y + STOREY - 0.22, 0.08, width, 0.22, 0.4);
    }
  }
  if (roof === 'tiles') return;
  kit.box(floors, design.wall, width / 2, top, -0.1, width, 1.1, 0.35);
  kit.box(floors, 'trim', width / 2, top + 1.1, -0.1, width + 0.2, 0.15, 0.58);
}

// A block with four outer walls. `open` names the sides that touch another block, so they need no wall.
function block(kit, design, { x, z, width, depth }, { doors, open = [] } = {}) {
  const bays = (length) => Math.max(1, Math.round(length / BAY));
  const side = (name, sx, sz, turn, length, options) => {
    if (!open.includes(name)) kit.at(sx, 0, sz, turn, () => facade(kit, design, length, bays(length), options));
  };
  const [left, right, back, front] = [x - width / 2, x + width / 2, z - depth / 2, z + depth / 2];
  side('front', left, front, 0, width, { doors });
  side('left', left, back, -QUARTER, depth);
  side('right', right, front, QUARTER, depth);
  side('back', right, back, Math.PI, width);
  for (let storey = 0; storey < design.floors; storey++) kit.rooms(storey, x, z, width - 0.6, depth - 0.6);
}

// Which bays the doors take: two in an even front, three in an odd one. Also how wide that is.
function doorway(bays) {
  const doors = bays % 2 ? [(bays - 3) / 2, (bays - 1) / 2, (bays + 1) / 2] : [bays / 2 - 1, bays / 2];
  return { doors, width: doors.length * BAY };
}

// The front low gable that carries the school's name.
function gable(kit, design, x, z) {
  const top = design.floors * STOREY;
  const outline = [[-10.4, 0], [10.4, 0], [10.4, 1.05], [0, 3.1], [-10.4, 1.05]].map(([px, py]) => new THREE.Vector2(px, py));
  const wall = new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.4, bevelEnabled: false });
  kit.add(design.floors, design.wall, wall.translate(x, top, z));
  for (const side of [-1, 1]) {
    const cap = new THREE.BoxGeometry(10.75, 0.2, 0.75).rotateZ(-side * Math.atan2(2.05, 10.4)).translate(x + side * 5.2, top + 2.16, z + 0.2);
    kit.add(design.floors, 'trim', cap);
  }
  return { width: 17, x, y: top + 1.25, z: z + 0.44, storey: design.floors };
}

// Each shape builds its walls, and returns its blocks (for the roof and the trees), its door, sign and flag.
const SHAPES = {
  // A long front with a wing behind it, and round stairs where they meet.
  corner(kit, design) {
    const { floors, bays } = design;
    const width = bays * BAY;
    const front = { x: 16 - width / 2, z: -0.5, width, depth: 13 };
    const wing = { x: 21.5, z: -14, width: 13, depth: 20 };
    const door = doorway(bays);
    block(kit, design, front, door);
    block(kit, design, wing);
    for (let storey = 0; storey < floors; storey++) {
      const y = storey * STOREY;
      kit.cylinder(storey, storey === 0 ? groundWall(design) : design.wall, 19.4, y, -1.4, 3.3, STOREY - 0.5);
      kit.cylinder(storey, 'trim', 19.4, y + STOREY - 0.5, -1.4, 3.5, 0.5);
      for (const turn of [-0.35, 0.35, 1.05]) {
        kit.at(19.4, y, -1.4, turn, () => {
          kit.box(storey, 'frame', 0, 1, 3.24, 0.95, 1.7, 0.14);
          kit.box(storey, 'darkRoom', 0, 1.08, 3.28, 0.79, 1.54, 0.1);
          kit.box(storey, 'glass', 0, 1.08, 3.35, 0.79, 1.54, 0.02);
        });
      }
      if (storey > 0) { // balconies
        kit.box(storey, 'trim', 25.6, y - 0.1, -3, 3.6, 0.2, 2.4);
        kit.box(storey, 'trim', 25.6, y + 0.1, -1.85, 3.6, 0.95, 0.12);
      }
    }
    const top = floors * STOREY;
    kit.cylinder(floors, design.wall, 19.4, top, -1.4, 3.3, 1.7);
    if (design.roof === 'tiles') kit.cylinder(floors, 'tiles', 19.4, top + 1.7, -1.4, 3.9, 3.2, 0.05);
    else kit.cylinder(floors, 'trim', 19.4, top + 1.7, -1.4, 3.55, 0.22);
    return { blocks: [front, wing], door: [front.x, 6, door.width], sign: gable(kit, design, front.x, 6), flag: design.court ? [front.x + 8, 15] : [-20, 13], court: [-23, 15.5], drive: 24 };
  },

  // Two wings around a lawn, a low hall in front, and a tower that carries the name.
  courtyard(kit, design) {
    const { floors } = design;
    const base = groundWall(design);
    const top = floors * STOREY;
    const back = { x: 2, z: -12.5, width: 36, depth: 13 };
    const right = { x: 14, z: 1.5, width: 12, depth: 15 };
    block(kit, design, { ...back, x: -4, width: 24 }, { open: ['left', 'right', 'back'] });
    kit.at(20, 0, -19, Math.PI, () => facade(kit, design, 36, 7));
    kit.at(8, 0, 9, 0, () => facade(kit, design, 12, 3));
    kit.at(20, 0, 9, QUARTER, () => facade(kit, design, 28, 6));
    kit.at(8, 0, -6, -QUARTER, () => facade(kit, design, 15, 3));
    for (let storey = 0; storey < floors; storey++) kit.rooms(storey, 14, -5, 11.4, 27.4);

    for (let storey = 0; storey < floors; storey++) {
      const y = storey * STOREY;
      kit.box(storey, base, -20.5, y, 1.7, 9, STOREY, 0.6);
      kit.box(storey, base, -24.7, y, -8.5, 0.6, STOREY, 21);
      kit.box(storey, base, -16.3, y, -2.2, 0.6, STOREY, 8.4);
      kit.box(storey, base, -20.5, y, -18.7, 9, STOREY, 0.6);
      kit.rooms(storey, -20.5, -8.5, 8, 20);
      if (storey > 0) for (const z of [-3.6, 0]) kit.at(-16, y, z, QUARTER, () => {
        kit.box(storey, 'darkFrame', 0, 0.9, 0.02, 1.7, 1.9, 0.1);
        kit.box(storey, 'room', 0, 0.98, 0.05, 1.54, 1.74, 0.08);
        kit.box(storey, 'glass', 0, 0.98, 0.11, 1.54, 1.74, 0.02);
      });
    }
    kit.box(floors, base, -20.5, top, -8.5, 9, 3, 21);
    kit.box(floors, 'trim', -20.5, top + 3, -8.5, 9.3, 0.18, 21.3);
    lowHall(kit, base, floors > 1);
    return {
      blocks: [back, { ...right, z: -5, depth: 28 }], door: [-8, -6, 7],
      sign: { width: 8.3, lines: 3, x: -20.5, y: Math.max(2.4, STOREY * (floors - 0.6)), z: 2.05, storey: floors - 1 },
      flag: [-9 + 5, 15], court: [-22.5, 13], drive: 30, taken: [{ x: 15.5, z: 14, width: 21, depth: 10 }, { x: -20.5, z: -8.5, width: 9, depth: 21 }],
    };
  },

  // One straight building.
  hall(kit, design) {
    const front = { x: 0, z: -3, width: design.bays * BAY, depth: 14 };
    const door = doorway(design.bays);
    block(kit, design, front, door);
    return { blocks: [front], door: [0, 4, door.width], sign: gable(kit, design, 0, 4), flag: [-8.5, 15], court: [21, 14.5] };
  },

  // A middle block with a wing on each side that comes forward.
  wings(kit, design) {
    const width = design.bays * BAY;
    const middle = { x: 0, z: -11, width, depth: 12 };
    const wing = { z: -4.5, width: 10, depth: 25 };
    const wings = [-1, 1].map((side) => ({ ...wing, x: side * (width / 2 - 1) }));
    const door = doorway(design.bays);
    block(kit, design, middle, { ...door, open: ['left', 'right'] });
    for (const one of wings) block(kit, design, one);
    return { blocks: [middle, ...wings], door: [0, -5, door.width], sign: gable(kit, design, 0, -5), flag: [-5.5, 14], court: [-23.5, 16.5] };
  },
};

// The low block in front of the courtyard, with one long window.
function lowHall(kit, wall, isTall) {
  const low = (width) => {
    kit.box(0, wall, width / 2, 0, -0.2, width, STOREY, 0.4);
    if (!isTall) return;
    kit.box(1, wall, width / 2, STOREY, -0.2, width, 0.8, 0.4);
    kit.box(1, wall, width / 2, STOREY + 2.7, -0.2, width, 1.2, 0.4);
    for (const x of [0.6, width - 0.6]) kit.box(1, wall, x, STOREY + 0.8, -0.2, 1.2, 1.9, 0.4);
    kit.box(1, 'glass', width / 2, STOREY + 0.8, -0.2, width - 2.4, 1.9, 0.03);
    kit.box(1, 'room', width / 2, STOREY + 0.8, -1.2, width - 2.4, 1.9, 0.05);
    for (let x = 1.2; x <= width - 1.1; x += (width - 2.4) / Math.round((width - 2.4) / 1.6)) kit.box(1, 'darkFrame', x, STOREY + 0.8, -0.16, 0.08, 1.9, 0.12);
  };
  kit.at(5, 0, 19, 0, () => low(21));
  kit.at(5, 0, 9, -QUARTER, () => low(10));
  kit.at(26, 0, 19, QUARTER, () => low(10));
  kit.rooms(0, 15.5, 14, 20.2, 9.2);
  if (isTall) kit.rooms(1, 15.5, 14, 20.2, 9.2);
  const top = isTall ? STOREY * 2 + 0.3 : STOREY - 0.1;
  kit.box(1, 'concrete', 15.5, top, 14, 20.4, 0.2, 9.4);
  kit.box(1, 'trim', 15.5, top + 0.65, 18.9, 21.2, 0.12, 0.6);
}

// ---- The roof ----
function makeRoof(kit, design, blocks, [doorX]) {
  const { floors, roof, solar, tower } = design;
  const top = floors * STOREY;
  const [main, ...others] = blocks;
  if (roof === 'tiles') {
    for (const one of blocks) kit.hipRoof(floors, 'tiles', one.x, top, one.z, one.width, one.depth);
  } else {
    for (const { x, z, width, depth } of blocks) kit.box(floors, 'concrete', x, top, z, width - 0.4, 0.2, depth - 0.4);
    const right = main.x + main.width / 2;
    if (tower === 'none') {
      kit.box(floors, design.wall, right - 10, top, main.z - 2.5, 6, 2.7, 4.5); // the room at the top of the stairs
      kit.box(floors, 'trim', right - 10, top + 2.7, main.z - 2.5, 6.6, 0.2, 5.1);
    }
    if (!solar) for (const x of [0, 2.6, 5.2]) tank(kit, floors, main.x - main.width / 2 + 5 + x, main.z - main.depth / 2 + 3);
    if (others[0]) tank(kit, floors, others.at(-1).x, others.at(-1).z - 3);
  }
  if (roof === 'garden') {
    for (const { x, z, width, depth } of blocks) roofGarden(kit, floors, top, x, z + depth * 0.18, width - 4, depth * 0.45);
  }
  if (solar) solarPanels(kit, design, main, top);
  if (tower !== 'none') makeTower(kit, design, doorX, top, main.z);
}

function roofGarden(kit, storey, top, x, z, width, depth) {
  kit.box(storey, 'grass', x, top + 0.2, z, width, 0.14, depth);
  kit.onRoof(() => {
    for (let px = x - width / 2 + 1.4; px < x + width / 2 - 1; px += 3.4) {
      kit.box(storey, 'wood', px, top + 0.2, z + depth / 2 - 0.5, 2.2, 0.55, 0.8);
      kit.leaves(px, top + 1.15, z + depth / 2 - 0.5, 2.3, 1.1, 1, 46, { round: false, size: 0.5 });
    }
  });
}

function solarPanels(kit, design, { x, z, width, depth }, top) {
  const isSloped = design.roof === 'tiles';
  const { rise } = kit.roofSize(width, depth);
  const slope = isSloped ? Math.atan2(rise, depth / 2 + 0.8) : 0.35;
  const [y, front] = isSloped ? [top + rise * 0.42 + 0.36, z + (depth / 2 + 0.8) * 0.58] : [top + 0.75, z - 4.2];
  const [left, right] = isSloped ? [x - width / 2 + 5.5, x + width / 2 - 5] : [x - width / 2 + 2.5, x + width / 2 - 14];
  for (let row = 0; row < (isSloped ? 1 : 2); row++) {
    for (let px = left; px < right; px += 2.3) {
      if (Math.abs(px - x) < 3.6 && design.tower !== 'none') continue;
      const panel = new THREE.BoxGeometry(2.1, 0.1, isSloped ? 3 : 1.7).rotateX(slope).translate(px, y, front + row * 2.6);
      kit.add(design.floors, 'solar', panel);
    }
  }
}

function makeTower(kit, design, x, top, z) {
  const storey = design.floors;
  const foot = design.roof === 'tiles' ? 1.4 : 0; // it has to come out of the sloping roof
  if (design.tower === 'clock') {
    const height = 7.4 + foot;
    kit.box(storey, design.wall, x, top, z, 4.6, height, 4.6);
    for (const y of [height - 4.4, height]) kit.box(storey, 'trim', x, top + y, z, 5.2, 0.35, 5.2);
    for (let side = 0; side < 4; side++) {
      kit.at(x, top + height - 2, z, side * QUARTER, () => {
        kit.add(storey, 'trim', new THREE.CylinderGeometry(1.65, 1.65, 0.2, 40).rotateX(QUARTER).translate(0, 0, 2.32));
        kit.add(storey, 'clock', new THREE.CircleGeometry(1.45, 40).translate(0, 0, 2.43));
      });
    }
    kit.hipRoof(storey, 'tiles', x, top + height + 0.35, z, 4.6, 4.6, 3.6);
    return;
  }
  const height = 3.2 + foot;
  kit.cylinder(storey, 'trim', x, top, z, 4, height, 4, 40);
  for (let post = 0; post < 12; post++) {
    const turn = (post / 12) * Math.PI * 2;
    kit.cylinder(storey, 'trim', x + Math.sin(turn) * 3.5, top + height, z + Math.cos(turn) * 3.5, 0.24, 1.9, 0.2, 12);
  }
  kit.cylinder(storey, 'darkRoom', x, top + height, z, 2.7, 1.9);
  kit.cylinder(storey, 'trim', x, top + height + 1.9, z, 4.1, 0.35);
  kit.add(storey, 'tiles', new THREE.SphereGeometry(3.8, 40, 20, 0, Math.PI * 2, 0, QUARTER).translate(x, top + height + 2.25, z));
  kit.cylinder(storey, 'metal', x, top + height + 6, z, 0.1, 1.8, 0.04, 10);
}

function tank(kit, storey, x, z) {
  const top = storey * STOREY;
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, 0.6], [-0.6, 0.6], [0.6, -0.6]]) kit.box(storey, 'metal', x + dx, top + 0.2, z + dz, 0.12, 0.7, 0.12);
  kit.cylinder(storey, 'tank', x, top + 0.9, z, 1, 1.5);
  kit.cylinder(storey, 'tank', x, top + 2.4, z, 1, 0.35, 0.35);
}

// Doors in the school's colour, under a white roof with climbing plants.
function entrance(kit, wall, [x, z, width]) {
  kit.box(0, 'trim', x, 3.05, z + 1.7, width, 0.32, 3.8);
  for (const side of [-1, 1]) kit.box(0, 'trim', x + side * (width / 2 - 0.4), 0, z + 3.2, 0.45, 3.05, 0.45);
  kit.box(0, 'darkRoom', x, 0, z - 0.45, width - 0.6, 3, 0.1);
  for (let door = -2; door < 2; door++) {
    const middle = x + (door + 0.5) * 1.5;
    kit.box(0, 'school', middle, 0, z + 0.05, 1.42, 2.6, 0.12);
    kit.box(0, 'glass', middle, 0.9, z + 0.13, 0.9, 1.4, 0.03);
    kit.box(0, 'metal', middle + (door % 2 ? -0.5 : 0.5), 1, z + 0.17, 0.06, 0.6, 0.08);
  }
  for (const side of [-1, 1]) kit.box(0, wall, x + side * (width / 4 + 1.6), 0, z + 0.02, width / 2 - 3.2, 3, 0.2);
  for (let step = 0; step < 3; step++) kit.box(0, 'paving', x, 0, z + 2.4 + step * 0.4, width + 1 - step * 0.2, 0.36 - step * 0.12, 4.4);
  kit.leaves(x, 3.3, z + 2.6, width + 0.6, 1, 3, 150, { round: false, size: 0.7 });
}

// ---- Around the building ----
const TREES = [[-29, 15, 9], [32, 19, 8.5], [-29.5, 2, 10.5], [32, -4, 9.5], [-12, -23, 10], [-28, -14, 9], [13, 14.5, 6.5], [4, -23.5, 9], [-18, 17, 6], [-24, -23, 8]];
const MORE_TREES = [[-31, 9, 7], [32, 7, 8], [-31, -7, 8.5], [32.5, -13, 9], [-19, -24, 9], [12, -24, 8.5], [20, -25.5, 7.5], [32, -22, 10], [-11, 16, 5.5], [9, 11.5, 5.5], [-31, 21, 6], [26, 17, 6]];
const TREE_COUNT = { few: 4, some: 10, many: 22 };

function grounds(kit, design, { blocks, taken = [], door: [doorX, doorZ, doorWidth], court, drive, flag }) {
  kit.box(0, 'base', 1, -1.5, 0.5, 68, 1.4, 57);
  kit.box(0, 'grass', 1, -0.1, 0.5, 67.4, 0.1, 56.4);
  const start = doorZ + 5;
  kit.box(0, 'paving', doorX, 0, (start + 24) / 2, 6.6, 0.07, 24 - start);
  for (const side of [-3.3, 3.3]) kit.box(0, 'white', doorX + side, 0, (start + 24) / 2, 0.22, 0.16, 24 - start);
  kit.box(0, 'paving', 1, 0, 25.6, 67.4, 0.08, 5.8);
  if (drive === 24) kit.box(0, 'paving', 24, 0, 9, 12, 0.08, 30);
  if (drive === 30) kit.box(0, 'paving', 30, 0, 0, 7, 0.08, 44);
  if (design.bus) {
    if (drive === 24) kit.at(24, 0, 13, 1.45, () => kit.bus(0, 0));
    else kit.at(14, 0, 25.4, 0, () => kit.bus(0, 0));
  }

  // Nothing grows inside a building, on a path or on the court.
  const full = [...blocks, ...taken, { x: doorX, z: doorZ + 3, width: doorWidth, depth: 6 }, { x: doorX, z: 16, width: 6.6, depth: 16 }];
  if (drive) full.push({ x: drive, z: 6, width: drive === 24 ? 12 : 7, depth: 40 });
  if (design.court) { full.push({ x: court[0], z: court[1], width: 15, depth: 10 }); playground(kit, ...court); }
  if (design.flag) full.push({ x: flag[0], z: flag[1], width: 2, depth: 2 });
  const isFree = (x, z, space) => full.every((one) => Math.abs(x - one.x) > one.width / 2 + space || Math.abs(z - one.z) > one.depth / 2 + space);

  for (const [x, z, height] of [...TREES, ...MORE_TREES].slice(0, TREE_COUNT[design.trees])) if (isFree(x, z, 1)) kit.tree(x, z, height);
  // Hedges along the road and under the front windows.
  for (let x = -28; x < 32; x += 6) if (isFree(x, 21.6, 2.4)) kit.hedge(x, 21.6, 5, 1, 0.85);
  for (const { x, z, width, depth } of blocks) {
    const front = z + depth / 2 + 2;
    for (let hedge = x - width / 2 + 3; hedge < x + width / 2 - 2; hedge += 5) if (isFree(hedge, front, 1.9)) kit.hedge(hedge, front, 4.4, 1.4, 1.2);
  }
  for (const x of [-26, -12, 18]) { // lamps
    kit.cylinder(0, 'darkFrame', x, 0, 23.2, 0.09, 4.2, 0.06, 10);
    kit.cylinder(0, 'lamp', x, 4.2, 23.2, 0.16, 0.5, 0.26, 14);
  }
}

// A basketball court.
function playground(kit, x, z) {
  const line = (dx, dz, width, depth) => kit.box(0, 'white', x + dx, 0.1, z + dz, width, 0.03, depth);
  kit.box(0, 'court', x, 0, z, 14, 0.1, 8.6);
  for (const side of [-1, 1]) {
    line(side * 6.6, 0, 0.1, 7.8);
    line(0, side * 3.9, 13.3, 0.1);
    line(side * 3.6, 0, 0.1, 2.6);
    for (const edge of [-1.3, 1.3]) line(side * 5.1, edge, 3, 0.1);
    kit.cylinder(0, 'darkFrame', x + side * 6.8, 0, z, 0.09, 3.2, 0.09, 10);
    kit.box(0, 'white', x + side * 6.5, 2.7, z, 0.08, 1.1, 1.8);
    kit.add(0, 'busYellow', new THREE.TorusGeometry(0.3, 0.035, 8, 24).rotateX(QUARTER).translate(x + side * 6.1, 3, z));
  }
  line(0, 0, 0.1, 7.8);
  kit.add(0, 'white', new THREE.RingGeometry(1.1, 1.2, 40).rotateX(-QUARTER).translate(x, 0.135, z));
}

// Builds the whole model. `storeys` can be moved up and down; the last one is the roof.
export function makeSchool({ building, design: chosen, name, materials }) {
  const design = designOf({ building, design: chosen });
  const kit = new Kit(materials, design.floors);
  const plan = SHAPES[design.shape](kit, design);
  entrance(kit, groundWall(design), plan.door);
  makeRoof(kit, design, plan.blocks, plan.door);
  grounds(kit, design, plan);
  const { groups: storeys, plants } = kit.build();

  const model = new THREE.Group();
  model.add(...storeys, plants);

  const { sign, flag } = plan;
  const letters = new THREE.Mesh(
    new THREE.PlaneGeometry(sign.width, sign.width * 0.156 * (sign.lines ?? 1)),
    new THREE.MeshStandardMaterial({ map: signPicture(name, letterColor(design), sign.lines), transparent: true, roughness: 0.5, emissive: '#ffe2b0', emissiveIntensity: 0 })
  );
  letters.userData.lines = sign.lines;
  letters.position.set(sign.x, sign.y, sign.z);
  storeys[sign.storey].add(letters);

  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2, 18, 6), materials.flag);
  cloth.position.set(flag[0] + 1.85, 11.8, flag[1]);
  cloth.castShadow = true;
  if (design.flag) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 13, 12), materials.metal);
    pole.position.set(flag[0], 6.5, flag[1]);
    pole.castShadow = true;
    model.add(pole, cloth);
  }
  return { model, storeys, plants, cloth, letters, design };
}

// White letters cannot be read on a light wall.
export function letterColor(design) {
  const { shape, paintColor } = design;
  const wall = shape === 'courtyard' ? groundWall(design) : design.wall;
  if (wall === 'stone') return '#2b2622';
  if (wall !== 'paint') return '#fffaf0';
  const { l } = new THREE.Color(paintColor).getHSL({ h: 0, s: 0, l: 0 });
  return l > 0.55 ? '#2b2622' : '#fffaf0';
}
