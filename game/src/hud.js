// Instruments and screens: compass strip, speed/altitude tapes, artificial
// horizon, minimap, score panels, popups, and the title / pause / win /
// loss overlays. Everything is drawn over the 3D scene in screen space.

import { SCREEN_LOSS, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
const CREAM = '#fdf6e9';
const GOLD = '#ffc94d';
const CYAN = '#7fe3f0';
const PANEL = 'rgba(13,20,44,0.58)';
const PANEL_EDGE = 'rgba(127,227,240,0.4)';

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, r = 12, fill = PANEL) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = CREAM, align = 'left', weight = 700, spacing = 0) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function drawCompass(ctx, width, state) {
  const w = Math.min(460, width * 0.42);
  const x = width / 2 - w / 2;
  const y = 16;
  panel(ctx, x, y, w, 46, 12);
  const headingDeg = ((state.heading * 180 / Math.PI) % 360 + 360) % 360;
  const pxPerDeg = w / 110; // 110 degrees visible across the strip
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 3, w - 8, 40, 9);
  ctx.clip();
  const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -75; d <= 75; d += 5) {
    const deg = ((Math.round((headingDeg + d) / 5) * 5) % 360 + 360) % 360;
    const offset = ((deg - headingDeg + 540) % 360) - 180;
    const sx = width / 2 + offset * pxPerDeg;
    if (sx < x + 6 || sx > x + w - 6) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? GOLD : 'rgba(253,246,233,0.65)';
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(sx, y + 30);
    ctx.lineTo(sx, y + (major ? 18 : 24));
    ctx.stroke();
    if (labels[deg]) {
      text(ctx, labels[deg], sx, y + 11, deg % 90 === 0 ? 15 : 11,
        deg === 0 ? GOLD : CREAM, 'center', 800);
    }
  }
  ctx.restore();
  // Centre caret and digital heading.
  ctx.beginPath();
  ctx.moveTo(width / 2 - 7, y + 44);
  ctx.lineTo(width / 2 + 7, y + 44);
  ctx.lineTo(width / 2, y + 35);
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  text(ctx, `HDG ${String(Math.round(headingDeg)).padStart(3, '0')}°`,
    width / 2, y + 58, 14, CREAM, 'center', 800, 1);
}

function drawTape(ctx, x, y, h, value, step, format, label, accent) {
  const w = 86;
  panel(ctx, x, y, w, h, 12);
  const cy = y + h / 2;
  const pxPerUnit = h / (step * 6.4);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 9);
  ctx.clip();
  const first = Math.floor((value - step * 3.4) / step) * step;
  for (let v = first; v < value + step * 3.6; v += step) {
    if (v < 0) continue;
    const sy = cy - (v - value) * pxPerUnit;
    if (sy < y + 36 || sy > y + h - 12) continue;
    ctx.strokeStyle = 'rgba(253,246,233,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + w - 18, sy);
    ctx.lineTo(x + w - 8, sy);
    ctx.stroke();
    text(ctx, format(v), x + w - 24, sy, 12.5, 'rgba(253,246,233,0.85)', 'right', 600);
  }
  ctx.restore();
  // Current value lozenge in the middle.
  ctx.beginPath();
  ctx.roundRect(x + 8, cy - 17, w - 16, 34, 8);
  ctx.fillStyle = 'rgba(255,201,77,0.92)';
  ctx.fill();
  text(ctx, format(Math.round(value)), x + w / 2, cy + 1, 19, '#231a08', 'center', 900);
  text(ctx, label, x + w / 2, y + 15, 11, accent, 'center', 800, 2);
}

function drawHorizon(ctx, cx, cy, r, state) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.bank);
  const pitchPx = clamp(state.pitch, -1, 1) * r * 0.55;
  ctx.fillStyle = '#3d7ea6';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#fdf6e9';
  ctx.fillRect(-r * 1.6, pitchPx - 1.2, r * 3.2, 2.4);
  // Pitch ladder rungs.
  ctx.fillStyle = 'rgba(253,246,233,0.8)';
  for (const rung of [-2, -1, 1, 2]) {
    const ry = pitchPx - rung * r * 0.28;
    ctx.fillRect(-r * 0.34, ry - 1, r * 0.68, 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx, cy + r * 0.16);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
}

