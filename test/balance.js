import { Match } from '../src/sim.js';
import { Bot, innings, seeded } from './bot.js';

const styles = { block: { block: true } };
for (const cx of [1.4, 1.7, 2.0, 2.2]) for (const loft of [0, 0.4]) for (const [n, err, power] of [['good', 0.012, 26], ['avg', 0.035, 20]]) styles[`${n} x${cx} loft${loft}`] = { cx, loft, err, power };
for (const [name, o] of Object.entries(styles)) {
  let runs = 0, balls = 0; const all = {}, outs = {}; const N = 30;
  for (let s = 0; s < N; s++) {
    const rng = seeded(s + 1), m = new Match(rng);
    const w = innings(m, new Bot(m, rng, o), 300);
    runs += m.runs; balls += m.balls;
    for (const h of m.history) all[h] = (all[h] || 0) + 1;
    for (const k in w) outs[k] = (outs[k] || 0) + w[k];
  }
  const pct = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, +(100 * v / balls).toFixed(1)]));
  console.log(name.padEnd(20), 'avg', (runs / N).toFixed(1), 'balls', (balls / N).toFixed(1), 'SR', (100 * runs / balls).toFixed(0), JSON.stringify(pct), JSON.stringify(outs));
}
