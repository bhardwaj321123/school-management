// A box of building blocks. Blocks are collected per storey and per material, and joined into a few big
// shapes at the end, because drawing 100 joined blocks is far quicker than drawing 100 separate ones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeRandom } from './materials.js';

export const STOREY = 3.5; // metres
const WALL = 0.35;

export class Kit {
  constructor(materials, storeys) {
    this.materials = materials;
    this.random = makeRandom(31);
    this.place = new THREE.Matrix4(); // where the next blocks go, see at()
    this.parts = Array.from({ length: storeys + 1 }, () => new Map()); // the last one is the roof
    this.leafSpots = [];
  }

  // Runs `build` with its own zero point and direction, for example along one side of a building.
  at(x, y, z, turn, build) {
    const before = this.place.clone();
    this.place.multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    build();
    this.place = before;
  }

  add(storey, material, geometry) {
    const list = this.parts[storey].get(material) ?? [];
    list.push((geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(this.place));
    this.parts[storey].set(material, list);
  }

  // x, y, z is the middle of the bottom. The picture on it is measured in metres, so bricks are the same size everywhere.
  box(storey, material, x, y, z, width, height, depth) {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const { position, normal, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i) + x;
      const py = position.getY(i) + y + height / 2;
      const pz = position.getZ(i) + z;
      if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, px, pz);
      else uv.setXY(i, Math.abs(normal.getX(i)) > 0.5 ? pz : px, py);
    }
    geometry.translate(x, y + height / 2, z);
    this.add(storey, material, geometry);
  }

  cylinder(storey, material, x, y, z, radius, height, topRadius = radius, sides = 40) {
    const geometry = new THREE.CylinderGeometry(topRadius, radius, height, sides);
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * radius * Math.PI * 2, uv.getY(i) * height);
    geometry.translate(x, y + height / 2, z);
    this.add(storey, material, geometry);
  }

  // One piece of wall with a window set back in it. x is the left edge; the wall looks towards +z.
  windowBay(storey, wall, x, width, { windowWidth = width * 0.6, sill = 0.95, tall = 1.75, panes = 2, frame = 'frame', ledge = true } = {}) {
    const y = storey * STOREY;
    const middle = x + width / 2;
    const side = (width - windowWidth) / 2;
    const top = sill + tall;
    this.box(storey, wall, middle, y, -WALL / 2, width, sill, WALL);
    this.box(storey, wall, middle, y + top, -WALL / 2, width, STOREY - top, WALL);
    this.box(storey, wall, x + side / 2, y + sill, -WALL / 2, side, tall, WALL);
    this.box(storey, wall, x + width - side / 2, y + sill, -WALL / 2, side, tall, WALL);

    const line = 0.07;
    for (const edge of [y + sill, y + top - line]) this.box(storey, frame, middle, edge, -0.2, windowWidth, line, 0.1);
    this.box(storey, frame, middle, y + sill + tall * 0.68, -0.2, windowWidth, line * 0.8, 0.08);
    for (let pane = 0; pane <= panes; pane++) this.box(storey, frame, x + side + line / 2 + (pane * (windowWidth - line)) / panes, y + sill, -0.2, line, tall, 0.1);
    this.box(storey, 'glass', middle, y + sill, -0.21, windowWidth, tall, 0.02);
    this.box(storey, this.random() < 0.72 ? 'room' : 'darkRoom', middle, y + sill - 0.1, -1.3, windowWidth + 0.5, tall + 0.2, 0.04);
    if (this.random() < 0.55) {
      const drop = tall * (0.2 + this.random() * 0.5);
      this.box(storey, 'curtain', middle, y + top - drop, -0.33, windowWidth, drop, 0.03);
    }
    if (ledge) this.box(storey, 'white', middle, y + sill - 0.12, 0.06, windowWidth + 0.4, 0.12, 0.3);
  }

  // A floor with rooms and desks. You see them when the storeys above are lifted off.
  rooms(storey, x, z, width, depth) {
    const y = storey * STOREY;
    this.box(storey, 'concrete', x, y, z, width - 0.1, 0.16, depth - 0.1);
    const count = Math.max(1, Math.round(width / 9));
    const roomWidth = width / count;
    this.box(storey, 'white', x, y, z - depth * 0.22, width - 0.8, 2.5, 0.12); // the corridor wall
    for (let room = 0; room < count; room++) {
      const left = x - width / 2 + room * roomWidth;
      if (room > 0) this.box(storey, 'white', left, y, z + depth * 0.13, 0.12, 2.5, depth * 0.7);
      this.box(storey, 'school', left + roomWidth / 2, y + 0.9, z - depth * 0.22 + 0.1, 2.6, 1.1, 0.05); // the board
      for (let row = 0; row < Math.floor((depth * 0.5) / 1.7); row++) {
        for (let column = 0; column < Math.floor((roomWidth - 2) / 1.7); column++) {
          this.box(storey, 'wood', left + 1.7 + column * 1.7, y + 0.6, z - depth * 0.05 + row * 1.7, 1.05, 0.08, 0.55);
          this.box(storey, 'metal', left + 1.7 + column * 1.7, y + 0.16, z - depth * 0.05 + row * 1.7, 0.7, 0.44, 0.3);
        }
      }
    }
  }

  // Leaves are placed inside a round or square space. `out` is the direction away from its middle:
  // the light uses it, so a tree is bright on the sunny side and dark on the other, like a real one.
  leaves(x, y, z, width, height, depth, count, { round = true, size = 0.9 } = {}) {
    for (let i = 0; i < count; i++) {
      const out = new THREE.Vector3(this.random() - 0.5, this.random() - 0.5, this.random() - 0.5).multiplyScalar(2);
      if (round) out.normalize().multiplyScalar(0.62 + this.random() * 0.38);
      const place = new THREE.Vector3(x + (out.x * width) / 2, y + (out.y * height) / 2, z + (out.z * depth) / 2);
      this.leafSpots.push({ place, out: out.clone().setY(out.y + 0.45).normalize(), size: size * (0.7 + this.random() * 0.6), tone: 0.72 + (out.y + 1) * 0.2 + this.random() * 0.2 });
    }
  }

  tree(x, z, height) {
    const crown = height * 0.72;
    this.cylinder(0, 'bark', x, 0, z, height * 0.026, height * 0.5, height * 0.017, 10);
    for (let part = 0; part < 7; part++) {
      const turn = part * 1.05 + this.random();
      const away = part === 0 ? 0 : crown * (0.2 + this.random() * 0.12);
      const branch = new THREE.CylinderGeometry(height * 0.006, height * 0.012, height * 0.34, 6).translate(0, height * 0.17, 0).rotateZ(part ? 0.55 : 0).rotateY(-turn).translate(x, height * 0.4, z);
      this.add(0, 'bark', branch);
      const lump = crown * (0.46 + this.random() * 0.16);
      this.leaves(x - Math.cos(turn) * away, height * (0.6 + this.random() * 0.16) + (part === 0 ? crown * 0.2 : 0), z - Math.sin(turn) * away, lump, lump * 0.82, lump, 210, { size: height * 0.085 });
    }
  }

  hedge(x, z, width, depth, height) {
    this.box(0, 'hedge', x, 0, z, width - 0.3, height * 0.86, depth - 0.3);
    this.leaves(x, height * 0.52, z, width, height, depth, Math.round(width * depth * 34 + width * 34), { round: false, size: 0.42 });
  }

  // A school bus. It stands along the x axis.
  bus(x, z) {
    const body = (material, width, height, depth, y, round) => this.add(0, material, new RoundedBoxGeometry(width, height, depth, 4, round).translate(x, y, z));
    body('busYellow', 9.4, 2.05, 2.5, 1.75, 0.28);
    body('white', 9, 0.5, 2.3, 2.9, 0.22);
    body('darkFrame', 9.42, 0.16, 2.54, 1.35, 0.05);
    this.box(0, 'busGlass', x - 0.5, 1.75, z, 7.6, 0.75, 2.54);
    this.box(0, 'busGlass', x + 0.1, 1.6, z, 9.36, 0.95, 2.1);
    for (let post = -4; post < 4; post++) this.box(0, 'busYellow', x + post + 0.05, 1.75, z, 0.12, 0.75, 2.57);
    for (const wheel of [-2.9, 2.9]) {
      this.add(0, 'tank', new THREE.CylinderGeometry(0.52, 0.52, 2.5, 24).rotateX(Math.PI / 2).translate(x + wheel, 0.55, z));
      this.add(0, 'metal', new THREE.CylinderGeometry(0.24, 0.24, 2.56, 16).rotateX(Math.PI / 2).translate(x + wheel, 0.55, z));
    }
  }

  // Joins the blocks. Returns one group per storey, then the roof.
  build() {
    const groups = this.parts.map((byMaterial) => {
      const group = new THREE.Group();
      for (const [name, geometries] of byMaterial) {
        const mesh = new THREE.Mesh(mergeGeometries(geometries), this.materials[name]);
        mesh.castShadow = name !== 'glass';
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      return group;
    });

    return { groups, plants: this.buildLeaves() };
  }

  // One big shape with all leaf cards, each turned in its own direction.
  buildLeaves() {
    const cards = this.leafSpots.map(({ place, out, size, tone }) => {
      const card = new THREE.PlaneGeometry(size, size).rotateX(this.random() * 3).rotateY(this.random() * 6).translate(place.x, place.y, place.z);
      card.setAttribute('normal', new THREE.Float32BufferAttribute([out, out, out, out].flatMap((v) => [v.x, v.y, v.z]), 3));
      card.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(tone), 3));
      return card;
    });
    const plants = new THREE.Mesh(mergeGeometries(cards), this.materials.leaves);
    plants.castShadow = true; // no shadows on the leaves themselves: thousands of tiny ones only make a tree look dirty
    return plants;
  }
}
