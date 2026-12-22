// Procedural WebAudio: engine hum tied to speed, countdown beeps, pickup / boost /
// hit / spin / finish jingle. No assets. Starts on first user gesture; M toggles mute.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.engine = null; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: sawtooth + sub sine through a lowpass, pitch follows player speed.
    this.engOsc = this.ctx.createOscillator(); this.engOsc.type = 'sawtooth';
    this.engSub = this.ctx.createOscillator(); this.engSub.type = 'sine';
    this.engFilter = this.ctx.createBiquadFilter(); this.engFilter.type = 'lowpass'; this.engFilter.frequency.value = 700;
    this.engGain = this.ctx.createGain(); this.engGain.gain.value = 0;
    this.engOsc.connect(this.engFilter); this.engSub.connect(this.engFilter);
    this.engFilter.connect(this.engGain); this.engGain.connect(this.master);
    this.engOsc.start(); this.engSub.start();
  }
  setEngine(speedFrac, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 62 + speedFrac * 165;
    this.engOsc.frequency.setTargetAtTime(f, t, 0.06);
    this.engSub.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    this.engFilter.frequency.setTargetAtTime(500 + speedFrac * 1400, t, 0.08);
    this.engGain.gain.setTargetAtTime(racing && !this.muted ? 0.055 : 0, t, 0.09);
  }
  tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  noise(dur, vol = 0.2, freq = 900, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, (this.ctx.sampleRate * dur) | 0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t0);
  }
  beep(final) { this.tone(final ? 880 : 440, final ? 0.55 : 0.22, 'square', 0.16); }
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.2, null, i * 0.07)); }
  boost() { this.noise(0.5, 0.28, 1400); this.tone(220, 0.45, 'sawtooth', 0.12, 660); }
  hit() { this.noise(0.25, 0.32, 300); this.tone(160, 0.3, 'square', 0.18, 60); }
  spin() { this.tone(700, 0.7, 'triangle', 0.18, 140); }
  shieldUp() { this.tone(520, 0.3, 'sine', 0.2, 1040); }
  sparkFire() { this.tone(1200, 0.35, 'sawtooth', 0.12, 300); }
  driftTier(tier) { this.tone(tier === 2 ? 990 : 740, 0.16, 'triangle', 0.16); }
  lap() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.2, null, i * 0.09)); }
  finish() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.22, null, i * 0.16)); }
  click() { this.tone(600, 0.08, 'triangle', 0.15); }
}
