// hud.js — instruments that look flown: a compass tape with the next
// ring's bearing, altitude and speed tapes, four lit round gauges,
// fuel and hull bars, the mission card and shouted warnings.

import { clamp, angleDelta } from './rng.js';
import { STALL_SPEED } from './flight.js';

const INK = '#fff6e0';
const AMBER = '#ffc94d';
const PANEL = 'rgba(24,18,34,0.62)';
const PANEL_EDGE = 'rgba(255,205,130,0.4)';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'center', weight = 'bold') {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,6,18,0.65)';
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function headingDeg(heading) {
  return ((heading * 180) / Math.PI % 360 + 360) % 360;
}

/** Top-centre compass tape with heading readout and ring bearing diamond. */
export function drawCompass(ctx, width, flight, targetBearing) {
  const w = Math.min(460, width * 0.44);
  const x = width / 2 - w / 2;
  const y = 14;
  panel(ctx, x, y, w, 46, 12);
  const deg = headingDeg(flight.heading);
  const pxPerDeg = w / 110;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, 40, 9);
  ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const tickDeg = Math.round((deg + d) / 5) * 5;
    const offset = ((tickDeg - deg + 540) % 360) - 180;
    const tx = width / 2 + offset * pxPerDeg;
    const norm = ((tickDeg % 360) + 360) % 360;
    if (norm % 45 === 0) {
      text(ctx, COMPASS[norm / 45], tx, y + 17, 17, norm === 0 ? AMBER : INK);
      ctx.fillStyle = INK;
      ctx.fillRect(tx - 1, y + 29, 2, 9);
    } else if (norm % 30 === 0) {
      text(ctx, String(norm / 10).padStart(2, '0'), tx, y + 16, 12, 'rgba(255,246,224,0.75)');
      ctx.fillStyle = 'rgba(255,246,224,0.7)';
      ctx.fillRect(tx - 0.75, y + 29, 1.5, 7);
    } else {
      ctx.fillStyle = 'rgba(255,246,224,0.45)';
      ctx.fillRect(tx - 0.5, y + 32, 1, 5);
    }
  }
  if (targetBearing !== null) {
    const rel = angleDelta(flight.heading, targetBearing) * 180 / Math.PI;
    const tx = width / 2 + clamp(rel, -52, 52) * pxPerDeg;
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(tx, y + 36);
    ctx.lineTo(tx + 6, y + 43);
    ctx.lineTo(tx, y + 50 - 6);
    ctx.lineTo(tx - 6, y + 43);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Centre lubber line and digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 7, y + 2);
  ctx.lineTo(width / 2 + 7, y + 2);
  ctx.lineTo(width / 2, y + 12);
  ctx.closePath();
  ctx.fill();
  text(ctx, String(Math.round(deg)).padStart(3, '0') + '°', width / 2, y + 62, 19, AMBER);
}

/** Vertical tape (altitude feet or speed knots) with a digital window. */
function drawTape(ctx, x, y, h, value, step, label, unit, dangerBelow = null) {
  const w = 74;
  panel(ctx, x, y, w, h, 10);
  const pxPerUnit = h / (step * 8);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8);
  ctx.clip();
  if (dangerBelow !== null) {
    const dy = y + h / 2 + (value - dangerBelow) * pxPerUnit;
    ctx.fillStyle = 'rgba(255,70,50,0.4)';
    ctx.fillRect(x + 3, dy, w - 6, y + h - dy);
  }
  const first = Math.floor((value - step * 4.5) / step) * step;
  for (let v = first; v <= value + step * 4.5; v += step) {
    if (v < 0) continue;
    const ty = y + h / 2 + (value - v) * pxPerUnit;
    ctx.fillStyle = 'rgba(255,246,224,0.8)';
    ctx.fillRect(x + w - 16, ty - 0.75, 11, 1.5);
    text(ctx, String(v), x + w - 22, ty, 13, 'rgba(255,246,224,0.9)', 'right');
  }
  ctx.restore();
  // Digital window in the middle, opaque so tape ticks never show through.
  ctx.beginPath();
  ctx.roundRect(x + 4, y + h / 2 - 17, w - 8, 34, 7);
  ctx.fillStyle = 'rgba(18,13,28,0.96)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  text(ctx, String(Math.round(value)), x + w / 2, y + h / 2 - 3, 21, AMBER);
  text(ctx, unit, x + w / 2, y + h / 2 + 11, 9.5, 'rgba(255,246,224,0.8)');
  text(ctx, label, x + w / 2, y - 13, 12.5, INK);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  const pointRight = x < 200;
  const px = pointRight ? x + w + 2 : x - 2;
  ctx.moveTo(px, y + h / 2 - 7);
  ctx.lineTo(px, y + h / 2 + 7);
  ctx.lineTo(px + (pointRight ? 9 : -9), y + h / 2);
  ctx.closePath();
  ctx.fill();
}

