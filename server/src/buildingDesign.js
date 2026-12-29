// The parts of the 3D building that an admin can change. The client draws them, see client/src/model/buildings.js.
import { HttpError } from './errors.js';
import { toChoice, toPattern, toWhole } from './validate.js';

const CHOICES = {
  shape: ['corner', 'courtyard', 'hall', 'wings'],
  wall: ['redBrick', 'brownBrick', 'stone', 'paint'],
  windows: ['pairs', 'wide', 'arched'],
  roof: ['flat', 'tiles', 'garden'],
  tower: ['none', 'clock', 'dome'],
  trees: ['few', 'some', 'many'],
};
const COLORS = ['paint', 'trim', 'tiles'];
const SWITCHES = ['bus', 'flag', 'solar', 'court'];

// Only known parts with allowed values are kept, so nothing else can get into other people's pages.
export function toDesign(value) {
  if (!value || typeof value !== 'object') throw new HttpError(400, 'The building is missing.');
  const design = { floors: toWhole(value.floors, 1, 6, 'A school has 1 to 6 floors.'), bays: toWhole(value.bays, 5, 9, 'The front is 5 to 9 rooms wide.') };
  for (const [part, choices] of Object.entries(CHOICES)) design[part] = toChoice(value[part], choices, part);
  for (const color of COLORS) design[`${color}Color`] = toPattern(value[`${color}Color`], /^#[0-9a-f]{6}$/i, 'A colour must look like #0b5f58.').toLowerCase();
  for (const name of SWITCHES) design[name] = value[name] === true;
  return design;
}
