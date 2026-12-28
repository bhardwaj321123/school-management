// The two school buildings. Sizes are in metres. The front looks towards +z.
import * as THREE from 'three';
import { Kit, STOREY } from './kit.js';
import { signPicture } from './materials.js';

export const STOREYS = 4;
const HEIGHT = STOREYS * STOREY;
const QUARTER = Math.PI / 2;

// A red brick school: white bands and columns make a grid, with a low gable over the entrance.
function redBrick(kit) {
  const grid = (width, bays) => {
    const bay = width / bays;
    for (let storey = 0; storey < STOREYS; storey++) {
      const y = storey * STOREY;
      for (let index = 0; index < bays; index++) {
        const isDoor = storey === 0 && bays === 8 && (index === 3 || index === 4);
        if (!isDoor) {
          kit.windowBay(storey, 'redBrick', index * bay, bay / 2, { windowWidth: bay * 0.33, panes: 2 });
          kit.windowBay(storey, 'redBrick', index * bay + bay / 2, bay / 2, { windowWidth: bay * 0.33, panes: 2 });
          if (kit.random() < 0.2) kit.box(storey, 'white', index * bay + bay * 0.5, y + 0.25, 0.3, 0.95, 0.65, 0.45); // air conditioner
        }
        kit.box(storey, 'white', index * bay, y, 0.1, 0.55, STOREY, 0.5);
      }
      kit.box(storey, 'white', width, y, 0.1, 0.55, STOREY, 0.5);
      kit.box(storey, 'white', width / 2, y + STOREY - 0.5, 0.14, width + 0.5, 0.5, 0.56);
    }
    kit.box(STOREYS, 'redBrick', width / 2, HEIGHT, -0.05, width, 1.05, 0.35);
    kit.box(STOREYS, 'white', width / 2, HEIGHT + 1.05, -0.05, width + 0.3, 0.16, 0.6);
  };

  // The long front block.
  kit.at(-24, 0, 6, 0, () => grid(40, 8));
  kit.at(-24, 0, -7, -QUARTER, () => grid(13, 3));
  kit.at(16, 0, 6, QUARTER, () => grid(13, 3));
  kit.at(16, 0, -7, Math.PI, () => grid(40, 8));
  // The wing behind it, and the round stairs that join them.
  kit.at(15, 0, -4, 0, () => grid(13, 3));
  kit.at(28, 0, -4, QUARTER, () => grid(20, 4));
  kit.at(28, 0, -24, Math.PI, () => grid(13, 3));
  kit.at(15, 0, -24, -QUARTER, () => grid(17, 3));
  for (let storey = 0; storey < STOREYS; storey++) {
    kit.rooms(storey, -4, -0.5, 39.4, 12.4);
    kit.rooms(storey, 21.5, -14, 12.4, 19.4);
    const y = storey * STOREY;
    kit.cylinder(storey, 'redBrick', 19.4, y, -1.4, 3.3, STOREY - 0.5);
    kit.cylinder(storey, 'white', 19.4, y + STOREY - 0.5, -1.4, 3.5, 0.5);
    for (const turn of [-0.35, 0.35, 1.05]) {
      kit.at(19.4, y, -1.4, turn, () => {
        kit.box(storey, 'frame', 0, 1, 3.24, 0.95, 1.7, 0.14);
        kit.box(storey, 'darkRoom', 0, 1.08, 3.28, 0.79, 1.54, 0.1);
        kit.box(storey, 'glass', 0, 1.08, 3.35, 0.79, 1.54, 0.02);
      });
    }
    if (storey > 0) { // balconies
      kit.box(storey, 'white', 25.6, y - 0.1, -3, 3.6, 0.2, 2.4);
      kit.box(storey, 'white', 25.6, y + 0.1, -1.85, 3.6, 0.95, 0.12);
    }
  }
  kit.cylinder(STOREYS, 'redBrick', 19.4, HEIGHT, -1.4, 3.3, 1.7);
  kit.cylinder(STOREYS, 'white', 19.4, HEIGHT + 1.7, -1.4, 3.55, 0.22);

  // The roof.
  kit.box(STOREYS, 'concrete', -4, HEIGHT, -0.5, 39.6, 0.2, 12.6);
  kit.box(STOREYS, 'concrete', 21.5, HEIGHT, -14, 12.6, 0.2, 19.6);
  kit.box(STOREYS, 'redBrick', 6, HEIGHT, -3, 6, 2.7, 4.5);
  kit.box(STOREYS, 'white', 6, HEIGHT + 2.7, -3, 6.6, 0.2, 5.1);
  for (const x of [-18, -15.4, -12.8]) tank(kit, x, -3.6);
  tank(kit, 23, -17);

  // The gable with the name. Its shape is drawn flat and then given depth.
  const gable = new THREE.Shape([[-10.4, 0], [10.4, 0], [10.4, 1.05], [0, 3.1], [-10.4, 1.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  const wall = new THREE.ExtrudeGeometry(gable, { depth: 0.4, bevelEnabled: false });
  kit.add(STOREYS, 'redBrick', wall.translate(-4, HEIGHT, 6));
  for (const side of [-1, 1]) {
    const cap = new THREE.BoxGeometry(10.75, 0.2, 0.75).rotateZ(-side * Math.atan2(2.05, 10.4)).translate(-4 + side * 5.2, HEIGHT + 2.16, 6.2);
    kit.add(STOREYS, 'white', cap);
  }

  entrance(kit, -4, 6, 10);
  return { sign: { width: 17, x: -4, y: HEIGHT + 1.25, z: 6.44, storey: STOREYS }, flag: [-20, 13] };
}

// Pale stone above a brick ground floor, around a lawn. A brick tower carries the name.
function courtyard(kit) {
  const stone = (width, bays, { ground = 'brownBrick', from = 0, panes = 4 } = {}) => {
    const bay = width / bays;
    for (let storey = from; storey < STOREYS; storey++) {
      for (let index = 0; index < bays; index++) {
        const isGround = storey === 0;
        kit.windowBay(storey, isGround ? ground : 'stone', index * bay, bay, { windowWidth: bay * (isGround ? 0.62 : 0.72), sill: isGround ? 0.7 : 1.05, tall: isGround ? 2.1 : 1.6, panes, frame: 'darkFrame', ledge: false });
      }
      kit.box(storey, storey === 0 ? 'white' : 'stone', width / 2, storey * STOREY + STOREY - 0.22, 0.08, width, 0.22, 0.4);
    }
    kit.box(STOREYS, 'stone', width / 2, HEIGHT, -0.15, width, 1.3, 0.35);
    kit.box(STOREYS, 'white', width / 2, HEIGHT + 1.3, -0.15, width + 0.1, 0.12, 0.5);
  };
  // The wing at the back, and the wing on the right.
  kit.at(-16, 0, -6, 0, () => stone(24, 5));
  kit.at(20, 0, -19, Math.PI, () => stone(36, 7));
  kit.at(8, 0, 9, 0, () => stone(12, 3));
  kit.at(20, 0, 9, QUARTER, () => stone(28, 6));
  // The inside corner looks at the lawn. A side that looks left is turned by minus a quarter.
  kit.at(8, 0, -6, -QUARTER, () => stone(15, 3));
  for (let storey = 0; storey < STOREYS; storey++) {
    kit.rooms(storey, -4, -12.5, 23.4, 12.4);
    kit.rooms(storey, 14, -5, 11.4, 27.4);
  }
  kit.box(STOREYS, 'concrete', -4, HEIGHT, -12.5, 24, 0.2, 13);
  kit.box(STOREYS, 'concrete', 14, HEIGHT, -5, 12, 0.2, 28);

  // The brick tower.
  for (let storey = 0; storey < STOREYS; storey++) {
    const y = storey * STOREY;
    kit.box(storey, 'brownBrick', -20.5, y, 1.7, 9, STOREY, 0.6);
    kit.box(storey, 'brownBrick', -24.7, y, -8.5, 0.6, STOREY, 21);
    kit.box(storey, 'brownBrick', -16.3, y, -2.2, 0.6, STOREY, 8.4);
    kit.box(storey, 'brownBrick', -20.5, y, -18.7, 9, STOREY, 0.6);
    kit.rooms(storey, -20.5, -8.5, 8, 20);
    if (storey > 0) for (const z of [-3.6, 0]) kit.at(-16, y, z, QUARTER, () => {
      kit.box(storey, 'darkFrame', 0, 0.9, 0.02, 1.7, 1.9, 0.1);
      kit.box(storey, 'room', 0, 0.98, 0.05, 1.54, 1.74, 0.08);
      kit.box(storey, 'glass', 0, 0.98, 0.11, 1.54, 1.74, 0.02);
    });
  }
  kit.box(STOREYS, 'brownBrick', -20.5, HEIGHT, -8.5, 9, 3, 21);
  kit.box(STOREYS, 'white', -20.5, HEIGHT + 3, -8.5, 9.3, 0.18, 21.3);

  // The low block in front, with one long window.
  const low = (width) => {
    kit.box(0, 'brownBrick', width / 2, 0, -0.2, width, STOREY, 0.4);
    kit.box(1, 'brownBrick', width / 2, STOREY, -0.2, width, 0.8, 0.4);
    kit.box(1, 'brownBrick', width / 2, STOREY + 2.7, -0.2, width, 1.2, 0.4);
    for (const x of [0.6, width - 0.6]) kit.box(1, 'brownBrick', x, STOREY + 0.8, -0.2, 1.2, 1.9, 0.4);
    kit.box(1, 'glass', width / 2, STOREY + 0.8, -0.2, width - 2.4, 1.9, 0.03);
    kit.box(1, 'room', width / 2, STOREY + 0.8, -1.2, width - 2.4, 1.9, 0.05);
    for (let x = 1.2; x <= width - 1.1; x += (width - 2.4) / Math.round((width - 2.4) / 1.6)) kit.box(1, 'darkFrame', x, STOREY + 0.8, -0.16, 0.08, 1.9, 0.12);
  };
  kit.at(5, 0, 19, 0, () => low(21));
  kit.at(5, 0, 9, -QUARTER, () => low(10));
  kit.at(26, 0, 19, QUARTER, () => low(10));
  kit.rooms(0, 15.5, 14, 20.2, 9.2);
  kit.rooms(1, 15.5, 14, 20.2, 9.2);
  kit.box(1, 'concrete', 15.5, STOREY * 2 + 0.3, 14, 20.4, 0.2, 9.4);
  kit.box(1, 'white', 15.5, STOREY * 2 + 0.95, 18.9, 21.2, 0.12, 0.6);

  for (const x of [-10, -7.4]) tank(kit, x, -15);
  tank(kit, 14, -12);
  kit.box(STOREYS, 'stone', 1, HEIGHT, -13, 6, 2.6, 5);
  kit.box(STOREYS, 'white', 1, HEIGHT + 2.6, -13, 6.5, 0.2, 5.5);
  entrance(kit, -8, -6, 7);
  return { sign: { width: 8.3, lines: 3, x: -20.5, y: STOREY * 3.4, z: 2.05, storey: 3 }, flag: [-9, 15] };
}

function tank(kit, x, z) {
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, 0.6], [-0.6, 0.6], [0.6, -0.6]]) kit.box(STOREYS, 'metal', x + dx, HEIGHT + 0.2, z + dz, 0.12, 0.7, 0.12);
  kit.cylinder(STOREYS, 'tank', x, HEIGHT + 0.9, z, 1, 1.5);
  kit.cylinder(STOREYS, 'tank', x, HEIGHT + 2.4, z, 1, 0.35, 0.35);
}

