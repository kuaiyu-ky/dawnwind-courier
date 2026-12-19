// Deterministic screenshot staging: ?shot=title|play|ring|finish freezes a
// composed moment (seeded particles, fixed clock) so the entry screenshots
// are real renders of the game at its best, reproducible on any machine.

import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { rng } from './world.js';

/** Lay a curved contrail behind the aircraft. */
function layTrail(state) {
  state.trailL = [];
  state.trailR = [];
  const backX = -Math.sin(state.heading);
  const backZ = -Math.cos(state.heading);
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);
  for (let i = 44; i >= 0; i--) {
    const d = i * 7.5;
    const sway = Math.sin(i * 0.16) * i * 0.55;
    const base = {
      x: state.x + backX * d + rightX * sway,
      y: state.y + i * 0.55,
      z: state.z + backZ * d + rightZ * sway,
    };
    state.trailL.push({ ...base, x: base.x - rightX * 11, z: base.z - rightZ * 11 });
    state.trailR.push({ ...base, x: base.x + rightX * 11, z: base.z + rightZ * 11 });
  }
}

/** A seeded burst of sparks around a point, frozen mid-flight. */
function frozenBurst(state, x, y, z, count, colors, seed) {
  const rand = rng(seed);
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = 8 + rand() * 46;
    state.particles.push({
      x: x + Math.sin(a) * r,
      y: y + (rand() - 0.5) * 62,
      z: z + Math.cos(a) * r * 0.5,
      vx: 0, vy: 0, vz: 0,
      t: rand() * 0.5, life: 1.6,
      size: 1.8 + rand() * 3.4,
      color: colors[i % colors.length],
    });
  }
}

function markPassed(world, count) {
  world.rings.forEach((ring, i) => { ring.passed = i < count; });
}

/**
 * Stage one scene on the flight state. Returns the screen to draw and
 * best-time values for the overlays. The clock is fixed by main.js.
 */
export function stageShot(name, flight, world) {
  flight.reset();
  const s = flight.state;

  if (name === 'title') {
    Object.assign(s, {
      x: -150, y: 218, z: -70, heading: 0.1, bank: 0.27, pitch: 0.12,
      speed: 68, vy: 4, throttle: 0.62, viewLift: 0.09,
    });
    layTrail(s);
    return { screen: SCREEN_TITLE, best: 104.6, isBest: false, time: 3.2 };
  }

  if (name === 'play') {
    markPassed(world, 4);
    Object.assign(s, {
      x: 604, y: 252, z: 2226, heading: -0.42, bank: -0.44, pitch: 0.16,
      speed: 82, vy: 7, throttle: 0.94, boosting: true,
      time: 47.3, score: 4850, combo: 3, bestCombo: 3, ringIndex: 4,
      hull: 92, perfects: 1,
    });
    layTrail(s);
    return { screen: SCREEN_PLAY, best: 104.6, isBest: false, time: 47.3 };
  }

  if (name === 'ring') {
    markPassed(world, 3);
    const ring = world.rings[2];
    Object.assign(s, {
      x: 540, y: 220, z: 1296, heading: 0.47, bank: -0.34, pitch: 0.05,
      speed: 86, vy: 2, throttle: 0.96, boosting: true,
      time: 31.8, score: 3625, combo: 4, bestCombo: 4, ringIndex: 3,
      hull: 100, perfects: 2,
      lastRing: { quality: 'PERFECT', points: 1750, combo: 4 },
    });
    // The hoop just threaded is still glowing green behind the popup;
    // the next target waits beyond it.
    s.popups.push({ text: 'PERFECT +1750', sub: 'combo x1.75', color: '#ffd166', t: 0.55 });
    frozenBurst(s, ring.x, ring.y, ring.z, 110,
      ['#ffd166', '#fff3d6', '#7bf1c8', '#ffb35c'], 90210);
    layTrail(s);
    return { screen: SCREEN_PLAY, best: 104.6, isBest: false, time: 31.8 };
  }

  if (name === 'finish') {
    markPassed(world, 12);
    Object.assign(s, {
      x: -240, y: 285, z: 6120, heading: 0.18, bank: 0.2, pitch: 0.1,
      speed: 74, vy: 3, throttle: 0.7,
      time: 102.4, score: 18450, combo: 9, bestCombo: 9, ringIndex: 12,
      hull: 88, perfects: 5, finished: true, grade: 'S',
    });
    frozenBurst(s, 190, 300, 6420, 90,
      ['#ffd166', '#7bf1c8', '#9fd8ff', '#fff3d6'], 13579);
    layTrail(s);
    return { screen: SCREEN_WIN, best: 102.4, isBest: true, time: 102.4 };
  }

  // Unknown shot names fall back to the title composition.
  return stageShot('title', flight, world);
}
