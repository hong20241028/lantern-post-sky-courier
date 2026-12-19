// Flight model and sortie rules for the Lantern Post mail plane.
// Arcade-honest: throttle, drag, stall, coordinated turns, wind drift,
// gear/flap drag, fuel burn, hull damage and a scored landing.

import { RUNWAY, terrainHeight, onRunway } from './world.js';

export const DEG = Math.PI / 180;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function newSortie(mission) {
  return {
    mission, phase: 'rollout', // rollout | flying | landed | crashed
    x: RUNWAY.x, y: RUNWAY.y + 2.2, z: -360,
    heading: 0, pitch: 0, roll: 0, gamma: 0, // gamma = flight-path angle
    speed: 0, vy: 0, throttle: 0, gear: true, flap: 0, brake: false,
    fuel: mission.fuel, hull: 100, ring: 0, ringsHit: 0, ringScore: 0,
    time: 0, airborne: false, stall: false, message: '', messageT: 0,
    windDir: 270 * DEG, touchdown: null, result: null, events: [],
    camMode: 'chase', prop: 0, gustPhase: Math.random() * 10, apStage: 'fix',
  };
}

function say(s, text) { s.message = text; s.messageT = 3.2; s.events.push({ type: 'say', text }); }

/**
 * Advance the plane. controls: {pitch:-1..1 (pull +), roll:-1..1, rudder, throttleDelta, brake}
 * Returns nothing; s.events collects ring/touchdown/crash cues for audio + particles.
 */
