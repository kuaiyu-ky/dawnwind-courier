// The courier aircraft, drawn as layered vector shapes in screen space
// (chase view, seen from behind and slightly above). Banking rotates the
// whole airframe; boost stretches the exhaust flames; nav lights blink.

function poly(ctx, points, fill, stroke = 'rgba(24,28,52,0.5)', width = 1.6) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

/**
 * Draw the aircraft centred at (cx, cy) with wingspan `span` pixels.
 * bank: radians, right positive. pitch: -1..1, climb positive.
 * boost: 0..1 exhaust flame strength. hull: 0..100, smoke when low.
 */
export function drawAircraft(ctx, cx, cy, span, bank, pitch, time, boost, hull) {
  const u = span / 100; // one unit = 1% of wingspan
  const P = (pts) => pts.map(([x, y]) => [x * u, y * u]);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank * 0.92);
  // Foreshorten nose-to-tail: a chase view compresses the fuselage.
  ctx.scale(1, 0.68 - Math.abs(pitch) * 0.05);
  ctx.translate(0, pitch * 2.4 * u);

  const cream = '#f6ecd9';
  const creamShade = '#dcc9a4';
  const teal = '#16808a';
  const tealDark = '#0e5a63';
  const orange = '#f2762e';
  const orangeLight = '#ff8f42';

  // Exhaust flames first, streaming toward the viewer.
  if (boost > 0.03) {
    for (const side of [-1, 1]) {
      const fx = side * 13 * u;
      const flicker = 1 + Math.sin(time * 47 + side * 2.3) * 0.16;
      const len = (26 + boost * 52) * u * flicker;
      const grad = ctx.createLinearGradient(fx, 24 * u, fx, 24 * u + len);
      grad.addColorStop(0, 'rgba(205,245,255,0.95)');
      grad.addColorStop(0.35, 'rgba(92,186,255,0.72)');
      grad.addColorStop(1, 'rgba(92,120,255,0)');
      ctx.beginPath();
      ctx.moveTo(fx - 4.4 * u, 23 * u);
      ctx.quadraticCurveTo(fx, 24 * u + len, fx + 4.4 * u, 23 * u);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  // Main wings: swept and tapered, orange tips, left side in shade.
  poly(ctx, P([[-5, -6], [-50, 11], [-50, 18.5], [-7, 13]]), tealDark);
  poly(ctx, P([[5, -6], [50, 11], [50, 18.5], [7, 13]]), teal);
  poly(ctx, P([[-50, 11], [-40.5, 8.2], [-40.5, 15], [-50, 18.5]]), orange);
  poly(ctx, P([[50, 11], [40.5, 8.2], [40.5, 15], [50, 18.5]]), orangeLight);
  // Wing leading-edge highlight catching the dawn.
  ctx.strokeStyle = 'rgba(255,214,170,0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-49 * u, 11.4 * u);
  ctx.lineTo(-6 * u, -5.4 * u);
  ctx.moveTo(6 * u, -5.4 * u);
  ctx.lineTo(49 * u, 11.4 * u);
  ctx.stroke();
  // Panel lines, ailerons and wing roundels.
  ctx.strokeStyle = 'rgba(8,38,46,0.45)';
  ctx.lineWidth = 1.2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 13 * u, 0.5 * u);
    ctx.lineTo(side * 44 * u, 12.8 * u);
    ctx.moveTo(side * 29 * u, 5.4 * u);
    ctx.lineTo(side * 29 * u, 14.2 * u);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(side * 33 * u, 10.2 * u, 4.7 * u, 0, Math.PI * 2);
    ctx.fillStyle = cream;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 33 * u, 10.2 * u, 2.8 * u, 0, Math.PI * 2);
    ctx.fillStyle = orange;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 33 * u, 10.2 * u, 1.2 * u, 0, Math.PI * 2);
    ctx.fillStyle = tealDark;
    ctx.fill();
  }

  // Engine pods under the wings, intakes dark, exhausts glowing.
  for (const side of [-1, 1]) {
    const ex = side * 13;
    poly(ctx, P([[ex - 4.6, 4], [ex + 4.6, 4], [ex + 3.7, 25], [ex - 3.7, 25]]),
      side < 0 ? creamShade : cream);
    poly(ctx, P([[ex - 4.6, 4], [ex + 4.6, 4], [ex + 4.2, 9], [ex - 4.2, 9]]), orange);
    ctx.beginPath();
    ctx.ellipse(ex * u, 24.6 * u, 3.4 * u, 1.7 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = boost > 0.4 ? '#bdefff' : '#3a3f5c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,28,52,0.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Tailplane and twin fins at the rear (nearest the viewer).
  poly(ctx, P([[-4, 24], [-24, 33], [-24, 38], [-4, 33]]), tealDark);
  poly(ctx, P([[4, 24], [24, 33], [24, 38], [4, 33]]), teal);
  poly(ctx, P([[-24, 33], [-19, 31.4], [-19, 35.6], [-24, 38]]), orange);
  poly(ctx, P([[24, 33], [19, 31.4], [19, 35.6], [24, 38]]), orangeLight);
  for (const side of [-1, 1]) {
    // Vertical fins rising from the tailplane tips, seen edge-on-ish.
    poly(ctx, P([
      [side * 15, 30], [side * 19.5, 17], [side * 21, 17.5], [side * 18.5, 31],
    ]), side < 0 ? tealDark : teal);
    poly(ctx, P([
      [side * 18.2, 21.5], [side * 19.5, 17], [side * 21, 17.5], [side * 19.8, 22],
    ]), orange);
  }

  // Fuselage: a tapered teardrop from nose (top) to tail (bottom),
  // split into lit and shaded halves with an orange cheatline.
  const body = (side) => {
    ctx.beginPath();
    ctx.moveTo(0, -34 * u);
    ctx.bezierCurveTo(side * 7.6 * u, -30 * u, side * 10.2 * u, -14 * u, side * 9.6 * u, 2 * u);
    ctx.bezierCurveTo(side * 9.2 * u, 16 * u, side * 6.2 * u, 27 * u, 0, 34 * u);
    ctx.closePath();
  };
  body(-1);
  ctx.fillStyle = creamShade;
  ctx.fill();
  body(1);
  ctx.fillStyle = cream;
  ctx.fill();
  body(1);
  ctx.strokeStyle = 'rgba(24,28,52,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  body(-1);
  ctx.stroke();
  // Cheatlines along the flanks.
  ctx.lineWidth = 2.6 * u * 0.55;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 5.6 * u, -22 * u);
    ctx.bezierCurveTo(side * 9.0 * u, -8 * u, side * 8.6 * u, 10 * u, side * 4.0 * u, 26 * u);
    ctx.strokeStyle = side < 0 ? orange : orangeLight;
    ctx.stroke();
  }
  // Cargo door outline and panel seams on the spine.
  ctx.strokeStyle = 'rgba(90,74,48,0.5)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-3.4 * u, 8 * u);
  ctx.lineTo(3.4 * u, 8 * u);
  ctx.moveTo(-3 * u, 20 * u);
  ctx.lineTo(3 * u, 20 * u);
  ctx.moveTo(0, -12 * u);
  ctx.lineTo(0, 30 * u);
  ctx.stroke();

  // Canopy: glossy teal glass with a dawn glint, pilot silhouette inside.
  ctx.beginPath();
  ctx.ellipse(0, -20 * u, 5.4 * u, 7.4 * u, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-5 * u, -28 * u, 5 * u, -10 * u);
  glass.addColorStop(0, '#ffe3b3');
  glass.addColorStop(0.35, '#7fd4d9');
  glass.addColorStop(1, '#14586b');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -18.6 * u, 1.9 * u, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(28,32,54,0.85)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-1.8 * u, -23.4 * u, 1.4 * u, 3.0 * u, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();
  // Canopy frame split.
  ctx.beginPath();
  ctx.moveTo(-5.2 * u, -20 * u);
  ctx.lineTo(5.2 * u, -20 * u);
  ctx.strokeStyle = 'rgba(20,40,60,0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Nose tip and pitot.
  ctx.beginPath();
  ctx.arc(0, -33.4 * u, 1.7 * u, 0, Math.PI * 2);
  ctx.fillStyle = orange;
  ctx.fill();

  // Navigation lights: red port, green starboard, white strobe on the tail.
  const blink = (time % 1.4) < 0.12;
  const light = (x, y, color, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath();
    ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  };
  light(-50 * u, 14.5 * u, 'rgba(255,70,60,0.9)', 1.5 * u);
  light(50 * u, 14.5 * u, 'rgba(60,255,150,0.9)', 1.5 * u);
  if (blink) light(0, 34 * u, 'rgba(255,255,255,0.95)', 1.7 * u);

  // Smoke trail when the hull is hurt.
  if (hull < 55) {
    const puffs = hull < 28 ? 7 : 4;
    for (let i = 0; i < puffs; i++) {
      const t = ((time * 0.9 + i / puffs) % 1);
      const sx = Math.sin(i * 7.3 + time * 2) * 3 * u + t * 6 * u;
      const sy = 26 * u + t * 44 * u;
      ctx.beginPath();
      ctx.arc(sx, sy, (2.5 + t * 7) * u, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(52,50,62,${0.34 * (1 - t)})`;
      ctx.fill();
    }
  }

  ctx.restore();
}