// Doors in the school's colour, under a white roof with climbing plants.
function entrance(kit, x, z, width) {
  kit.box(0, 'white', x, 3.05, z + 1.7, width, 0.32, 3.8);
  for (const side of [-1, 1]) kit.box(0, 'white', x + side * (width / 2 - 0.4), 0, z + 3.2, 0.45, 3.05, 0.45);
  kit.box(0, 'darkRoom', x, 0, z - 0.45, width - 0.6, 3, 0.1);
  for (let door = -2; door < 2; door++) {
    const middle = x + (door + 0.5) * 1.5;
    kit.box(0, 'school', middle, 0, z + 0.05, 1.42, 2.6, 0.12);
    kit.box(0, 'glass', middle, 0.9, z + 0.13, 0.9, 1.4, 0.03);
    kit.box(0, 'metal', middle + (door % 2 ? -0.5 : 0.5), 1, z + 0.17, 0.06, 0.6, 0.08);
  }
  for (const side of [-1, 1]) kit.box(0, 'redBrick', x + side * (width / 4 + 1.6), 0, z + 0.02, width / 2 - 3.2, 3, 0.2);
  for (let step = 0; step < 3; step++) kit.box(0, 'paving', x, 0, z + 2.4 + step * 0.4, width + 1 - step * 0.2, 0.36 - step * 0.12, 4.4);
  kit.leaves(x, 3.3, z + 2.6, width + 0.6, 1, 3, 150, { round: false, size: 0.7 });
}

