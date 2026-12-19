// World rendering: sky, sun, island terrain mesh, sea, runway, villages,
// lighthouse, delivery rings, clouds and particles. Manual perspective
// projection on a 2D canvas — no libraries, no network, original art.

import { RUNWAY, TREES, HOUSES, CLOUDS, LIGHTHOUSE, terrainHeight } from './world.js';
import { clamp } from './flight.js';

const hexCache = new Map();
function rgb(hex) {
  if (!hexCache.has(hex)) {
    const n = parseInt(hex.slice(1), 16);
    hexCache.set(hex, [n >> 16 & 255, n >> 8 & 255, n & 255]);
  }
  return hexCache.get(hex);
}
function mix(a, b, t) {
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}
const fogged = (col, fog, depth) => mix(col, fog, 1 - Math.exp(-depth / 3000));

/** Build a camera behind/above the plane (chase) or at the pilot's eyes (cockpit). */
export function makeCamera(s, w, h, orbitAngle = null) {
  let camX, camY, camZ, heading, pitch, roll;
  if (orbitAngle !== null) { // title-screen orbit over the home island
    heading = orbitAngle;
    camX = Math.sin(orbitAngle) * -1500; camZ = Math.cos(orbitAngle) * -1500 + 500;
    camY = 430; pitch = -0.16; roll = 0;
  } else if (s.camMode === 'cockpit') {
    heading = s.heading; pitch = s.gamma * 0.85; roll = s.roll * 0.8;
    camX = s.x; camY = s.y + 2.6; camZ = s.z;
  } else {
    heading = s.heading; pitch = s.gamma * 0.55 - 0.045; roll = s.roll * 0.5;
    const back = 46, up = 13;
    camX = s.x - Math.sin(heading) * back;
    camZ = s.z - Math.cos(heading) * back;
    camY = Math.max(s.y + up, terrainHeight(camX, camZ) + 7);
  }
  const f = [Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(heading) * Math.cos(pitch)];
  const r = [Math.cos(heading), 0, -Math.sin(heading)];
  const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  const focal = h * 0.95, cx = w / 2, cy = h * 0.52;
  const cosR = Math.cos(roll), sinR = Math.sin(roll);
  return {
    x: camX, y: camY, z: camZ, heading, pitch, roll, focal,
    project(x, y, z) {
      const dx = x - camX, dy = y - camY, dz = z - camZ;
      const depth = dx * f[0] + dy * f[1] + dz * f[2];
      if (depth < 3) return null;
      const sx = (dx * r[0] + dy * r[1] + dz * r[2]) * focal / depth;
      const sy = (dx * u[0] + dy * u[1] + dz * u[2]) * focal / depth;
      return {
        x: cx + sx * cosR - sy * sinR,
        y: cy - (sx * sinR + sy * cosR),
        scale: focal / depth, depth,
      };
    },
  };
}

// Terrain mesh, built once.
const STEP = 175, EXTENT = 3500;
const GRID = [];
for (let gz = -EXTENT; gz <= EXTENT; gz += STEP) {
  const row = [];
  for (let gx = -EXTENT; gx <= EXTENT; gx += STEP) row.push([gx, terrainHeight(gx, gz), gz]);
  GRID.push(row);
}
const SPARKLES = [];
{
  let seed = 99;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 900; i++) {
    const x = (rnd() * 2 - 1) * 3400, z = (rnd() * 2 - 1) * 3400;
    if (terrainHeight(x, z) < 0) SPARKLES.push([x, z, rnd()]);
  }
}
const STARS = Array.from({ length: 160 }, (_, i) => {
  const a = (i * 137.5) % 360, e = 12 + (i * 53) % 65;
  return [a * Math.PI / 180, e * Math.PI / 180, 0.3 + (i % 7) / 10];
});

