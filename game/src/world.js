// The Lantern Post archipelago: island terrain, villages, the home runway,
// delivery-ring courses and the three sorties (dawn, crosswind noon, dusk).

export const RUNWAY = { x: 0, z0: -460, z1: 460, halfWidth: 26, y: 3 };
export const WORLD_R = 3400;

const ISLANDS = [
  { x: 0, z: 0, r: 1250, h: 120 },        // home island, airfield on its flat south shore
  { x: -1750, z: 950, r: 820, h: 210 },  // west peak island
  { x: 1650, z: 1150, r: 900, h: 175 },  // east ridge island
  { x: 250, z: 2350, r: 1050, h: 260 },  // far north mountain
  { x: -1500, z: -1350, r: 760, h: 130 },
  { x: 1550, z: -1250, r: 700, h: 105 },
  { x: -300, z: -2150, r: 620, h: 80 },
];

function ridge(x, z) {
  return Math.sin(x * 0.0041 + z * 0.0017) * Math.cos(z * 0.0037 - x * 0.0013)
       + 0.55 * Math.sin(x * 0.011 - z * 0.008)
       + 0.3 * Math.cos((x + z) * 0.021);
}

/** Terrain height in metres. Sea level is 0; the airfield apron is flat at RUNWAY.y. */
export function terrainHeight(x, z) {
  let h = -26;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d < 1.6) {
      const fall = Math.max(0, 1 - d * d);
      const peak = isl.h * fall * fall * (0.72 + 0.28 * ridge(x, z));
      h = Math.max(h, peak - 14 * d);
    }
  }
  // Flatten the airfield bowl around the runway so take-off and landing are fair.
  const ax = Math.abs(x) / 330, az = Math.abs(z) / 780;
  const bowl = Math.max(ax, az);
  if (bowl < 1.35) {
    const t = Math.min(1, Math.max(0, (bowl - 0.72) / 0.63));
    const s = t * t * (3 - 2 * t);
    h = RUNWAY.y * (1 - s) + h * s;
  }
  return h;
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && z >= RUNWAY.z0 && z <= RUNWAY.z1;
}

/** Deterministic scatter: pine trees on the slopes, houses in three villages. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const TREES = (() => {
  const rnd = seeded(20261219);
  const out = [];
  for (let i = 0; i < 5200 && out.length < 1500; i++) {
    const x = (rnd() * 2 - 1) * WORLD_R, z = (rnd() * 2 - 1) * WORLD_R;
    const h = terrainHeight(x, z);
    if (h > 9 && h < 150 && !(Math.abs(x) < 300 && Math.abs(z) < 760)) {
      out.push({ x, z, y: h, s: 0.75 + rnd() * 0.9, tone: rnd() });
    }
  }
  return out;
})();

export const VILLAGES = [
  { name: 'Emberwick', x: 430, z: 520 },
  { name: 'Tidehollow', x: -560, z: -240 },
  { name: 'Gullspire', x: 1180, z: 820 },
];

export const HOUSES = (() => {
  const rnd = seeded(777);
  const out = [];
  for (const v of VILLAGES) {
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, d = 30 + rnd() * 190;
      const x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d * 0.8;
      const y = terrainHeight(x, z);
      if (y > 4) out.push({ x, z, y, w: 16 + rnd() * 14, h: 11 + rnd() * 10, rot: rnd() * Math.PI, tone: rnd() });
    }
  }
  return out;
})();

export const LIGHTHOUSE = { x: -820, z: 1180 };
LIGHTHOUSE.y = Math.max(6, terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z));

export const CLOUDS = (() => {
  const rnd = seeded(4242);
  return Array.from({ length: 46 }, () => ({
    x: (rnd() * 2 - 1) * 4200, z: (rnd() * 2 - 1) * 4200,
    y: 420 + rnd() * 380, s: 130 + rnd() * 260, tone: rnd(),
  }));
})();

// Ring courses: each ring is a delivery gate over a village, ridge or harbour.
// heading is the direction of travel through the ring, in radians (0 = north).
function ring(x, y, z, headingDeg) {
  return { x, y, z, heading: headingDeg * Math.PI / 180, r: 34 };
}

export const MISSIONS = [
  {
    id: 'dawn', name: 'Sortie 1 · Dawn Delivery', short: 'Dawn Delivery',
    brief: 'First light over Emberwick. Eight rings, calm air, a full tank.',
    wind: 1.5, gust: 0, fuel: 100, par: 240,
    sky: ['#2b3a6b', '#7a5a8c', '#e8906f', '#ffd9a0'], sun: '#fff3c4', sunAz: 78, sunEl: 9,
    fog: '#e8b48f', water: '#2e5f7a', waterHi: '#7fb6c9', cloud: '#ffe3c8',
    rings: [
      ring(0, 150, 1050, 0), ring(430, 190, 1560, 40), ring(1050, 240, 1500, 95),
      ring(1420, 210, 820, 160), ring(980, 180, 180, 205), ring(360, 165, -420, 235),
      ring(-420, 175, -760, 285), ring(-760, 200, -120, 340),
    ],
  },
  {
    id: 'noon', name: 'Sortie 2 · Crosswind Courier', short: 'Crosswind Courier',
    brief: 'Midday thermals and a stiff west wind. Ten rings, mind the drift.',
    wind: 7, gust: 2.5, fuel: 88, par: 300,
    sky: ['#2f6fb4', '#6fb3dd', '#bfe6f2', '#eaf7ff'], sun: '#ffffff', sunAz: 165, sunEl: 52,
    fog: '#cfe8f2', water: '#1f6f8b', waterHi: '#8fd4e8', cloud: '#ffffff',
    rings: [
      ring(0, 160, 1100, 0), ring(-620, 230, 1620, 320), ring(-1450, 320, 1250, 270),
      ring(-1680, 280, 420, 195), ring(-980, 210, -260, 150), ring(-260, 190, -980, 115),
      ring(620, 200, -1150, 70), ring(1380, 230, -620, 25), ring(1500, 260, 300, 350),
      ring(820, 210, 980, 300),
    ],
  },
  {
    id: 'dusk', name: 'Sortie 3 · Dusk Lantern Run', short: 'Dusk Lantern Run',
    brief: 'Light every village lantern before dark. Twelve rings, gusts, lean fuel.',
    wind: 5, gust: 4.5, fuel: 78, par: 340,
    sky: ['#1d2447', '#54386e', '#b85c63', '#ffb36b'], sun: '#ffdf9e', sunAz: 262, sunEl: 5,
    fog: '#c98a7a', water: '#274b66', waterHi: '#e8a06f', cloud: '#f2b8a0',
    rings: [
      ring(0, 150, 1050, 0), ring(560, 200, 1480, 55), ring(1250, 250, 1320, 105),
      ring(1520, 230, 560, 170), ring(1080, 195, -180, 215), ring(430, 175, -720, 250),
      ring(-380, 185, -1080, 290), ring(-1080, 215, -820, 325), ring(-1420, 270, -60, 350),
      ring(-1150, 300, 760, 35), ring(-480, 240, 1420, 80), ring(240, 195, 1780, 130),
    ],
  },
];
