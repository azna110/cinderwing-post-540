// plane-art.js — the Cinderwing herself: a cream-and-cinder-red mail
// biplane drawn from the chase camera, banking with the flight model,
// prop blurred, scarf streaming. Cockpit mode shows nose, prop and coaming.

import { clamp } from './rng.js';

const RED = '#b83a2e';
const RED_DARK = '#8e2a20';
const CREAM = '#f3e5c8';
const CREAM_DARK = '#d9c49a';
const WOOD = '#7a5230';
const METAL = '#3c3f47';

/**
 * Draw the biplane centred at (x, y) with wingspan `span` pixels.
 * bank rolls the whole airframe; pitchOffset slides her in the frame;
 * propPhase spins the propeller blur; time flutters the scarf.
 */
export function drawBiplane(ctx, x, y, span, bank, pitchOffset, propPhase, time, throttle) {
  const u = span / 100; // one unit = 1% of wingspan
  ctx.save();
  ctx.translate(x, y + pitchOffset);
  ctx.rotate(-bank * 0.82);

  // Tail feathers first (nearest the chase camera, drawn largest).
  ctx.fillStyle = RED;
  ctx.beginPath(); // horizontal stabiliser
  ctx.moveTo(-21 * u, 13 * u);
  ctx.lineTo(21 * u, 13 * u);
  ctx.lineTo(17 * u, 18.5 * u);
  ctx.lineTo(-17 * u, 18.5 * u);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.fillRect(-21 * u, 13 * u, 5.5 * u, 4.6 * u);
  ctx.fillRect(15.5 * u, 13 * u, 5.5 * u, 4.6 * u);
  ctx.fillStyle = RED_DARK; // fin and rudder
  ctx.beginPath();
  ctx.moveTo(-2.2 * u, 15 * u);
  ctx.quadraticCurveTo(-2.6 * u, 2 * u, 0.5 * u, 0.5 * u);
  ctx.quadraticCurveTo(4.4 * u, 3 * u, 4.2 * u, 15 * u);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(1 * u, 8 * u, 2.5 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(1 * u, 8 * u, 1.35 * u, 0, Math.PI * 2);
  ctx.fill();

  // Fuselage: tapered body running away from the camera to the engine.
  const body = ctx.createLinearGradient(0, -16 * u, 0, 16 * u);
  body.addColorStop(0, RED);
  body.addColorStop(0.55, '#c94a38');
  body.addColorStop(1, RED_DARK);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-4.6 * u, 15 * u);
  ctx.quadraticCurveTo(-6.4 * u, 2 * u, -5.2 * u, -6 * u);
  ctx.quadraticCurveTo(-4.4 * u, -13 * u, 0, -14.5 * u);
  ctx.quadraticCurveTo(4.4 * u, -13 * u, 5.2 * u, -6 * u);
  ctx.quadraticCurveTo(6.4 * u, 2 * u, 4.6 * u, 15 * u);
  ctx.quadraticCurveTo(0, 17.5 * u, -4.6 * u, 15 * u);
  ctx.closePath();
  ctx.fill();
  // Cream cheatline along the flank.
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 1.5 * u;
  ctx.beginPath();
  ctx.moveTo(-5.6 * u, 4 * u);
  ctx.quadraticCurveTo(-4.8 * u, -6 * u, -2.4 * u, -12.4 * u);
  ctx.moveTo(5.6 * u, 4 * u);
  ctx.quadraticCurveTo(4.8 * u, -6 * u, 2.4 * u, -12.4 * u);
  ctx.stroke();

  // Lower wing, then struts, then the upper wing with its roundels.
  drawWing(ctx, u, 47, 4.5, 8.5, RED, CREAM);
  ctx.strokeStyle = WOOD;
  ctx.lineWidth = 1.15 * u;
  for (const sx of [-30, -14, 14, 30]) {
    ctx.beginPath();
    ctx.moveTo(sx * u, 6.5 * u);
    ctx.lineTo(sx * 1.06 * u, -8.5 * u);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx * u, 6.5 * u);
    ctx.lineTo((sx + (sx < 0 ? 7 : -7)) * u, -8.5 * u);
    ctx.stroke();
  }
  // Cabane struts to the fuselage.
  ctx.beginPath();
  ctx.moveTo(-4 * u, -4 * u);
  ctx.lineTo(-9 * u, -10 * u);
  ctx.moveTo(4 * u, -4 * u);
  ctx.lineTo(9 * u, -10 * u);
  ctx.stroke();
  drawWing(ctx, u, 50, -13.5, 9.5, RED, CREAM);
  for (const sx of [-36, 36]) {
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.ellipse(sx * u, -9.2 * u, 6.4 * u, 2.7 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#31517d';
    ctx.beginPath();
    ctx.ellipse(sx * u, -9.2 * u, 4.4 * u, 1.85 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.ellipse(sx * u, -9.2 * u, 2.1 * u, 0.95 * u, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cockpit coaming, pilot, goggles and the famous scarf.
  ctx.fillStyle = WOOD;
  ctx.beginPath();
  ctx.ellipse(0, -3.4 * u, 4.3 * u, 3.1 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c2118';
  ctx.beginPath();
  ctx.ellipse(0, -3.8 * u, 3.5 * u, 2.4 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  const scarfWave = Math.sin(time * 9) * 1.6 * u;
  ctx.strokeStyle = '#e8a33d';
  ctx.lineWidth = 2.3 * u;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(1.6 * u, -6.4 * u);
  ctx.quadraticCurveTo(6.5 * u, -4.6 * u + scarfWave, 11.5 * u, -1.5 * u + scarfWave * 1.7);
  ctx.stroke();
  ctx.fillStyle = '#6e4a2f'; // leather helmet
  ctx.beginPath();
  ctx.arc(0, -7 * u, 3.1 * u, Math.PI, 0);
  ctx.quadraticCurveTo(3.1 * u, -4.6 * u, 0, -4.6 * u);
  ctx.quadraticCurveTo(-3.1 * u, -4.6 * u, -3.1 * u, -7 * u);
  ctx.fill();
  ctx.fillStyle = '#e8b98d'; // face
  ctx.beginPath();
  ctx.arc(0, -6.2 * u, 2.35 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = METAL; // goggle strap and lenses
  ctx.fillRect(-3 * u, -7.6 * u, 6 * u, 1.1 * u);
  ctx.fillStyle = '#bfe3ea';
  ctx.beginPath();
  ctx.ellipse(-1.35 * u, -7 * u, 1.25 * u, 0.95 * u, 0, 0, Math.PI * 2);
  ctx.ellipse(1.35 * u, -7 * u, 1.25 * u, 0.95 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mail sacks strapped behind the cockpit.
  ctx.fillStyle = '#a98a5f';
  ctx.beginPath();
  ctx.ellipse(-3.4 * u, 3.4 * u, 2.9 * u, 3.6 * u, 0.25, 0, Math.PI * 2);
  ctx.ellipse(3.4 * u, 3.4 * u, 2.9 * u, 3.6 * u, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7d6540';
  ctx.lineWidth = 0.8 * u;
  ctx.beginPath();
  ctx.moveTo(-5.6 * u, 1.6 * u);
  ctx.lineTo(-1.4 * u, 5.4 * u);
  ctx.moveTo(5.6 * u, 1.6 * u);
  ctx.lineTo(1.4 * u, 5.4 * u);
  ctx.stroke();

  // Landing gear: V legs, axle and spatted wheels.
  ctx.strokeStyle = METAL;
  ctx.lineWidth = 1.5 * u;
  ctx.beginPath();
  ctx.moveTo(-4.4 * u, 5 * u);
  ctx.lineTo(-11 * u, 15.5 * u);
  ctx.moveTo(4.4 * u, 5 * u);
  ctx.lineTo(11 * u, 15.5 * u);
  ctx.moveTo(-11 * u, 15.5 * u);
  ctx.lineTo(11 * u, 15.5 * u);
  ctx.stroke();
  for (const sx of [-11.5, 11.5]) {
    ctx.fillStyle = '#26262c';
    ctx.beginPath();
    ctx.ellipse(sx * u, 17.5 * u, 2.6 * u, 3.6 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CREAM_DARK;
    ctx.beginPath();
    ctx.ellipse(sx * u, 17.5 * u, 1.15 * u, 1.6 * u, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Engine cowling and the blurred propeller disc ahead of everything.
  ctx.fillStyle = METAL;
  ctx.beginPath();
  ctx.ellipse(0, -14.8 * u, 4.7 * u, 2.6 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  const blurAlpha = 0.1 + throttle * 0.16;
  ctx.fillStyle = `rgba(230,222,205,${blurAlpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(0, -15.6 * u, 16.5 * u, 4.4 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(0, -15.6 * u);
  ctx.scale(1, 0.27);
  ctx.rotate(propPhase);
  ctx.fillStyle = 'rgba(90,60,35,0.85)';
  for (const dir of [0, Math.PI]) {
    ctx.save();
    ctx.rotate(dir);
    ctx.beginPath();
    ctx.ellipse(9.5 * u, 0, 7.6 * u, 2.1 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = '#c9a24d';
  ctx.beginPath();
  ctx.arc(0, -15.6 * u, 1.7 * u, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawWing(ctx, u, halfSpan, topY, chord, main, tip) {
  const grad = ctx.createLinearGradient(0, topY * u, 0, (topY + chord) * u);
  grad.addColorStop(0, '#cd5240');
  grad.addColorStop(1, main);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-halfSpan * u, (topY + chord * 0.32) * u);
  ctx.quadraticCurveTo(-halfSpan * u, topY * u, (-halfSpan + 6) * u, topY * u);
  ctx.lineTo((halfSpan - 6) * u, topY * u);
  ctx.quadraticCurveTo(halfSpan * u, topY * u, halfSpan * u, (topY + chord * 0.32) * u);
  ctx.quadraticCurveTo(halfSpan * u, (topY + chord) * u, (halfSpan - 8) * u, (topY + chord) * u);
  ctx.lineTo((-halfSpan + 8) * u, (topY + chord) * u);
  ctx.quadraticCurveTo(-halfSpan * u, (topY + chord) * u, -halfSpan * u, (topY + chord * 0.32) * u);
  ctx.closePath();
  ctx.fill();
  // Cream tips and rib stitching.
  ctx.fillStyle = tip;
  ctx.fillRect(-halfSpan * u, (topY + chord * 0.18) * u, 7 * u, chord * 0.64 * u);
  ctx.fillRect((halfSpan - 7) * u, (topY + chord * 0.18) * u, 7 * u, chord * 0.64 * u);
  ctx.strokeStyle = 'rgba(90,30,20,0.35)';
  ctx.lineWidth = 0.55 * u;
  for (let rx = -halfSpan + 10; rx < halfSpan - 6; rx += 7) {
    ctx.beginPath();
    ctx.moveTo(rx * u, (topY + 0.7) * u);
    ctx.lineTo(rx * u, (topY + chord - 0.7) * u);
    ctx.stroke();
  }
}

/**
 * Cockpit view: nose and cowling low in frame, prop disc ahead, wing
 * roots at the edges and a lit instrument coaming along the bottom.
 */
export function drawCockpit(ctx, width, height, bank, propPhase, throttle, time) {
  const cx = width / 2;
  ctx.save();
  ctx.translate(cx, height);
  ctx.rotate(-bank * 0.55);
  ctx.translate(-cx, -height);

  // Wing roots sweeping in from both lower corners.
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(cx + side * width * 0.5, height, cx, height * 0.72);
    grad.addColorStop(0, RED_DARK);
    grad.addColorStop(1, RED);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx + side * width * 0.56, height * 1.02);
    ctx.lineTo(cx + side * width * 0.13, height * 0.8);
    ctx.lineTo(cx + side * width * 0.1, height * 0.9);
    ctx.lineTo(cx + side * width * 0.5, height * 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,30,20,0.4)';
    ctx.lineWidth = 2;
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      ctx.beginPath();
      ctx.moveTo(cx + side * width * (0.56 - 0.43 * t), height * (1.02 - 0.22 * t));
      ctx.lineTo(cx + side * width * (0.5 - 0.4 * t), height * (1.1 - 0.2 * t));
      ctx.stroke();
    }
  }

  // Nose cowling with exhaust stubs.
  const nose = ctx.createLinearGradient(0, height * 0.66, 0, height);
  nose.addColorStop(0, '#c94a38');
  nose.addColorStop(1, RED_DARK);
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.085, height);
  ctx.quadraticCurveTo(cx - width * 0.075, height * 0.72, cx, height * 0.7);
  ctx.quadraticCurveTo(cx + width * 0.075, height * 0.72, cx + width * 0.085, height);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = METAL;
  ctx.beginPath();
  ctx.ellipse(cx, height * 0.715, width * 0.052, height * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#55565e';
    ctx.fillRect(cx + side * width * 0.062 - 3, height * 0.79, 7, height * 0.05);
  }

  // Propeller disc and blades.
  const propY = height * 0.665;
  ctx.fillStyle = `rgba(235,226,208,${(0.07 + throttle * 0.11).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(cx, propY, width * 0.165, height * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, propY);
  ctx.rotate(propPhase);
  ctx.fillStyle = 'rgba(96,64,36,0.55)';
  for (const dir of [0, Math.PI]) {
    ctx.save();
    ctx.rotate(dir);
    ctx.beginPath();
    ctx.ellipse(0, -height * 0.145, width * 0.011, height * 0.125, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = '#c9a24d';
  ctx.beginPath();
  ctx.arc(cx, propY, height * 0.02, 0, Math.PI * 2);
  ctx.fill();

  // Gunsight ring on the coaming.
  ctx.strokeStyle = 'rgba(30,28,34,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, height * 0.6, height * 0.045, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - height * 0.045, height * 0.6);
  ctx.lineTo(cx + height * 0.045, height * 0.6);
  ctx.moveTo(cx, height * 0.555);
  ctx.lineTo(cx, height * 0.645);
  ctx.stroke();
  ctx.restore();

  // Instrument coaming panel (drawn level; the gauges live in hud.js).
  const panelY = height * 0.865;
  const panel = ctx.createLinearGradient(0, panelY, 0, height);
  panel.addColorStop(0, '#4a3626');
  panel.addColorStop(0.12, '#2e2118');
  panel.addColorStop(1, '#1d150f');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, panelY + height * 0.03);
  ctx.quadraticCurveTo(cx, panelY - height * 0.035, width, panelY + height * 0.03);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,110,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelY + height * 0.03);
  ctx.quadraticCurveTo(cx, panelY - height * 0.035, width, panelY + height * 0.03);
  ctx.stroke();
  return panelY;
}

export { clamp };
