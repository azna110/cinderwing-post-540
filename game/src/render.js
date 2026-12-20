// render.js — the valley drawn as a projected heightfield: sky and sun,
// ridge silhouettes, a fogged terrain mesh with river and meadows, pine
// trees, village houses, clouds, delivery rings and the home strip.
// One camera basis projects everything, so the world stays coherent.

import { clamp, lerp, fbm, angleDelta } from './rng.js';
import { terrainHeight, biomeAt, treesNear, villageHouses, cloudField, WATER_Y, RUNWAY } from './world.js';

const HOUSES = villageHouses();
const CLOUDS = cloudField(5);

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function mixColor(a, b, t) {
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

function shade(rgb, factor) {
  return [clamp(rgb[0] * factor, 0, 255), clamp(rgb[1] * factor, 0, 255), clamp(rgb[2] * factor, 0, 255)];
}

/** Camera basis from position, heading and pitch. */
export function makeCamera(x, y, z, heading, pitch, width, height) {
  const cosP = Math.cos(pitch);
  const fwd = { x: Math.sin(heading) * cosP, y: Math.sin(pitch), z: Math.cos(heading) * cosP };
  const right = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
  const up = {
    x: fwd.y * right.z - fwd.z * right.y,
    y: fwd.z * right.x - fwd.x * right.z,
    z: fwd.x * right.y - fwd.y * right.x,
  };
  return {
    x, y, z, heading, pitch, fwd, right, up,
    cx: width / 2, cy: height / 2,
    focal: height * 0.92,
    width, height,
  };
}

/** Project a world point; returns {x, y, depth, scale} or null if behind. */
export function project(cam, px, py, pz) {
  const dx = px - cam.x;
  const dy = py - cam.y;
  const dz = pz - cam.z;
  const depth = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (depth < 2) return null;
  const rx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const uy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return {
    x: cam.cx + (rx / depth) * cam.focal,
    y: cam.cy - (uy / depth) * cam.focal,
    depth,
    scale: cam.focal / depth,
  };
}

export function drawSky(ctx, cam, palette, time) {
  const { width, height } = cam;
  const horizonY = cam.cy + Math.tan(cam.pitch) * cam.focal;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, height * 0.4));
  grad.addColorStop(0, palette.skyTop);
  grad.addColorStop(0.45, palette.skyMid);
  grad.addColorStop(0.78, palette.skyLow);
  grad.addColorStop(1, palette.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Sun disc and glow, placed by azimuth relative to the camera heading.
  const sunDelta = angleDelta(cam.heading, palette.sunAzimuth);
  if (Math.abs(sunDelta) < 1.5) {
    const sx = cam.cx + Math.tan(sunDelta) * cam.focal;
    const sy = horizonY - palette.sunHeight * cam.focal * 1.4;
    const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, height * 0.55);
    glow.addColorStop(0, palette.sunGlow);
    glow.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.beginPath();
    ctx.arc(sx, sy, height * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = palette.sun;
    ctx.fill();
  }

  // Two distant ridge silhouettes for parallax depth.
  for (let layer = 0; layer < 2; layer++) {
    const dist = layer === 0 ? 9000 : 6200;
    const base = layer === 0 ? 0.55 : 0.8;
    const fogMix = layer === 0 ? 0.55 : 0.36;
    ctx.beginPath();
    ctx.moveTo(-4, height + 4);
    for (let sx = -4; sx <= width + 4; sx += 14) {
      const bearing = cam.heading + Math.atan2(sx - cam.cx, cam.focal);
      const profile = 0.5 + 0.5 * fbm(Math.cos(bearing) * 2.6 + layer * 9, Math.sin(bearing) * 2.6, 4, 61 + layer);
      const peakY = horizonY - (profile * 1500 * base + 260) / dist * cam.focal;
      ctx.lineTo(sx, peakY);
    }
    ctx.lineTo(width + 4, height + 4);
    ctx.closePath();
    ctx.fillStyle = mixColor(shade(hexRgb(palette.pine), 0.8), palette.fog, fogMix);
    ctx.fill();
  }
  return horizonY;
}

const ROW_DEPTHS = [];
for (let i = 0; i < 34; i++) ROW_DEPTHS.push(34 * Math.pow(1.205, i)); // 34 m .. ~6.9 km
const COLS = 41;

