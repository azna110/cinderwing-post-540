// main.js — Cinderwing Post: state machine, fixed-step loop, cameras,
// event sounds and flashes. The valley, physics, art and instruments
// live in their own modules; this file conducts them.

import { SORTIES, buildCourse, startPose, gradeFor } from './levels.js';
import { newFlight, stepFlight, finalScore } from './flight.js';
import { Controls } from './input.js';
import { FlightAudio } from './audio.js';
import {
  makeCamera, project, drawSky, drawTerrain, drawObjects, drawRings,
  drawRunway, drawPlaneShadow, Particles,
} from './render.js';
import { drawBiplane, drawCockpit } from './plane-art.js';
import { drawHud } from './hud.js';
import { drawMenu, drawPause, drawCrash, drawDebrief } from './screens.js';
import { requestedShot, shotScene } from './shots.js';
import { clamp, lerp, angleDelta } from './rng.js';
import { RUNWAY, terrainHeight } from './world.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const controls = new Controls(canvas);
const audio = new FlightAudio();
const particles = new Particles();

let width = 1280;
let height = 720;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function loadBest() {
  try {
    return JSON.parse(window.localStorage.getItem('cinderwing-best') || '{}');
  } catch (err) {
    return {};
  }
}
function saveBest(best) {
  try {
    window.localStorage.setItem('cinderwing-best', JSON.stringify(best));
  } catch (err) { /* private mode: bests simply do not persist */ }
}

const game = {
  state: 'menu', // menu | flying | paused | crashed | debrief
  sortieIndex: 0,
  sortie: SORTIES[0],
  rings: buildCourse(SORTIES[0]),
  flight: null,
  cameraMode: 'chase', // chase | close | cockpit
  camHeading: 0,
  camPitch: 0,
  camX: 0, camY: 400, camZ: -2600,
  menuAngle: 0.6,
  menuLayout: null,
  best: loadBest(),
  breakdown: null,
  isBest: false,
  flash: '',
  flashUntil: -1,
  propPhase: 0,
  exhaustTimer: 0,
  shot: requestedShot(),
  shotFrozen: false,
};

function startSortie(index) {
  game.sortieIndex = index;
  game.sortie = SORTIES[index];
  game.rings = buildCourse(game.sortie);
  game.flight = newFlight(game.sortie, startPose());
  game.state = 'flying';
  game.breakdown = null;
  game.isBest = false;
  game.flash = game.sortie.name;
  game.flashUntil = 3.2;
  snapCamera();
  audio.ensure();
  audio.click();
}

function snapCamera() {
  const f = game.flight;
  if (!f) return;
  game.camHeading = f.heading;
  game.camPitch = f.pitch * 0.55 - 0.05;
  game.camX = f.x - Math.sin(f.heading) * 30;
  game.camY = f.y + 10;
  game.camZ = f.z - Math.cos(f.heading) * 30;
}

/** Menu backdrop: the biplane circles the valley on autopilot. */
function menuFlight(time) {
  const a = game.menuAngle;
  const cx = 200;
  const cz = 1700;
  const radius = 1500;
  return {
    x: cx + Math.sin(a) * radius,
    y: 640 + Math.sin(time * 0.24) * 60,
    z: cz + Math.cos(a) * radius,
    heading: a + Math.PI / 2 + Math.PI,
    pitch: 0.01,
    bank: 0.34,
    speed: 54,
    throttle: 0.7,
    fuel: 80, hull: 100, time, sinkRate: 0, agl: 420, warning: '',
    ringIndex: 0, ringsPassed: 0, score: 0, engineOn: true,
  };
}

function objectiveText() {
  const f = game.flight;
  if (!f) return '';
  if (f.ringIndex < game.rings.length) {
    return `thread ring ${f.ringIndex + 1} of ${game.rings.length}`;
  }
  return 'all rings threaded — land on the home strip';
}

function targetInfo() {
  const f = game.flight;
  if (!f) return { bearing: null, distance: null };
  const ring = game.rings[f.ringIndex];
  const tx = ring ? ring.x : RUNWAY.x;
  const tz = ring ? ring.z : RUNWAY.z;
  return {
    bearing: Math.atan2(tx - f.x, tz - f.z),
    distance: Math.hypot(tx - f.x, tz - f.z),
  };
}

