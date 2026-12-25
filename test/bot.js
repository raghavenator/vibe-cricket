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
  /**
   * Rests the pointer behind the batter, then drags it forward level with the ball.
   * cx: where it means to hit it (further = more in front of the body, so more in the air).
   * lead: how early it swings, for the bat's weight. err: timing noise in seconds. power: how fast it drags, in m/s.
   */
  constructor(match, rng, { err = 0.02, power = 9, block = false, cx = 1.7, lead = 0.24 } = {}) {
    Object.assign(this, { match, rng, err, power, block, cx, lead, plan: null });
  }
  tick() {
    const m = this.match;
    if (m.phase === 'runup') { this.plan = null; m.pointer = this.block ? { x: 1.4, y: 0.3 } : { x: 0.5, y: 0.8 }; return; }
    if (m.phase !== 'delivery') return;
    if (!this.plan) {
      const b = { ...m.ball }, d = m.delivery;
      let t = 0, seen = false;
      while (b.x > this.cx) { if (stepBall(b, 1 / 480, seen ? 0.5 : d.ey, seen ? 0.85 : d.fh)) seen = true; t += 1 / 480; }
      const g = () => (this.rng() + this.rng() - 1) * this.err;
      this.y = b.y; this.t = 0; this.last = m.time;
      this.plan = { at: t / m.timeScale - this.lead + g(), y: b.y + 0.05 + g() * 3 };
    }
    const p = this.plan;
    if (this.block) { m.pointer = { x: 1.4, y: Math.max(0.25, this.y) }; return; }
    this.t += (m.time - this.last) / m.timeScale; this.last = m.time; // real seconds, at any frame rate
    const s = clamp((this.t - p.at) * this.power + 1.4, 0.5, 2.3); // the bat trails the pointer
    m.pointer = { x: s, y: p.y };
  }
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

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
