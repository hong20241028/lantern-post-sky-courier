// Lantern Post: Sky Courier — game loop, keyboard + mouse controls,
// title / pause / results flow, particles, screenshot scenes and a
// headless self-test that flies a whole sortie on autopilot.

import { MISSIONS, terrainHeight } from './world.js';
import { newSortie, stepFlight, scoreSortie, autopilot, clamp } from './flight.js';
import { makeCamera, drawWorld } from './render.js';
import { drawPlaneChase, drawCockpit } from './plane.js';
import { drawHud, drawTitle, drawResults, drawPause } from './hud.js';
import { initAudio, updateEngine, setMuted, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);

let W = 0, H = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let screen = 'title'; // title | flying | paused | results
let selected = 0;
let sortie = newSortie(MISSIONS[0]);
let titleCards = [];
let particles = [];
let best = {};
try { best = JSON.parse(localStorage.getItem('lantern-post-best') || '{}'); } catch { best = {}; }

const keys = new Set();
let mouse = { x: 0.5, y: 0.5, active: false, down: false };

function startSortie(i) {
  selected = i;
  sortie = newSortie(MISSIONS[i]);
  particles = [];
  screen = 'flying';
  status.textContent = `${MISSIONS[i].name}. Throttle up with W, rotate at 60 knots.`;
}

function toTitle() {
  screen = 'title';
  sortie = newSortie(MISSIONS[selected]);
  particles = [];
}