/** One round lit gauge with ticks, needle and label. */
function drawGauge(ctx, cx, cy, r, value01, label, readout, danger01 = null) {
  const rim = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.2, cx, cy, r);
  rim.addColorStop(0, '#5a4632');
  rim.addColorStop(1, '#241a12');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
  const face = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 0.86);
  face.addColorStop(0, '#2c2438');
  face.addColorStop(1, '#171221');
  ctx.fillStyle = face;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.5)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  for (let i = 0; i <= 10; i++) {
    const a = start + (i / 10) * sweep;
    const inner = i % 5 === 0 ? 0.66 : 0.74;
    ctx.strokeStyle = danger01 !== null && i / 10 <= danger01 ? '#ff6a55' : 'rgba(255,240,210,0.85)';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * inner, cy + Math.sin(a) * r * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
    ctx.stroke();
  }
  const na = start + clamp(value01, 0, 1) * sweep;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = Math.max(2.4, r * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.72, cy + Math.sin(na) * r * 0.72);
  ctx.stroke();
  ctx.fillStyle = '#c9a24d';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, readout, cx, cy + r * 0.44, r * 0.34, INK);
  text(ctx, label, cx, cy + r * 1.22, r * 0.3, 'rgba(255,246,224,0.85)');
}

/** Horizontal bar with label (fuel, hull, throttle). */
function drawBar(ctx, x, y, w, value01, label, color, readout) {
  text(ctx, label, x, y, 12.5, INK, 'left');
  text(ctx, readout, x + w, y, 12.5, AMBER, 'right');
  ctx.beginPath();
  ctx.roundRect(x, y + 9, w, 11, 5);
  ctx.fillStyle = 'rgba(10,8,20,0.7)';
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
  const fillW = clamp(value01, 0, 1) * (w - 4);
  if (fillW > 2) {
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 11, fillW, 7, 3.5);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/**
 * The whole flight HUD. `view` carries sortie, rings and presentation
 * facts main.js computed (target bearing/distance, muted, camera name).
 */
export function drawHud(ctx, width, height, flight, view) {
  const knots = flight.speed * 1.944;
  const feet = flight.y * 3.281;
  const aglFeet = Math.max(0, flight.agl * 3.281);

  drawCompass(ctx, width, flight, view.targetBearing);

  // Altitude tape left, speed tape right.
  const tapeH = Math.min(320, height * 0.46);
  const tapeY = height / 2 - tapeH / 2;
  drawTape(ctx, 18, tapeY, tapeH, feet, 200, 'ALTITUDE', 'FEET');
  drawTape(ctx, width - 92, tapeY, tapeH, knots, 20, 'AIRSPEED', 'KNOTS', STALL_SPEED * 1.944);
  text(ctx, `AGL ${Math.round(aglFeet)} ft`, 55, tapeY + tapeH + 20, 13, aglFeet < 220 ? '#ff9a7a' : INK);
  text(ctx, `VS ${flight.sinkRate >= 0 ? '+' : ''}${Math.round(flight.sinkRate * 197)} fpm`, width - 55, tapeY + tapeH + 20, 13, INK);

  // Mission card, top left.
  panel(ctx, 16, 14, 252, 104, 12);
  text(ctx, view.sortie.name.toUpperCase(), 30, 34, 14.5, AMBER, 'left');
  const ringDots = view.rings.map((r, i) => (r.passed ? '●' : i === flight.ringIndex ? '◎' : '○')).join(' ');
  text(ctx, `RINGS  ${ringDots}`, 30, 58, 15, INK, 'left');
  const mins = Math.floor(flight.time / 60);
  const secs = Math.floor(flight.time % 60);
  text(ctx, `SCORE ${flight.score}    TIME ${mins}:${String(secs).padStart(2, '0')}`, 30, 82, 14, INK, 'left');
  text(ctx, view.objective, 30, 103, 12.5, 'rgba(255,246,224,0.85)', 'left');

  // Wind and toggles, top right.
  panel(ctx, width - 196, 14, 180, 74, 12);
  const windKt = Math.round(Math.hypot(view.sortie.wind.x, view.sortie.wind.z) * 1.944);
  const windFrom = headingDeg(Math.atan2(-view.sortie.wind.x, -view.sortie.wind.z));
  text(ctx, `WIND ${String(Math.round(windFrom)).padStart(3, '0')}° / ${windKt} kt`, width - 106, 34, 14, INK);
  text(ctx, view.muted ? 'SOUND OFF · M' : 'SOUND ON · M', width - 106, 56, 12, 'rgba(255,246,224,0.8)');
  text(ctx, `CAMERA ${view.cameraName} · C`, width - 106, 74, 12, 'rgba(255,246,224,0.8)');

  // Centre reticle and flight-path marker.
  const cx = width / 2;
  const cy = height / 2;
  ctx.strokeStyle = 'rgba(255,246,224,0.75)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy);
  ctx.lineTo(cx - 19, cy);
  ctx.moveTo(cx + 19, cy);
  ctx.lineTo(cx + 30, cy);
  ctx.moveTo(cx, cy - 30);
  ctx.lineTo(cx, cy - 19);
  ctx.stroke();
  const fpmY = cy + clamp(-flight.pitch, -0.5, 0.5) * height * 0.32;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, fpmY, 8, 0, Math.PI * 2);
  ctx.moveTo(cx - 22, fpmY);
  ctx.lineTo(cx - 9, fpmY);
  ctx.moveTo(cx + 9, fpmY);
  ctx.lineTo(cx + 22, fpmY);
  ctx.stroke();

  // Next-ring guide arrow at the reticle's shoulder.
  if (view.targetBearing !== null && view.targetDistance !== null) {
    const rel = angleDelta(flight.heading, view.targetBearing);
    const ax = cx + Math.sin(rel) * 92;
    const ay = cy - 86 + (1 - Math.cos(rel)) * 26;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(9, 8);
    ctx.lineTo(0, 3);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    text(ctx, `${(view.targetDistance / 1000).toFixed(1)} km`, ax, ay + 26, 13, AMBER);
  }

  // Bottom-left: fuel, hull, throttle bars.
  const barX = 18;
  const barW = 208;
  const barBase = height - 118;
  panel(ctx, barX - 6, barBase - 24, barW + 12, 132, 12);
  drawBar(ctx, barX, barBase, barW, flight.fuel / 100, 'FUEL',
    flight.fuel < 15 ? '#ff6a55' : '#ffb84d', `${Math.round(flight.fuel)}%`);
  drawBar(ctx, barX, barBase + 40, barW, flight.hull / 100, 'HULL',
    flight.hull < 35 ? '#ff6a55' : '#7dd87d', `${Math.round(flight.hull)}%`);
  drawBar(ctx, barX, barBase + 80, barW, flight.throttle, 'THROTTLE',
    '#6ec3e8', `${Math.round(flight.throttle * 100)}%`);

  // Bottom-centre round gauges: the lit instrument cluster.
  const gr = clamp(height * 0.052, 30, 44);
  const gy = height - gr - 34;
  const spread = gr * 2.45;
  drawGauge(ctx, cx - spread * 1.5, gy, gr, knots / 190, 'KNOTS', String(Math.round(knots)), STALL_SPEED * 1.944 / 190);
  drawGauge(ctx, cx - spread * 0.5, gy, gr, (feet % 1000) / 1000, 'ALT ×1000', String(Math.round(feet / 100) / 10));
  drawGauge(ctx, cx + spread * 0.5, gy, gr, headingDeg(flight.heading) / 360, 'HEADING', String(Math.round(headingDeg(flight.heading))).padStart(3, '0'));
  drawGauge(ctx, cx + spread * 1.5, gy, gr, flight.fuel / 100, 'FUEL', `${Math.round(flight.fuel)}%`, 0.15);

  // Artificial horizon, bottom right.
  const hx = width - 86;
  const hy = height - 86;
  const hr = 52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(flight.bank * 0.9);
  const pitchPx = clamp(flight.pitch, -0.6, 0.6) * hr * 1.5;
  ctx.fillStyle = '#3d6e9e';
  ctx.fillRect(-hr * 1.4, -hr * 1.4 + pitchPx, hr * 2.8, hr * 1.4);
  ctx.fillStyle = '#6e5233';
  ctx.fillRect(-hr * 1.4, pitchPx, hr * 2.8, hr * 1.4);
  ctx.fillStyle = INK;
  ctx.fillRect(-hr * 1.4, pitchPx - 1, hr * 2.8, 2);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx - 26, hy);
  ctx.lineTo(hx - 8, hy);
  ctx.lineTo(hx, hy + 7);
  ctx.lineTo(hx + 8, hy);
  ctx.lineTo(hx + 26, hy);
  ctx.stroke();
  text(ctx, 'HORIZON', hx, hy + hr + 14, 11, 'rgba(255,246,224,0.85)');

  // Warning banner.
  if (flight.warning && Math.floor(flight.time * 2.4) % 2 === 0) {
    const label = flight.warning;
    ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
    const tw = ctx.measureText(label).width + 44;
    panel(ctx, cx - tw / 2, height * 0.2, tw, 46, 12);
    text(ctx, label, cx, height * 0.2 + 24, 26, '#ff7a5c');
  }
  if (view.flash && view.flashUntil > flight.time) {
    text(ctx, view.flash, cx, height * 0.3, 30, AMBER);
  }
}
