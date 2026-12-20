// screens.js — title menu over the living valley, pause card, crash
// report and the debrief ledger with the score broken into its parts.

import { SORTIES, gradeFor } from './levels.js';

const INK = '#fff6e0';
const AMBER = '#ffc94d';

function panel(ctx, x, y, w, h, r = 16, alpha = 0.66) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = `rgba(22,16,36,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'center', weight = 'bold') {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10,6,18,0.7)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, color, lineHeight) {
  ctx.font = `${size}px "Trebuchet MS", Verdana, sans-serif`;
  const words = str.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, ly, size, color, 'center', 'normal');
      line = word;
      ly += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) text(ctx, line, x, ly, size, color, 'center', 'normal');
  return ly;
}

/** Title screen: name, story, three sortie cards, controls. */
export function drawMenu(ctx, width, height, selected, best) {
  const cx = width / 2;
  // Soft vignette so type sits calmly over the dawn.
  const vig = ctx.createRadialGradient(cx, height * 0.42, height * 0.2, cx, height * 0.5, height * 0.95);
  vig.addColorStop(0, 'rgba(20,12,34,0.05)');
  vig.addColorStop(1, 'rgba(20,12,34,0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  text(ctx, 'CINDERWING POST', cx, height * 0.13, Math.min(76, width * 0.062), AMBER);
  text(ctx, 'the dawn mail run over Pine Valley', cx, height * 0.13 + 52, 21, INK, 'center', 'normal');
  wrap(ctx,
    'Thread the delivery rings, mind your fuel and hull, and grease the landing on the home strip. ' +
    'Throttle and turn discipline keep her alive; the valley does the rest.',
    cx, height * 0.13 + 92, Math.min(760, width * 0.8), 16.5, 'rgba(255,246,224,0.92)', 23);

  // Sortie cards.
  const cardW = Math.min(330, width * 0.29);
  const cardH = 168;
  const gap = 22;
  const totalW = cardW * 3 + gap * 2;
  const startX = cx - totalW / 2;
  const cardY = height * 0.44;
  SORTIES.forEach((sortie, i) => {
    const x = startX + i * (cardW + gap);
    const isSel = i === selected;
    panel(ctx, x, cardY, cardW, cardH, 16, isSel ? 0.82 : 0.6);
    if (isSel) {
      ctx.beginPath();
      ctx.roundRect(x - 3, cardY - 3, cardW + 6, cardH + 6, 19);
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    text(ctx, sortie.name, x + cardW / 2, cardY + 30, 18, isSel ? AMBER : INK);
    wrap(ctx, sortie.brief, x + cardW / 2, cardY + 66, cardW - 36, 13.5, 'rgba(255,246,224,0.9)', 19);
    const windKt = Math.round(Math.hypot(sortie.wind.x, sortie.wind.z) * 1.944);
    text(ctx, `${sortie.rings} rings · fuel ${sortie.fuel}% · wind ${windKt} kt`,
      x + cardW / 2, cardY + cardH - 44, 13, 'rgba(255,246,224,0.85)');
    const record = best[sortie.id];
    text(ctx, record ? `best ${record.score} · grade ${record.grade}` : 'not yet flown',
      x + cardW / 2, cardY + cardH - 20, 13, record ? '#9fe8a8' : 'rgba(255,246,224,0.6)');
    text(ctx, `press ${i + 1}`, x + cardW / 2, cardY - 16, 12.5, 'rgba(255,246,224,0.75)');
  });

  panel(ctx, cx - Math.min(470, width * 0.44), height * 0.44 + cardH + 26, Math.min(940, width * 0.88), 104, 14, 0.55);
  const cy = height * 0.44 + cardH + 52;
  text(ctx, '← → or A/D bank · ↑ ↓ pitch · W/S throttle · drag mouse to steer · wheel = throttle',
    cx, cy, 15.5, INK);
  text(ctx, 'B brake on the roll · C camera · P pause · M mute · I invert pitch · R restart',
    cx, cy + 27, 15.5, 'rgba(255,246,224,0.9)');
  text(ctx, 'ENTER or click a card to fly', cx, cy + 58, 17, AMBER);
  return { cardY, cardH, cardW, startX, gap };
}

export function drawPause(ctx, width, height) {
  ctx.fillStyle = 'rgba(16,10,28,0.55)';
  ctx.fillRect(0, 0, width, height);
  const cx = width / 2;
  panel(ctx, cx - 250, height / 2 - 130, 500, 260, 18, 0.85);
  text(ctx, 'PAUSED', cx, height / 2 - 84, 40, AMBER);
  text(ctx, 'The mail waits. So does the valley.', cx, height / 2 - 40, 16, INK, 'center', 'normal');
  text(ctx, 'P or ESC — resume', cx, height / 2 + 6, 17, INK);
  text(ctx, 'R — restart this sortie', cx, height / 2 + 38, 17, INK);
  text(ctx, 'M — sound on/off', cx, height / 2 + 70, 17, INK);
}

export function drawCrash(ctx, width, height, flight, sortie) {
  ctx.fillStyle = 'rgba(30,10,16,0.45)';
  ctx.fillRect(0, 0, width, height);
  const cx = width / 2;
  panel(ctx, cx - 320, height / 2 - 150, 640, 300, 18, 0.88);
  text(ctx, 'DOWN IN THE VALLEY', cx, height / 2 - 104, 36, '#ff8a6a');
  wrap(ctx, flight.crashReason || 'She is down.', cx, height / 2 - 58, 540, 17, INK, 24);
  text(ctx, `${sortie.name} · rings threaded clean: ${flight.ringsPassed}`,
    cx, height / 2 - 2, 15.5, 'rgba(255,246,224,0.9)');
  text(ctx, `score held at ${flight.score} · hull ${Math.round(flight.hull)}% · fuel ${Math.round(flight.fuel)}%`,
    cx, height / 2 + 28, 15.5, 'rgba(255,246,224,0.9)');
  text(ctx, 'ENTER or R — fly it again', cx, height / 2 + 82, 18, AMBER);
  text(ctx, 'ESC — back to the hangar menu', cx, height / 2 + 112, 15, 'rgba(255,246,224,0.85)');
}

/** Debrief ledger after a landing at home. */
export function drawDebrief(ctx, width, height, flight, sortie, breakdown, isBest) {
  ctx.fillStyle = 'rgba(14,20,30,0.42)';
  ctx.fillRect(0, 0, width, height);
  const cx = width / 2;
  panel(ctx, cx - 300, height / 2 - 238, 600, 476, 18, 0.9);
  const grade = gradeFor(breakdown.total, sortie);
  text(ctx, 'MAIL DELIVERED', cx, height / 2 - 196, 38, AMBER);
  text(ctx, sortie.name, cx, height / 2 - 156, 17, INK, 'center', 'normal');
  // Grade medallion.
  ctx.beginPath();
  ctx.arc(cx, height / 2 - 96, 40, 0, Math.PI * 2);
  ctx.fillStyle = grade === 'S' ? '#ffc94d' : grade === 'A' ? '#9fe8a8' : '#7fb6d9';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,224,0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, grade, cx, height / 2 - 94, 44, '#241a12');
  const rows = [
    ['Delivery rings', breakdown.rings],
    ['Course complete bonus', breakdown.complete],
    ['Landing smoothness', breakdown.landing],
    ['Time bonus', breakdown.timeBonus],
    ['Fuel remaining', breakdown.fuelBonus],
    ['Hull intact', breakdown.hullBonus],
  ];
  let ry = height / 2 - 34;
  for (const [label, value] of rows) {
    text(ctx, label, cx - 210, ry, 16, 'rgba(255,246,224,0.92)', 'left', 'normal');
    text(ctx, String(value), cx + 210, ry, 16, INK, 'right');
    ry += 30;
  }
  ctx.strokeStyle = 'rgba(255,205,130,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 210, ry - 8);
  ctx.lineTo(cx + 210, ry - 8);
  ctx.stroke();
  text(ctx, 'TOTAL', cx - 210, ry + 16, 20, AMBER, 'left');
  text(ctx, String(breakdown.total), cx + 210, ry + 16, 24, AMBER, 'right');
  if (isBest) text(ctx, 'a new best for this sortie', cx, ry + 50, 15, '#9fe8a8');
  const mins = Math.floor(flight.time / 60);
  const secs = Math.floor(flight.time % 60);
  text(ctx, `airborne ${mins}:${String(secs).padStart(2, '0')} · touchdown ${Math.abs(flight.touchdownSink).toFixed(1)} m/s sink`,
    cx, ry + 78, 14, 'rgba(255,246,224,0.85)', 'center', 'normal');
  text(ctx, 'ENTER — next sortie · R — fly again · ESC — menu', cx, height / 2 + 216, 16, AMBER);
}
