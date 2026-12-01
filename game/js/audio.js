// EMBERFALL — audio: tiny WebAudio synth, no files, no network. Every
// sound is one oscillator burst so the game stays fully offline and silent
// until the player first interacts (browsers demand a gesture).
'use strict';

const AudioSys = {
  ctx: null,
  enabled: true,

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch (e) {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  tone(freq, dur, type, vol, slideTo) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol || 0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  },

  chop() { this.tone(190, 0.09, 'square', 0.10, 90); },
  mine() { this.tone(320, 0.08, 'square', 0.09, 140); this.tone(520, 0.06, 'triangle', 0.06, 260); },
  pickup() { this.tone(660, 0.08, 'sine', 0.10, 880); },
  swing() { this.tone(300, 0.12, 'sawtooth', 0.05, 120); },
  craft() { this.tone(440, 0.1, 'triangle', 0.11); this.tone(587, 0.14, 'triangle', 0.11); },
  cook() { this.tone(392, 0.12, 'sine', 0.10, 523); this.tone(523, 0.16, 'sine', 0.09, 659); },
  eat() { this.tone(520, 0.09, 'sine', 0.10, 700); },
  hurt() { this.tone(140, 0.22, 'sawtooth', 0.14, 60); },
  wolfDie() { this.tone(220, 0.25, 'sawtooth', 0.10, 50); },
  deny() { this.tone(160, 0.12, 'square', 0.08, 120); },
  gameOver() {
    this.tone(220, 0.5, 'sawtooth', 0.12, 110);
    this.tone(165, 0.8, 'sawtooth', 0.10, 82);
  },
  dayChime() { this.tone(523, 0.15, 'sine', 0.09); this.tone(659, 0.2, 'sine', 0.09); },
  howl() {
    // A rising-then-falling wolf howl, two detuned sines, kept quiet so it
    // warns rather than startles.
    this.tone(420, 0.9, 'sine', 0.05, 640);
    this.tone(426, 0.9, 'sine', 0.04, 620);
  },
};
