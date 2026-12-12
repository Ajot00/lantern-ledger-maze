// audio.js — every sound is synthesized with WebAudio: soft steps, the thud
// of a dead end, chalk scratching stone, a brass key, a gate grinding open,
// the sentry's snuff, and the little bell when the exit gate closes.
// No audio files, no network. The context starts on the first input.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain = 0.15, filterFreq = 800, delay = 0) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const env = this.ctx.createGain();
    env.gain.value = gain;
    src.connect(filter).connect(env).connect(this.master);
    src.start(t0);
  }

  step(flooded) {
    if (flooded) this.noise(0.09, 0.05, 500);
    else this.noise(0.05, 0.035, 1200);
  }

  bump() {
    // The dead-end thud: low, short, felt more than heard.
    this.tone(72, 0.16, 'sine', 0.35, 48);
    this.noise(0.08, 0.08, 300);
  }

  chalk() {
    this.noise(0.18, 0.1, 2600);
    this.noise(0.12, 0.07, 3200, 0.09);
  }

  keyPickup() {
    this.tone(1318, 0.12, 'triangle', 0.18);
    this.tone(1975, 0.2, 'triangle', 0.16, null, 0.08);
  }

  gateOpen() {
    this.tone(196, 0.5, 'sawtooth', 0.06, 147);
    this.noise(0.45, 0.06, 420);
    this.tone(784, 0.25, 'triangle', 0.12, null, 0.35);
  }

  flask() {
    this.tone(523, 0.14, 'sine', 0.16, 784);
    this.tone(1046, 0.22, 'sine', 0.12, null, 0.1);
  }

  compass() {
    this.tone(880, 0.35, 'sine', 0.1, 1320);
  }

  snuff() {
    // The sentry catches you: a hiss, a drop, the lantern sputtering.
    this.noise(0.4, 0.22, 900);
    this.tone(392, 0.45, 'triangle', 0.2, 98);
    this.tone(1568, 0.08, 'square', 0.04, null, 0.05);
    this.tone(1174, 0.08, 'square', 0.04, null, 0.16);
  }

  warn() {
    this.tone(1046, 0.1, 'square', 0.05);
    this.tone(1046, 0.1, 'square', 0.05, null, 0.16);
  }

  win() {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.16, null, i * 0.11));
    this.tone(2093, 0.7, 'sine', 0.08, null, 0.55);
  }

  lose() {
    this.tone(330, 0.6, 'triangle', 0.16, 165);
    this.tone(220, 0.9, 'triangle', 0.14, 110, 0.25);
  }
}