export function drawTerrain(ctx, cam, palette, time) {
  const sinH = Math.sin(cam.heading);
  const cosH = Math.cos(cam.heading);
  const biomeRgb = {
    water: hexRgb(palette.water), sand: hexRgb(palette.sand), meadow: hexRgb(palette.meadow),
    pine: hexRgb(palette.pine), rock: hexRgb(palette.rock), snow: hexRgb(palette.snow),
  };
  // Sample the grid of world points once, then paint far rows first.
  const grid = [];
  for (let r = 0; r < ROW_DEPTHS.length; r++) {
    const depth = ROW_DEPTHS[r];
    const row = [];
    const spread = depth * 1.35 + 60;
    for (let c = 0; c < COLS; c++) {
      const lateral = ((c / (COLS - 1)) * 2 - 1) * spread;
      const wx = cam.x + sinH * depth + cosH * lateral;
      const wz = cam.z + cosH * depth - sinH * lateral;
      const wy = terrainHeight(wx, wz);
      row.push({ wx, wy, wz, p: project(cam, wx, wy, wz) });
    }
    grid.push(row);
  }
  for (let r = ROW_DEPTHS.length - 2; r >= 0; r--) {
    const fogT = clamp(Math.pow(ROW_DEPTHS[r] / 5000, 1.25), 0, 0.94);
    for (let c = 0; c < COLS - 1; c++) {
      const a = grid[r][c];
      const b = grid[r][c + 1];
      const d = grid[r + 1][c + 1];
      const e = grid[r + 1][c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const midH = (a.wy + b.wy + d.wy + e.wy) / 4;
      const midX = (a.wx + d.wx) / 2;
      const midZ = (a.wz + d.wz) / 2;
      const biome = biomeAt(midX, midZ, midH);
      let rgb = biomeRgb[biome];
      // Slope shading: faces tilted toward the sun azimuth catch the light.
      const slope = (e.wy - a.wy) / Math.max(1, ROW_DEPTHS[r + 1] - ROW_DEPTHS[r]);
      let light = clamp(0.82 + slope * 1.5, 0.55, 1.22) * palette.ambient;
      if (biome === 'water') {
        const sparkle = 0.5 + 0.5 * Math.sin(midX * 0.11 + midZ * 0.07 + time * 2.2);
        light = 0.9 + sparkle * 0.45;
      }
      if (biome === 'meadow') {
        const patch = fbm(midX * 0.002, midZ * 0.002, 2, 43);
        light *= 0.92 + patch * 0.16;
      }
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y + 1);
      ctx.lineTo(b.p.x, b.p.y + 1);
      ctx.lineTo(d.p.x, d.p.y + 1);
      ctx.lineTo(e.p.x, e.p.y + 1);
      ctx.closePath();
      ctx.fillStyle = mixColor(shade(rgb, light), palette.fog, fogT);
      ctx.fill();
    }
  }
}

