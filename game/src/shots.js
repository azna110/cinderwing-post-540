// shots.js — deterministic scenes for the entry screenshots, reached with
// ?shot=cover|cockpit|storm|menu. Each one parks the real game in a real
// moment (same physics, same renderer) so the cover shows actual play.

import { RUNWAY, terrainHeight } from './world.js';

/** Parse the shot name from the query string, or null for normal play. */
export function requestedShot() {
  try {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    return ['cover', 'cockpit', 'storm', 'menu'].includes(shot) ? shot : null;
  } catch (err) {
    return null;
  }
}

/**
 * Describe a shot scene: which sortie, where the plane sits, which rings
 * are already threaded, which camera watches. main.js applies it verbatim.
 */
export function shotScene(name, rings) {
  if (name === 'menu') {
    return { sortieIndex: 0, state: 'menu', camera: 'chase', passed: 0, pose: null, fuel: null, hull: null };
  }
  if (name === 'cockpit') {
    return {
      sortieIndex: 0,
      state: 'flying',
      camera: 'cockpit',
      passed: rings.length,
      pose: {
        x: RUNWAY.x - 14,
        y: RUNWAY.elevation + 68,
        z: RUNWAY.z - RUNWAY.length / 2 - 600,
        heading: 0.03,
        pitch: -0.055,
        bank: 0.05,
        speed: 39,
        throttle: 0.34,
      },
      fuel: 41,
      hull: 96,
    };
  }
  if (name === 'storm') {
    const ring = rings[4] || rings[rings.length - 1];
    const back = 460;
    return {
      sortieIndex: 2,
      state: 'flying',
      camera: 'chase',
      passed: 4,
      pose: {
        x: ring.x - Math.sin(ring.heading) * back + Math.cos(ring.heading) * 60,
        y: ring.y + 26,
        z: ring.z - Math.cos(ring.heading) * back - Math.sin(ring.heading) * 60,
        heading: ring.heading - 0.1,
        pitch: 0.03,
        bank: 0.52,
        speed: 61,
        throttle: 0.88,
      },
      fuel: 33,
      hull: 82,
    };
  }
  // cover: dawn, second ring ahead and gold, valley and river below.
  const ring = rings[1] || rings[0];
  const back = 430;
  const pose = {
    x: ring.x - Math.sin(ring.heading) * back - Math.cos(ring.heading) * 34,
    y: Math.max(ring.y + 14, terrainHeight(ring.x, ring.z) + 240),
    z: ring.z - Math.cos(ring.heading) * back + Math.sin(ring.heading) * 34,
    heading: ring.heading + 0.045,
    pitch: 0.015,
    bank: -0.17,
    speed: 57,
    throttle: 0.78,
  };
  return {
    sortieIndex: 0,
    state: 'flying',
    camera: 'chase',
    passed: 1,
    pose,
    fuel: 76,
    hull: 100,
  };
}
