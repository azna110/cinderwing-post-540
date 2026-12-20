// levels.js — the three mail sorties: route, weather, light and stakes.
// Ring courses are generated from a seed along the valley so every pilot
// flies the same course, and each sortie asks for something different:
// a gentle dawn run, a windy narrows thread, a dusk storm dash on fumes.

import { makeRng, clamp } from './rng.js';
import { terrainHeight, riverX, RUNWAY } from './world.js';

export const SORTIES = [
  {
    id: 'dawn-valley',
    name: 'Sortie 1 · Dawn Valley',
    brief: 'Five easy rings up the river in first light. Learn her manners, then bring her home.',
    seed: 1201,
    rings: 5,
    ringRadius: 62,
    fuel: 100,
    fuelBurn: 0.62,
    wind: { x: 1.5, z: -0.5, gust: 0.6 },
    parTime: 210,
    palette: {
      skyTop: '#2c3e70', skyMid: '#7d6aa8', skyLow: '#f2a65e', horizon: '#ffd9a0',
      sun: '#fff3c4', sunGlow: 'rgba(255,190,90,0.55)', sunAzimuth: 0.9, sunHeight: 0.16,
      fog: [214, 158, 118], cloud: 'rgba(255,226,196,', cloudShade: 'rgba(150,120,170,',
      water: '#3d6e8f', meadow: '#7fa653', pine: '#2e5d3a', rock: '#8a7a72', snow: '#f4ecdf', sand: '#d9bd8a',
      ambient: 0.92,
    },
  },
  {
    id: 'pine-narrows',
    name: 'Sortie 2 · Pine Narrows',
    brief: 'Seven tighter rings through the narrows at midday. A crosswind leans on the valley — crab into it.',
    seed: 2207,
    rings: 7,
    ringRadius: 52,
    fuel: 92,
    fuelBurn: 0.72,
    wind: { x: -6.5, z: 2.0, gust: 2.6 },
    parTime: 300,
    palette: {
      skyTop: '#1f5f9e', skyMid: '#4d97c4', skyLow: '#bfe3ea', horizon: '#e8f4ec',
      sun: '#ffffff', sunGlow: 'rgba(255,250,210,0.5)', sunAzimuth: 2.4, sunHeight: 0.62,
      fog: [190, 222, 228], cloud: 'rgba(255,255,255,', cloudShade: 'rgba(150,180,205,',
      water: '#2b7ea6', meadow: '#69a84b', pine: '#245c33', rock: '#7d7468', snow: '#ffffff', sand: '#e3cd97',
      ambient: 1.0,
    },
  },
  {
    id: 'stormlight-ridge',
    name: 'Sortie 3 · Stormlight Ridge',
    brief: 'Nine rings at violet dusk with a storm shouldering in and barely enough fuel. Fly clean or glide home.',
    seed: 3313,
    rings: 9,
    ringRadius: 46,
    fuel: 78,
    fuelBurn: 0.8,
    wind: { x: 5.0, z: -7.5, gust: 5.2 },
    parTime: 390,
    palette: {
      skyTop: '#241a4a', skyMid: '#5b3a7d', skyLow: '#c65d63', horizon: '#f0a56b',
      sun: '#ffd9a8', sunGlow: 'rgba(255,140,90,0.5)', sunAzimuth: -1.1, sunHeight: 0.08,
      fog: [176, 120, 130], cloud: 'rgba(120,90,140,', cloudShade: 'rgba(52,38,84,',
      water: '#33506e', meadow: '#5d7d46', pine: '#1f4630', rock: '#6e5f63', snow: '#e8d8e2', sand: '#c2a37c',
      ambient: 0.8,
    },
  },
];

/**
 * Build the ring course for a sortie: a seeded slalom up the valley and
 * back toward the strip. Each ring faces along the route so threading it
 * cleanly also lines up the next one.
 */
export function buildCourse(sortie) {
  const rng = makeRng(sortie.seed);
  const rings = [];
  let x = RUNWAY.x - 260;
  let z = RUNWAY.z + 1500;
  let heading = -0.25;
  for (let i = 0; i < sortie.rings; i++) {
    const leg = 1250 + rng() * 750;
    heading += (rng() - 0.5) * 1.15;
    // Keep the course inside the valley bowl and drifting back south late.
    const pullHome = i >= sortie.rings - 2 ? 0.55 : 0.12;
    const homeHeading = Math.atan2(RUNWAY.x - x, RUNWAY.z + 2600 - z);
    let dh = homeHeading - heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    heading += dh * pullHome;
    heading = clamp(heading, -1.5, 1.5);
    x += Math.sin(heading) * leg;
    z += Math.cos(heading) * leg;
    x = clamp(x, riverX(z) - 2100, riverX(z) + 2100);
    z = clamp(z, -3200, 7600);
    const ground = terrainHeight(x, z);
    const y = ground + 230 + rng() * 240;
    rings.push({
      x, y, z,
      heading,
      radius: sortie.ringRadius,
      passed: false,
      quality: 0,
      index: i,
    });
  }
  return rings;
}

/** Where a sortie begins: airborne, trimmed, south of the strip, dawn ahead. */
export function startPose() {
  return {
    x: RUNWAY.x - 420,
    y: RUNWAY.elevation + 330,
    z: RUNWAY.z - 2300,
    heading: 0.12,
    pitch: 0.02,
    bank: 0,
    speed: 52,
    throttle: 0.72,
  };
}

/** Letter grade for a finished sortie, from score against a par score. */
export function gradeFor(score, sortie) {
  const par = sortie.rings * 140 + 600;
  const ratio = score / par;
  if (ratio >= 0.92) return 'S';
  if (ratio >= 0.78) return 'A';
  if (ratio >= 0.6) return 'B';
  if (ratio >= 0.42) return 'C';
  return 'D';
}