export function stepFlight(s, c, dt) {
  if (s.phase === 'landed' || s.phase === 'crashed') return;
  s.time += dt;
  s.messageT = Math.max(0, s.messageT - dt);
  const m = s.mission;

  s.throttle = clamp(s.throttle + (c.throttleDelta || 0) * dt, 0, 1);
  if (s.fuel <= 0) s.throttle = 0;
  s.fuel = Math.max(0, s.fuel - dt * (0.08 + s.throttle * 0.34));

  const onGround = s.phase === 'rollout';
  const liftSpeed = 30 - s.flap * 4;
  const authority = clamp(s.speed / 38, 0, 1);

  // Attitude: pitch and roll chase the stick, with speed-scaled authority.
  const pitchRate = c.pitch * 0.85 * authority - (s.stall ? 0.55 : 0);
  s.pitch = clamp(s.pitch + pitchRate * dt, -0.62, 0.58);
  if (!c.pitch && !onGround) s.pitch += (s.gamma * 0.55 - s.pitch) * dt * 0.35;
  const rollTarget = c.roll * 1.05;
  s.roll += (rollTarget - s.roll) * Math.min(1, dt * (2.2 + authority * 2.4));

  // Coordinated turn from bank, plus a whisper of rudder.
  if (!onGround && s.speed > 8) {
    s.heading = wrapAngle(s.heading + (Math.tan(s.roll) * 9.81 / Math.max(24, s.speed)
      + (c.rudder || 0) * 0.22) * dt);
  } else if (onGround && s.speed > 4) {
    s.heading = wrapAngle(s.heading + (c.rudder || 0) * 0.35 * dt * clamp(s.speed / 20, 0, 1));
  }

  // Speed: engine, drag (gear/flaps/brake), gravity along the flight path.
  const drag = 0.0016 * s.speed * s.speed * (1 + (s.gear ? 0.35 : 0) + s.flap * 0.55)
    + (onGround ? 0.55 : 0) + (c.brake && onGround ? 5.5 : 0);
  const thrust = s.throttle * 13.5 * (s.fuel > 0 ? 1 : 0);
  s.speed = Math.max(0, s.speed + (thrust - drag - Math.sin(s.gamma) * 9.81 * 0.82) * dt);

  s.stall = !onGround && s.speed < liftSpeed - 3;
  if (s.stall && s.messageT <= 0) say(s, 'STALL — nose down, add power');

  // Flight path follows pitch with lag; a stalled wing stops lifting.
  const gammaTarget = onGround ? 0 : s.pitch * (s.stall ? 0.15 : 0.92) - (s.stall ? 0.28 : 0);
  s.gamma += (gammaTarget - s.gamma) * Math.min(1, dt * 1.7);
  s.vy = Math.sin(s.gamma) * s.speed;

  // Wind: steady from the west plus mission gusts; drift only once airborne.
  const gust = m.gust * Math.sin(s.time * 0.9 + s.gustPhase) * Math.sin(s.time * 0.37);
  const windSpeed = onGround ? 0 : m.wind + gust;
  const wx = Math.sin(s.windDir) * windSpeed, wz = Math.cos(s.windDir) * windSpeed;

  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const groundSpeed = Math.cos(s.gamma) * s.speed;
  s.x += (fx * groundSpeed + wx) * dt;
  s.z += (fz * groundSpeed + wz) * dt;
  s.y += s.vy * dt;
  s.prop += dt * (6 + s.throttle * 55);

  const groundY = Math.max(terrainHeight(s.x, s.z), 0);
  const gearH = s.gear ? 2.2 : 1.1;

  if (onGround) {
    s.y = groundY + gearH;
    if (c.pitch <= 0) s.pitch = Math.max(0, s.pitch - dt * 0.6);
    s.pitch = Math.max(0, s.pitch);
    if (s.speed > liftSpeed && s.pitch > 0.06) {
      s.phase = 'flying'; s.airborne = true; s.gamma = 0.1;
      say(s, s.ringsHit === 0 && s.time < 40 ? 'Airborne — climb to the first ring' : 'Airborne again');
      s.events.push({ type: 'liftoff' });
    } else if (s.airborne && s.speed < 2.5) {
      finishSortie(s, 'landed');
    } else if (s.speed < 2.5 && s.fuel <= 0 && !s.airborne) {
      say(s, 'Out of fuel on the apron — press R to restart');
    }
    if (!onRunway(s.x, s.z) && s.speed > 26 && groundY > RUNWAY.y + 6) {
      crash(s, 'You ran off the runway into the rough.');
    }
    return;
  }

  // Delivery rings: pass through the next ring's disc, roughly along its heading.
  const target = m.rings[s.ring];
  if (target) {
    const dx = s.x - target.x, dy = s.y - target.y, dz = s.z - target.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const along = dx * Math.sin(target.heading) + dz * Math.cos(target.heading);
    if (dist < target.r && Math.abs(along) < 26) {
      const centred = 1 - dist / target.r;
      const points = Math.round(600 + centred * 600);
      s.ringScore += points; s.ringsHit++; s.ring++;
      s.events.push({ type: 'ring', x: target.x, y: target.y, z: target.z, points });
      say(s, s.ring >= m.rings.length
        ? 'Every lantern lit — bring her home to the runway'
        : `Ring ${s.ringsHit}/${m.rings.length} · +${points}`);
    }
  }

  // Ground contact.
  if (s.y <= groundY + gearH) {
    const sink = -s.vy;
    const overRunway = onRunway(s.x, s.z);
    if (!s.gear) return crash(s, 'Belly landing — the gear was still up. Press G next time.');
    if (sink > 7.5) return crash(s, `Hard arrival at ${Math.round(sink * 197)} ft/min. Flare earlier.`);
    if (Math.abs(s.roll) > 0.5) return crash(s, 'A wingtip caught the ground.');
    if (groundY <= 0.5) return crash(s, 'Ditched in the sea. The mail is soggy.');
    if (!overRunway && s.speed > 43) return crash(s, 'Touched down in the rough at speed.');
    if (!overRunway && s.speed > 34) s.hull -= 22;
    s.y = groundY + gearH;
    s.phase = 'rollout';
    s.touchdown = {
      sink, speed: s.speed, centre: Math.abs(s.x - RUNWAY.x),
      headingOff: Math.abs(wrapAngle(s.heading)) / DEG, onRunway: overRunway,
      ringsDone: s.ring >= m.rings.length,
    };
    if (sink > 4.2) { s.hull -= 18; say(s, 'Firm touchdown — hull took a knock'); }
    else say(s, overRunway ? 'Touchdown. Brake with B, stop on the runway' : 'Down in the field — taxi back or stop');
    s.events.push({ type: 'touchdown', sink });
    s.gamma = 0; s.vy = 0; s.pitch = Math.min(s.pitch, 0.05); s.roll *= 0.3;
  }
  if (s.hull <= 0) crash(s, 'The airframe gave up.');
}

function crash(s, why) {
  s.phase = 'crashed';
  s.result = scoreSortie(s, false, why);
  s.events.push({ type: 'crash' });
}

function finishSortie(s, how) {
  s.phase = how;
  s.result = scoreSortie(s, true, '');
  s.events.push({ type: 'finished' });
}

