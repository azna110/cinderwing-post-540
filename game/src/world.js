// world.js — the valley the mail flies over: a river bend, pine ridges,
// three villages and the home strip. Terrain height is one analytic
// function, so what the renderer draws is exactly what the wheels hit.

import { fbm, hash2, clamp, lerp } from './rng.js';

export const WATER_Y = 4;
export const WORLD_RADIUS = 9500;

/** The home strip: a grass-and-gravel runway on a flattened bench. */
export const RUNWAY = {
  x: 980,
  z: -200,
  heading: 0, // radians; 0 faces north (+z), the strip runs north-south
  length: 980,
  width: 64,
  elevation: 46,
};

/** Village centres (x, z, houses, seed) scattered along the valley floor. */
export const VILLAGES = [
  { x: -420, z: 1500, houses: 14, seed: 11, name: 'Millbrook' },
  { x: 620, z: 3300, houses: 18, seed: 23, name: 'Pinehollow' },
  { x: -900, z: 5400, houses: 12, seed: 37, name: 'Emberford' },
  { x: 1500, z: -2600, houses: 10, seed: 41, name: 'Southmere' },
];

/** Centre line of the river as a function of z. */
export function riverX(z) {
  return 520 * Math.sin(z * 0.00034) + 310 * Math.sin(z * 0.00107 + 1.7) - 120;
}

function smoothstep(a, b, t) {
  const u = clamp((t - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
}

/**
 * Terrain height in metres at world (x, z).
 * A flat valley floor follows the river; ridges climb on both sides with
 * fbm detail; the river bed carves below water level; the airfield bench
 * and village pads are flattened last so buildings and wheels sit level.
 */
export function terrainHeight(x, z) {
  const distRiver = Math.abs(x - riverX(z));
  const ridgeT = smoothstep(650, 3400, distRiver);
  const ridgeNoise = 0.5 + 0.5 * fbm(x * 0.00042, z * 0.00042, 4, 7);
  const detail = fbm(x * 0.004, z * 0.004, 3, 19) * (6 + ridgeT * 46);
  let h = 26 + ridgeT * ridgeT * (420 + ridgeNoise * 1150) + detail;

  // Gentle meadow undulation on the valley floor.
  h += (1 - ridgeT) * fbm(x * 0.0016, z * 0.0016, 3, 31) * 14;

  // River channel: carve down through the water plane near the centre line.
  const channel = smoothstep(150, 30, distRiver);
  h = lerp(h, -6, channel);

  // Far rim of the world rises into a bowl so the horizon always has hills.
  const distOrigin = Math.hypot(x, z - 1200);
  h += smoothstep(6200, 9800, distOrigin) * 900;

  // Airfield bench: flatten an ellipse around the strip to its elevation.
  const rdx = (x - RUNWAY.x) / 620;
  const rdz = (z - RUNWAY.z) / 900;
  const bench = smoothstep(1, 0.45, Math.hypot(rdx, rdz));
  h = lerp(h, RUNWAY.elevation, bench);

  // Village pads.
  for (const v of VILLAGES) {
    const d = Math.hypot(x - v.x, z - v.z);
    if (d < 420) h = lerp(h, 34 + (v.seed % 5) * 3, smoothstep(420, 150, d) * 0.85);
  }
  return h;
}

/** True when (x, z) is on the runway surface (with a small shoulder). */
export function onRunway(x, z, shoulder = 0) {
  const dx = x - RUNWAY.x;
  const dz = z - RUNWAY.z;
  const along = dz; // heading 0: the strip runs along +z
  const across = dx;
  return Math.abs(along) <= RUNWAY.length / 2 + shoulder &&
    Math.abs(across) <= RUNWAY.width / 2 + shoulder;
}

/**
 * Ground biome at a point, used for terrain colouring:
 * 'water' | 'sand' | 'meadow' | 'pine' | 'rock' | 'snow'.
 */
export function biomeAt(x, z, h) {
  if (h < WATER_Y + 0.5) return 'water';
  if (h < WATER_Y + 5) return 'sand';
  if (h > 1280) return 'snow';
  if (h > 840) return 'rock';
  const forest = fbm(x * 0.0011 + 40, z * 0.0011 - 17, 3, 53);
  if (h > 130 && forest > -0.25) return 'pine';
  if (forest > 0.38) return 'pine';
  return 'meadow';
}

/**
 * Deterministic pine trees near a point: one candidate per 95 m cell,
 * kept when the cell hash and the biome agree. Returns [{x, z, y, s, tone}]
 * unsorted; the renderer sorts by depth.
 */
export function treesNear(cx, cz, radius) {
  const cell = 95;
  const trees = [];
  const x0 = Math.floor((cx - radius) / cell);
  const x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell);
  const z1 = Math.floor((cz + radius) / cell);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const roll = hash2(ix, iz, 71);
      if (roll > 0.62) continue;
      const x = ix * cell + hash2(ix, iz, 73) * cell;
      const z = iz * cell + hash2(ix, iz, 79) * cell;
      if (Math.hypot(x - cx, z - cz) > radius) continue;
      if (onRunway(x, z, 130)) continue;
      const y = terrainHeight(x, z);
      if (y < WATER_Y + 3 || y > 980) continue;
      if (biomeAt(x, z, y) !== 'pine' && roll > 0.3) continue;
      trees.push({ x, z, y, s: 0.75 + hash2(ix, iz, 83) * 0.9, tone: hash2(ix, iz, 89) });
    }
  }
  return trees;
}

/** Houses of every village, laid out once from their seeds. */
export function villageHouses() {
  const houses = [];
  for (const v of VILLAGES) {
    for (let i = 0; i < v.houses; i++) {
      const a = hash2(i, v.seed, 97) * Math.PI * 2;
      const r = 40 + hash2(i, v.seed, 101) * 230;
      const x = v.x + Math.cos(a) * r;
      const z = v.z + Math.sin(a) * r * 0.8;
      houses.push({
        x, z,
        y: terrainHeight(x, z),
        w: 16 + hash2(i, v.seed, 103) * 14,
        h: 11 + hash2(i, v.seed, 107) * 9,
        roof: hash2(i, v.seed, 109),
        lit: hash2(i, v.seed, 113) > 0.35,
      });
    }
  }
  return houses;
}

/** Clouds: soft billboards drifting on a slow seeded circuit. */
export function cloudField(seed = 5) {
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (hash2(i, seed, 127) - 0.5) * 15000,
      z: (hash2(i, seed, 131) - 0.5) * 15000 + 1200,
      y: 780 + hash2(i, seed, 137) * 620,
      s: 260 + hash2(i, seed, 139) * 520,
      puffs: 3 + Math.floor(hash2(i, seed, 149) * 4),
      tone: hash2(i, seed, 151),
    });
  }
  return clouds;
}