function terrainColour(hgt, slope, pal, fog, depth) {
  let col;
  if (hgt < 1.2) col = rgb(pal.water);
  else if (hgt < 5) col = [222, 196, 140];                    // sand shore
  else if (hgt < 46) col = [86, 148, 84];                     // meadow
  else if (hgt < 105) col = [58, 116, 72];                    // pine slopes
  else if (hgt < 175) col = [104, 102, 96];                   // rock
  else col = [226, 232, 238];                                 // snow caps
  const shade = hgt < 5 ? 1 : clamp(1.06 - slope * 0.55, 0.62, 1.12);
  return fogged([col[0] * shade, col[1] * shade, col[2] * shade], fog, depth);
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawWorld(ctx, w, h, s, cam, time, particles) {
  const pal = s.mission;
  const fog = rgb(pal.fog);

  // Sky gradient + stars + sun.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, pal.sky[0]); sky.addColorStop(0.42, pal.sky[1]);
  sky.addColorStop(0.68, pal.sky[2]); sky.addColorStop(0.82, pal.sky[3]);
  sky.addColorStop(1, pal.sky[2]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  const duskiness = pal.id === 'noon' ? 0 : pal.id === 'dusk' ? 0.85 : 0.4;
  if (duskiness > 0) {
    ctx.fillStyle = '#ffffff';
    for (const [az, el, tw] of STARS) {
      const p = cam.project(cam.x + Math.sin(az) * Math.cos(el) * 6000,
        cam.y + Math.sin(el) * 6000, cam.z + Math.cos(az) * Math.cos(el) * 6000);
      if (p && p.y < h * 0.55) { ctx.globalAlpha = duskiness * tw * (0.7 + 0.3 * Math.sin(time * 2 + az * 9)); ctx.fillRect(p.x, p.y, 2, 2); }
    }
    ctx.globalAlpha = 1;
  }
  const sunAz = pal.sunAz * Math.PI / 180, sunEl = pal.sunEl * Math.PI / 180;
  const sunP = cam.project(cam.x + Math.sin(sunAz) * Math.cos(sunEl) * 6000,
    cam.y + Math.sin(sunEl) * 6000, cam.z + Math.cos(sunAz) * Math.cos(sunEl) * 6000);
  if (sunP) {
    const glow = ctx.createRadialGradient(sunP.x, sunP.y, 4, sunP.x, sunP.y, h * 0.55);
    glow.addColorStop(0, pal.sun); glow.addColorStop(0.12, pal.sky[3] + 'cc'); glow.addColorStop(1, 'rgba(255,220,170,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
    ctx.beginPath(); ctx.arc(sunP.x, sunP.y, h * 0.035, 0, Math.PI * 2);
    ctx.fillStyle = pal.sun; ctx.fill();
  }

  // Distant ridge silhouette ring.
  ctx.beginPath();
  let started = false;
  for (let i = 0; i <= 72; i++) {
    const a = i / 72 * Math.PI * 2;
    const hh = 180 + 260 * Math.abs(Math.sin(a * 3.1 + 1.7)) + 120 * Math.sin(a * 7.3);
    const p = cam.project(cam.x + Math.sin(a) * 5600, hh, cam.z + Math.cos(a) * 5600);
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.lineTo(w + 50, h); ctx.lineTo(-50, h); ctx.closePath();
  ctx.fillStyle = mix(rgb(pal.sky[1]), fog, 0.55); ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;

  // Terrain mesh, far to near.
  const quads = [];
  const proj = GRID.map((row) => row.map(([x, y, z]) => cam.project(x, y, z)));
  for (let i = 0; i < GRID.length - 1; i++) {
    for (let j = 0; j < GRID[i].length - 1; j++) {
      const a = proj[i][j], b = proj[i][j + 1], c = proj[i + 1][j + 1], d = proj[i + 1][j];
      if (!a || !b || !c || !d) continue;
      const depth = (a.depth + c.depth) / 2;
      if (depth > 6200) continue;
      if (Math.max(a.x, b.x, c.x, d.x) < -80 || Math.min(a.x, b.x, c.x, d.x) > w + 80) continue;
      if (Math.min(a.y, b.y, c.y, d.y) > h + 80) continue;
      const hgt = (GRID[i][j][1] + GRID[i + 1][j + 1][1]) / 2;
      const slope = Math.abs(GRID[i][j][1] - GRID[i + 1][j + 1][1]) / STEP;
      quads.push({ pts: [a, b, c, d], depth, hgt, slope });
    }
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const q of quads) poly(ctx, q.pts, terrainColour(q.hgt, q.slope, pal, fog, q.depth));

  // Sun glitter on the sea.
  ctx.fillStyle = pal.waterHi;
  for (const [x, z, tw] of SPARKLES) {
    const p = cam.project(x, 0.4, z);
    if (p && p.depth < 3200 && p.x > 0 && p.x < w && p.y > 0 && p.y < h) {
      ctx.globalAlpha = 0.12 + 0.3 * Math.abs(Math.sin(time * 1.6 + tw * 20));
      ctx.fillRect(p.x, p.y, Math.max(1.5, p.scale * 7), 1.6);
    }
  }
  ctx.globalAlpha = 1;

  drawRunway(ctx, cam, pal, time);
  drawVillage(ctx, cam, pal, fog, time);
  drawTrees(ctx, w, h, cam, fog);
  drawLighthouse(ctx, cam, pal, time);
  drawRings(ctx, s, cam, time);
  drawClouds(ctx, w, cam, pal);
  drawParticles(ctx, cam, particles);

  // Soft vignette for a flown, photographic feel.
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vig.addColorStop(0, 'rgba(10,14,30,0)'); vig.addColorStop(1, 'rgba(10,14,30,0.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
}

function drawRunway(ctx, cam, pal, time) {
  const { x, z0, z1, halfWidth, y } = RUNWAY;
  const corners = [
    cam.project(x - halfWidth, y + 0.15, z0), cam.project(x + halfWidth, y + 0.15, z0),
    cam.project(x + halfWidth, y + 0.15, z1), cam.project(x - halfWidth, y + 0.15, z1),
  ];
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, '#3c4149');
  // Threshold piano keys + centreline dashes.
  ctx.fillStyle = '#e8ecf2';
  for (const zEdge of [z0 + 26, z1 - 26]) {
    for (let i = -2; i <= 2; i++) {
      const a = cam.project(x + i * 9 - 2.4, y + 0.25, zEdge - 16);
      const b = cam.project(x + i * 9 + 2.4, y + 0.25, zEdge - 16);
      const c = cam.project(x + i * 9 + 2.4, y + 0.25, zEdge + 16);
      const d = cam.project(x + i * 9 - 2.4, y + 0.25, zEdge + 16);
      if (a && b && c && d) poly(ctx, [a, b, c, d], '#e8ecf2');
    }
  }
  for (let z = z0 + 80; z < z1 - 60; z += 72) {
    const a = cam.project(x - 1.1, y + 0.25, z), b = cam.project(x + 1.1, y + 0.25, z);
    const c = cam.project(x + 1.1, y + 0.25, z + 36), d = cam.project(x - 1.1, y + 0.25, z + 36);
    if (a && b && c && d) poly(ctx, [a, b, c, d], 'rgba(240,244,250,0.9)');
  }
  // Edge lights, lit and twinkling at dawn/dusk.
  const lit = pal.id !== 'noon';
  for (let z = z0; z <= z1; z += 92) {
    for (const sx of [-halfWidth - 4, halfWidth + 4]) {
      const p = cam.project(x + sx, y + 1.2, z);
      if (!p) continue;
      const r = Math.max(1.6, p.scale * 1.5);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ffd98a' : '#dfe6ee'; ctx.fill();
      if (lit) {
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,205,110,${0.1 + 0.06 * Math.sin(time * 3 + z)})`; ctx.fill();
      }
    }
  }
  // Hangar + windsock beside the apron.
  const hangar = cam.project(120, RUNWAY.y, -300);
  if (hangar) {
    const s = hangar.scale;
    ctx.fillStyle = '#7a4a3a';
    ctx.fillRect(hangar.x - 34 * s, hangar.y - 20 * s, 68 * s, 20 * s);
    ctx.beginPath();
    ctx.moveTo(hangar.x - 38 * s, hangar.y - 20 * s);
    ctx.quadraticCurveTo(hangar.x, hangar.y - 40 * s, hangar.x + 38 * s, hangar.y - 20 * s);
    ctx.closePath(); ctx.fillStyle = '#5d3a30'; ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(hangar.x - 16 * s, hangar.y - 15 * s, 32 * s, 15 * s);
  }
}

function drawVillage(ctx, cam, pal, fog, time) {
  const houses = HOUSES.map((hs) => ({ hs, p: cam.project(hs.x, hs.y, hs.z) }))
    .filter((o) => o.p && o.p.depth < 3800).sort((a, b) => b.p.depth - a.p.depth);
  const walls = ['#e8dcc4', '#dfc9a8', '#cfe0e4', '#e6c8b8'];
  for (const { hs, p } of houses) {
    const wpx = hs.w * p.scale, hpx = hs.h * p.scale;
    if (wpx < 2) continue;
    ctx.fillStyle = fogged(rgb(walls[Math.floor(hs.tone * 4) % 4]), fog, p.depth);
    ctx.fillRect(p.x - wpx / 2, p.y - hpx, wpx, hpx);
    ctx.beginPath();
    ctx.moveTo(p.x - wpx * 0.62, p.y - hpx);
    ctx.lineTo(p.x, p.y - hpx - wpx * 0.42);
    ctx.lineTo(p.x + wpx * 0.62, p.y - hpx);
    ctx.closePath();
    ctx.fillStyle = fogged([146, 74, 58], fog, p.depth); ctx.fill();
    if (pal.id !== 'noon' && wpx > 7) {
      ctx.fillStyle = `rgba(255,205,110,${0.75 + 0.2 * Math.sin(time * 2 + hs.x)})`;
      ctx.fillRect(p.x - wpx * 0.28, p.y - hpx * 0.62, Math.max(1.6, wpx * 0.16), Math.max(1.6, hpx * 0.2));
      ctx.fillRect(p.x + wpx * 0.14, p.y - hpx * 0.62, Math.max(1.6, wpx * 0.16), Math.max(1.6, hpx * 0.2));
    }
  }
}

function drawTrees(ctx, w, h, cam, fog) {
  const trees = [];
  for (const t of TREES) {
    const p = cam.project(t.x, t.y, t.z);
    if (p && p.depth < 3000 && p.x > -40 && p.x < w + 40 && p.y < h + 40) trees.push({ t, p });
  }
  trees.sort((a, b) => b.p.depth - a.p.depth);
  for (const { t, p } of trees) {
    const s = p.scale * t.s;
    const th = 17 * s, tw = 6.5 * s;
    if (th < 2.5) continue;
    ctx.fillStyle = fogged([34 + t.tone * 26, 92 + t.tone * 34, 52], fog, p.depth);
    ctx.beginPath();
    ctx.moveTo(p.x - tw, p.y); ctx.lineTo(p.x, p.y - th); ctx.lineTo(p.x + tw, p.y);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x - tw * 0.7, p.y - th * 0.42); ctx.lineTo(p.x, p.y - th * 1.22); ctx.lineTo(p.x + tw * 0.7, p.y - th * 0.42);
    ctx.closePath(); ctx.fill();
  }
}

function drawLighthouse(ctx, cam, pal, time) {
  const base = cam.project(LIGHTHOUSE.x, LIGHTHOUSE.y, LIGHTHOUSE.z);
  if (!base || base.depth > 5200) return;
  const s = base.scale, H = 64 * s, W = 11 * s;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#c8452f' : '#f2ead8';
    const y0 = base.y - H * i / 4, y1 = base.y - H * (i + 1) / 4;
    const w0 = W * (1 - i * 0.09), w1 = W * (1 - (i + 1) * 0.09);
    ctx.beginPath();
    ctx.moveTo(base.x - w0, y0); ctx.lineTo(base.x + w0, y0);
    ctx.lineTo(base.x + w1, y1); ctx.lineTo(base.x - w1, y1);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#2c3444';
  ctx.fillRect(base.x - W * 0.72, base.y - H - 9 * s, W * 1.44, 9 * s);
  const lampY = base.y - H - 4.5 * s;
  ctx.beginPath(); ctx.arc(base.x, lampY, Math.max(2, 4 * s), 0, Math.PI * 2);
  ctx.fillStyle = '#ffe9a8'; ctx.fill();
  if (pal.id !== 'noon') {
    const sweep = Math.sin(time * 0.55);
    const grad = ctx.createLinearGradient(base.x, lampY, base.x + sweep * 340 * s, lampY + 30 * s);
    grad.addColorStop(0, 'rgba(255,233,168,0.4)'); grad.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.beginPath();
    ctx.moveTo(base.x, lampY);
    ctx.lineTo(base.x + sweep * 360 * s, lampY - 26 * s);
    ctx.lineTo(base.x + sweep * 360 * s, lampY + 66 * s);
    ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
  }
}

function drawRings(ctx, s, cam, time) {
  const rings = s.mission.rings;
  // Draw far rings first so the next ring sits on top.
  const order = rings.map((r, i) => ({ r, i, d: Math.hypot(r.x - cam.x, r.z - cam.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { r, i } of order) {
    const done = i < s.ring, next = i === s.ring;
    const ux = Math.cos(r.heading), uz = -Math.sin(r.heading);
    const pts = [];
    for (let k = 0; k <= 42; k++) {
      const a = k / 42 * Math.PI * 2;
      const p = cam.project(r.x + ux * Math.cos(a) * r.r, r.y + Math.sin(a) * r.r, r.z + uz * Math.cos(a) * r.r);
      if (!p) { pts.length = 0; break; }
      pts.push(p);
    }
    if (!pts.length) continue;
    const centre = cam.project(r.x, r.y, r.z);
    if (next) { // beacon column so the goal reads from anywhere
      const foot = cam.project(r.x, Math.max(0, terrainHeight(r.x, r.z)), r.z);
      if (foot && centre) {
        ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(foot.x, foot.y);
        ctx.strokeStyle = `rgba(255,205,110,${0.22 + 0.1 * Math.sin(time * 3)})`;
        ctx.lineWidth = Math.max(2, centre.scale * 3); ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    const pulse = next ? 1 + 0.12 * Math.sin(time * 4) : 1;
    ctx.lineWidth = Math.max(2, (centre ? centre.scale : 1) * 3.4 * pulse);
    ctx.strokeStyle = done ? 'rgba(120,230,160,0.35)' : next ? '#ffc94d' : 'rgba(94,220,214,0.55)';
    ctx.shadowColor = next ? '#ffb62e' : 'transparent';
    ctx.shadowBlur = next ? 22 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (centre && centre.depth < 2600) {
      const top = cam.project(r.x, r.y + r.r + 9, r.z);
      if (top) {
        ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(9, centre.scale * 10), 0, Math.PI * 2);
        ctx.fillStyle = next ? '#ffc94d' : 'rgba(20,34,52,0.75)'; ctx.fill();
        ctx.fillStyle = next ? '#402c05' : '#cfe8f2';
        ctx.font = `700 ${Math.max(11, centre.scale * 12)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(done ? '✓' : String(i + 1), top.x, top.y + 1);
      }
    }
  }
}

function drawClouds(ctx, w, cam, pal) {
  const clouds = CLOUDS.map((c) => ({ c, p: cam.project(c.x, c.y, c.z) }))
    .filter((o) => o.p && o.p.depth > 260 && o.p.depth < 6500)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of clouds) {
    const s = c.s * p.scale;
    if (s < 8 || p.x < -s * 2 || p.x > w + s * 2) continue;
    ctx.fillStyle = pal.cloud;
    for (const [ox, oy, rr] of [[0, 0, 0.5], [-0.45, 0.08, 0.36], [0.45, 0.06, 0.4], [-0.15, -0.16, 0.34], [0.2, -0.13, 0.3]]) {
      ctx.globalAlpha = 0.1 + 0.07 * c.tone;
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.4, rr * s, rr * s * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, cam, particles) {
  for (const pt of particles) {
    const p = cam.project(pt.x, pt.y, pt.z);
    if (!p) continue;
    const r = Math.max(1.5, pt.size * p.scale * (1.6 - pt.life));
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = pt.colour;
    ctx.globalAlpha = Math.max(0, Math.min(0.85, pt.life));
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
