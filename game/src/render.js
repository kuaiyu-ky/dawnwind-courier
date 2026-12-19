// Chase-view renderer: a small hand-rolled 3D projector paints the dawn
// sky, ocean grid, low-poly islands, cloud banks, glowing route rings,
// particles and the aircraft. No images, no libraries — canvas paths only.

import { drawAircraft } from './aircraft.js';
import { rng } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSS = 'loss';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const SUN = { x: 0.58, y: 0.17, z: 0.8 }; // dawn sun, north-east and low

/**
 * Camera basis for a flight state. The camera trails the aircraft, rolls
 * a little with its bank and pitches gently with its climb, so the world
 * leans into turns without making the horizon unreadable.
 */
export function makeCamera(state, width, height) {
  const heading = state.heading;
  const pitch = clamp(state.pitch * 0.22 + (state.vy / Math.max(state.speed, 30)) * 0.22, -0.3, 0.3);
  const fx = Math.sin(heading) * Math.cos(pitch);
  const fy = Math.sin(pitch);
  const fz = Math.cos(heading) * Math.cos(pitch);
  // Right and up before roll.
  let rx = Math.cos(heading);
  let rz = -Math.sin(heading);
  let ux = fy * rz;
  let uy = fz * rx - fx * rz;
  let uz = -fy * rx;
  const uLen = Math.hypot(ux, uy, uz) || 1;
  ux /= uLen; uy /= uLen; uz /= uLen;
  // Roll the basis around the forward axis.
  const roll = state.bank * 0.36;
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  const right = {
    x: rx * cosR + ux * sinR,
    y: uy * sinR,
    z: rz * cosR + uz * sinR,
  };
  const up = {
    x: ux * cosR - rx * sinR,
    y: uy * cosR,
    z: uz * cosR - rz * sinR,
  };
  const cam = {
    x: state.x - Math.sin(heading) * 44,
    y: state.y + 15 - state.pitch * 5,
    z: state.z - Math.cos(heading) * 44,
  };
  const speedT = clamp((state.speed - 55) / 60, 0, 1);
  const focal = height * (1.06 - speedT * 0.17); // FOV widens with speed
  return {
    cam, heading, pitch, focal, width, height,
    /** Project a world point; null when behind the camera. */
    project(x, y, z) {
      const dx = x - cam.x;
      const dy = y - cam.y;
      const dz = z - cam.z;
      const depth = dx * fx + dy * fy + dz * fz;
      if (depth < 4) return null;
      const cx = dx * right.x + dy * right.y + dz * right.z;
      const cy = dx * up.x + dy * up.y + dz * up.z;
      const scale = focal / depth;
      return {
        x: width / 2 + cx * scale,
        y: height / 2 - cy * scale,
        scale, depth,
      };
    },
  };
}

function polyline(ctx, points, close = false) {
  ctx.beginPath();
  let started = false;
  for (const p of points) {
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; }
    else ctx.lineTo(p.x, p.y);
  }
  if (close) ctx.closePath();
  return started;
}

