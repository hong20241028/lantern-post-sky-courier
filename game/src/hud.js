// Heads-up display, title screen with sortie cards, pause and results.
// Big readable altitude / speed / heading, compass tape, next-ring pointer.

import { headingDeg, clamp, wrapAngle } from './flight.js';
import { roundRect } from './plane.js';

const INK = '#f4f8fc', DIM = '#b9cbdc', GOLD = '#ffc94d', PANEL = 'rgba(13,22,36,0.62)';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL; roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
}
function text(ctx, str, x, y, size, colour = INK, align = 'left', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, w, h, s, time) {
  const m = s.mission;
  const knots = Math.round(s.speed * 1.944);
  const feet = Math.max(0, Math.round((s.y - 3) * 3.281));
  const hdg = Math.round(headingDeg(s));

  // Top-left: sortie, rings, score, clock.
  panel(ctx, 18, 16, 300, 86);
  text(ctx, m.name.toUpperCase(), 36, 44, 17, GOLD);
  text(ctx, `Rings ${s.ringsHit}/${m.rings.length}`, 36, 72, 21);
  text(ctx, `Score ${s.ringScore}`, 36, 94, 16, DIM, 'left', 600);
  const mm = String(Math.floor(s.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(s.time % 60)).padStart(2, '0');
  text(ctx, `${mm}:${ss}`, 300, 72, 21, INK, 'right');
  text(ctx, `par ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, '0')}`, 300, 94, 14, DIM, 'right', 600);
  // Ring pips.
  const pipGap = Math.min(15, 118 / m.rings.length);
  for (let i = 0; i < m.rings.length; i++) {
    ctx.beginPath(); ctx.arc(146 + i * pipGap, 66, Math.min(5, pipGap * 0.36), 0, Math.PI * 2);
    ctx.fillStyle = i < s.ring ? '#57e389' : i === s.ring ? GOLD : 'rgba(185,203,220,0.4)';
    ctx.fill();
  }

  // Top-centre compass tape.
  const cw = Math.min(460, w * 0.4), cx = w / 2;
  panel(ctx, cx - cw / 2, 16, cw, 52);
  ctx.save();
  roundRect(ctx, cx - cw / 2, 16, cw, 52, 12); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((hdg + d) % 360 + 360) % 360;
    const x = cx + d * (cw / 130);
    const major = deg % 30 === 0;
    ctx.fillStyle = major ? INK : DIM;
    ctx.fillRect(x - 1, major ? 40 : 46, 2, major ? 14 : 8);
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] || String(deg / 10).padStart(2, '0');
      text(ctx, label, x, 36, 15, deg % 90 === 0 ? GOLD : INK, 'center');
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx, 62); ctx.lineTo(cx - 8, 50); ctx.lineTo(cx + 8, 50); ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill();
  text(ctx, `HDG ${String(hdg).padStart(3, '0')}°`, cx, 92, 17, INK, 'center');

  // Right: altitude + speed, big.
  panel(ctx, w - 196, 16, 178, 118);
  text(ctx, 'ALTITUDE', w - 178, 42, 13, DIM, 'left', 600);
  text(ctx, feet.toLocaleString('en-US'), w - 178, 76, 36);
  text(ctx, 'ft', w - 44, 76, 16, DIM, 'left', 600);
  text(ctx, 'AIRSPEED', w - 178, 102, 13, DIM, 'left', 600);
  text(ctx, String(knots), w - 178, 130, 30, knots < 62 && s.phase === 'flying' ? '#ff8a75' : INK);
  text(ctx, 'kt', w - 44, 130, 16, DIM, 'left', 600);

  // Bottom-left: throttle / fuel / hull bars (the cockpit panel shows these instead).
  if (s.camMode !== 'cockpit') {
  panel(ctx, 18, h - 128, 252, 112);
  bar(ctx, 36, h - 100, 214, 'THROTTLE', s.throttle, '#57c7e3');
  bar(ctx, 36, h - 68, 214, 'FUEL', s.fuel / 100, s.fuel < 18 ? '#ff6b57' : GOLD);
  bar(ctx, 36, h - 36, 214, 'HULL', s.hull / 100, s.hull < 45 ? '#ff6b57' : '#57e389');

  // Bottom-right: gear / flap / wind / camera.
  panel(ctx, w - 252, h - 128, 234, 112);
  text(ctx, `GEAR  ${s.gear ? 'DOWN' : 'UP'}`, w - 234, h - 92, 18, s.gear ? '#57e389' : DIM);
  text(ctx, `FLAP  ${s.flap === 0 ? 'UP' : s.flap === 1 ? '1/2' : 'FULL'}`, w - 234, h - 62, 18, s.flap ? GOLD : DIM);
  text(ctx, `WIND  ${Math.round(m.wind * 1.944)} kt W`, w - 234, h - 32, 18, DIM);
  text(ctx, 'CAM CHASE', w - 36, h - 92, 13, DIM, 'right', 600);
  }

  // Centre message + next-ring pointer.
  if (s.messageT > 0 && s.message) {
    ctx.globalAlpha = Math.min(1, s.messageT);
    ctx.font = '700 24px system-ui, "Segoe UI", sans-serif';
    const tw = ctx.measureText(s.message).width;
    panel(ctx, w / 2 - Math.max(230, tw / 2 + 60), h * 0.16, Math.max(460, tw + 120), 54, 14);
    text(ctx, s.message, w / 2, h * 0.16 + 36, 24, s.stall ? '#ff8a75' : INK, 'center');
    ctx.globalAlpha = 1;
  }
  const target = m.rings[s.ring];
  if (target && s.phase === 'flying') {
    const bearing = Math.atan2(target.x - s.x, target.z - s.z);
    const rel = wrapAngle(bearing - s.heading);
    const dist = Math.round(Math.hypot(target.x - s.x, target.y - s.y, target.z - s.z));
    const ax = w / 2 + Math.sin(rel) * w * 0.3, ay = h * 0.3 - clamp((target.y - s.y) / 220, -1, 1) * h * 0.08;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(0, 5); ctx.lineTo(-13, 12);
    ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill();
    ctx.restore();
    text(ctx, `ring ${s.ring + 1} · ${dist} m`, ax, ay + 40, 16, GOLD, 'center');
  } else if (!target && s.phase === 'flying') {
    text(ctx, '▼ runway home — land heading north', w / 2, h * 0.3, 19, '#57e389', 'center');
  }

  // Take-off / landing prompts.
  if (s.phase === 'rollout' && !s.airborne) {
    prompt(ctx, w, h, s.speed < 5
      ? 'W / Shift — throttle up · hold ↑ or pull mouse to rotate at 60 kt'
      : `rolling… ${knots} kt — rotate at 60 kt`);
  } else if (s.phase === 'rollout' && s.airborne) {
    prompt(ctx, w, h, 'B — brake to a stop on the runway');
  }
  if (s.stall && s.camMode === 'chase') {
    text(ctx, '⚠ STALL', w / 2, h * 0.42, 34, (time * 2.4) % 1 < 0.6 ? '#ff6b57' : '#ffb0a0', 'center', 800);
  }
}

