// Flight model and run state: bank-to-turn steering with inertia, energy
// trading between speed and altitude, stall, gusts, thermals, ring scoring
// and hull damage. Pure simulation — rendering reads this state, never edits.

import { GRADES, PLANE } from './config.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const EVENT_RING = 1;
export const EVENT_MISS = 2;
export const EVENT_HIT = 4;
export const EVENT_FINISH = 8;
export const EVENT_CRASH = 16;

export function createFlight(world) {
  const s = {
    // Aircraft state.
    x: PLANE.start.x, y: PLANE.start.y, z: PLANE.start.z,
    heading: 0, bank: 0, pitch: 0, speed: PLANE.startSpeed, vy: 0,
    throttle: 0.55, boosting: false, braking: false,
    // Run state.
    time: 0, score: 0, combo: 0, bestCombo: 0, ringIndex: 0,
    hull: PLANE.hull, finished: false, crashed: false,
    grade: '', perfects: 0,
    // Feel / feedback.
    shake: 0, invulnerable: 0, stall: false, thermal: 0, gust: 0,
    gustNote: 0, thermalNote: 0, damageFlash: 0, ringFlash: 0,
    popups: [], particles: [], trailL: [], trailR: [],
    lastRing: null, // {quality, points} for the HUD/screenshot staging
    viewLift: 0, // renderer-only vertical offset (title composition)
  };

  function popup(text, sub, color) {
    s.popups.push({ text, sub, color, t: 0 });
    if (s.popups.length > 3) s.popups.shift();
  }

  function burst(x, y, z, count, color, spread = 26, up = 6) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = (0.3 + Math.random() * 0.7) * spread;
      s.particles.push({
        x, y, z,
        vx: Math.sin(a) * r, vy: (Math.random() - 0.3) * spread * 0.6 + up,
        vz: Math.cos(a) * r,
        t: 0, life: 0.9 + Math.random() * 1.1,
        size: 1.6 + Math.random() * 3.2, color,
      });
    }
  }

  function reset() {
    world.reset();
    Object.assign(s, {
      x: PLANE.start.x, y: PLANE.start.y, z: PLANE.start.z,
      heading: 0, bank: 0, pitch: 0, speed: PLANE.startSpeed, vy: 0,
      throttle: 0.55, boosting: false, braking: false,
      time: 0, score: 0, combo: 0, bestCombo: 0, ringIndex: 0,
      hull: PLANE.hull, finished: false, crashed: false,
      grade: '', perfects: 0,
      shake: 0, invulnerable: 0, stall: false, thermal: 0, gust: 0,
      gustNote: 0, thermalNote: 0, damageFlash: 0, ringFlash: 0,
      popups: [], particles: [], trailL: [], trailR: [], lastRing: null, viewLift: 0,
    });
  }

  /** Score a ring pass by how close to dead centre the crossing was. */
  function scoreRing(ring, offsetRatio) {
    let quality, base, color;
    if (offsetRatio < 0.28) { quality = 'PERFECT'; base = 1000; color = '#ffd166'; s.perfects++; }
    else if (offsetRatio < 0.62) { quality = 'GREAT'; base = 650; color = '#7bf1c8'; }
    else { quality = 'CLEAN'; base = 400; color = '#9fd8ff'; }
    s.combo += 1;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    const multiplier = 1 + Math.min(s.combo - 1, 10) * 0.25;
    const points = Math.round(base * multiplier);
    s.score += points;
    s.lastRing = { quality, points, combo: s.combo };
    popup(`${quality} +${points}`, s.combo > 1 ? `combo x${multiplier.toFixed(2)}` : `ring ${ring.index + 1} of 12`, color);
    burst(ring.x, ring.y, ring.z, quality === 'PERFECT' ? 120 : 75, color, 38, 4);
    s.ringFlash = quality === 'PERFECT' ? 1 : 0.65;
    s.shake = Math.min(1, s.shake + 0.16);
  }

  function damage(amount, why) {
    if (s.invulnerable > 0 || s.finished) return 0;
    s.hull = Math.max(0, s.hull - amount);
    s.invulnerable = 1.4;
    s.shake = Math.min(1, s.shake + 0.75);
    s.damageFlash = 1;
    s.combo = 0;
    popup(why, `hull ${Math.round(s.hull)}%`, '#ff7b72');
    burst(s.x, s.y, s.z, 46, '#ffb35c', 22, 10);
    if (s.hull <= 0) {
      s.crashed = true;
      burst(s.x, s.y, s.z, 160, '#ff8c5a', 44, 16);
      return EVENT_CRASH;
    }
    return EVENT_HIT;
  }

  /**
   * Advance one fixed step. `controls` is {roll, pitch, boost, brake}.
   * Returns a bitmask of EVENT_* for sound and screen changes.
   */
  function step(dt, controls) {
    let events = 0;
    if (s.crashed) {
      // After a crash only the sparks settle; the run clock has stopped.
      for (const p of s.particles) {
        p.t += dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vy -= 9 * dt;
      }
      s.particles = s.particles.filter((p) => p.t < p.life);
      s.shake = Math.max(0, s.shake - dt * 1.7);
      s.damageFlash = Math.max(0, s.damageFlash - dt * 1.6);
      return events;
    }
    if (!s.finished) s.time += dt;

    // --- Steering: bank eases toward the stick, turn rate follows bank. ---
    const targetBank = controls.roll * PLANE.maxBank;
    s.bank = lerp(s.bank, targetBank, 1 - Math.exp(-dt * 4.4));
    const turnRate = (Math.tan(s.bank) * 9.81) / Math.max(s.speed, 26) * 1.68;
    s.heading += turnRate * dt;

    const targetPitch = controls.pitch;
    s.pitch = lerp(s.pitch, targetPitch, 1 - Math.exp(-dt * 3.3));

    // --- Energy: boost/brake set the target, climbs bleed speed. ---
    s.boosting = controls.boost;
    s.braking = controls.brake;
    let targetSpeed = PLANE.cruiseSpeed;
    if (controls.boost) targetSpeed = PLANE.boostSpeed;
    if (controls.brake) targetSpeed = PLANE.brakeSpeed;
    targetSpeed -= s.pitch * 13; // climbing costs speed, diving gains it
    const accel = controls.boost ? 15 : controls.brake ? 22 : 7;
    s.speed += clamp(targetSpeed - s.speed, -accel * dt, accel * dt);
    s.speed = clamp(s.speed, 16, 122);
    s.throttle = lerp(s.throttle, controls.boost ? 1 : controls.brake ? 0.12 : 0.55, dt * 3);

    // --- Vertical: pitch, thermals, stall sink. ---
    s.stall = s.speed < PLANE.stallSpeed;
    s.thermal = world.thermalAt(s.x, s.y, s.z);
    let vy = s.pitch * PLANE.maxClimb * clamp(s.speed / PLANE.cruiseSpeed, 0.45, 1.25)
      * (s.stall ? 0.3 : 1); // a stalled wing barely answers the stick
    vy += s.thermal;
    if (s.stall) vy -= 16;
    // Banking hard costs lift, the classic reason to keep speed up in turns.
    vy -= Math.abs(Math.sin(s.bank)) * 4.5;
    s.vy = lerp(s.vy, vy, 1 - Math.exp(-dt * 2.2));
    if (s.thermal > 3 && s.thermalNote <= 0) {
      popup('THERMAL LIFT', 'warm air off the island', '#ffd9a0');
      s.thermalNote = 6;
    }
    s.thermalNote -= dt;

    // --- Wind gusts: a slow swell plus sharper pockets near the sea. ---
    const gustWave = Math.sin(s.time * 0.45) + Math.sin(s.time * 1.37 + 2.1) * 0.6;
    s.gust = gustWave * (s.y < 130 ? 5.5 : 2.6);
    if (Math.abs(s.gust) > 6.4 && s.gustNote <= 0) {
      popup('GUST', s.gust > 0 ? 'wind pushing east' : 'wind pushing west', '#c9e7ff');
      s.gustNote = 9;
    }
    s.gustNote -= dt;

    // --- Integrate position, remembering the pre-step point for rings. ---
    const px = s.x, py = s.y, pz = s.z;
    const vx = Math.sin(s.heading) * s.speed + s.gust;
    const vz = Math.cos(s.heading) * s.speed;
    s.x += vx * dt;
    s.z += vz * dt;
    s.y += s.vy * dt;
    s.y = Math.min(s.y, 640);
    s.x = clamp(s.x, -2600, 2600);
    s.z = clamp(s.z, -1400, 8600);

    // --- Ring crossing: sign change across the hoop's plane. ---
    const ring = world.rings[s.ringIndex];
    if (ring && !s.finished) {
      const before = (px - ring.x) * ring.nx + (pz - ring.z) * ring.nz;
      const after = (s.x - ring.x) * ring.nx + (s.z - ring.z) * ring.nz;
      if (before < 0 && after >= 0) {
        const t = before / (before - after || 1);
        const cx = lerp(px, s.x, t);
        const cy = lerp(py, s.y, t);
        const cz = lerp(pz, s.z, t);
        const lateral = (cx - ring.x) * ring.rx + (cz - ring.z) * ring.rz;
        const offset = Math.hypot(lateral, cy - ring.y);
        if (offset <= ring.radius) {
          ring.passed = true;
          scoreRing(ring, offset / ring.radius);
          s.ringIndex += 1;
          events |= EVENT_RING;
          if (s.ringIndex >= world.rings.length) {
            s.finished = true;
            const hullBonus = Math.round(s.hull) * 12;
            const timeBonus = Math.max(0, Math.round((170 - s.time) * 22));
            s.score += hullBonus + timeBonus;
            s.grade = GRADES.find((g) => s.time <= g.maxTime && s.score >= g.minScore)?.grade
              || GRADES.find((g) => s.score >= g.minScore)?.grade || 'C';
            events |= EVENT_FINISH;
          }
        } else if (offset <= ring.radius * 2.1) {
          s.combo = 0;
          popup('MISSED THE RING', 'circle back and line up again', '#ffb3ab');
          events |= EVENT_MISS;
        }
      }
    }

    // --- Terrain and sea contact. ---
    const ground = world.heightAt(s.x, s.z);
    if (s.y <= Math.max(ground, 0) + 4 && !s.finished) {
      const hard = s.vy < -11 || s.speed > 88;
      events |= damage(hard ? 46 : 26, ground > 6 ? 'TERRAIN STRIKE' : 'SEA STRIKE');
      if (!s.crashed) {
        s.y = Math.max(ground, 0) + 26;
        s.vy = Math.abs(s.vy) * 0.4 + 9;
        s.speed = Math.max(s.speed * 0.72, 38);
        s.pitch = Math.max(s.pitch, 0.35);
      }
    }

    // --- Feedback decay, popups, particles, wingtip trails. ---
    s.shake = Math.max(0, s.shake - dt * 1.7);
    s.damageFlash = Math.max(0, s.damageFlash - dt * 1.6);
    s.ringFlash = Math.max(0, s.ringFlash - dt * 2.4);
    s.invulnerable = Math.max(0, s.invulnerable - dt);
    for (const p of s.popups) p.t += dt;
    s.popups = s.popups.filter((p) => p.t < 2.3);
    for (const p of s.particles) {
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= 9 * dt;
      p.vx *= 0.985; p.vz *= 0.985;
    }
    s.particles = s.particles.filter((p) => p.t < p.life);

    const rightX = Math.cos(s.heading);
    const rightZ = -Math.sin(s.heading);
    const span = 11;
    s.trailL.push({ x: s.x - rightX * span, y: s.y, z: s.z - rightZ * span });
    s.trailR.push({ x: s.x + rightX * span, y: s.y, z: s.z + rightZ * span });
    if (s.trailL.length > 46) { s.trailL.shift(); s.trailR.shift(); }

    return events;
  }

  return { state: s, reset, step, popup, burst };
}
