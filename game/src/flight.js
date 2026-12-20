// flight.js — the little biplane's manners: throttle, drag, stall, banked
// turns, fuel, hull, ring threading and the judgement of a landing.
// Fixed-step simulation; the renderer only ever reads this state.

import { clamp, angleDelta, valueNoise } from './rng.js';
import { terrainHeight, onRunway, WATER_Y, RUNWAY, WORLD_RADIUS } from './world.js';

export const STALL_SPEED = 27; // m/s, about 52 knots
export const MAX_SPEED = 96;

export function newFlight(sortie, pose) {
  return {
    x: pose.x, y: pose.y, z: pose.z,
    heading: pose.heading,
    pitch: pose.pitch,       // flight-path angle, radians, + climbs
    bank: pose.bank,         // radians, + banks right
    speed: pose.speed,       // m/s along the flight path
    throttle: pose.throttle, // 0..1
    fuel: sortie.fuel,
    hull: 100,
    engineOn: true,
    onGround: false,
    crashed: false,
    landed: false,
    stall: false,
    buffet: 0,
    sinkRate: 0,
    agl: 999,
    time: 0,
    ringIndex: 0,
    ringsPassed: 0,
    score: 0,
    events: [], // 'ring' | 'clip' | 'touchdown' | 'crash' | 'splash' | 'engine-out'
    lastRingQuality: 0,
    touchdownSink: 0,
    warning: '',
  };
}

/**
 * Advance the flight by dt seconds.
 * controls: { pitchIn: -1..1 (+ nose up), bankIn: -1..1 (+ right),
 *             throttleIn: -1..1, brake: bool }
 */