function grounds(kit, building) {
  kit.box(0, 'base', 1, -1.5, 0.5, 68, 1.4, 57);
  kit.box(0, 'grass', 1, -0.1, 0.5, 67.4, 0.1, 56.4);
  const path = (x, z, width, depth) => {
    kit.box(0, 'paving', x, 0, z, width, 0.07, depth);
    for (const side of [-1, 1]) kit.box(0, 'white', x + side * (width / 2), 0, z, 0.22, 0.16, depth);
  };
  if (building === 'redbrick') {
    path(-4, 17.4, 7, 13);
    kit.box(0, 'paving', 1, 0, 26.2, 67.4, 0.08, 4.6);
    kit.box(0, 'paving', 24, 0, 9, 12, 0.08, 30);
    kit.at(24, 0, 13, 1.45, () => kit.bus(0, 0));
    for (const [x, width] of [[-16.6, 15], [6.4, 12]]) kit.hedge(x, 9, width, 1.6, 1.3);
    for (const x of [-22, -14, 6, 12]) kit.hedge(x, 22.8, 6, 1, 0.9);
    for (const [x, z, height] of [[-29, 15, 9], [-29.5, 2, 10.5], [-28, -14, 9], [32, 19, 8.5], [13, 15, 6.5], [-19, 16.5, 6], [32, -4, 9.5], [-12, -20, 10], [2, -21, 9], [-24, -23, 8]]) kit.tree(x, z, height);
  } else {
    path(-8, 8.6, 6, 25.6);
    kit.box(0, 'paving', 1, 0, 25, 67.4, 0.08, 7);
    kit.box(0, 'paving', 30, 0, 0, 7, 0.08, 44);
    for (const x of [-19.5, -1]) kit.hedge(x, 20.4, x < -10 ? 13 : 5, 1, 0.8);
    kit.at(13, 0, 24.6, 0, () => kit.bus(0, 0));
    kit.hedge(-0.4, -2.6, 8, 1.2, 0.9);
    for (let x = -4; x < 4; x += 2.4) { // clay pots along the lawn
      kit.cylinder(0, 'clay', x, 0, 18.4, 0.34, 0.6, 0.46, 16);
      kit.leaves(x, 1.15, 18.4, 1, 1.3, 1, 26, { size: 0.5 });
    }
    for (const [x, z, height] of [[-30, 17, 9], [-31, 0, 10.5], [-15, 14, 7], [-30, -20, 9], [0, 7, 6], [-3, -24, 10], [12, -24, 9], [24, 21, 5.5]]) kit.tree(x, z, height);
  }
  for (const x of [-26, -12, 18]) { // lamps
    kit.cylinder(0, 'darkFrame', x, 0, 24.6, 0.09, 4.2, 0.06, 10);
    kit.cylinder(0, 'lamp', x, 4.2, 24.6, 0.16, 0.5, 0.26, 14);
  }
}