/** Pine trees, village houses and clouds, depth-sorted together. */
export function drawObjects(ctx, cam, palette, time, planeY) {
  const items = [];
  for (const t of treesNear(cam.x, cam.z, 2400)) {
    const p = project(cam, t.x, t.y, t.z);
    if (p && p.x > -80 && p.x < cam.width + 80) items.push({ kind: 'tree', depth: p.depth, p, t });
  }
  for (const h of HOUSES) {
    if (Math.hypot(h.x - cam.x, h.z - cam.z) > 5200) continue;
    const p = project(cam, h.x, h.y, h.z);
    if (p && p.x > -120 && p.x < cam.width + 120) items.push({ kind: 'house', depth: p.depth, p, h });
  }
  items.sort((a, b) => b.depth - a.depth);
  const fog = palette.fog;
  for (const item of items) {
    const fogT = clamp(Math.pow(item.depth / 5200, 1.3), 0, 0.85);
    if (item.kind === 'tree') {
      const { p, t } = item;
      const hgt = 26 * t.s * p.scale;
      if (hgt < 3) continue;
      const wdt = hgt * 0.34;
      const green = mixColor(shade(hexRgb(palette.pine), (0.7 + t.tone * 0.55) * palette.ambient), fog, fogT);
      ctx.fillStyle = mixColor(shade(hexRgb('#5a4030'), palette.ambient), fog, fogT);
      ctx.fillRect(p.x - wdt * 0.07, p.y - hgt * 0.16, wdt * 0.14, hgt * 0.16);
      ctx.fillStyle = green;
      for (let tier = 0; tier < 3; tier++) {
        const ty = p.y - hgt * (0.12 + tier * 0.27);
        const tw = wdt * (1 - tier * 0.26);
        ctx.beginPath();
        ctx.moveTo(p.x - tw / 2, ty);
        ctx.lineTo(p.x + tw / 2, ty);
        ctx.lineTo(p.x, ty - hgt * 0.42);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const { p, h } = item;
      const w = h.w * p.scale;
      const bh = h.h * p.scale;
      if (w < 2.5) continue;
      const wall = mixColor(shade(hexRgb('#e8dcc4'), palette.ambient), fog, fogT);
      const roof = mixColor(shade(hexRgb(h.roof > 0.5 ? '#9c4a38' : '#6e4a3a'), palette.ambient), fog, fogT);
      ctx.fillStyle = wall;
      ctx.fillRect(p.x - w / 2, p.y - bh, w, bh);
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - bh);
      ctx.lineTo(p.x + w * 0.62, p.y - bh);
      ctx.lineTo(p.x, p.y - bh - w * 0.42);
      ctx.closePath();
      ctx.fill();
      if (h.lit && w > 9) {
        ctx.fillStyle = 'rgba(255,196,92,0.95)';
        const ww = Math.max(2, w * 0.16);
        ctx.fillRect(p.x - w * 0.3, p.y - bh * 0.62, ww, ww * 1.25);
        ctx.fillRect(p.x + w * 0.14, p.y - bh * 0.62, ww, ww * 1.25);
      }
    }
  }

  // Clouds drift slowly east; drawn after terrain so they veil the ridges.
  const drift = (time * 6) % 16000;
  const clouds = [];
  for (const c of CLOUDS) {
    let cx = c.x + drift;
    if (cx > 8000) cx -= 16000;
    const p = project(cam, cx, c.y, c.z);
    if (p && p.depth > 300) clouds.push({ p, c });
  }
  clouds.sort((a, b) => b.p.depth - a.p.depth);
  for (const { p, c } of clouds) {
    const w = c.s * p.scale;
    if (w < 24 || p.x < -w || p.x > cam.width + w) continue;
    const alpha = clamp(1.0 - p.depth / 9000, 0.2, 0.68) * (planeY > c.y - 60 ? 0.55 : 1);
    for (let i = 0; i < c.puffs; i++) {
      const off = (i / (c.puffs - 1 || 1) - 0.5) * w * 0.85;
      const r = w * (0.2 + 0.13 * Math.sin(i * 2.4 + c.tone * 9));
      const g = ctx.createRadialGradient(p.x + off, p.y - r * 0.3, r * 0.1, p.x + off, p.y, r);
      g.addColorStop(0, palette.cloud + (alpha).toFixed(3) + ')');
      g.addColorStop(0.7, palette.cloudShade + (alpha * 0.55).toFixed(3) + ')');
      g.addColorStop(1, palette.cloudShade + '0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p.x + off, p.y, r, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Delivery rings: the next one gold and pulsing, the rest waiting pale. */
export function drawRings(ctx, cam, rings, nextIndex, time) {
  const ordered = rings
    .map((ring, i) => ({ ring, i, depth: Math.hypot(ring.x - cam.x, ring.z - cam.z) }))
    .sort((a, b) => b.depth - a.depth);
  for (const { ring, i } of ordered) {
    const isNext = i === nextIndex;
    // A ring just threaded is behind the camera; never paint it huge.
    const toRingX = ring.x - cam.x;
    const toRingZ = ring.z - cam.z;
    const aheadDot = toRingX * cam.fwd.x + toRingZ * cam.fwd.z;
    if (aheadDot < 40) continue;
    if (ring.passed && aheadDot > 1600) continue;
    const nx = Math.sin(ring.heading);
    const nz = Math.cos(ring.heading);
    const rx = Math.cos(ring.heading);
    const rz = -Math.sin(ring.heading);
    const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.035 : 1;
    const pts = [];
    let visible = true;
    for (let s = 0; s <= 30; s++) {
      const a = (s / 30) * Math.PI * 2;
      const px = ring.x + rx * Math.cos(a) * ring.radius * pulse;
      const py = ring.y + Math.sin(a) * ring.radius * pulse;
      const pz = ring.z + rz * Math.cos(a) * ring.radius * pulse;
      const p = project(cam, px, py, pz);
      if (!p) { visible = false; break; }
      pts.push(p);
    }
    if (!visible) continue;
    const centre = project(cam, ring.x, ring.y, ring.z);
    if (!centre) continue;
    const lineW = clamp(ring.radius * 0.09 * centre.scale, 1.6, 15);

    if (isNext) {
      // Beacon pillar so the next ring reads from across the valley.
      const groundY = terrainHeight(ring.x, ring.z);
      const foot = project(cam, ring.x, groundY, ring.z);
      if (foot) {
        const grad = ctx.createLinearGradient(0, centre.y, 0, foot.y);
        grad.addColorStop(0, 'rgba(255,205,80,0.34)');
        grad.addColorStop(1, 'rgba(255,205,80,0)');
        ctx.fillStyle = grad;
        const bw = clamp(26 * centre.scale, 3, 46);
        ctx.fillRect(centre.x - bw / 2, centre.y, bw, foot.y - centre.y);
      }
    }

    const strokeRing = (width, style) => {
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.lineWidth = width;
      ctx.strokeStyle = style;
      ctx.stroke();
    };
    if (ring.passed) {
      strokeRing(lineW * 1.7, 'rgba(90,230,150,0.28)');
      strokeRing(lineW, 'rgba(120,255,180,0.85)');
    } else if (isNext) {
      strokeRing(lineW * 2.6, 'rgba(255,180,60,0.30)');
      strokeRing(lineW * 1.25, '#ffc94d');
      strokeRing(Math.max(1.2, lineW * 0.42), '#fff3cf');
      // Chevron pointing through the hoop.
      const ahead = project(cam, ring.x + nx * 90, ring.y, ring.z + nz * 90);
      if (ahead && centre.scale > 0.12) {
        ctx.fillStyle = 'rgba(255,240,200,0.9)';
        ctx.beginPath();
        ctx.arc(centre.x, centre.y, clamp(4.5 * centre.scale, 2, 7), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      strokeRing(lineW * 1.5, 'rgba(150,220,255,0.20)');
      strokeRing(lineW * 0.8, 'rgba(180,235,255,0.75)');
    }
  }
}

/** The home strip: asphalt, markings, edge lights, PAPI and windsock. */
export function drawRunway(ctx, cam, palette, time, flight, wind) {
  const { x, z, length, width, elevation } = RUNWAY;
  const hl = length / 2;
  const hw = width / 2;
  const corners = [
    project(cam, x - hw, elevation + 0.4, z - hl),
    project(cam, x + hw, elevation + 0.4, z - hl),
    project(cam, x + hw, elevation + 0.4, z + hl),
    project(cam, x - hw, elevation + 0.4, z + hl),
  ];
  if (corners.some((p) => !p)) return;
  const centre = project(cam, x, elevation, z);
  const fogT = centre ? clamp(Math.pow(centre.depth / 6000, 1.3), 0, 0.8) : 0.8;

  ctx.beginPath();
  corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = mixColor(shade(hexRgb('#4a4a52'), palette.ambient), palette.fog, fogT);
  ctx.fill();

  // Centreline dashes and threshold piano keys, projected segment by segment.
  ctx.strokeStyle = mixColor(hexRgb('#f6efdd'), palette.fog, fogT);
  for (let d = -hl + 60; d < hl - 40; d += 92) {
    const a = project(cam, x, elevation + 0.6, z + d);
    const b = project(cam, x, elevation + 0.6, z + d + 46);
    if (!a || !b) continue;
    ctx.lineWidth = clamp(2.2 * a.scale, 0.7, 7);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const endSign of [-1, 1]) {
    for (let k = -2; k <= 2; k++) {
      if (k === 0) continue;
      const a = project(cam, x + k * hw * 0.36, elevation + 0.6, z + endSign * (hl - 16));
      const b = project(cam, x + k * hw * 0.36, elevation + 0.6, z + endSign * (hl - 74));
      if (!a || !b) continue;
      ctx.lineWidth = clamp(3.4 * a.scale, 0.8, 10);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Edge lights: warm dots that bloom at dawn and dusk.
  const lightAlpha = 0.55 + (1 - palette.ambient) * 2.2;
  for (let d = -hl; d <= hl; d += 82) {
    for (const side of [-1, 1]) {
      const p = project(cam, x + side * (hw + 7), elevation + 1.6, z + d);
      if (!p) continue;
      const r = clamp(1.7 * p.scale, 1, 5.5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,205,110,${(0.16 * lightAlpha).toFixed(3)})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,226,160,${clamp(lightAlpha, 0, 1).toFixed(3)})`;
      ctx.fill();
    }
  }

  // PAPI glide-path lights beside the south threshold.
  if (flight) {
    const glide = Math.atan2(flight.y - elevation, Math.max(1, (z - hl) - flight.z));
    const onPath = glide > 0.045 && glide < 0.085;
    for (let i = 0; i < 4; i++) {
      const p = project(cam, x - hw - 26 - i * 9, elevation + 2, z - hl + 130);
      if (!p) continue;
      const white = onPath ? i < 2 : glide >= 0.085 ? i < 3 : i < 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(1.9 * p.scale, 1.2, 6), 0, Math.PI * 2);
      ctx.fillStyle = white ? '#ffffff' : '#ff5040';
      ctx.fill();
    }
  }

  // Windsock: pole and a cone streaming downwind.
  const sockBase = { x: x + hw + 55, z: z - hl + 190 };
  const poleTop = project(cam, sockBase.x, elevation + 17, sockBase.z);
  const poleFoot = project(cam, sockBase.x, elevation, sockBase.z);
  if (poleTop && poleFoot) {
    ctx.strokeStyle = '#d8d2c4';
    ctx.lineWidth = clamp(0.8 * poleTop.scale, 1, 3);
    ctx.beginPath();
    ctx.moveTo(poleFoot.x, poleFoot.y);
    ctx.lineTo(poleTop.x, poleTop.y);
    ctx.stroke();
    const windLen = Math.hypot(wind.x, wind.z) || 1;
    const tip = project(
      cam,
      sockBase.x + (wind.x / windLen) * 15,
      elevation + 15.4,
      sockBase.z + (wind.z / windLen) * 15,
    );
    if (tip) {
      ctx.beginPath();
      ctx.moveTo(poleTop.x, poleTop.y - 3 * poleTop.scale);
      ctx.lineTo(poleTop.x, poleTop.y + 3 * poleTop.scale);
      ctx.lineTo(tip.x, tip.y);
      ctx.closePath();
      ctx.fillStyle = '#e8763a';
      ctx.fill();
    }
  }
}

/** Soft shadow blob on the ground beneath the plane. */
export function drawPlaneShadow(ctx, cam, flight) {
  const groundY = terrainHeight(flight.x, flight.z);
  const agl = flight.y - groundY;
  if (agl > 520) return;
  const p = project(cam, flight.x, groundY + 0.8, flight.z);
  if (!p) return;
  const r = clamp(17 * p.scale, 3, 90);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, r, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(20,16,30,${clamp(0.42 - agl / 1400, 0.05, 0.42).toFixed(3)})`;
  ctx.fill();
}

/** Exhaust puffs, ring sparks, touchdown dust and crash smoke. */
export class Particles {
  constructor() {
    this.list = [];
  }

  spawn(x, y, z, vx, vy, vz, life, size, color, grow = 0) {
    if (this.list.length > 420) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, life, age: 0, size, color, grow });
  }

  burst(x, y, z, count, color, speed = 26) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.spawn(x, y, z, Math.cos(a) * speed, Math.sin(a) * speed * 0.7, Math.sin(a * 1.7) * speed * 0.6,
        0.9, 2.6, color, 1.5);
    }
  }

  step(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy += (p.color === 'smoke' ? 3.2 : -2.5) * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(ctx, cam) {
    const sorted = [...this.list].sort(
      (a, b) => Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z),
    );
    for (const p of sorted) {
      const proj = project(cam, p.x, p.y, p.z);
      if (!proj) continue;
      const t = p.age / p.life;
      const r = Math.max(0.8, (p.size + p.grow * p.age * 6) * proj.scale);
      if (p.color === 'smoke') ctx.fillStyle = `rgba(52,46,58,${(0.5 * (1 - t)).toFixed(3)})`;
      else if (p.color === 'dust') ctx.fillStyle = `rgba(216,196,160,${(0.45 * (1 - t)).toFixed(3)})`;
      else if (p.color === 'puff') ctx.fillStyle = `rgba(240,236,228,${(0.32 * (1 - t)).toFixed(3)})`;
      else ctx.fillStyle = p.color;
      ctx.globalAlpha = p.color.startsWith('#') ? 1 - t : 1;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}