export function scoreSortie(s, landed, why) {
  const m = s.mission;
  const td = s.touchdown;
  let landing = 0, landingNote = 'No landing';
  if (landed && td) {
    landing = 1400
      - Math.max(0, td.sink - 1.2) * 170
      - td.centre * 14
      - Math.max(0, td.speed - 34) * 16
      - td.headingOff * 6
      + (td.onRunway ? 500 : -500);
    landing = Math.max(80, Math.round(landing));
    landingNote = td.sink < 1.6 && td.centre < 8 ? 'Greased it — barely a chirp'
      : td.sink < 3 ? 'A tidy arrival' : 'Firm, but she will fly again';
  }
  const timeBonus = landed ? Math.max(0, Math.round((m.par - s.time) * 4)) : 0;
  const fuelBonus = landed ? Math.round(s.fuel * 9) : 0;
  const hullBonus = landed ? Math.round(s.hull * 4) : 0;
  const total = s.ringScore + landing + timeBonus + fuelBonus + hullBonus;
  const maxish = m.rings.length * 1150 + 1900 + 900 + 400;
  const stars = !landed ? 0 : total > maxish * 0.82 ? 3 : total > maxish * 0.58 ? 2 : total > maxish * 0.34 ? 1 : 0;
  return {
    landed, why, total, stars, landing, landingNote, timeBonus, fuelBonus, hullBonus,
    rings: `${s.ringsHit}/${m.rings.length}`, ringScore: s.ringScore,
    time: Math.round(s.time), fuelLeft: Math.round(s.fuel), hull: Math.round(s.hull),
  };
}

/** Compass heading in degrees, 000 = north (+z), 090 = east (+x). */
export function headingDeg(s) {
  return ((s.heading / DEG) % 360 + 360) % 360;
}

/** Autopilot: flies the course and lands. Powers the self-test and demo. */
export function autopilot(s) {
  const c = { pitch: 0, roll: 0, rudder: 0, throttleDelta: 0, brake: false };
  const m = s.mission;
  if (s.phase === 'rollout') {
    if (!s.airborne) {
      c.throttleDelta = s.throttle < 1 ? 1 : 0;
      if (s.speed > 31) c.pitch = 0.55;
    } else {
      c.throttleDelta = -1; c.brake = s.speed > 3; c.pitch = -1;
      c.rudder = clamp(-wrapAngle(s.heading) * 2.2 - s.x * 0.01, -1, 1);
    }
    return c;
  }
  let tx, ty, tz, wantSpeed = 58;
  const target = m.rings[s.ring];
  if (target) { tx = target.x; ty = target.y; tz = target.z; }
  else if (s.apStage === 'fix' && Math.hypot(s.x, s.z + 2100) > 620 && s.z > -2300) {
    tx = 0; ty = 190; tz = -2100; // swing south of the field, then turn final
    wantSpeed = 52;
  } else {
    s.apStage = 'final';
    // Aim at a touchdown point a third along the runway; flare near the ground.
    tx = 0; tz = 40;
    ty = s.y < 20 && s.z > -520 ? 4.5 : Math.max(6, 5 + Math.max(0, -s.z - 40) * 0.082);
    wantSpeed = s.z > -700 ? 34 : 40;
    s.gear = true; s.flap = s.z > -950 ? 2 : 1;
  }
  let desiredHeading = Math.atan2(tx - s.x, tz - s.z);
  if (!target && s.apStage === 'final') {
    // Hold a northbound final, crabbing gently back to the centreline.
    desiredHeading = clamp(-s.x * 0.0035, -0.4, 0.4);
  }
  const headErr = wrapAngle(desiredHeading - s.heading);
  const rollCap = s.y < 45 ? 0.42 : 0.95; // wings near-level close to the ground
  c.roll = clamp(headErr * 2.6, -rollCap, rollCap);
  const dist = Math.hypot(tx - s.x, tz - s.z);
  const desiredGamma = clamp(Math.atan2(ty - s.y, Math.max(120, dist)), -0.3, 0.3);
  c.pitch = clamp((desiredGamma - s.gamma) * 3.2, -1, 1);
  const wantThrottle = clamp(0.4 + (wantSpeed - s.speed) * 0.035 + Math.sin(s.gamma) * 0.85, 0, 1);
  c.throttleDelta = clamp((wantThrottle - s.throttle) * 3, -1, 1);
  if (target && s.ring === 0) s.gear = s.y < 90;
  if (s.y < 65 && s.gamma < 0) s.gear = true; // never belly-land
  return c;
}