// Builds the whole model. `storeys` can be moved up and down; the last one is the roof.
export function makeSchool({ building, name, materials }) {
  const kit = new Kit(materials, STOREYS);
  const { sign, flag } = building === 'courtyard' ? courtyard(kit) : redBrick(kit);
  grounds(kit, building);
  const { groups: storeys, plants } = kit.build();

  const model = new THREE.Group();
  model.add(...storeys, plants);

  const letters = new THREE.Mesh(
    new THREE.PlaneGeometry(sign.width, sign.width * 0.156 * (sign.lines ?? 1)),
    new THREE.MeshStandardMaterial({ map: signPicture(name, '#fffaf0', sign.lines), transparent: true, roughness: 0.5, emissive: '#ffe2b0', emissiveIntensity: 0 })
  );
  letters.userData.lines = sign.lines;
  letters.position.set(sign.x, sign.y, sign.z);
  storeys[sign.storey].add(letters);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 13, 12), materials.metal);
  pole.position.set(flag[0], 6.5, flag[1]);
  pole.castShadow = true;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2, 18, 6), materials.school.clone());
  cloth.material.side = THREE.DoubleSide;
  cloth.position.set(flag[0] + 1.85, 11.8, flag[1]);
  cloth.castShadow = true;
  model.add(pole, cloth);

  return { model, storeys, plants, cloth, letters };
}