function drawMinimap(ctx, x, y, size, state, world) {
  panel(ctx, x, y, size, size + 34, 12);
  text(ctx, `RING ${Math.min(state.ringIndex + (state.finished ? 0 : 1), 12)} / 12`,
    x + size / 2, y + 16, 15, GOLD, 'center', 900, 1);
  const mapY = y + 30;
  const mapH = size - 6;
  const toMap = (wx, wz) => [
    x + 8 + ((wx + 1500) / 3000) * (size - 16),
    mapY + mapH - ((wz + 1000) / 8200) * mapH,
  ];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, mapY, size - 8, mapH, 8);
  ctx.clip();
  ctx.fillStyle = 'rgba(18,58,86,0.75)';
  ctx.fillRect(x, mapY, size, mapH);
  for (const isl of world.islands) {
    const [ix, iy] = toMap(isl.x, isl.z);
    ctx.beginPath();
    ctx.arc(ix, iy, Math.max(2, isl.radius / 3000 * (size - 16) * 0.52), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(96,160,96,0.55)';
    ctx.fill();
  }
  // Route line and ring dots.
  ctx.beginPath();
  world.rings.forEach((ring, i) => {
    const [rx, ry] = toMap(ring.x, ring.z);
    if (i === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
  });
  ctx.strokeStyle = 'rgba(255,201,77,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  world.rings.forEach((ring, i) => {
    const [rx, ry] = toMap(ring.x, ring.z);
    ctx.beginPath();
    ctx.arc(rx, ry, i === state.ringIndex ? 5 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = ring.passed ? '#57d992' : i === state.ringIndex ? GOLD : CYAN;
    ctx.fill();
  });
  // Aircraft arrow.
  const [ax, ay] = toMap(state.x, state.z);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(state.heading);
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5.5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5.5, 6);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#231a08';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N', x + size - 14, mapY + 11, 11, CREAM, 'center', 800);
}