function bar(ctx, x, y, w, label, frac, colour) {
  text(ctx, label, x, y - 6, 12, DIM, 'left', 600);
  ctx.fillStyle = 'rgba(185,203,220,0.25)';
  roundRect(ctx, x + 76, y - 16, w - 76, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { roundRect(ctx, x + 76, y - 16, (w - 76) * clamp(frac, 0, 1), 13, 6); ctx.fill(); }
}
function prompt(ctx, w, h, str) {
  panel(ctx, w / 2 - 330, h - 76, 660, 48, 14);
  text(ctx, str, w / 2, h - 45, 19, INK, 'center', 600);
}

export const CONTROLS = [
  ['W / S or Shift / Ctrl', 'throttle'], ['← → or A / D', 'bank & turn'],
  ['↑ ↓', 'climb / descend'], ['mouse', 'steer (move to aim)'],
  ['Q / E', 'rudder'], ['G', 'landing gear'], ['F', 'flaps'],
  ['B', 'brake'], ['C', 'chase / cockpit camera'], ['P', 'pause'],
  ['M', 'mute'], ['R', 'restart sortie'],
];

export function drawTitle(ctx, w, h, missions, selected, best, time) {
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(10,17,32,0.78)'); grad.addColorStop(0.62, 'rgba(10,17,32,0.42)');
  grad.addColorStop(1, 'rgba(10,17,32,0.08)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);

  text(ctx, 'LANTERN POST', 64, 118, 64, INK, 'left', 800);
  text(ctx, 'S K Y   C O U R I E R', 67, 158, 30, GOLD, 'left', 700);
  text(ctx, 'Fly the mail over the archipelago: take off at dawn, thread every', 67, 198, 19, DIM, 'left', 500);
  text(ctx, 'glowing delivery ring, then bring her home and grease the landing.', 67, 224, 19, DIM, 'left', 500);

  const cardW = Math.min(560, w * 0.52), cardH = 92;
  missions.forEach((m, i) => {
    const y = 258 + i * (cardH + 16);
    const sel = i === selected;
    ctx.fillStyle = sel ? 'rgba(255,201,77,0.92)' : 'rgba(13,22,36,0.66)';
    roundRect(ctx, 64, y, cardW, cardH, 16); ctx.fill();
    ctx.strokeStyle = sel ? '#fff3c4' : 'rgba(255,217,138,0.35)'; ctx.lineWidth = sel ? 2.4 : 1.2; ctx.stroke();
    const ink = sel ? '#2c1e04' : INK, dim = sel ? '#5c430c' : DIM;
    text(ctx, m.name, 92, y + 38, 24, ink);
    text(ctx, m.brief, 92, y + 66, 16.5, dim, 'left', 500);
    text(ctx, `${m.rings.length} rings`, 64 + cardW - 28, y + 38, 17, ink, 'right');
    if (best[m.id]) text(ctx, `best ${best[m.id].toLocaleString('en-US')}`, 64 + cardW - 28, y + 66, 15, dim, 'right', 600);
    if (sel) text(ctx, '▶', 64 + cardW - 28, y + 86, 18, ink, 'right');
  });

  const by = 258 + 3 * (cardH + 16) + 8;
  text(ctx, 'Click a sortie or press 1–3, then Enter to fly', 67, by + 22, 19, GOLD, 'left', 600);
  text(ctx, 'W/S throttle · arrows or mouse steer · G gear · F flaps · C camera', 67, by + 52, 16.5, DIM, 'left', 500);
  return missions.map((m, i) => ({ x: 64, y: 258 + i * (cardH + 16), w: cardW, h: cardH }));
}

export function drawResults(ctx, w, h, s) {
  ctx.fillStyle = 'rgba(8,13,24,0.55)'; ctx.fillRect(0, 0, w, h);
  const r = s.result, pw = 560, ph = 470, x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 20);
  text(ctx, r.landed ? 'SORTIE COMPLETE' : 'SORTIE LOST', w / 2, y + 62, 36, r.landed ? GOLD : '#ff8a75', 'center', 800);
  text(ctx, r.landed ? r.landingNote : r.why, w / 2, y + 96, 18, DIM, 'center', 500);
  // Stars.
  for (let i = 0; i < 3; i++) {
    star(ctx, w / 2 + (i - 1) * 74, y + 142, 26, i < r.stars ? GOLD : 'rgba(185,203,220,0.3)');
  }
  const rows = [
    [`Delivery rings ${r.rings}`, r.ringScore],
    ['Landing', r.landing],
    ['Time bonus', r.timeBonus],
    [`Fuel left ${r.fuelLeft}%`, r.fuelBonus],
    [`Hull ${r.hull}%`, r.hullBonus],
  ];
  rows.forEach(([label, val], i) => {
    text(ctx, label, x + 56, y + 204 + i * 38, 20, INK, 'left', 500);
    text(ctx, val.toLocaleString('en-US'), x + pw - 56, y + 204 + i * 38, 20, INK, 'right');
  });
  ctx.strokeStyle = 'rgba(255,217,138,0.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 56, y + 398); ctx.lineTo(x + pw - 56, y + 398); ctx.stroke();
  text(ctx, 'TOTAL', x + 56, y + 434, 24, GOLD);
  text(ctx, r.total.toLocaleString('en-US'), x + pw - 56, y + 434, 30, GOLD, 'right', 800);
  text(ctx, 'Enter — fly again · Esc — title', w / 2, y + ph + 40, 18, INK, 'center', 600);
}

function star(ctx, x, y, r, colour) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
}

export function drawPause(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,13,24,0.6)'; ctx.fillRect(0, 0, w, h);
  text(ctx, 'PAUSED', w / 2, h * 0.3, 44, INK, 'center', 800);
  CONTROLS.forEach(([key, what], i) => {
    const col = i < 6 ? 0 : 1, row = i % 6;
    const x = w / 2 + (col ? 40 : -380), y = h * 0.4 + row * 40;
    text(ctx, key, x, y, 19, GOLD, 'left', 700);
    text(ctx, what, x + 215, y, 19, DIM, 'left', 500);
  });
  text(ctx, 'P — resume · R — restart · Esc — title', w / 2, h * 0.82, 19, INK, 'center', 600);
}