function handleEvents() {
  const f = game.flight;
  for (const event of f.events) {
    if (event === 'ring') {
      const ring = game.rings[f.ringIndex - 1];
      if (ring) particles.burst(ring.x, ring.y, ring.z, 42, '#ffd970', 30);
      audio.ringChime(f.lastRingQuality);
      game.flash = f.lastRingQuality > 0.8 ? 'DEAD CENTRE +' + (100 + Math.round(f.lastRingQuality * 60))
        : 'RING THREADED +' + (100 + Math.round(f.lastRingQuality * 60));
      game.flashUntil = f.time + 1.7;
      if (f.ringIndex >= game.rings.length) {
        game.flash = 'ALL RINGS — BRING HER HOME';
        game.flashUntil = f.time + 2.6;
      }
    } else if (event === 'clip') {
      audio.clipClang();
      game.flash = 'CLIPPED THE RING — HULL -9';
      game.flashUntil = f.time + 1.8;
    } else if (event === 'touchdown') {
      audio.touchdownThud(f.sinkRate);
      for (let i = 0; i < 16; i++) {
        particles.spawn(f.x, f.y - 1.6, f.z,
          (i - 8) * 1.6, 2.4, -Math.cos(f.heading) * 7, 1.1, 3.2, 'dust', 2.4);
      }
      if (f.ringIndex >= game.rings.length) {
        game.flash = 'TOUCHDOWN — ROLL HER TO A STOP (B)';
        game.flashUntil = f.time + 2.4;
      }
    } else if (event === 'engine-out') {
      game.flash = 'ENGINE OUT — GLIDE FOR THE STRIP';
      game.flashUntil = f.time + 3;
    } else if (event === 'crash' || event === 'splash') {
      audio.crashBoom();
      for (let i = 0; i < 30; i++) {
        particles.spawn(f.x, f.y + 1, f.z,
          Math.sin(i * 2.4) * 7, 4 + (i % 5), Math.cos(i * 2.4) * 7, 2.6, 4.4, 'smoke', 3);
      }
    }
  }
  if (f.landed && game.state === 'flying') {
    game.breakdown = finalScore(f, game.sortie, game.rings);
    const record = game.best[game.sortie.id];
    game.isBest = !record || game.breakdown.total > record.score;
    if (game.isBest) {
      game.best[game.sortie.id] = {
        score: game.breakdown.total,
        grade: gradeFor(game.breakdown.total, game.sortie),
      };
      saveBest(game.best);
    }
    game.state = 'debrief';
    audio.fanfare();
  }
  if (f.crashed && game.state === 'flying') {
    game.state = 'crashed';
  }
}

function handleActions() {
  for (const action of controls.takeActions()) {
    if (action === 'pointer' || action === 'confirm') audio.ensure();
    if (action === 'mute') {
      audio.ensure();
      audio.toggleMute();
    }
    if (game.state === 'menu') {
      if (action.startsWith('sortie')) startSortie(Number(action.slice(6)) - 1);
      else if (action === 'confirm') startSortie(game.sortieIndex);
    } else if (game.state === 'flying') {
      if (action === 'pause') game.state = 'paused';
      else if (action === 'camera') {
        game.cameraMode = game.cameraMode === 'chase' ? 'close'
          : game.cameraMode === 'close' ? 'cockpit' : 'chase';
      } else if (action === 'restart') startSortie(game.sortieIndex);
    } else if (game.state === 'paused') {
      if (action === 'pause' || action === 'confirm') game.state = 'flying';
      else if (action === 'restart') startSortie(game.sortieIndex);
    } else if (game.state === 'crashed') {
      if (action === 'confirm' || action === 'restart') startSortie(game.sortieIndex);
      else if (action === 'pause') game.state = 'menu';
    } else if (game.state === 'debrief') {
      if (action === 'confirm') startSortie((game.sortieIndex + 1) % SORTIES.length);
      else if (action === 'restart') startSortie(game.sortieIndex);
      else if (action === 'pause') game.state = 'menu';
    }
  }
}