function facet(ctx, a, b, c, fill) {
  if (!a || !b || !c) return;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Sun-facing warmth 0..1 for a facet whose outward direction is (dx, dz). */
function sunWarmth(dx, dz) {
  const len = Math.hypot(dx, dz) || 1;
  return clamp(0.5 + ((dx / len) * SUN.x + (dz / len) * SUN.z) * 0.62, 0, 1);
}

function mix(c1, c2, t) {
  return `rgb(${Math.round(c1[0] + (c2[0] - c1[0]) * t)},${Math.round(c1[1] + (c2[1] - c1[1]) * t)},${Math.round(c1[2] + (c2[2] - c1[2]) * t)})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 1280;
  let height = 720;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function drawSky(state, cam, horizonY, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
    grad.addColorStop(0, '#1d2350');
    grad.addColorStop(0.34, '#4a356e');
    grad.addColorStop(0.62, '#a04e6d');
    grad.addColorStop(0.85, '#e87e4f');
    grad.addColorStop(1, '#ffc98a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, Math.max(horizonY, 0));

    // Fading stars in the upper sky, drifting slowly against heading.
    const rand = rng(4242);
    for (let i = 0; i < 130; i++) {
      const sx = ((rand() - state.heading / (Math.PI * 2)) % 1 + 1) % 1;
      const sy = rand() * 0.42;
      const alpha = (1 - sy / 0.42) * (0.35 + rand() * 0.6);
      ctx.fillStyle = `rgba(255,244,220,${alpha.toFixed(3)})`;
      const r = rand() < 0.12 ? 1.8 : 1.05;
      ctx.fillRect(sx * width, sy * height, r, r);
    }

    // The sun: layered glow, bright disc, a soft horizontal flare.
    const sun = cam.project(
      cam.cam.x + SUN.x * 9000, cam.cam.y + SUN.y * 9000, cam.cam.z + SUN.z * 9000);
    if (sun && sun.y < horizonY + 90) {
      const glow = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, height * 0.52);
      glow.addColorStop(0, 'rgba(255,214,150,0.85)');
      glow.addColorStop(0.22, 'rgba(255,160,90,0.42)');
      glow.addColorStop(1, 'rgba(255,130,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, height * 0.045, 0, Math.PI * 2);
      ctx.fillStyle = '#fff3d6';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(sun.x, sun.y, height * 0.3, 3.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,220,170,0.35)';
      ctx.fill();
    }
    return sun;
  }

  function drawMountains(state, horizonY) {
    // Two parallax ridges on the horizon; their profile is a fixed
    // function of compass angle, so turning sweeps them past naturally.
    const layers = [
      { amp: 0.16, base: 6, color: 'rgba(74,52,102,0.72)', seed: 1.7, freq: 5.1 },
      { amp: 0.1, base: 2, color: 'rgba(52,40,84,0.88)', seed: 4.3, freq: 7.7 },
    ];
    for (const layer of layers) {
      ctx.beginPath();
      ctx.moveTo(-4, horizonY + layer.base);
      for (let sx = -4; sx <= width + 8; sx += 14) {
        const angle = state.heading + (sx / width - 0.5) * 1.35;
        const n = Math.sin(angle * layer.freq + layer.seed) * 0.55
          + Math.sin(angle * layer.freq * 2.63 + layer.seed * 2) * 0.3
          + Math.sin(angle * layer.freq * 5.9 + layer.seed) * 0.15;
        const peak = Math.max(0, n) * height * layer.amp;
        ctx.lineTo(sx, horizonY + layer.base - peak);
      }
      ctx.lineTo(width + 4, horizonY + layer.base);
      ctx.closePath();
      ctx.fillStyle = layer.color;
      ctx.fill();
    }
  }

  function drawOcean(state, cam, horizonY, sun, time) {
    const grad = ctx.createLinearGradient(0, horizonY, 0, height);
    grad.addColorStop(0, '#e8956b');
    grad.addColorStop(0.14, '#7d6a8d');
    grad.addColorStop(0.42, '#2c5f7c');
    grad.addColorStop(1, '#123a56');
    ctx.fillStyle = grad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    // Sun glitter path on the water.
    if (sun && sun.x > -width * 0.2 && sun.x < width * 1.2) {
      const rand = rng(777);
      for (let i = 0; i < 90; i++) {
        const t = rand();
        const y = horizonY + 6 + t * (height - horizonY - 10);
        const spread = 14 + t * width * 0.16;
        const x = sun.x + (rand() - 0.5) * 2 * spread;
        const w = 8 + t * 54 * (0.4 + rand());
        const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(time * 2.2 + i * 1.7));
        ctx.fillStyle = `rgba(255,196,130,${(twinkle * (1 - t * 0.55)).toFixed(3)})`;
        ctx.fillRect(x - w / 2, y, w, 2.2);
      }
    }

    // Perspective sea grid: world-aligned lines give speed and heading cues.
    ctx.lineWidth = 1.1;
    const step = 220;
    const x0 = Math.floor((cam.cam.x - 2600) / step) * step;
    const z0 = Math.floor((cam.cam.z - 500) / step) * step;
    ctx.strokeStyle = 'rgba(140,225,235,0.15)';
    for (let gx = x0; gx < cam.cam.x + 2600; gx += step) {
      const pts = [];
      for (let gz = z0; gz < cam.cam.z + 3800; gz += step) pts.push(cam.project(gx, 0, gz));
      if (polyline(ctx, pts)) ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(140,225,235,0.12)';
    for (let gz = z0; gz < cam.cam.z + 3800; gz += step) {
      const pts = [];
      for (let gx = x0; gx < cam.cam.x + 2600; gx += step) pts.push(cam.project(gx, 0, gz));
      if (polyline(ctx, pts)) ctx.stroke();
    }
  }

  function drawIsland(world, isl, cam, time) {
    const centre = cam.project(isl.x, isl.height * 0.4, isl.z);
    if (!centre) return;
    const dist = centre.depth;
    if (dist > 7200) return;

    // Sandy shore ring, slightly wider than the green rim.
    const shore = isl.rim.map((p) => cam.project(
      isl.x + (p.x - isl.x) * 1.09, 1.6, isl.z + (p.z - isl.z) * 1.09));
    if (polyline(ctx, shore, true)) {
      ctx.fillStyle = '#e8c795';
      ctx.fill();
    }
    // Facets: rim to shoulder (deep green / cliff), shoulder to peak.
    const rimP = isl.rim.map((p) => cam.project(p.x, p.y, p.z));
    const shP = isl.shoulder.map((p) => cam.project(p.x, p.y, p.z));
    const peakP = cam.project(isl.peak.x, isl.peak.y, isl.peak.z);
    const n = isl.rim.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const midX = (isl.rim[i].x + isl.rim[j].x) / 2 - isl.x;
      const midZ = (isl.rim[i].z + isl.rim[j].z) / 2 - isl.z;
      const warm = sunWarmth(midX, midZ);
      const jitter = ((i * 29 + isl.seed) % 7) / 40;
      facet(ctx, rimP[i], rimP[j], shP[j],
        mix([24, 74, 62], [86, 128, 66], clamp(warm + jitter, 0, 1)));
      facet(ctx, rimP[i], shP[j], shP[i],
        mix([30, 88, 66], [104, 146, 72], clamp(warm - jitter, 0, 1)));
      facet(ctx, shP[i], shP[j], peakP,
        mix([38, 102, 70], [140, 176, 92], clamp(warm + jitter * 0.6, 0, 1)));
    }
    // Dawn rim light on the peak.
    if (peakP) {
      ctx.beginPath();
      ctx.arc(peakP.x, peakP.y, Math.max(2, 5 * peakP.scale), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,214,160,0.5)';
      ctx.fill();
    }

    if (dist < 2600) {
      // Trees: little dark cones with warm tips.
      for (const tree of isl.trees) {
        const baseY = world.heightAt(tree.x, tree.z);
        const base = cam.project(tree.x, baseY, tree.z);
        if (!base || base.depth > 2600) continue;
        const h = tree.s * base.scale;
        if (h < 3) continue;
        const lean = tree.lean * h;
        ctx.beginPath();
        ctx.moveTo(base.x - h * 0.32, base.y);
        ctx.lineTo(base.x + lean, base.y - h);
        ctx.lineTo(base.x + h * 0.32, base.y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(18,66,50,0.92)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(base.x + lean, base.y - h, Math.max(1.2, h * 0.09), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,190,120,0.8)';
        ctx.fill();
      }
      // Village windows still lit before sunrise.
      for (const win of isl.windows) {
        const p = cam.project(win.x, world.heightAt(win.x, win.z) + 5, win.z);
        if (!p) continue;
        const flicker = 0.65 + 0.35 * Math.sin(time * 3 + win.warm * 40);
        ctx.fillStyle = `rgba(255,${190 + Math.round(win.warm * 40)},110,${(0.85 * flicker).toFixed(3)})`;
        const s = clamp(2.6 * p.scale, 1.4, 5);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }

    if (isl.kind === 'home' || isl.kind === 'finish') drawRunway(isl, cam, time);
    if (isl.kind === 'lighthouse') drawLighthouse(isl, cam, time);
  }

  function drawRunway(isl, cam, time) {
    // A plateau strip along the island, edge lights glowing amber.
    const y = isl.height * 0.42;
    const halfLen = isl.radius * 0.62;
    const halfWid = 30;
    const corners = [
      cam.project(isl.x - halfWid, y, isl.z - halfLen),
      cam.project(isl.x + halfWid, y, isl.z - halfLen),
      cam.project(isl.x + halfWid, y, isl.z + halfLen),
      cam.project(isl.x - halfWid, y, isl.z + halfLen),
    ];
    if (polyline(ctx, corners, true)) {
      ctx.fillStyle = '#33384e';
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,240,230,0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    // Centreline dashes and threshold bars.
    ctx.fillStyle = 'rgba(250,248,238,0.92)';
    for (let t = -0.92; t <= 0.92; t += 0.16) {
      const a = cam.project(isl.x - 2.2, y + 0.4, isl.z + t * halfLen);
      const b = cam.project(isl.x + 2.2, y + 0.4, isl.z + t * halfLen);
      const c = cam.project(isl.x + 2.2, y + 0.4, isl.z + (t + 0.08) * halfLen);
      const d = cam.project(isl.x - 2.2, y + 0.4, isl.z + (t + 0.08) * halfLen);
      if (a && b && c && d) { polyline(ctx, [a, b, c, d], true); ctx.fill(); }
    }
    for (let t = -1; t <= 1; t += 0.14) {
      for (const side of [-1, 1]) {
        const p = cam.project(isl.x + side * (halfWid + 5), y + 1.5, isl.z + t * halfLen);
        if (!p) continue;
        const pulse = 0.6 + 0.4 * Math.sin(time * 4 + t * 9);
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(2.4 * p.scale, 1.3, 4.5), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,190,90,${pulse.toFixed(3)})`;
        ctx.fill();
      }
    }
  }

  function drawLighthouse(isl, cam, time) {
    const base = cam.project(isl.peak.x, isl.peak.y - 4, isl.peak.z);
    const top = cam.project(isl.peak.x, isl.peak.y + 52, isl.peak.z);
    if (!base || !top) return;
    const wBase = clamp(11 * base.scale, 2, 26);
    const wTop = clamp(7 * top.scale, 1.6, 18);
    const bands = ['#f3ead8', '#d94f3d', '#f3ead8', '#d94f3d', '#f3ead8'];
    for (let i = 0; i < bands.length; i++) {
      const t0 = i / bands.length;
      const t1 = (i + 1) / bands.length;
      const y0 = base.y + (top.y - base.y) * t0;
      const y1 = base.y + (top.y - base.y) * t1;
      const x0 = base.x + (top.x - base.x) * t0;
      const x1 = base.x + (top.x - base.x) * t1;
      const wa = wBase + (wTop - wBase) * t0;
      const wb = wBase + (wTop - wBase) * t1;
      ctx.beginPath();
      ctx.moveTo(x0 - wa / 2, y0);
      ctx.lineTo(x0 + wa / 2, y0);
      ctx.lineTo(x1 + wb / 2, y1);
      ctx.lineTo(x1 - wb / 2, y1);
      ctx.closePath();
      ctx.fillStyle = bands[i];
      ctx.fill();
    }
    // Lamp and its slow rotating beam.
    const lampY = top.y - clamp(6 * top.scale, 2, 12);
    const beamAngle = time * 0.7 + isl.seed;
    const beamLen = clamp(340 * top.scale, 40, 420);
    const grad = ctx.createLinearGradient(top.x, lampY,
      top.x + Math.cos(beamAngle) * beamLen, lampY + Math.sin(beamAngle) * beamLen * 0.22);
    grad.addColorStop(0, 'rgba(255,236,180,0.5)');
    grad.addColorStop(1, 'rgba(255,236,180,0)');
    ctx.beginPath();
    ctx.moveTo(top.x, lampY);
    ctx.lineTo(top.x + Math.cos(beamAngle) * beamLen,
      lampY + Math.sin(beamAngle) * beamLen * 0.22 - beamLen * 0.05);
    ctx.lineTo(top.x + Math.cos(beamAngle) * beamLen,
      lampY + Math.sin(beamAngle) * beamLen * 0.22 + beamLen * 0.05);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(top.x, lampY, clamp(4.6 * top.scale, 2, 9), 0, Math.PI * 2);
    ctx.fillStyle = '#fff2c4';
    ctx.fill();
  }

  function drawThermals(world, cam, time) {
    for (const t of world.thermals) {
      const base = cam.project(t.x, 6, t.z);
      if (!base || base.depth > 3400) continue;
      // A spiral of golden motes rising in the warm column.
      for (let i = 0; i < 26; i++) {
        const phase = (i / 26 + time * 0.14) % 1;
        const angle = phase * Math.PI * 5 + i;
        const r = t.radius * 0.55 * (1 - phase * 0.45);
        const p = cam.project(
          t.x + Math.sin(angle) * r, 20 + phase * 360, t.z + Math.cos(angle) * r);
        if (!p) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(2.8 * p.scale, 1, 4.6), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,205,130,${(0.55 * (1 - phase)).toFixed(3)})`;
        ctx.fill();
      }
    }
  }

  function drawRing(ring, cam, time, isNext) {
    const centre = cam.project(ring.x, ring.y, ring.z);
    if (!centre || centre.depth > 6500) return;
    const points = [];
    const segments = 56;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      points.push(cam.project(
        ring.x + ring.rx * Math.cos(a) * ring.radius,
        ring.y + Math.sin(a) * ring.radius,
        ring.z + ring.rz * Math.cos(a) * ring.radius));
    }
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.05 : 1;
    const main = ring.passed ? '#57d992' : isNext ? '#ffc94d' : '#62d6e8';
    const alpha = ring.passed ? 0.4 : isNext ? 1 : 0.78;
    const w = clamp(3.4 * centre.scale, 2, 15) * pulse;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    // Outer glow, main hoop, bright core with rotating dashes.
    if (polyline(ctx, points)) {
      ctx.strokeStyle = main;
      ctx.globalAlpha = alpha * 0.28;
      ctx.lineWidth = w * 3.1;
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = w;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, w * 0.34);
      if (centre.scale > 0.9) ctx.setLineDash([w * 2.4, w * 1.7]);
      ctx.lineDashOffset = -time * w * 3.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Guide chevrons pointing into the hoop at four compass points.
    if (!ring.passed && centre.scale > 0.55) {
      ctx.fillStyle = main;
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const outer = cam.project(
          ring.x + ring.rx * Math.cos(a) * ring.radius * 1.16,
          ring.y + Math.sin(a) * ring.radius * 1.16,
          ring.z + ring.rz * Math.cos(a) * ring.radius * 1.16);
        const inner = cam.project(
          ring.x + ring.rx * Math.cos(a) * ring.radius * 0.94,
          ring.y + Math.sin(a) * ring.radius * 0.94,
          ring.z + ring.rz * Math.cos(a) * ring.radius * 0.94);
        if (!outer || !inner) continue;
        const dx = inner.x - outer.x;
        const dy = inner.y - outer.y;
        const len = Math.hypot(dx, dy) || 1;
        const px = (-dy / len) * w * 0.85;
        const py = (dx / len) * w * 0.85;
        ctx.beginPath();
        ctx.moveTo(inner.x, inner.y);
        ctx.lineTo(outer.x + px, outer.y + py);
        ctx.lineTo(outer.x - px, outer.y - py);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();

    if (isNext) {
      // Bobbing chevron above the hoop: the eye lands here first.
      const bobY = centre.y - clamp(70 * centre.scale, 26, 92) + Math.sin(time * 3.4) * 6;
      const cw = clamp(17 * centre.scale, 9, 30);
      ctx.beginPath();
      ctx.moveTo(centre.x - cw, bobY - cw * 0.55);
      ctx.lineTo(centre.x, bobY + cw * 0.45);
      ctx.lineTo(centre.x + cw, bobY - cw * 0.55);
      ctx.strokeStyle = '#ffc94d';
      ctx.lineWidth = clamp(4.5 * centre.scale, 2.6, 8);
      ctx.lineCap = 'round';
      ctx.stroke();
      // Light pillar down to the sea so the target reads from far away.
      const foot = cam.project(ring.x, 0, ring.z);
      if (foot) {
        const grad = ctx.createLinearGradient(centre.x, centre.y, foot.x, foot.y);
        grad.addColorStop(0, 'rgba(255,201,77,0.5)');
        grad.addColorStop(1, 'rgba(255,201,77,0.02)');
        ctx.beginPath();
        ctx.moveTo(centre.x, centre.y);
        ctx.lineTo(foot.x, foot.y);
        ctx.strokeStyle = grad;
        ctx.lineWidth = clamp(2.2 * centre.scale, 1.4, 7);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(foot.x, foot.y, clamp(38 * foot.scale, 8, 90),
          clamp(9 * foot.scale, 2, 20), 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,201,77,0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function drawClouds(world, cam, time) {
    const sorted = world.clouds
      .map((cloud) => ({ cloud, p: cam.project(cloud.x, cloud.y, cloud.z) }))
      .filter((e) => e.p && e.p.depth < 7000)
      .sort((a, b) => b.p.depth - a.p.depth);
    for (const { cloud, p } of sorted) {
      const r = cloud.r * p.scale;
      if (r < 6) continue;
      const fade = clamp((r - 6) / 60, 0, 1) * clamp(1.6 - r / (width * 0.75), 0, 1);
      if (fade <= 0.02) continue;
      const rand = rng(cloud.seed);
      ctx.save();
      ctx.globalAlpha = 0.34 * fade;
      for (let i = 0; i < cloud.puffs; i++) {
        const ox = (rand() - 0.5) * r * 1.7;
        const oy = (rand() - 0.5) * r * 0.42;
        const pr = r * (0.42 + rand() * 0.4);
        const grad = ctx.createRadialGradient(
          p.x + ox, p.y + oy - pr * 0.3, pr * 0.1, p.x + ox, p.y + oy, pr);
        grad.addColorStop(0, cloud.shade > 0.5 ? 'rgba(255,226,205,0.95)' : 'rgba(255,205,200,0.95)');
        grad.addColorStop(0.7, 'rgba(238,178,190,0.55)');
        grad.addColorStop(1, 'rgba(220,160,190,0)');
        ctx.beginPath();
        ctx.ellipse(p.x + ox, p.y + oy, pr, pr * 0.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawTrail(trail, cam) {
    for (let i = 1; i < trail.length; i++) {
      const a = cam.project(trail[i - 1].x, trail[i - 1].y, trail[i - 1].z);
      const b = cam.project(trail[i].x, trail[i].y, trail[i].z);
      if (!a || !b) continue;
      const t = i / trail.length;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = `rgba(255,240,225,${(t * 0.4).toFixed(3)})`;
      ctx.lineWidth = 1 + t * 3.4;
      ctx.stroke();
    }
  }

  /**
   * Paint one frame of the world (not the HUD). `time` is a free-running
   * clock for animation; it freezes with the game when paused.
   */
  function draw(state, world, time) {
    const cam = makeCamera(state, width, height);
    ctx.save();
    if (state.shake > 0.01) {
      const s = state.shake * 9;
      ctx.translate(Math.sin(time * 91) * s, Math.cos(time * 113) * s * 0.7);
    }
    const horizonPoint = cam.project(
      cam.cam.x + Math.sin(state.heading) * 9000, 0,
      cam.cam.z + Math.cos(state.heading) * 9000);
    const horizonY = clamp(horizonPoint ? horizonPoint.y : height * 0.52, height * 0.08, height * 0.92);

    const sun = drawSky(state, cam, horizonY, time);
    drawMountains(state, horizonY);
    drawOcean(state, cam, horizonY, sun, time);

    const islands = [...world.islands].sort((a, b) =>
      Math.hypot(b.x - cam.cam.x, b.z - cam.cam.z) - Math.hypot(a.x - cam.cam.x, a.z - cam.cam.z));
    for (const isl of islands) drawIsland(world, isl, cam, time);
    drawThermals(world, cam, time);

    const rings = [...world.rings].sort((a, b) =>
      Math.hypot(b.x - cam.cam.x, b.z - cam.cam.z) - Math.hypot(a.x - cam.cam.x, a.z - cam.cam.z));
    for (const ring of rings) drawRing(ring, cam, time, ring.index === state.ringIndex && !state.finished);
    drawClouds(world, cam, time);

    // Dotted guide line curving from the nose to the next ring.
    const nextRing = world.rings[state.ringIndex];
    if (nextRing && !state.finished && !state.crashed) {
      for (let i = 1; i <= 14; i++) {
        const t = i / 15;
        const gx = state.x + (nextRing.x - state.x) * t;
        const gy = state.y + (nextRing.y - state.y) * t + Math.sin(t * Math.PI) * 14;
        const gz = state.z + (nextRing.z - state.z) * t;
        const gp = cam.project(gx, gy, gz);
        if (!gp || gp.depth > 2400) continue;
        const pulse = 0.5 + 0.5 * Math.sin(time * 6 - i * 0.9);
        ctx.beginPath();
        ctx.arc(gp.x, gp.y, clamp(2.6 * gp.scale, 1.2, 5) * (0.7 + pulse * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,214,120,${(0.25 + pulse * 0.5).toFixed(3)})`;
        ctx.fill();
      }
    }

    // Aircraft shadow skimming the sea.
    const shadow = cam.project(state.x, 1.5, state.z);
    if (shadow && state.y < 520) {
      const r = clamp(15000 / (state.y + 90), 20, 110) * (width / 1280);
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, r, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(10,26,44,${clamp(0.34 - state.y / 1600, 0.05, 0.32).toFixed(3)})`;
      ctx.fill();
    }

    drawTrail(state.trailL, cam);
    drawTrail(state.trailR, cam);

    // Particles (ring bursts, impact sparks) with additive glow.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of state.particles) {
      const sp = cam.project(p.x, p.y, p.z);
      if (!sp) continue;
      const fade = 1 - p.t / p.life;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, clamp(p.size * sp.scale, 1, 6), 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = fade * 0.9;
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // The aircraft itself, large in frame, bobbing gently.
    const span = clamp(width * 0.272, 190, 380);
    const bob = Math.sin(time * 2.1) * 3;
    const ax = width / 2 - state.bank * 16;
    const ay = height * (0.665 - (state.viewLift || 0)) + state.pitch * 20 + bob;
    drawAircraft(ctx, ax, ay, span, state.bank, state.pitch, time,
      state.boosting ? 1 : state.throttle * 0.35, state.hull);

    // Speed streaks at the edges when boosting hard.
    if (state.speed > 86) {
      const strength = clamp((state.speed - 86) / 30, 0, 1);
      const rand = rng(Math.floor(time * 24) * 131);
      ctx.strokeStyle = `rgba(255,244,230,${(0.35 * strength).toFixed(3)})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 26; i++) {
        const side = rand() < 0.5 ? 0 : 1;
        const y = rand() * height;
        const len = 40 + rand() * 130 * strength;
        const x = side ? width - rand() * width * 0.16 : rand() * width * 0.16;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (side ? len : -len), y + (y - height / 2) * 0.08);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Vignette, then damage flash.
    const vig = ctx.createRadialGradient(
      width / 2, height / 2, height * 0.42, width / 2, height / 2, height * 0.98);
    vig.addColorStop(0, 'rgba(8,10,28,0)');
    vig.addColorStop(1, 'rgba(8,10,28,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    if (state.damageFlash > 0.02) {
      const dmg = ctx.createRadialGradient(
        width / 2, height / 2, height * 0.3, width / 2, height / 2, height * 0.85);
      dmg.addColorStop(0, 'rgba(255,60,40,0)');
      dmg.addColorStop(1, `rgba(255,60,40,${(state.damageFlash * 0.5).toFixed(3)})`);
      ctx.fillStyle = dmg;
      ctx.fillRect(0, 0, width, height);
    }
    if (state.ringFlash > 0.02) {
      const flash = ctx.createRadialGradient(
        width / 2, height / 2, height * 0.18, width / 2, height / 2, height * 0.8);
      flash.addColorStop(0, `rgba(255,220,140,${(state.ringFlash * 0.16).toFixed(3)})`);
      flash.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.fillStyle = flash;
      ctx.fillRect(0, 0, width, height);
    }
    return cam;
  }

  return {
    draw,
    get ctx() { return ctx; },
    get width() { return width; },
    get height() { return height; },
  };
}
