// What an admin can choose in the building editor. The server checks the same list, see server/src/buildingDesign.js.
export const CHOICES = {
  shape: { corner: 'Corner', courtyard: 'Courtyard', hall: 'Straight', wings: 'Two wings' },
  wall: { redBrick: 'Red brick', brownBrick: 'Brown brick', stone: 'Stone', paint: 'Painted' },
  windows: { pairs: 'In pairs', wide: 'Wide', arched: 'Arched' },
  roof: { flat: 'Flat', tiles: 'Tiles', garden: 'Garden' },
  tower: { none: 'None', clock: 'Clock tower', dome: 'Dome' },
  trees: { few: 'A few', some: 'Some', many: 'Many' },
};
export const SWITCHES = { flag: 'Flag', bus: 'School bus', court: 'Basketball court', solar: 'Solar panels' };
export const FLOORS = [1, 6];
export const BAYS = [5, 9]; // how many rooms wide the front is

const START = {
  shape: 'corner', floors: 4, bays: 8, wall: 'redBrick', paintColor: '#efd9b4', trimColor: '#eeeae2', windows: 'pairs',
  roof: 'flat', tilesColor: '#9c4a32', tower: 'none', trees: 'some', bus: true, flag: true, solar: false, court: false,
};
const READY_MADE = {
  redbrick: START,
  courtyard: { ...START, shape: 'courtyard', wall: 'stone', windows: 'wide' },
};

// The design of a school. `building` names the ready-made building that is used until an admin changes something.
export const designOf = ({ building, design }) => ({ ...(READY_MADE[building] ?? START), ...design });

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = ([least, most]) => least + Math.floor(Math.random() * (most - least + 1));

export function surprise() {
  const design = { ...START, floors: between([2, 5]), bays: between(BAYS) };
  for (const [part, choices] of Object.entries(CHOICES)) design[part] = pick(Object.keys(choices));
  for (const name of Object.keys(SWITCHES)) design[name] = Math.random() < 0.6;
  return { ...design, paintColor: pick(['#efd9b4', '#f3efe6', '#d9e4dc', '#f0c9a8', '#c9d8e6']), trimColor: pick(['#eeeae2', '#fbf8f1', '#d8c8a8']), tilesColor: pick(['#9c4a32', '#5b6470', '#3f6b5e', '#7a3b3b']) };
}