// Clicking a sortie card on the menu starts that sortie.
canvas.addEventListener('pointerdown', (e) => {
  if (game.state !== 'menu' || !game.menuLayout) return;
  const { cardY, cardH, cardW, startX, gap } = game.menuLayout;
  for (let i = 0; i < 3; i++) {
    const x = startX + i * (cardW + gap);
    if (e.clientX >= x && e.clientX <= x + cardW && e.clientY >= cardY && e.clientY <= cardY + cardH) {
      game.sortieIndex = i;
      startSortie(i);
      return;
    }
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (game.state !== 'menu' || !game.menuLayout) return;
  const { cardY, cardH, cardW, startX, gap } = game.menuLayout;
  for (let i = 0; i < 3; i++) {
    const x = startX + i * (cardW + gap);
    if (e.clientX >= x && e.clientX <= x + cardW && e.clientY >= cardY && e.clientY <= cardY + cardH) {
      game.sortieIndex = i;
    }
  }
});

const STEP = 1 / 60;
let accumulator = 0;
let lastStamp = null;
let simTime = 0;

function step(dt) {
  simTime += dt;
  handleActions();
  if (game.state === 'menu') {
    game.menuAngle += dt * 0.045;
    particles.step(dt);
    return;
  }
  if (game.state !== 'flying') {
    particles.step(dt);
    return;
  }
  const f = game.flight;
  const sampled = controls.sample();
  if (controls.wheelThrottle) {
    f.throttle = clamp(f.throttle + controls.wheelThrottle, 0, 1);
    controls.wheelThrottle = 0;
  }
  if (controls.throttleTouch !== null && controls.sliderPointer !== undefined && controls.sliderPointer !== null) {
    f.throttle = controls.throttleTouch;
  }
  stepFlight(f, game.sortie, game.rings, sampled, dt);
  handleEvents();
  game.propPhase += dt * (f.engineOn ? 14 + f.throttle * 46 : 3);
  // Exhaust puffs trail from the cowling when she works hard.
  game.exhaustTimer -= dt;
  if (f.engineOn && f.throttle > 0.45 && game.exhaustTimer <= 0) {
    game.exhaustTimer = 0.07;
    particles.spawn(
      f.x - Math.sin(f.heading) * 4, f.y - 0.7, f.z - Math.cos(f.heading) * 4,
      -Math.sin(f.heading) * 6, 0.6, -Math.cos(f.heading) * 6,
      0.85, 1.5, 'puff', 2.2,
    );
  }
  if (f.hull < 38 && !f.crashed && Math.floor(f.time * 9) % 2 === 0) {
    particles.spawn(f.x, f.y + 0.6, f.z, 0, 2.2, 0, 1.5, 2.6, 'smoke', 2.6);
  }
  particles.step(dt);
  audio.update(f, true);
}

/** Camera for the current state, smoothed so it never fights the pilot. */
function currentCamera(dt) {
  const inMenu = game.state === 'menu';
  const f = inMenu ? menuFlight(simTime) : game.flight;
  const mode = inMenu ? 'chase' : game.cameraMode;
  const dist = mode === 'close' ? 17 : 30;
  const lift = mode === 'close' ? 5 : 7.5;
  const targetHeading = f.heading;
  const targetPitch = mode === 'cockpit' ? f.pitch : f.pitch * 0.55 - 0.115;
  const k = game.shotFrozen ? 1 : 1 - Math.pow(0.0018, dt);
  game.camHeading += angleDelta(game.camHeading, targetHeading) * k;
  game.camPitch = lerp(game.camPitch, targetPitch, k);
  let tx;
  let ty;
  let tz;
  if (mode === 'cockpit') {
    tx = f.x + Math.sin(f.heading) * 2.4;
    ty = f.y + 2.1;
    tz = f.z + Math.cos(f.heading) * 2.4;
    game.camX = tx;
    game.camY = ty;
    game.camZ = tz;
  } else {
    tx = f.x - Math.sin(game.camHeading) * dist;
    ty = f.y + lift - f.pitch * 9;
    tz = f.z - Math.cos(game.camHeading) * dist;
    const groundAtCam = terrainHeight(tx, tz) + 4.5;
    if (ty < groundAtCam) ty = groundAtCam;
    game.camX = lerp(game.camX, tx, k);
    game.camY = lerp(game.camY, ty, k);
    game.camZ = lerp(game.camZ, tz, k);
  }
  const shake = f.buffet ? f.buffet * 0.006 : 0;
  const shakeYaw = Math.sin(simTime * 47) * shake;
  const shakePitch = Math.cos(simTime * 53) * shake;
  return {
    cam: makeCamera(game.camX, game.camY, game.camZ,
      game.camHeading + shakeYaw, game.camPitch + shakePitch, width, height),
    flight: f,
    mode,
  };
}

function render(dt) {
  const { cam, flight: f, mode } = currentCamera(dt);
  const palette = game.sortie.palette;
  drawSky(ctx, cam, palette, simTime);
  drawTerrain(ctx, cam, palette, simTime);
  drawRunway(ctx, cam, palette, simTime, game.state === 'menu' ? null : f, game.sortie.wind);
  drawObjects(ctx, cam, palette, simTime, f.y);
  drawRings(ctx, cam, game.rings, game.state === 'menu' ? 0 : f.ringIndex, simTime);
  if (mode !== 'cockpit') drawPlaneShadow(ctx, cam, f);
  particles.draw(ctx, cam);

  if (mode === 'cockpit' && game.state !== 'menu') {
    drawCockpit(ctx, width, height, f.bank, game.propPhase, f.throttle, simTime);
  } else {
    const planePoint = project(cam, f.x, f.y, f.z);
    if (planePoint) {
      const span = clamp(width * 0.3 * (30 / Math.max(10, planePoint.depth)), 110, width * 0.46);
      const pitchOffset = clamp(-f.pitch * height * 0.1, -40, 46);
      drawBiplane(ctx, planePoint.x, planePoint.y, span, f.bank, pitchOffset,
        game.propPhase, simTime, f.throttle);
    }
  }

  if (game.state === 'menu') {
    game.menuLayout = drawMenu(ctx, width, height, game.sortieIndex, game.best);
    return;
  }
  const target = targetInfo();
  drawHud(ctx, width, height, f, {
    sortie: game.sortie,
    rings: game.rings,
    objective: objectiveText(),
    targetBearing: target.bearing,
    targetDistance: target.distance,
    muted: audio.muted,
    cameraName: mode.toUpperCase(),
    flash: game.flash,
    flashUntil: game.flashUntil,
  });
  if (game.state === 'paused') drawPause(ctx, width, height);
  if (game.state === 'crashed') drawCrash(ctx, width, height, f, game.sortie);
  if (game.state === 'debrief' && game.breakdown) {
    drawDebrief(ctx, width, height, f, game.sortie, game.breakdown, game.isBest);
  }
}

function frame(stamp) {
  if (lastStamp === null) lastStamp = stamp;
  let dt = Math.min(0.1, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  if (!game.shotFrozen) {
    accumulator += dt;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      step(STEP);
      accumulator -= STEP;
      guard++;
    }
    if (guard >= 8) accumulator = 0;
  }
  render(Math.max(dt, STEP));
  if (!game.shot) requestAnimationFrame(frame);
}

/** Park the game in a deterministic screenshot scene, then freeze it. */
function applyShot(name) {
  const sortieIndex = name === 'storm' ? 2 : 0;
  game.sortieIndex = sortieIndex;
  game.sortie = SORTIES[sortieIndex];
  game.rings = buildCourse(game.sortie);
  const scene = shotScene(name, game.rings);
  game.cameraMode = scene.camera;
  if (scene.state === 'menu') {
    game.state = 'menu';
    game.menuAngle = 2.25;
    simTime = 14;
    // Settle the menu camera behind the circling plane.
    const f = menuFlight(simTime);
    game.camHeading = f.heading;
    game.camPitch = -0.04;
    game.camX = f.x - Math.sin(f.heading) * 30;
    game.camY = f.y + 10.5;
    game.camZ = f.z - Math.cos(f.heading) * 30;
  } else {
    game.flight = newFlight(game.sortie, scene.pose);
    for (let i = 0; i < scene.passed && i < game.rings.length; i++) {
      game.rings[i].passed = true;
      game.rings[i].quality = 0.8;
    }
    game.flight.ringIndex = Math.min(scene.passed, game.rings.length);
    game.flight.ringsPassed = game.flight.ringIndex;
    game.flight.score = game.flight.ringIndex * 148;
    if (scene.fuel !== null) game.flight.fuel = scene.fuel;
    if (scene.hull !== null) game.flight.hull = scene.hull;
    game.flight.time = 96;
    game.state = 'flying';
    game.flash = '';
    game.flashUntil = -1;
    snapCamera();
    // A half second of honest simulation so puffs and buffet settle.
    for (let i = 0; i < 30; i++) {
      stepFlight(game.flight, game.sortie, game.rings,
        { pitchIn: 0, bankIn: 0, throttleIn: 0, brake: false }, STEP);
      game.propPhase += STEP * 52;
      simTime += STEP;
    }
    game.flight.events.length = 0;
    snapCamera();
  }
  game.shotFrozen = true;
  render(STEP);
  window.__shotReady = true;
}

if (game.shot) {
  applyShot(game.shot);
} else {
  requestAnimationFrame(frame);
}