export function stepFlight(f, sortie, rings, controls, dt) {
  f.events.length = 0;
  f.time += dt;

  // --- throttle and engine -------------------------------------------------
  f.throttle = clamp(f.throttle + controls.throttleIn * dt * 0.55, 0, 1);
  if (f.fuel > 0) {
    f.fuel = Math.max(0, f.fuel - sortie.fuelBurn * (0.22 + f.throttle * f.throttle * 1.5) * dt);
    if (f.fuel === 0 && f.engineOn) {
      f.engineOn = false;
      f.events.push('engine-out');
    }
  }
  const thrust = f.engineOn ? f.throttle * 10.5 : 0;

  // --- pitch and bank response, weaker at low speed -----------------------
  const authority = clamp(f.speed / 46, 0.35, 1.15);
  f.stall = f.speed < STALL_SPEED && !f.onGround;
  if (f.stall) {
    // The nose drops on its own; only lowering it further recovers speed.
    f.pitch += (-0.34 - f.pitch) * dt * 1.6;
    f.buffet = Math.min(1, f.buffet + dt * 3);
  } else {
    f.pitch = clamp(f.pitch + controls.pitchIn * dt * 0.85 * authority, -0.62, 0.58);
    f.buffet = Math.max(0, f.buffet - dt * 2.2);
  }
  const bankTarget = controls.bankIn * 1.05;
  f.bank += (bankTarget - f.bank) * Math.min(1, dt * 3.4 * authority);

  // --- energy: thrust against drag and gravity along the flight path ------
  const drag = 0.00135 * f.speed * f.speed + (Math.abs(f.bank) > 0.7 ? 1.1 : 0);
  f.speed += (thrust - drag - 9.81 * Math.sin(f.pitch)) * dt;
  f.speed = clamp(f.speed, 0, MAX_SPEED);

  // --- turn: banked lift curves the heading, slower means tighter ---------
  if (!f.onGround) {
    const turnRate = (9.81 * Math.tan(clamp(f.bank, -1.15, 1.15))) / Math.max(f.speed, 24);
    f.heading += turnRate * dt * 0.92;
  } else {
    f.heading += controls.bankIn * dt * clamp(f.speed / 30, 0, 0.5); // rudder on the roll
  }

  // --- velocity: flight path plus wind and gusts ---------------------------
  const gust = sortie.wind.gust;
  const windX = sortie.wind.x + valueNoise(f.time * 0.11, 3.7, sortie.seed) * gust;
  const windZ = sortie.wind.z + valueNoise(8.1, f.time * 0.09, sortie.seed) * gust;
  const cosP = Math.cos(f.pitch);
  const vx = Math.sin(f.heading) * cosP * f.speed + windX;
  const vz = Math.cos(f.heading) * cosP * f.speed + windZ;
  let vy = Math.sin(f.pitch) * f.speed;
  if (f.stall) vy -= (STALL_SPEED - f.speed) * 0.55; // mushy sink in the stall
  vy -= Math.abs(Math.sin(f.bank)) * 2.2; // banked turns cost altitude
  f.sinkRate = vy;

  const prevX = f.x;
  const prevY = f.y;
  const prevZ = f.z;
  f.x += vx * dt;
  f.y += vy * dt;
  f.z += vz * dt;

  // Soft world edge: a rising headwind shepherds her back to the valley.
  const distHome = Math.hypot(f.x, f.z - 1200);
  if (distHome > WORLD_RADIUS) {
    const push = (distHome - WORLD_RADIUS) * dt * 0.02;
    f.x -= (f.x / distHome) * push * 60;
    f.z -= ((f.z - 1200) / distHome) * push * 60;
  }

  // --- rings ---------------------------------------------------------------
  const ring = rings[f.ringIndex];
  if (ring && !f.onGround) {
    const nx = Math.sin(ring.heading);
    const nz = Math.cos(ring.heading);
    const before = (prevX - ring.x) * nx + (prevZ - ring.z) * nz;
    const after = (f.x - ring.x) * nx + (f.z - ring.z) * nz;
    if (before < 0 && after >= 0) {
      const t = before / (before - after);
      const cx = prevX + (f.x - prevX) * t;
      const cy = prevY + (f.y - prevY) * t;
      const cz = prevZ + (f.z - prevZ) * t;
      const radial = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
      if (radial <= ring.radius) {
        ring.passed = true;
        ring.quality = 1 - radial / ring.radius;
        f.lastRingQuality = ring.quality;
        f.ringsPassed++;
        f.ringIndex++;
        f.score += 100 + Math.round(ring.quality * 60);
        f.events.push('ring');
      } else if (radial <= ring.radius + 15) {
        f.hull = Math.max(0, f.hull - 9);
        f.buffet = 1;
        f.events.push('clip');
        if (f.hull <= 0) crash(f, 'The ring frame tore her apart.');
      }
    }
  }

  // --- ground --------------------------------------------------------------
  const groundY = terrainHeight(f.x, f.z);
  f.agl = f.y - groundY;
  const gearY = groundY + 2.1;
  if (f.y <= gearY && vy <= 0.5) {
    const overWater = groundY < WATER_Y;
    const aligned = Math.abs(angleDelta(f.heading, RUNWAY.heading)) < 0.62 ||
      Math.abs(angleDelta(f.heading, RUNWAY.heading + Math.PI)) < 0.62;
    if (overWater && f.speed > 12) {
      f.y = WATER_Y + 1;
      crash(f, 'She ditched in the river. The mail is soggy, the pilot is fine.');
      f.events.push('splash');
    } else if (onRunway(f.x, f.z, 6) && aligned && f.sinkRate > -7.5 && f.speed < 58) {
      if (!f.onGround) {
        f.touchdownSink = f.sinkRate;
        f.hull = Math.max(0, f.hull - Math.max(0, (-f.sinkRate - 3.2)) * 4);
        f.events.push('touchdown');
      }
      f.onGround = true;
      f.y = RUNWAY.elevation + 2.1;
      f.pitch += (0 - f.pitch) * Math.min(1, dt * 6);
      f.bank += (0 - f.bank) * Math.min(1, dt * 6);
      const brake = controls.brake ? 7.5 : 1.6;
      f.speed = Math.max(0, f.speed - (brake + (f.engineOn ? -f.throttle * 4.5 : 0)) * dt);
      if (f.speed < 7 && f.ringIndex >= rings.length) {
        f.landed = true;
      } else if (f.speed < 7 && f.throttle > 0.85 && f.engineOn) {
        f.onGround = false; // full power from a standstill: she rolls and lifts
        f.speed = 9;
      }
    } else if (f.sinkRate > -4.2 && f.speed < 40 && !overWater) {
      // A rough meadow arrival: survivable, expensive in hull.
      f.hull = Math.max(0, f.hull - 16 - f.speed * 0.35);
      f.onGround = true;
      f.y = gearY;
      f.speed = Math.max(0, f.speed - 26 * dt);
      f.events.push('touchdown');
      if (f.hull <= 0) crash(f, 'The meadow landing folded her gear and more.');
      else if (f.speed < 6) crash(f, 'Down safe in a meadow, far from the strip. The mail walks home.');
    } else {
      crash(f, f.sinkRate <= -7.5
        ? 'She arrived far too fast vertically. The valley keeps the wreck.'
        : 'She struck the ground at flying speed.');
    }
  } else if (f.onGround && f.y > gearY + 3) {
    f.onGround = false;
  }
  if (f.onGround && f.speed > 34 && controls.pitchIn > 0.25) {
    f.onGround = false; // rotation: back into the air
    f.y = gearY + 2.5;
  }

  // --- warnings ------------------------------------------------------------
  f.warning = '';
  if (f.stall) f.warning = 'STALL';
  else if (!f.engineOn) f.warning = 'ENGINE OUT — GLIDE HOME';
  else if (f.fuel < 14) f.warning = 'LOW FUEL';
  else if (f.agl < 55 && f.sinkRate < -6 && !f.onGround) f.warning = 'PULL UP';
  else if (distHome > WORLD_RADIUS - 700) f.warning = 'TURN BACK TO THE VALLEY';
  return f;
}

function crash(f, reason) {
  if (f.crashed) return;
  f.crashed = true;
  f.crashReason = reason;
  f.speed = 0;
  f.events.push('crash');
}

/** Final score once she is home: rings plus landing, time, fuel and hull. */
export function finalScore(f, sortie, rings) {
  const smooth = clamp(1 - Math.abs(f.touchdownSink) / 7.5, 0, 1);
  const landing = Math.round(120 + smooth * 220);
  const timeBonus = Math.max(0, Math.round((sortie.parTime - f.time) * 1.2));
  const fuelBonus = Math.round(f.fuel * 1.5);
  const hullBonus = Math.round(f.hull * 1.6);
  const complete = f.ringsPassed >= rings.length ? 250 : 0;
  return {
    rings: f.score,
    landing,
    timeBonus,
    fuelBonus,
    hullBonus,
    complete,
    total: f.score + landing + timeBonus + fuelBonus + hullBonus + complete,
  };
}
