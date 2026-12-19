// The archipelago: deterministic island shapes, the ring course, clouds and
// terrain height queries. Everything is generated from fixed seeds so the
// route is identical on every visit (and in every screenshot).

import { COURSE, ISLANDS, RING_RADIUS, THERMALS } from './config.js';

/** Small deterministic PRNG (mulberry32) so scenery never reshuffles. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * One island as a low-poly cone with a wobbled coastline. The rim vertices
 * double as the terrain-height model, so what you see is what you hit.
 */
function buildIsland([x, z, radius, height, seed, kind]) {
  const rand = rng(seed * 7919);
  const sides = 11;
  const rim = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const wobble = 0.78 + rand() * 0.42;
    rim.push({
      x: x + Math.sin(a) * radius * wobble,
      z: z + Math.cos(a) * radius * wobble,
      y: 3 + rand() * 5,
    });
  }
  const peak = {
    x: x + (rand() - 0.5) * radius * 0.36,
    z: z + (rand() - 0.5) * radius * 0.36,
    y: height,
  };
  // A mid shoulder ring keeps the silhouette from reading as a plain cone.
  const shoulder = rim.map((p, i) => ({
    x: peak.x + (p.x - peak.x) * 0.52,
    z: peak.z + (p.z - peak.z) * 0.52,
    y: height * (0.42 + ((i * 37 + seed) % 10) / 55),
  }));
  // Palm / pine silhouettes and village windows, placed once.
  const trees = [];
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const d = radius * (0.25 + rand() * 0.6);
    const tx = x + Math.sin(a) * d;
    const tz = z + Math.cos(a) * d;
    trees.push({ x: tx, z: tz, s: 9 + rand() * 13, lean: (rand() - 0.5) * 0.5 });
  }
  const windows = [];
  if (kind === 'village' || kind === 'home' || kind === 'finish') {
    for (let i = 0; i < 34; i++) {
      const a = rand() * Math.PI * 2;
      const d = radius * (0.18 + rand() * 0.55);
      windows.push({ x: x + Math.sin(a) * d, z: z + Math.cos(a) * d, warm: rand() });
    }
  }
  return { x, z, radius, height, seed, kind, rim, shoulder, peak, trees, windows };
}

/** Terrain height (metres above sea) at a point: cone falloff per island. */
export function terrainHeight(islands, x, z) {
  let h = 0;
  for (const isl of islands) {
    const dx = x - isl.peak.x;
    const dz = z - isl.peak.z;
    const d = Math.hypot(dx, dz);
    const reach = isl.radius * 1.12;
    if (d < reach) {
      const t = 1 - d / reach;
      h = Math.max(h, isl.height * Math.pow(t, 1.35));
    }
  }
  return h;
}

/** The ring course with a facing normal derived from the route direction. */
function buildCourse() {
  return COURSE.map(([x, y, z], i) => {
    // Face the incoming leg, so the hoop reads round on approach.
    const prev = i === 0 ? [0, 195, -120] : COURSE[i - 1];
    let nx = x - prev[0];
    let nz = z - prev[2];
    const len = Math.hypot(nx, nz) || 1;
    nx /= len;
    nz /= len;
    return {
      index: i,
      x, y, z,
      radius: RING_RADIUS,
      // Normal points along the direction of travel; right/up span the hoop.
      nx, nz,
      rx: nz, rz: -nx,
      passed: false,
    };
  });
}

/** Dawn cloud banks drifting over the route. */
function buildClouds() {
  const rand = rng(20261219);
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rand() - 0.5) * 3400,
      y: 410 + rand() * 300,
      z: -600 + rand() * 7800,
      r: 90 + rand() * 190,
      puffs: 4 + Math.floor(rand() * 4),
      seed: Math.floor(rand() * 1e9),
      shade: rand(),
    });
  }
  return clouds;
}

export function createWorld() {
  const islands = ISLANDS.map(buildIsland);
  return {
    islands,
    rings: buildCourse(),
    clouds: buildClouds(),
    thermals: THERMALS.map(([x, z, radius, lift]) => ({ x, z, radius, lift })),
    reset() {
      for (const ring of this.rings) ring.passed = false;
    },
    heightAt(x, z) {
      return terrainHeight(islands, x, z);
    },
    /** Lift (m/s) from a thermal at this point, 0 outside. */
    thermalAt(x, y, z) {
      for (const t of this.thermals) {
        if (y > 460) continue;
        const d = Math.hypot(x - t.x, z - t.z);
        if (d < t.radius) return t.lift * (1 - d / t.radius) + 2;
      }
      return 0;
    },
  };
}

export { clamp };
