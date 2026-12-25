// A stand-in player: reads the ball, swings through it with some timing error.
import { stepBall } from '../src/sim.js';

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Bot {
  /** err: timing/aim noise. loft: upward swing slope. power: swing speed in m/s. */
  constructor(match, rng, { err = 0.02, loft = 0.35, power = 26, block = false, cx = 1.7 } = {}) {
    Object.assign(this, { match, rng, err, loft, power, block, cx, plan: null });
  }
  tick() {
    const m = this.match;
    if (m.phase === 'runup') { this.plan = null; m.pointer = this.block ? { x: 1.5, y: 0.4 } : { x: 0.45, y: 0.75 }; return; }
    if (m.phase !== 'delivery') return;
    if (!this.plan) {
      const b = { ...m.ball }, d = m.delivery;
      let t = 0, seen = false;
      while (b.x > this.cx) { if (stepBall(b, 1 / 480, seen ? 0.5 : d.ey, seen ? 0.85 : d.fh)) seen = true; t += 1 / 480; }
      const g = () => (this.rng() + this.rng() - 1) * this.err;
      this.plan = { at: m.time + t + g(), y: b.y + g() * 5, slope: this.loft + g() * 6 };
    }
    const p = this.plan;
    if (this.block) { m.pointer = { x: 1.6, y: Math.max(0.3, p.y) }; return; }
    const s = (m.time - p.at) * this.power + 0.25; // lead for the bat's lag
    if (s < -1.6) m.pointer = { x: 0.45, y: 0.75 };
    else m.pointer = { x: this.cx + Math.min(s, 1.4), y: Math.max(0.1, p.y + s * p.slope) };
  }
}

export function innings(match, bot, maxBalls = 600) {
  const outs = {};
  for (let i = 0; i < 4e6 && match.phase !== 'over' && match.balls < maxBalls; i++) {
    bot.tick();
    match.update((1 / 60) * match.timeScale);
    for (const e of match.events) if (e.type === 'out') { const k = e.by || e.how; outs[k] = (outs[k] || 0) + 1; }
    match.events.length = 0;
  }
  return outs;
}
