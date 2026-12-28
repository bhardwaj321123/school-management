// Shows one or more school models: light, camera and movement. SchoolModel.jsx is the React part around it.
import * as THREE from 'three';
import { makeSchool, STOREYS } from './buildings.js';
import { STOREY } from './kit.js';
import { makeMaterials, signPicture, skyPicture } from './materials.js';

const GAP = 77; // metres between two schools
const DAY = { sun: new THREE.Color('#fff1dc'), sky: new THREE.Color('#dcebfa'), ground: new THREE.Color('#8d8a72') };
const NIGHT = { sun: new THREE.Color('#8ea6e6'), sky: new THREE.Color('#33407a'), ground: new THREE.Color('#16182c') };
const easeOut = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 4;

// schools: [{ name, building, color }]. shift moves the picture, so that text can stand beside the model.
export function createStage(canvas, { schools, night = false, intro = true, shift = [0, 0], distance = 1, onReady }) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Without a graphics card the model would slow down the whole page, so this fails there and the picture is shown.
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // the shadows are only drawn again when something moves

  const scene = new THREE.Scene();
  const maker = new THREE.PMREMGenerator(renderer);
  const sky = skyPicture();
  scene.environment = maker.fromEquirectangular(sky).texture;
  maker.dispose();
  sky.dispose();

  const camera = new THREE.PerspectiveCamera(26, 1, 10, 900);
  const sun = new THREE.DirectionalLight();
  const middle = ((schools.length - 1) * GAP) / 2;
  sun.position.set(middle + 46, 62, 64);
  sun.target.position.set(middle, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(schools.length > 1 ? 4096 : 2048, 2048);
  Object.assign(sun.shadow.camera, { left: -middle - 52, right: middle + 52, top: 52, bottom: -46, near: 1, far: 320 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.12;
  sun.shadow.radius = 2.5;
  const air = new THREE.HemisphereLight();
  scene.add(sun, sun.target, air);

  const built = schools.map((school, index) => {
    const materials = makeMaterials(school.color);
    const made = makeSchool({ ...school, materials });
    made.model.position.x = index * GAP;
    scene.add(made.model);
    // The lamps along the path light the ground in the evening.
    const lamps = [-26, -12, 18].map((x) => {
      const lamp = new THREE.PointLight('#ffc27a', 0, 34, 1.6);
      lamp.position.set(x, 4.6, 24.8);
      made.model.add(lamp);
      return lamp;
    });
    const glow = new THREE.PointLight('#ffb867', 0, 60, 1.5); // light that falls out of the entrance
    glow.position.set(-5, 5, school.building === 'courtyard' ? 6 : 15);
    made.model.add(glow);
    return { ...made, materials, lamps, glow };
  });

  // Every moving value has a goal, and moves a little towards it in each frame.
  const wide = { x: middle, y: schools.length > 1 ? 4 : 5, away: schools.length > 1 ? 132 + middle * 1.75 : 136, height: 0.27, turn: schools.length > 1 ? 0 : -0.42 };
  const goal = { ...wide, night: night ? 1 : 0 };
  const now = { ...goal };
  let focused = null;
  let lifted = null;
  let drag = 0;
  let dragGoal = 0;
  const lifts = new Array(STOREYS + 1).fill(0);
  const start = performance.now();
  let frame = 0;
  let visible = true;
  let ready = false;
  let introDone = !intro || calm;

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.setViewOffset(width, height, -shift[0] * width, -shift[1] * height, width, height);
    camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }

  function light() {
    const t = now.night;
    renderer.toneMappingExposure = 0.92;
    sun.color.lerpColors(DAY.sun, NIGHT.sun, t);
    sun.intensity = THREE.MathUtils.lerp(3.6, 0.8, t);
    air.color.lerpColors(DAY.sky, NIGHT.sky, t);
    air.groundColor.lerpColors(DAY.ground, NIGHT.ground, t);
    air.intensity = THREE.MathUtils.lerp(0.55, 0.9, t);
    scene.environmentIntensity = THREE.MathUtils.lerp(0.62, 0.07, t);
    for (const { materials, letters, lamps, glow } of built) {
      for (const lamp of lamps) lamp.intensity = t * 170;
      glow.intensity = t * 260;
      materials.room.emissiveIntensity = t * 2.4;
      materials.curtain.emissiveIntensity = t * 1.1;
      materials.lamp.emissiveIntensity = t * 6;
      materials.glass.opacity = THREE.MathUtils.lerp(0.42, 0.16, t);
      letters.material.emissiveIntensity = t * 1.3;
    }
  }

  // While only the flag and the slow sway move, every second frame is enough. That saves half of the battery.
  let isResting = false;
  let skipNext = false;

  function draw(time) {
    frame = visible && !document.hidden ? requestAnimationFrame(draw) : 0;
    skipNext = isResting && !skipNext;
    if (skipNext) return;
    const seconds = (time - start) / 1000;
    const step = calm ? 1 : 0.07;
    for (const key of Object.keys(goal)) now[key] += (goal[key] - now[key]) * (key === 'night' ? step * 0.8 : step * 0.75);
    drag += (dragGoal - drag) * 0.12;

    // The storeys come down one after the other, and then the trees grow.
    const age = introDone ? 99 : seconds - 0.15;
    let moves = false;
    for (const [school, { storeys, plants, letters, cloth }] of built.entries()) {
      for (const [index, storey] of storeys.entries()) {
        const isLifted = lifted !== null && index > lifted && (focused === null || focused === school);
        if (school === (focused ?? 0)) {
          const target = isLifted ? 9 + (index - lifted - 1) * 1.2 : 0;
          if (Math.abs(target - lifts[index]) > 0.01) moves = true;
          lifts[index] += (target - lifts[index]) * (calm ? 1 : 0.1);
        }
        const part = easeOut((age - index * 0.2 - school * 0.25) / 1.1);
        storey.visible = part > 0;
        storey.position.y = (index === 0 ? (1 - part) * -6 : (1 - part) * 26) + (school === (focused ?? 0) ? lifts[index] : 0);
      }
      plants.scale.setScalar(Math.max(0.001, easeOut((age - 1.1 - school * 0.25) / 1.3)));
      letters.visible = age > 1.4;
      const { position } = cloth.geometry.attributes;
      if (!calm || !ready) {
        for (let i = 0; i < position.count; i++) {
          const from = position.getX(i) + 1.8; // zero at the pole, so the flag stays fixed there
          position.setZ(i, Math.sin(from * 2.1 - seconds * 4.2 + position.getY(i) * 0.5) * 0.09 * from);
        }
        position.needsUpdate = true;
        cloth.geometry.computeVertexNormals();
      }
    }
    if (!introDone) {
      moves = true;
      if (age > 3.4) introDone = true;
    }
    if (moves || !ready) renderer.shadowMap.needsUpdate = true;
    isResting = ready && !moves && Math.abs(dragGoal - drag) < 0.001 && Object.keys(goal).every((key) => Math.abs(goal[key] - now[key]) < 0.01);

    const sway = calm ? 0 : Math.sin(seconds * 0.17) * 0.07;
    const turn = now.turn + sway + drag;
    // On a narrow screen the camera goes further back, so that the whole school fits.
    const fit = Math.max(1, (schools.length > 1 && focused === null ? 1.75 : 1.32) / camera.aspect) * distance;
    camera.position.set(
      now.x + Math.sin(turn) * Math.cos(now.height) * now.away * fit,
      now.y + Math.sin(now.height) * now.away * fit,
      Math.cos(turn) * Math.cos(now.height) * now.away * fit
    );
    camera.lookAt(now.x, now.y, 0);
    light();
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      onReady?.();
    }
  }
  const wake = () => { if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw); };

  // Dragging sideways turns the model.
  let from = null;
  const down = (event) => { from = { x: event.clientX, drag: dragGoal }; };
  const move = (event) => { if (from) dragGoal = THREE.MathUtils.clamp(from.drag - (event.clientX - from.x) * 0.005, -0.9, 0.9); };
  const up = () => { from = null; };
  canvas.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  document.addEventListener('visibilitychange', wake);

  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  watcher.observe(canvas);
  resize();
  wake();

  return {
    setNight(value) { goal.night = value ? 1 : 0; },
    // Flies to one school, or back to all of them with null. `near` goes on until the building fills the picture.
    focus(index, { near = false } = {}) {
      focused = index;
      dragGoal = 0;
      Object.assign(goal, index === null ? wide : { x: index * GAP, y: near ? 8 : 4, away: near ? 52 : 136, height: near ? 0.16 : 0.27, turn: -0.42 });
    },
    // Lifts everything above this storey, so that you look into its rooms.
    lift(storey) {
      lifted = storey;
      goal.height = storey === null ? 0.27 : 0.52;
      goal.y = storey === null ? 4 : 6 + storey * STOREY * 0.6;
    },
    setName(index, name) {
      const { material, userData } = built[index].letters;
      material.map.dispose();
      material.map = signPicture(name, '#fffaf0', userData.lines);
    },
    setColor(index, color) {
      built[index].materials.school.color.set(color);
      built[index].cloth.material.color.set(color);
    },
    stop() {
      cancelAnimationFrame(frame);
      visible = false;
      sizes.disconnect();
      watcher.disconnect();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.removeEventListener('visibilitychange', wake);
      scene.traverse((part) => {
        part.geometry?.dispose();
        for (const material of [part.material ?? []].flat()) {
          material.map?.dispose();
          material.bumpMap?.dispose();
          material.dispose();
        }
      });
      scene.environment.dispose();
      renderer.dispose();
    },
  };
}
