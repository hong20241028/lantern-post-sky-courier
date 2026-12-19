// The mail plane herself: a cream-and-crimson high-wing courier with a
// lantern emblem, drawn as layered vector shapes for the chase view, plus
// a lit instrument panel for the cockpit view.

import { clamp } from './flight.js';

const CREAM = '#f6ead2', CRIMSON = '#b83a2e', TEAL = '#1f6f7a', DARK = '#26303f';

/** Chase view: plane centred low in frame, banking and pitching with the stick. */
export function drawPlaneChase(ctx, w, h, s, time) {
  const size = Math.min(w, h) * 0.62;
  const cx = w / 2 + Math.sin(s.roll) * size * 0.05;
  const cy = h * 0.66 - s.pitch * h * 0.1;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(s.roll * 0.72);
  const u = size / 100; // one unit ≈ 1% of wingspan

  // Soft shadow blob is in the world; here: tailplane, fin, fuselage, wing.
  ctx.fillStyle = CRIMSON;
  wingShape(ctx, u, 34, 7.5, 13);            // tailplane
  ctx.beginPath();                            // fin with lantern emblem
  ctx.moveTo(-3.2 * u, -6 * u); ctx.quadraticCurveTo(-1 * u, -21 * u, 4.5 * u, -20 * u);
  ctx.lineTo(6 * u, -5 * u); ctx.closePath(); ctx.fill();
  lantern(ctx, 0.8 * u, -13.5 * u, 4.6 * u);

  const body = ctx.createLinearGradient(0, -12 * u, 0, 14 * u);
  body.addColorStop(0, '#fff7e2'); body.addColorStop(0.55, CREAM); body.addColorStop(1, '#d9c49c');
  ctx.fillStyle = body;
  ctx.beginPath();                            // fuselage, seen from behind-above
  ctx.moveTo(-7.5 * u, 12 * u);
  ctx.quadraticCurveTo(-9.5 * u, -4 * u, -5 * u, -13 * u);
  ctx.quadraticCurveTo(0, -17 * u, 5 * u, -13 * u);
  ctx.quadraticCurveTo(9.5 * u, -4 * u, 7.5 * u, 12 * u);
  ctx.quadraticCurveTo(0, 16.5 * u, -7.5 * u, 12 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = CRIMSON;                    // cheatline
  ctx.fillRect(-8.6 * u, 3.4 * u, 17.2 * u, 3.1 * u);

  // Canopy glass with a dawn glint.
  const glass = ctx.createLinearGradient(-6 * u, -14 * u, 6 * u, -2 * u);
  glass.addColorStop(0, '#bfe6f2'); glass.addColorStop(0.5, '#3d6f8e'); glass.addColorStop(1, '#274b66');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-5.6 * u, -3 * u);
  ctx.quadraticCurveTo(-5.8 * u, -13.5 * u, 0, -15 * u);
  ctx.quadraticCurveTo(5.8 * u, -13.5 * u, 5.6 * u, -3 * u);
  ctx.quadraticCurveTo(0, -0.5 * u, -5.6 * u, -3 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-2.4 * u, -10.5 * u, 1.7 * u, 3.4 * u, 0.5, 0, Math.PI * 2); ctx.fill();

  // Main wing (high-wing) with crimson tips and roundels; ailerons deflect.
  ctx.fillStyle = CREAM;
  wingShape(ctx, u, 100, 11, -4, s.roll);
  ctx.fillStyle = CRIMSON;
  ctx.save(); ctx.beginPath(); ctx.rect(-50 * u, -12 * u, 13 * u, 17 * u); ctx.clip();
  wingShape(ctx, u, 100, 11, -4, s.roll); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(37 * u, -12 * u, 13 * u, 17 * u); ctx.clip();
  wingShape(ctx, u, 100, 11, -4, s.roll); ctx.restore();
  roundel(ctx, -27 * u, -3.4 * u, 5.4 * u);
  roundel(ctx, 27 * u, -3.4 * u, 5.4 * u);
  ctx.strokeStyle = 'rgba(38,48,63,0.35)'; ctx.lineWidth = 0.7 * u;
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx * 12 * u, 1.8 * u); ctx.lineTo(sx * 46 * u, 0.2 * u); ctx.stroke();
  }

  // Wing struts down to the fuselage.
  ctx.strokeStyle = DARK; ctx.lineWidth = 1.1 * u;
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sx * 20 * u, 0.5 * u); ctx.lineTo(sx * 6.5 * u, 11 * u); ctx.stroke();
  }

  // Landing gear: legs, spats and wheels when down.
  if (s.gear) {
    for (const sx of [-1, 1]) {
      ctx.strokeStyle = DARK; ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.moveTo(sx * 5 * u, 12 * u); ctx.lineTo(sx * 10.5 * u, 22 * u); ctx.stroke();
      ctx.fillStyle = TEAL;
      ctx.beginPath(); ctx.ellipse(sx * 11 * u, 23.5 * u, 3.4 * u, 5.2 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#161c26';
      ctx.beginPath(); ctx.ellipse(sx * 11 * u, 26.5 * u, 2.5 * u, 3.4 * u, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Navigation lights: red left, green right, white tail strobe.
  const blink = (time * 1.4) % 1 < 0.12;
  navLight(ctx, -49.5 * u, -3 * u, 1.9 * u, '#ff4b3e');
  navLight(ctx, 49.5 * u, -3 * u, 1.9 * u, '#3eff7a');
  if (blink) navLight(ctx, 0, 14.5 * u, 2.2 * u, '#ffffff');

  ctx.restore();
}

function wingShape(ctx, u, span, chord, yOff, roll = 0) {
  const half = span / 2 * u, c = chord * u, y = yOff * u;
  const droop = clamp(Math.abs(roll), 0, 1) * 2.2 * u;
  ctx.beginPath();
  ctx.moveTo(-half, y + droop);
  ctx.quadraticCurveTo(-half * 0.4, y - c * 0.62, 0, y - c * 0.55);
  ctx.quadraticCurveTo(half * 0.4, y - c * 0.62, half, y + droop);
  ctx.quadraticCurveTo(half * 0.4, y + c * 0.5, 0, y + c * 0.55);
  ctx.quadraticCurveTo(-half * 0.4, y + c * 0.5, -half, y + droop);
  ctx.closePath(); ctx.fill();
}

function roundel(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = TEAL; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.fillStyle = CREAM; ctx.fill();
  lantern(ctx, x, y, r * 0.5);
}

function lantern(ctx, x, y, r) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#ffb62e';
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.62, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(120,60,10,0.8)'; ctx.lineWidth = Math.max(1, r * 0.14);
  for (const k of [-0.45, 0, 0.45]) {
    ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(k) * r + r * 0.12, r * 0.85, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#7a3c0a';
  ctx.fillRect(-r * 0.4, -r * 1.05, r * 0.8, r * 0.28);
  ctx.restore();
}

function navLight(ctx, x, y, r, colour) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
  g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff'; ctx.fill();
}

/** Cockpit view: glareshield, six lit gauges, nose and spinning prop ahead. */
export function drawCockpit(ctx, w, h, s, time) {
  const u = Math.min(w, h) / 100;
  // Propeller disc + nose cowling.
  const px = w / 2, py = h * 0.6;
  ctx.save(); ctx.translate(px, py); ctx.rotate(s.roll * 0.5);
  ctx.beginPath(); ctx.ellipse(0, 0, 17 * u, 17 * u, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,36,48,0.16)'; ctx.fill();
  ctx.strokeStyle = 'rgba(30,36,48,0.35)'; ctx.lineWidth = 0.5 * u; ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = s.prop + i * Math.PI * 2 / 3;
    ctx.save(); ctx.rotate(a);
    ctx.fillStyle = 'rgba(38,48,63,0.55)';
    ctx.beginPath(); ctx.ellipse(0, -11 * u, 1.7 * u, 11 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const nose = ctx.createLinearGradient(0, -6 * u, 0, 14 * u);
  nose.addColorStop(0, CRIMSON); nose.addColorStop(1, '#7e241b');
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(-11 * u, 15 * u); ctx.quadraticCurveTo(-9 * u, -3 * u, 0, -4.5 * u);
  ctx.quadraticCurveTo(9 * u, -3 * u, 11 * u, 15 * u);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 2.6 * u, 0, Math.PI * 2); ctx.fillStyle = '#e8dcc4'; ctx.fill();
  ctx.restore();

  // Windshield pillars.
  ctx.strokeStyle = DARK; ctx.lineWidth = 2.6 * u; ctx.lineCap = 'round';
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + sx * w * 0.46, h);
    ctx.quadraticCurveTo(w / 2 + sx * w * 0.4, h * 0.42, w / 2 + sx * w * 0.16, h * 0.06);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(w / 2 - w * 0.17, h * 0.05);
  ctx.quadraticCurveTo(w / 2, h * 0.005, w / 2 + w * 0.17, h * 0.05); ctx.stroke();

  // Instrument panel.
  const panelY = h * 0.76;
  const panel = ctx.createLinearGradient(0, panelY, 0, h);
  panel.addColorStop(0, '#33404f'); panel.addColorStop(0.12, '#232d3a'); panel.addColorStop(1, '#141b26');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, panelY + 4 * u);
  ctx.quadraticCurveTo(w / 2, panelY - 5 * u, w, panelY + 4 * u);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.5)'; ctx.lineWidth = 0.45 * u;
  ctx.beginPath(); ctx.moveTo(0, panelY + 4 * u);
  ctx.quadraticCurveTo(w / 2, panelY - 5 * u, w, panelY + 4 * u); ctx.stroke();

  const gy = panelY + h * 0.115, gr = h * 0.062;
  const knots = s.speed * 1.944, feet = Math.max(0, (s.y - 3) * 3.281);
  gauge(ctx, w * 0.2, gy, gr, 'AIRSPEED', 'kt', knots / 160, Math.round(knots));
  attitude(ctx, w * 0.36, gy, gr, s);
  gauge(ctx, w * 0.52, gy, gr, 'ALTITUDE', 'ft', (feet % 1000) / 1000, Math.round(feet));
  gauge(ctx, w * 0.68, gy, gr, 'VERT SPEED', 'fpm', clamp(s.vy * 197 / 2000, -1, 1) * 0.5 + 0.5, Math.round(s.vy * 197));
  gauge(ctx, w * 0.84, gy, gr, 'FUEL', '%', s.fuel / 100, Math.round(s.fuel),
    s.fuel < 18 ? '#ff6b57' : '#ffd98a');

  // Throttle quadrant + gear/flap lamps.
  const tx = w * 0.075, ty = panelY + h * 0.045, th = h * 0.105;
  ctx.fillStyle = '#10161f'; roundRect(ctx, tx - 2.2 * u, ty, 4.4 * u, th, 1.4 * u); ctx.fill();
  ctx.fillStyle = CRIMSON;
  ctx.beginPath(); ctx.arc(tx, ty + th * (1 - s.throttle), 2.5 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#cfe0ea'; ctx.font = `700 ${1.9 * u}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText('THR', tx, ty + th + 3.4 * u);
  lamp(ctx, w * 0.925, gy - gr * 0.55, 1.7 * u, s.gear ? '#3eff7a' : '#3a4656', 'GEAR');
  lamp(ctx, w * 0.925, gy + gr * 0.55, 1.7 * u, s.flap > 0 ? '#ffc94d' : '#3a4656', 'FLAP');
  if (s.stall) {
    ctx.fillStyle = (time * 2.4) % 1 < 0.6 ? '#ff4b3e' : '#7e241b';
    roundRect(ctx, w / 2 - 9 * u, panelY - 10.5 * u, 18 * u, 5 * u, 1.2 * u); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 ${3 * u}px system-ui, sans-serif`;
    ctx.fillText('STALL', w / 2, panelY - 6.8 * u);
  }
}

function gauge(ctx, x, y, r, label, unit, frac, value, colour = '#ffd98a') {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0e141d'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.65)'; ctx.lineWidth = r * 0.05; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.strokeStyle = '#9fb4c4'; ctx.lineWidth = r * 0.035; ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * r * 0.8, y + Math.sin(na) * r * 0.8);
  ctx.strokeStyle = colour; ctx.lineWidth = r * 0.07; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.1, 0, Math.PI * 2); ctx.fillStyle = '#e8dcc4'; ctx.fill();
  ctx.fillStyle = '#cfe0ea'; ctx.textAlign = 'center';
  ctx.font = `700 ${r * 0.24}px system-ui, sans-serif`;
  ctx.fillText(label, x, y + r * 0.52);
  ctx.font = `800 ${r * 0.34}px system-ui, sans-serif`; ctx.fillStyle = colour;
  ctx.fillText(`${value}`, x, y - r * 0.34);
  ctx.font = `600 ${r * 0.2}px system-ui, sans-serif`; ctx.fillStyle = '#8fa6b8';
  ctx.fillText(unit, x, y - r * 0.12);
}

function attitude(ctx, x, y, r, s) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-s.roll);
  const horizon = clamp(s.pitch, -0.6, 0.6) * r * 1.5;
  ctx.fillStyle = '#4a90c4'; ctx.fillRect(-r, -r, r * 2, r + horizon);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r, horizon, r * 2, r);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r, horizon - 1, r * 2, 2);
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,217,138,0.65)'; ctx.lineWidth = r * 0.05; ctx.stroke();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = r * 0.07; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.16, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
  ctx.fillStyle = '#cfe0ea'; ctx.font = `700 ${r * 0.24}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText('ATTITUDE', x, y + r * 0.62);
}

function lamp(ctx, x, y, r, colour, label) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = colour; ctx.fill();
  ctx.fillStyle = '#cfe0ea'; ctx.font = `700 ${r * 1.05}px system-ui, sans-serif`;
  ctx.textAlign = 'left'; ctx.fillText(label, x + r * 1.7, y + r * 0.4);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