function drawBar(ctx, x, y, w, label, ratio, color, valueText) {
  text(ctx, label, x, y, 11, 'rgba(253,246,233,0.85)', 'left', 800, 1.5);
  text(ctx, valueText, x + w, y, 11.5, CREAM, 'right', 800);
  ctx.beginPath();
  ctx.roundRect(x, y + 9, w, 9, 4.5);
  ctx.fillStyle = 'rgba(253,246,233,0.16)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y + 9, Math.max(9, w * clamp(ratio, 0, 1)), 9, 4.5);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawTargetMarker(ctx, width, height, state, world, cam) {
  const ring = world.rings[state.ringIndex];
  if (!ring || state.finished) return;
  const p = cam.project(ring.x, ring.y, ring.z);
  const dist = Math.round(Math.hypot(ring.x - state.x, ring.y - state.y, ring.z - state.z));
  let mx;
  let my;
  let offscreen = false;
  if (p && p.x > 30 && p.x < width - 30 && p.y > 30 && p.y < height - 30) {
    mx = p.x; my = p.y;
  } else {
    offscreen = true;
    // Direction to the ring relative to heading, for the edge arrow.
    const bearing = Math.atan2(ring.x - state.x, ring.z - state.z);
    let rel = bearing - state.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    mx = clamp(width / 2 + Math.sin(rel) * width * 0.42, 54, width - 54);
    my = clamp(height * 0.42 - (ring.y - state.y) * 0.55, 96, height - 120);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(11, 10);
    ctx.lineTo(0, 4);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.restore();
  }
  if (!offscreen) {
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(mx, my, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = GOLD;
    ctx.fill();
  }
  const labelY = offscreen ? my + 30 : my - 34;
  ctx.font = `800 14px ${FONT}`;
  const label = `RING ${ring.index + 1} · ${dist} m`;
  const tw = ctx.measureText(label).width;
  ctx.beginPath();
  ctx.roundRect(mx - tw / 2 - 9, labelY - 12, tw + 18, 24, 8);
  ctx.fillStyle = 'rgba(13,20,44,0.66)';
  ctx.fill();
  text(ctx, label, mx, labelY + 1, 14, GOLD, 'center', 800);
}

function drawPopups(ctx, width, height, state) {
  state.popups.forEach((popup, i) => {
    const t = popup.t;
    const alpha = t < 0.18 ? t / 0.18 : t > 1.8 ? Math.max(0, (2.3 - t) / 0.5) : 1;
    const scale = 1 + Math.max(0, 0.35 - t) * 0.9;
    const y = height * 0.27 + i * 56 - t * 12;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(width / 2, y);
    ctx.scale(scale, scale);
    ctx.font = `900 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(20,16,40,0.75)';
    ctx.strokeText(popup.text, 0, 0);
    ctx.fillStyle = popup.color;
    ctx.fillText(popup.text, 0, 0);
    if (popup.sub) {
      ctx.font = `700 15px ${FONT}`;
      ctx.lineWidth = 4;
      ctx.strokeText(popup.sub, 0, 27);
      ctx.fillStyle = CREAM;
      ctx.fillText(popup.sub, 0, 27);
    }
    ctx.restore();
  });
}

/** Full instrument overlay for play (and, trimmed, behind the title). */
export function drawHud(ctx, width, height, state, world, cam, screen, muted, time) {
  const compact = width < 760;
  drawCompass(ctx, width, state);

  // Score block, top left.
  panel(ctx, 16, 16, 212, 96, 12);
  text(ctx, 'SCORE', 32, 34, 11, CYAN, 'left', 800, 2);
  text(ctx, state.score.toLocaleString('en-US'), 32, 58, 27, CREAM, 'left', 900);
  text(ctx, `TIME ${formatTime(state.time)}`, 32, 86, 14.5, 'rgba(253,246,233,0.9)', 'left', 700);
  if (state.combo > 1) {
    text(ctx, `COMBO x${(1 + Math.min(state.combo - 1, 10) * 0.25).toFixed(2)}`,
      212, 34, 13, GOLD, 'right', 900);
  }

  drawMinimap(ctx, width - 16 - 158, 16, 158, state, world);

  if (screen === SCREEN_TITLE) return; // title keeps compass/score/map only

  // Speed and altitude tapes flanking the view.
  const tapeH = Math.min(300, height * 0.44);
  const tapeY = height / 2 - tapeH / 2;
  drawTape(ctx, 16, tapeY, tapeH, state.speed * 1.944, 20,
    (v) => String(Math.round(v)), 'SPD KT', CYAN);
  drawTape(ctx, width - 102, tapeY, tapeH, state.y * 3.281, 200,
    (v) => String(Math.round(v)), 'ALT FT', GOLD);
  // Vertical speed readout under the altitude tape.
  const vsFpm = Math.round(state.vy * 196.85 / 50) * 50;
  text(ctx, `${vsFpm >= 0 ? '+' : ''}${vsFpm} fpm`, width - 59, tapeY + tapeH + 18,
    13, vsFpm >= 0 ? '#7bf1c8' : '#ffb3ab', 'center', 800);

  // Hull and throttle, bottom left.
  panel(ctx, 16, height - 104, 216, 88, 12);
  drawBar(ctx, 32, height - 86, 184, 'HULL', state.hull / 100,
    state.hull > 45 ? '#57d992' : state.hull > 22 ? GOLD : '#ff7b72',
    `${Math.round(state.hull)}%`);
  drawBar(ctx, 32, height - 48, 184, state.boosting ? 'BOOST' : 'THROTTLE',
    state.throttle, state.boosting ? '#7fd4ff' : '#ffb35c',
    `${Math.round(state.throttle * 100)}%`);

  drawHorizon(ctx, width / 2, height - 66, 46, state);

  // Flight-path marker and pitch ladder at screen centre.
  const cx = width / 2;
  const cy = height * 0.44;
  ctx.strokeStyle = 'rgba(127,227,240,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy);
  ctx.lineTo(cx - 15, cy);
  ctx.moveTo(cx + 15, cy);
  ctx.lineTo(cx + 30, cy);
  ctx.moveTo(cx, cy - 26);
  ctx.lineTo(cx, cy - 15);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = CYAN;
  ctx.fill();

  // Opening coaching: one short prompt at a time for the first rings.
  if (screen === SCREEN_PLAY && state.time < 16 && !state.finished) {
    const coach = state.ringIndex === 0
      ? 'STEER WITH MOUSE OR A/D + W/S — FOLLOW THE GOLD DOTS'
      : state.ringIndex === 1
        ? 'CENTRE THE HOOP FOR PERFECT · SHIFT TO BOOST'
        : 'SPACE BRAKES FOR TIGHT TURNS';
    ctx.font = `800 15px ${FONT}`;
    const cw2 = ctx.measureText(coach).width;
    ctx.beginPath();
    ctx.roundRect(cx - cw2 / 2 - 16, height - 58, cw2 + 32, 34, 10);
    ctx.fillStyle = 'rgba(13,20,44,0.62)';
    ctx.fill();
    text(ctx, coach, cx, height - 40, 15, '#ffe9bd', 'center', 800, 1);
  }

  drawTargetMarker(ctx, width, height, state, world, cam);
  drawPopups(ctx, width, height, state);

  // Warnings and status chips.
  if (state.stall && Math.sin(time * 9) > -0.25) {
    ctx.beginPath();
    ctx.roundRect(cx - 118, height * 0.2, 236, 40, 10);
    ctx.fillStyle = 'rgba(190,32,32,0.88)';
    ctx.fill();
    text(ctx, 'STALL — NOSE DOWN', cx, height * 0.2 + 21, 17, '#ffffff', 'center', 900, 1);
  } else if (state.thermal > 3) {
    ctx.beginPath();
    ctx.roundRect(cx - 104, height * 0.2, 208, 36, 10);
    ctx.fillStyle = 'rgba(146,96,20,0.82)';
    ctx.fill();
    text(ctx, 'THERMAL LIFT', cx, height * 0.2 + 19, 16, '#ffe9bd', 'center', 900, 1.5);
  }
  if (state.hull <= 28 && !state.crashed) {
    text(ctx, 'HULL CRITICAL', cx, height - 132, 15, '#ff8f86', 'center', 900, 2);
  }

  if (!compact) {
    text(ctx, muted ? 'M  SOUND OFF' : 'M  SOUND ON', width - 24, height - 24,
      12, 'rgba(253,246,233,0.75)', 'right', 700, 1);
    text(ctx, 'SHIFT BOOST · SPACE BRAKE · P PAUSE',
      width - 24, height - 46, 12, 'rgba(253,246,233,0.6)', 'right', 700, 1);
  }
}

/** Title overlay: name, mission, controls, start prompt. */
export function drawTitle(ctx, width, height, bestTime, time) {
  const cx = width / 2;
  // Soft top scrim so the name reads over bright sky.
  const scrim = ctx.createLinearGradient(0, 0, 0, height * 0.42);
  scrim.addColorStop(0, 'rgba(16,18,48,0.55)');
  scrim.addColorStop(1, 'rgba(16,18,48,0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height * 0.42);

  text(ctx, 'DAWNWIND', cx, height * 0.185, Math.min(76, width * 0.068), CREAM, 'center', 900, 6);
  text(ctx, 'C O U R I E R', cx, height * 0.185 + Math.min(54, width * 0.046),
    Math.min(40, width * 0.038), GOLD, 'center', 900, 10);
  text(ctx, 'Thread 12 golden rings over the dawn archipelago. Centre the hoop, keep the hull whole.',
    cx, height * 0.185 + Math.min(54, width * 0.046) + 38, 16.5,
    'rgba(253,246,233,0.94)', 'center', 600);

  // Controls strip along the bottom.
  const stripH = 92;
  const stripY = height - stripH - 18;
  panel(ctx, cx - Math.min(520, width * 0.46), stripY, Math.min(1040, width * 0.92), stripH, 14);
  const cols = [
    ['STEER', 'Mouse or A / D + W / S'],
    ['BOOST / BRAKE', 'Shift  ·  Space'],
    ['PAUSE · SOUND', 'P  ·  M'],
    ['RESTART', 'R'],
  ];
  const stripW = Math.min(1040, width * 0.92);
  cols.forEach(([head, body], i) => {
    const colX = cx - stripW / 2 + stripW * (i + 0.5) / cols.length;
    text(ctx, head, colX, stripY + 27, 12.5, CYAN, 'center', 900, 1.5);
    text(ctx, body, colX, stripY + 53, 15.5, CREAM, 'center', 700);
  });
  // Dark pill behind the prompt so it reads over bright terrain.
  ctx.beginPath();
  ctx.roundRect(cx - 252, stripY - 84, 504, 68, 14);
  ctx.fillStyle = 'rgba(13,20,44,0.62)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const pulse = 0.72 + Math.sin(time * 3.4) * 0.28;
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS ENTER OR CLICK TO FLY', cx, stripY - 34, 19, GOLD, 'center', 900, 2.5);
  ctx.restore();
  if (bestTime > 0) {
    text(ctx, `BEST DELIVERY ${formatTime(bestTime)}`, cx, stripY - 58,
      13, 'rgba(253,246,233,0.85)', 'center', 800, 1.5);
  }
}

export function drawPaused(ctx, width, height) {
  ctx.fillStyle = 'rgba(10,14,36,0.55)';
  ctx.fillRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;
  panel(ctx, cx - 230, cy - 130, 460, 260, 18);
  text(ctx, 'PAUSED', cx, cy - 78, 42, CREAM, 'center', 900, 4);
  text(ctx, 'The dawn waits for no courier — almost.', cx, cy - 34, 15.5,
    'rgba(253,246,233,0.85)', 'center', 600);
  text(ctx, 'P or Enter — resume', cx, cy + 12, 17, GOLD, 'center', 800);
  text(ctx, 'R — restart the route', cx, cy + 46, 17, CREAM, 'center', 700);
  text(ctx, 'M — sound on / off', cx, cy + 80, 17, CREAM, 'center', 700);
}

function statRow(ctx, cx, y, label, value, color = CREAM) {
  text(ctx, label, cx - 170, y, 15, 'rgba(253,246,233,0.8)', 'left', 700, 1.5);
  text(ctx, value, cx + 170, y, 19, color, 'right', 900);
}

export function drawWin(ctx, width, height, state, bestTime, isBest) {
  const cx = width / 2;
  const cy = height / 2;
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  scrim.addColorStop(0, 'rgba(16,18,48,0.28)');
  scrim.addColorStop(1, 'rgba(16,18,48,0.5)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);
  panel(ctx, cx - 300, cy - 248, 600, 496, 20, 'rgba(13,20,44,0.84)');
  text(ctx, 'DELIVERY COMPLETE', cx, cy - 198, 34, CREAM, 'center', 900, 2.5);
  text(ctx, 'All 12 rings threaded over the archipelago', cx, cy - 160, 15.5,
    'rgba(253,246,233,0.85)', 'center', 600);
  // Grade medallion.
  ctx.beginPath();
  ctx.arc(cx, cy - 82, 47, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,201,77,0.16)';
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, state.grade || 'C', cx, cy - 80, 56, GOLD, 'center', 900);
  text(ctx, 'GRADE', cx, cy - 18, 11.5, CYAN, 'center', 900, 3);

  statRow(ctx, cx, cy + 22, 'TIME', formatTime(state.time));
  statRow(ctx, cx, cy + 58, 'SCORE', state.score.toLocaleString('en-US'), GOLD);
  statRow(ctx, cx, cy + 94, 'PERFECT RINGS', `${state.perfects} / 12`);
  statRow(ctx, cx, cy + 130, 'BEST COMBO', `x${(1 + Math.min(Math.max(state.bestCombo - 1, 0), 10) * 0.25).toFixed(2)}`);
  statRow(ctx, cx, cy + 166, 'HULL REMAINING', `${Math.round(state.hull)}%`);
  if (isBest) {
    text(ctx, 'NEW BEST DELIVERY TIME', cx, cy + 202, 15, '#7bf1c8', 'center', 900, 2);
  } else if (bestTime > 0) {
    text(ctx, `BEST ${formatTime(bestTime)}`, cx, cy + 202, 14,
      'rgba(253,246,233,0.8)', 'center', 800, 1.5);
  }
  text(ctx, 'ENTER OR R — FLY IT AGAIN', cx, cy + 232, 16, GOLD, 'center', 900, 2);
}

export function drawLoss(ctx, width, height, state) {
  const cx = width / 2;
  const cy = height / 2;
  ctx.fillStyle = 'rgba(24,10,26,0.5)';
  ctx.fillRect(0, 0, width, height);
  panel(ctx, cx - 290, cy - 205, 580, 410, 20);
  text(ctx, 'COURIER DOWN', cx, cy - 148, 38, '#ffb3ab', 'center', 900, 2.5);
  text(ctx, 'The parcel is safe. The aircraft, less so.', cx, cy - 108, 15.5,
    'rgba(253,246,233,0.85)', 'center', 600);
  statRow(ctx, cx, cy - 52, 'RINGS THREADED', `${state.ringIndex} / 12`);
  statRow(ctx, cx, cy - 14, 'TIME ALOFT', formatTime(state.time));
  statRow(ctx, cx, cy + 24, 'SCORE', state.score.toLocaleString('en-US'), GOLD);
  statRow(ctx, cx, cy + 62, 'PERFECT RINGS', `${state.perfects}`);
  text(ctx, 'ENTER OR R — TRY THE ROUTE AGAIN', cx, cy + 128, 16, GOLD, 'center', 900, 2);
}

export { SCREEN_LOSS, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN };
