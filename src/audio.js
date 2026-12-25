// Everything is synthesised, so there is nothing to download.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor();
    this.out.connect(comp).connect(c.destination);
    const len = c.sampleRate * 3, buf = (this.noise = c.createBuffer(1, len, c.sampleRate)), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // Crowd: two bands of filtered noise with a slow wobble.
    this.crowd = c.createGain(); this.crowd.gain.value = 0.035; this.crowd.connect(this.out);
    for (const [f, q, rate] of [[480, 0.7, 0.6], [1100, 0.9, 0.83]]) {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
      const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
      const g = c.createGain(); g.gain.value = 0.7;
      const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.13 * rate; lg.gain.value = 0.2; l.connect(lg).connect(g.gain); l.start();
      s.connect(b).connect(g).connect(this.crowd); s.start();
    }
  }

  mute(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); }
  suspend() { this.ctx?.suspend(); }

  burst(freq, q, gain, dur, type = 'bandpass', at = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2, dur + 0.05);
  }

  tone(f0, f1, gain, dur, type = 'sine', at = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }

  /** Willow on leather: rounder and louder from the middle, clacky off the toe. */
  bat(speed, mid) {
    const v = Math.min(1, 0.25 + speed / 42);
    this.tone(330 + mid * 170, 170 + mid * 60, 0.55 * v, 0.07 + mid * 0.05, 'triangle');
    this.burst(1500 + mid * 900, 1.1, 0.75 * v, 0.045);
    this.burst(700, 1.5, 0.35 * v * mid, 0.11);
  }
  bounce(v = 1) { this.tone(140, 55, 0.32 * v, 0.08); this.burst(420, 0.8, 0.16 * v, 0.05); }
  catch() { this.burst(620, 1, 0.55, 0.06); this.tone(190, 90, 0.35, 0.07); }
  stumps() { for (const [f, t] of [[900, 0], [1240, 0.035], [760, 0.08], [1420, 0.15]]) { this.tone(f, f * 0.8, 0.28, 0.09, 'triangle', t); this.burst(f * 2.4, 3, 0.35, 0.04, 'bandpass', t); } }
  roar(k = 1, dur = 2.4) {
    if (!this.ctx) return;
    const g = this.crowd.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(0.035 + 0.3 * k, t, 0.12); g.setTargetAtTime(0.035, t + dur * 0.5, dur * 0.35);
  }
  groan() { this.roar(0.35, 1.4); this.tone(210, 120, 0.05, 0.8, 'sawtooth'); }
  click() { this.tone(620, 520, 0.12, 0.05, 'triangle'); }
}
