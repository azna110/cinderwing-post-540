// audio.js — every sound is synthesised: a puttering engine whose pitch
// follows the throttle, wind that rises with airspeed, ring chimes, the
// thud of arrival. No audio files, nothing loaded. M mutes everything.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.started = false;
  }

  /** Create the context on the first user gesture (browser policy). */
  ensure() {
    if (this.ctx || typeof window === 'undefined' || !window.AudioContext) return;
    try {
      const ctx = new window.AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(ctx.destination);

      // Engine: two detuned saws through a lowpass, amplitude putter by LFO.
      this.engineOsc = ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc2 = ctx.createOscillator();
      this.engineOsc2.type = 'square';
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      const putter = ctx.createOscillator();
      putter.type = 'sine';
      putter.frequency.value = 13;
      const putterGain = ctx.createGain();
      putterGain.gain.value = 0.35;
      putter.connect(putterGain);
      putterGain.connect(this.engineGain.gain);
      this.engineOsc.connect(engineFilter);
      this.engineOsc2.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
      this.engineOsc2.start();
      putter.start();
      this.putter = putter;

      // Wind: looped filtered noise, gain follows airspeed.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      let noiseState = 987654321;
      for (let i = 0; i < len; i++) {
        noiseState = (Math.imul(noiseState, 1103515245) + 12345) >>> 0;
        const white = (noiseState / 4294967296) * 2 - 1;
        last = last * 0.72 + white * 0.28;
        data[i] = last * 2.4;
      }
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 700;
      windFilter.Q.value = 0.6;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      windSrc.start();
      this.windFilter = windFilter;
      this.started = true;
    } catch (err) {
      this.ctx = null; // audio is decoration; never break the game for it
    }
  }

  /** Per-frame engine and wind update from the flight state. */
  update(flight, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flight.engineOn && flying ? 0.25 + flight.throttle * 0.75 : 0;
    const freq = 46 + rpm * 92;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(freq * 0.5 + 2, t, 0.08);
    this.putter.frequency.setTargetAtTime(9 + rpm * 17, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying && flight.engineOn ? 0.055 + rpm * 0.05 : 0, t, 0.12);
    const wind = flying ? Math.min(0.16, Math.max(0, (flight.speed - 22) / 420)) : 0;
    this.windGain.gain.setTargetAtTime(wind, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(480 + flight.speed * 9, t, 0.2);
  }

  tone(freq, dur, type = 'sine', gain = 0.14, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const start = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  /** A clean ring: two bright notes, higher the more centred the pass. */
  ringChime(quality) {
    const base = 660 + quality * 330;
    this.tone(base, 0.5, 'sine', 0.16);
    this.tone(base * 1.5, 0.65, 'sine', 0.12, 0.09);
    if (quality > 0.8) this.tone(base * 2, 0.8, 'triangle', 0.1, 0.18);
  }

  clipClang() {
    this.tone(190, 0.35, 'square', 0.12, 0, 90);
    this.tone(1240, 0.18, 'triangle', 0.06);
  }

  touchdownThud(sink) {
    this.tone(72, 0.4, 'sine', Math.min(0.3, 0.1 + Math.abs(sink) * 0.03), 0, 38);
  }

  crashBoom() {
    this.tone(58, 1.1, 'sawtooth', 0.28, 0, 26);
    this.tone(140, 0.7, 'square', 0.12, 0.02, 40);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.13, i * 0.14));
  }

  click() {
    this.tone(880, 0.07, 'triangle', 0.06);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }
}
