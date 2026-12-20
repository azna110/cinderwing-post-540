// input.js — keyboard, mouse-drag and touch controls, unified into the
// four analogue channels the flight model reads, plus discrete actions.

import { clamp } from './rng.js';

export class Controls {
  constructor(canvas) {
    this.keys = new Set();
    this.drag = null; // {x, y} pointer anchor while steering with mouse/touch
    this.steer = { x: 0, y: 0 };
    this.throttleTouch = null; // 0..1 from the on-screen slider
    this.invertPitch = false;
    this.actions = []; // queued discrete actions: pause, mute, camera, confirm...
    this.canvas = canvas;
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (k === 'p' || k === 'escape') this.actions.push('pause');
      if (k === 'm') this.actions.push('mute');
      if (k === 'c') this.actions.push('camera');
      if (k === 'r') this.actions.push('restart');
      if (k === 'i') this.invertPitch = !this.invertPitch;
      if (k === 'enter' || k === ' ') this.actions.push('confirm');
      if (k >= '1' && k <= '3') this.actions.push('sortie' + k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.drag = null;
      this.steer.x = 0;
      this.steer.y = 0;
    });

    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      const rect = c.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      if (e.pointerType === 'touch' && nx > 0.84) {
        this.throttleTouch = clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1);
        this.sliderPointer = e.pointerId;
      } else {
        this.drag = { x: e.clientX, y: e.clientY };
        this.actions.push('pointer');
      }
    });
    c.addEventListener('pointermove', (e) => {
      const rect = c.getBoundingClientRect();
      if (this.sliderPointer === e.pointerId) {
        this.throttleTouch = clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1);
      } else if (this.drag) {
        this.steer.x = clamp((e.clientX - this.drag.x) / 150, -1, 1);
        this.steer.y = clamp((e.clientY - this.drag.y) / 150, -1, 1);
      }
    });
    const release = (e) => {
      if (this.sliderPointer === e.pointerId) this.sliderPointer = null;
      if (this.drag) {
        this.drag = null;
        this.steer.x = 0;
        this.steer.y = 0;
      }
    };
    c.addEventListener('pointerup', release);
    c.addEventListener('pointercancel', release);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheelThrottle = clamp((this.wheelThrottle || 0) - Math.sign(e.deltaY) * 0.09, -1, 1);
    }, { passive: false });
  }

  /** Sample the analogue channels for this simulation step. */
  sample() {
    const k = this.keys;
    let bankIn = 0;
    let pitchIn = 0;
    let throttleIn = 0;
    if (k.has('a') || k.has('arrowleft')) bankIn -= 1;
    if (k.has('d') || k.has('arrowright')) bankIn += 1;
    if (k.has('arrowup')) pitchIn += 1;
    if (k.has('arrowdown')) pitchIn -= 1;
    if (k.has('w')) throttleIn += 1;
    if (k.has('s')) throttleIn -= 1;
    // Mouse/touch drag: pull down to climb, like a stick, unless inverted.
    bankIn += this.steer.x;
    pitchIn += this.invertPitch ? -this.steer.y : this.steer.y;
    if (this.invertPitch && (k.has('arrowup') || k.has('arrowdown'))) pitchIn *= -1;
    return {
      bankIn: clamp(bankIn, -1, 1),
      pitchIn: clamp(pitchIn, -1, 1),
      throttleIn: clamp(throttleIn, -1, 1),
      brake: k.has('b') || k.has(' '),
    };
  }

  /** Drain queued discrete actions. */
  takeActions() {
    const out = this.actions;
    this.actions = [];
    return out;
  }
}