window.addEventListener('keydown', (e) => {
  initAudio();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  if (screen === 'title') {
    if (k === '1' || k === '2' || k === '3') { selected = Number(k) - 1; sfx.click(); }
    if (k === 'arrowdown') selected = Math.min(2, selected + 1);
    if (k === 'arrowup') selected = Math.max(0, selected - 1);
    if (k === 'enter' || k === ' ') startSortie(selected);
    return;
  }
  if (k === 'escape') { toTitle(); return; }
  if (k === 'r') { startSortie(selected); return; }
  if (k === 'm') { setMuted(!isMuted()); return; }
  if (screen === 'results' && (k === 'enter' || k === ' ')) { startSortie(selected); return; }
  if (k === 'p' && (screen === 'flying' || screen === 'paused')) {
    screen = screen === 'flying' ? 'paused' : 'flying'; return;
  }
  if (screen !== 'flying') return;
  if (k === 'g' && sortie.phase === 'flying') {
    sortie.gear = !sortie.gear;
    sortie.message = sortie.gear ? 'Gear down' : 'Gear up — cleaner, faster';
    sortie.messageT = 1.6; sfx.click();
  }
  if (k === 'f') {
    sortie.flap = (sortie.flap + 1) % 3;
    sortie.message = ['Flaps up', 'Flaps half', 'Flaps full'][sortie.flap];
    sortie.messageT = 1.6; sfx.click();
  }
  if (k === 'c') {
    sortie.camMode = sortie.camMode === 'chase' ? 'cockpit' : 'chase';
    sfx.click();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX / W; mouse.y = e.clientY / H; mouse.active = true;
});
canvas.addEventListener('pointerdown', (e) => {
  initAudio(); mouse.down = true;
  if (screen === 'title') {
    const i = titleCards.findIndex((c) =>
      e.clientX >= c.x && e.clientX <= c.x + c.w && e.clientY >= c.y && e.clientY <= c.y + c.h);
    if (i >= 0) { if (i === selected) startSortie(i); else { selected = i; sfx.click(); } }
  } else if (screen === 'results') startSortie(selected);
});
window.addEventListener('pointerup', () => { mouse.down = false; });

function readControls() {
  const c = { pitch: 0, roll: 0, rudder: 0, throttleDelta: 0, brake: false };
  if (keys.has('arrowup')) c.pitch += 1;
  if (keys.has('arrowdown')) c.pitch -= 1;
  if (keys.has('arrowleft') || keys.has('a')) c.roll -= 1;
  if (keys.has('arrowright') || keys.has('d')) c.roll += 1;
  if (keys.has('q')) c.rudder -= 1;
  if (keys.has('e')) c.rudder += 1;
  if (keys.has('w') || keys.has('shift')) c.throttleDelta += 0.55;
  if (keys.has('s') || keys.has('control')) c.throttleDelta -= 0.55;
  if (keys.has('b') || keys.has(' ')) c.brake = true;
  // Mouse steering: aim the nose toward the pointer, gently.
  if (mouse.active && !keys.has('arrowup') && !keys.has('arrowdown')
      && !keys.has('arrowleft') && !keys.has('arrowright')) {
    c.roll = clamp((mouse.x - 0.5) * 2.6, -1, 1);
    c.pitch = clamp((0.5 - mouse.y) * 2.2, -1, 1);
    if (Math.abs(c.roll) < 0.08) c.roll = 0;
    if (Math.abs(c.pitch) < 0.08) c.pitch = 0;
  }
  return c;
}

function spawnParticles(kind, x, y, z) {
  const conf = {
    ring: { n: 42, colour: '#ffc94d', speed: 17, size: 2.6, life: 1.1 },
    touchdown: { n: 26, colour: '#e8e2d2', speed: 7, size: 3.4, life: 0.9 },
    crash: { n: 60, colour: '#ff8a5c', speed: 15, size: 4, life: 1.4 },
    exhaust: { n: 1, colour: '#cfd8e2', speed: 2, size: 1.8, life: 0.7 },
  }[kind];
  if (!conf) return;
  for (let i = 0; i < conf.n; i++) {
    const a = Math.random() * Math.PI * 2, up = Math.random() - 0.25;
    particles.push({
      x, y, z,
      vx: Math.cos(a) * conf.speed * Math.random(), vy: up * conf.speed,
      vz: Math.sin(a) * conf.speed * Math.random(),
      life: conf.life * (0.6 + Math.random() * 0.7), maxLife: conf.life,
      size: conf.size, colour: conf.colour,
    });
  }
}

function handleEvents(s) {
  for (const ev of s.events.splice(0)) {
    if (ev.type === 'ring') { sfx.ring(); spawnParticles('ring', ev.x, ev.y, ev.z); }
    if (ev.type === 'liftoff') sfx.liftoff();
    if (ev.type === 'touchdown') { sfx.touchdown(ev.sink); spawnParticles('touchdown', s.x, s.y - 1, s.z); }
    if (ev.type === 'crash') { sfx.crash(); spawnParticles('crash', s.x, s.y, s.z); }
    if (ev.type === 'say') status.textContent = ev.text;
  }
}

function finishIfDone() {
  if ((sortie.phase === 'landed' || sortie.phase === 'crashed') && screen === 'flying') {
    screen = 'results';
    if (sortie.result.landed) {
      sfx.finished();
      const id = sortie.mission.id;
      if (!best[id] || sortie.result.total > best[id]) {
        best[id] = sortie.result.total;
        try { localStorage.setItem('lantern-post-best', JSON.stringify(best)); } catch { /* private mode */ }
      }
    }
    status.textContent = sortie.result.landed
      ? `Sortie complete. Score ${sortie.result.total}.`
      : `Sortie lost. ${sortie.result.why}`;
  }
}

let last = performance.now(), elapsed = 0, exhaustT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now; elapsed += dt;

  if (screen === 'flying') {
    const steps = 2;
    for (let i = 0; i < steps; i++) stepFlight(sortie, readControls(), dt / steps);
    handleEvents(sortie);
    exhaustT -= dt;
    if (sortie.throttle > 0.25 && exhaustT <= 0) {
      exhaustT = 0.05;
      spawnParticles('exhaust',
        sortie.x - Math.sin(sortie.heading) * 7, sortie.y - 0.5,
        sortie.z - Math.cos(sortie.heading) * 7);
    }
    updateEngine(sortie.throttle, sortie.speed, true);
    finishIfDone();
  } else {
    updateEngine(0, 0, false);
  }

  for (const p of particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy += dt * 1.5;
  }
  particles = particles.filter((p) => p.life > 0);
  const shown = particles.map((p) => ({ ...p, life: p.life / p.maxLife }));

  if (screen === 'title') {
    const orbit = elapsed * 0.045 + 2.4;
    sortie = newSortie(MISSIONS[selected]);
    sortie.x = Math.sin(orbit + 2.2) * 620; sortie.z = Math.cos(orbit + 2.2) * 620 + 480;
    sortie.y = 300; sortie.heading = orbit + 2.2 + Math.PI / 2;
    sortie.roll = 0.32; sortie.speed = 56; sortie.throttle = 0.7; sortie.gear = false;
    sortie.prop = elapsed * 40; sortie.ring = 2; sortie.ringsHit = 2;
    const cam = makeCamera(sortie, W, H, orbit);
    drawWorld(ctx, W, H, sortie, cam, elapsed, shown);
    titleCards = drawTitle(ctx, W, H, MISSIONS, selected, best, elapsed);
    return;
  }

  const cam = makeCamera(sortie, W, H);
  drawWorld(ctx, W, H, sortie, cam, elapsed, shown);
  // Ground shadow helps judge height on approach.
  if (sortie.camMode === 'chase') {
    const gy = Math.max(terrainHeight(sortie.x, sortie.z), 0);
    const sh = cam.project(sortie.x, gy + 0.4, sortie.z);
    if (sh && sortie.y - gy < 260) {
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y, Math.max(8, sh.scale * 17), Math.max(3, sh.scale * 5), 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(10,16,26,${0.32 * (1 - (sortie.y - gy) / 280)})`;
      ctx.fill();
    }
    drawPlaneChase(ctx, W, H, sortie, elapsed);
  } else {
    drawCockpit(ctx, W, H, sortie, elapsed);
  }
  drawHud(ctx, W, H, sortie, elapsed);
  if (screen === 'paused') drawPause(ctx, W, H);
  if (screen === 'results') drawResults(ctx, W, H, sortie);
}

// ---- Screenshot scenes: honest staged states, ?shot=cover|title|cockpit|dusk
function stageShot(name) {
  if (name === 'title') { screen = 'title'; selected = 0; elapsed = 26; return; }
  const conf = {
    cover: { mission: 0, ring: 2, cam: 'chase' },
    cockpit: { mission: 1, ring: 4, cam: 'cockpit' },
    dusk: { mission: 2, ring: 5, cam: 'chase' },
    results: { mission: 0, ring: 8, cam: 'chase' },
  }[name] || { mission: 0, ring: 2, cam: 'chase' };
  selected = conf.mission;
  sortie = newSortie(MISSIONS[conf.mission]);
  const rings = sortie.mission.rings;
  sortie.ring = Math.min(conf.ring, rings.length);
  sortie.ringsHit = sortie.ring;
  sortie.ringScore = sortie.ring * 980;
  const target = rings[Math.min(conf.ring, rings.length - 1)];
  // Sit 330 m short of the next ring, on its heading, slightly below centre.
  sortie.heading = target.heading;
  sortie.x = target.x - Math.sin(target.heading) * 330;
  sortie.z = target.z - Math.cos(target.heading) * 330;
  sortie.y = target.y - 14;
  sortie.speed = 57; sortie.throttle = 0.72; sortie.gear = false; sortie.flap = 0;
  sortie.roll = name === 'dusk' ? -0.34 : 0.22;
  sortie.pitch = 0.07; sortie.gamma = 0.05; sortie.phase = 'flying'; sortie.airborne = true;
  sortie.time = 96; sortie.fuel = conf.mission === 2 ? 41 : 68; sortie.hull = 100;
  sortie.camMode = conf.cam; sortie.prop = 2.1;
  sortie.message = name === 'cover' ? 'Ring 2/8 · +1,040 — Emberwick lantern lit'
    : name === 'dusk' ? 'Ring 5/12 · +960 — gusts over Tidehollow' : '';
  sortie.messageT = sortie.message ? 3 : 0;
  screen = 'flying';
  elapsed = 41;
  if (name === 'results') {
    sortie.ringsHit = rings.length;
    sortie.touchdown = { sink: 1.1, speed: 33, centre: 4, headingOff: 2, onRunway: true, ringsDone: true };
    sortie.phase = 'landed'; sortie.speed = 0; sortie.gear = true;
    sortie.x = 3; sortie.z = 180; sortie.y = 5.2; sortie.heading = 0; sortie.roll = 0;
    sortie.result = scoreSortie(sortie, true, '');
    screen = 'results';
  }
  // Freeze the staged frame (prop still drawn) so screenshots are stable.
  const freeze = () => {};
  window.__staged = true;
  requestAnimationFrame(() => { last = performance.now(); });
  return freeze;
}

// ---- Headless self-test: autopilot flies sortie 1 end to end.
function runSelfTest() {
  const s = newSortie(MISSIONS[0]);
  const dt = 1 / 60;
  let maxAlt = 0;
  for (let t = 0; t < 60 * 420 && s.phase !== 'landed' && s.phase !== 'crashed'; t++) {
    stepFlight(s, autopilot(s), dt);
    s.events.length = 0;
    maxAlt = Math.max(maxAlt, s.y);
  }
  // Also exercise stall + gear-up crash paths on throwaway sorties.
  const stall = newSortie(MISSIONS[0]);
  stall.phase = 'flying'; stall.airborne = true; stall.y = 400; stall.speed = 18; stall.throttle = 0;
  for (let t = 0; t < 180; t++) stepFlight(stall, { pitch: 1, roll: 0, rudder: 0, throttleDelta: 0 }, dt);
  const belly = newSortie(MISSIONS[0]);
  belly.phase = 'flying'; belly.airborne = true; belly.y = 30; belly.speed = 40;
  belly.gear = false; belly.gamma = -0.25; belly.pitch = -0.25; belly.throttle = 0;
  for (let t = 0; t < 600 && belly.phase === 'flying'; t++) {
    stepFlight(belly, { pitch: -1, roll: 0, rudder: 0, throttleDelta: 0 }, dt);
  }
  const report = {
    phase: s.phase, rings: `${s.ringsHit}/${s.mission.rings.length}`,
    score: s.result ? s.result.total : null, stars: s.result ? s.result.stars : null,
    landing: s.result ? s.result.landingNote : null,
    timeSec: Math.round(s.time), fuelLeft: Math.round(s.fuel), maxAltM: Math.round(maxAlt),
    stallSeen: stall.stall || stall.y < 400, bellyCrash: belly.phase === 'crashed',
  };
  document.title = `SELFTEST ${JSON.stringify(report)}`;
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = JSON.stringify(report);
  document.body.appendChild(pre);
  return report;
}

if (params.has('selftest')) {
  window.__selftest = runSelfTest();
} else if (params.has('shot')) {
  stageShot(params.get('shot'));
  // Render the staged frame a few times so fonts/shadows settle, no physics.
  let frames = 0;
  const still = (now) => {
    elapsed += 0.016;
    if (screen === 'title') {
      const orbit = 2.9;
      sortie = newSortie(MISSIONS[selected]);
      sortie.x = Math.sin(orbit + 2.2) * 620; sortie.z = Math.cos(orbit + 2.2) * 620 + 480;
      sortie.y = 300; sortie.heading = orbit + 2.2 + Math.PI / 2;
      sortie.roll = 0.32; sortie.speed = 56; sortie.gear = false; sortie.ring = 2;
      const cam = makeCamera(sortie, W, H, orbit);
      drawWorld(ctx, W, H, sortie, cam, elapsed, []);
      titleCards = drawTitle(ctx, W, H, MISSIONS, selected, best, elapsed);
    } else {
      const cam = makeCamera(sortie, W, H);
      drawWorld(ctx, W, H, sortie, cam, elapsed, []);
      if (sortie.camMode === 'chase') drawPlaneChase(ctx, W, H, sortie, elapsed);
      else drawCockpit(ctx, W, H, sortie, elapsed);
      drawHud(ctx, W, H, sortie, elapsed);
      if (screen === 'results') drawResults(ctx, W, H, sortie);
    }
    if (++frames < 30) requestAnimationFrame(still);
  };
  requestAnimationFrame(still);
} else {
  requestAnimationFrame(frame);
}

window.__game = { startSortie, autopilot, get sortie() { return sortie; }, get screen() { return screen; } };
