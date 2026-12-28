import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, FORMATS, WICKETS, OVERS, FIELD, PITCH, BAT, STUMP_H } from '../src/sim.js';
import { TEAMS, drawTeams } from '../src/teams.js';
import { Bot, innings, seeded } from './bot.js';

const run = (m, until, max = 1e5) => { let i = 0; while (!until() && i++ < max) m.update(1 / 60); assert.ok(until(), 'timed out in ' + m.phase); };

test('the ground uses real cricket dimensions', () => {
  assert.equal(PITCH, 20.12); assert.equal(STUMP_H, 0.711);
  assert.ok(FIELD.r >= 50 && FIELD.r <= 82);
});

test('every innings ends, and the score adds up ball by ball', () => {
  for (let s = 1; s <= 12; s++) {
    const rng = seeded(s), m = new Match(rng);
    innings(m, new Bot(m, rng, { cx: 1.8, err: 0.05 }), 2000);
    assert.equal(m.phase, 'over'); assert.ok(m.wickets === WICKETS || m.balls === OVERS * 6); assert.equal(m.history.length, m.balls + m.extras);
    assert.equal(m.history.reduce((a, b) => a + (b === 'W' ? 0 : typeof b === 'string' ? 1 + +b.slice(1) : b), 0), m.runs);
  }
});

test('leaving a straight ball gets you bowled', () => {
  let bowled = 0, n = 0;
  for (let s = 1; s <= 30; s++) {
    const m = new Match(seeded(s));
    m.pointer = { x: 0.3, y: 2 };
    run(m, () => m.phase === 'dead');
    n++; if (m.bowled) bowled++;
  }
  assert.ok(bowled > n * 0.35 && bowled < n, `${bowled}/${n} hit the stumps`);
});

test('contact further in front goes higher', () => {
  const loft = (cx) => {
    const rng = seeded(4), m = new Match(rng), bot = new Bot(m, rng, { cx, err: 0, power: 10 }), a = [];
    while (a.length < 25) { bot.tick(); m.update(m.timeScale / 60); for (const e of m.events.splice(0)) if (e.type === 'bat') a.push(e.loft); if (m.phase === 'over') m.reset(); }
    return a.reduce((x, y) => x + y) / a.length;
  };
  const late = loft(1.0), mid = loft(1.5), front = loft(2.1);
  assert.ok(late < mid && mid < front, `${late} ${mid} ${front}`);
  assert.ok(late < 0.25 && front > 0.3, `${late} ${front}`);
});

test('the bat never stretches or breaks, however wildly it is dragged', () => {
  const rng = seeded(9), m = new Match(rng);
  for (let i = 0; i < 4000; i++) {
    m.pointer = { x: rng() * 5 - 1, y: rng() * 4 - 0.5 };
    m.idle(1 / 60);
    const b = m.bat;
    assert.ok(Object.values(b.prev).every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(b.dx, b.dy) - 1) < 0.35, 'blade length');
    assert.ok(Math.hypot(b.hx - b.shX, b.hy - b.shY) < 0.66, 'arms');
  }
});

const settle = (m, x, y, n = 150) => { for (let i = 0; i < n; i++) { m.pointer = { x, y }; m.idle(1 / 60); } return m.bat; };
test('inside arm\'s reach the blade follows the pointer; beyond it the bat points there', () => {
  const m = new Match(seeded(1));
  for (const [x, y] of [[1.2, 0.5], [1.4, 0.8], [1.6, 1.0]]) {
    const b = settle(m, x, y);
    assert.ok(Math.hypot(b.bx - x, b.by - y) < 0.2, `${x},${y}: ${b.bx},${b.by}`);
  }
  const b = settle(m, 2.6, 0.9);
  assert.ok(Math.abs(b.angle - Math.atan2(0.9 - b.hy, 2.6 - b.hx) * 180 / Math.PI) < 20, `${b.angle}`);
  assert.ok(settle(m, 0.3, 0.9).angle < -135, 'backlift');
});
test('raising the pointer raises the hands, and lowering it takes the bat through the turf', () => {
  const m = new Match(seeded(1));
  const hands = [0.2, 0.6, 1.0, 1.3].map((y) => settle(m, 1.45, y).hy);
  hands.forEach((h, i) => i && assert.ok(h > hands[i - 1], hands.join()));
  assert.ok(hands[3] - hands[0] > 0.5, hands.join());
  const b = settle(m, 1.3, 0);
  assert.ok(b.hy + b.dy * BAT.toe < -0.05, 'toe below ground');
});
test('short balls: the bat hangs from high hands and never flips over', () => {
  for (const y of [1.0, 1.2, 1.4, 1.6]) for (const x of [1.2, 1.4, 1.6, 1.8]) {
    const m = new Match(seeded(1));
    settle(m, 1.3, 0.6, 60);
    for (let i = 0; i < 90; i++) { m.pointer = { x, y }; m.idle(1 / 60); assert.ok(m.bat.angle < 0 && m.bat.angle > -150, `${x},${y}: ${m.bat.angle}`); }
    assert.ok(m.bat.hy > m.bat.by + 0.3, 'hands above the blade');
  }
});
test('the bat has weight, and feels the same in the run-up and the delivery', () => {
  const swing = (phase) => {
    const m = new Match(seeded(1));
    settle(m, 0.4, 0.8);
    m.phase = phase;
    let t = 0;
    while (m.bat.angle < -60 && t < 3) { m.pointer = { x: 2.2, y: 0.7 }; m.idle(m.timeScale / 240); t += 1 / 240; }
    return t;
  };
  const a = swing('runup'), b = swing('delivery');
  assert.ok(a > 0.15 && a < 0.45, `${a}s`);
  assert.ok(Math.abs(a - b) < 0.03, `${a} vs ${b}`);
});

test('results do not depend on the frame rate', () => {
  const play = (hz) => { const m = new Match(seeded(2)); m.pointer = { x: 1.6, y: 0.5 }; for (let i = 0; i < hz * 40; i++) m.update(1 / hz); return m.history.slice(0, 4).join(); };
  assert.equal(play(60), play(120));
});

test('the second team chases, and the result matches the scores', () => {
  const seen = new Set();
  for (let s = 1; s <= 24; s++) {
    const rng = seeded(s), m = new Match(rng), bot = new Bot(m, rng, { cx: 1.8, err: 0.05 });
    innings(m, bot, 2000);
    assert.equal(m.result, null);
    m.startNext();
    assert.equal(m.target, m.scores[0].runs + 1); assert.equal(m.runs, 0); assert.equal(m.wickets, 0);
    innings(m, bot, 2000);
    const [a, b] = m.scores, r = m.result;
    if (r.winner === 1) { assert.ok(b.runs > a.runs); assert.equal(r.by, WICKETS - b.wickets); assert.ok(r.by > 0); }
    else if (r.winner === 0) { assert.equal(r.by, a.runs - b.runs); assert.ok(b.wickets === WICKETS || b.balls === OVERS * 6); }
    else assert.equal(a.runs, b.runs);
    seen.add(r.winner);
    m.reset(); assert.equal(m.target, null); assert.equal(m.team, 0);
  }
  assert.ok(seen.has(0) && seen.has(1));
});

test('scorecards balance: batters, bowlers, wickets and overs all agree', () => {
  const sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
  for (let s = 1; s <= 30; s++) {
    const rng = seeded(s), m = new Match(rng), bot = new Bot(m, rng, { cx: s % 2 ? 1.2 : 1.7, err: 0.04 });
    innings(m, bot); m.startNext(); innings(m, bot);
    m.scores.forEach((t, team) => {
      const { batters, bowlers, falls } = t.card;
      assert.ok(t.balls <= OVERS * 6);
      assert.equal(sum(batters, 'runs') + t.extras, t.runs); assert.equal(sum(bowlers, 'runs'), t.runs);
      assert.equal(sum(batters, 'balls'), t.balls + t.extras); assert.equal(sum(bowlers, 'balls'), t.balls);
      assert.equal(sum(bowlers, 'wickets'), t.wickets); assert.equal(falls.length, t.wickets);
      assert.equal(sum(batters, 'fours'), t.fours); assert.equal(sum(batters, 'sixes'), t.sixes);
      assert.equal(batters.filter((b) => b.out).length, t.wickets);
      if (t.wickets < WICKETS) assert.equal(batters.filter((b) => b.in && !b.out).length, t.balls === OVERS * 6 && batters.filter((b) => b.in).length === t.wickets + 1 ? 1 : 2);
      for (const b of batters) if (b.out) assert.match(b.out, /^(b|c & b|c .+ b) /);
      assert.ok(bowlers.every((b) => TEAMS[1 - team].squad.some((q) => q.name === b.name) && b.balls <= 12));
    });
  }
});

test('strike changes on odd runs and at the end of the over', () => {
  const m = new Match(seeded(1)), ball = (r) => { m.noball = false; m.finish(r, 0); m.nextBall(); };
  ball(1); assert.equal(m.striker, 1);
  ball(2); assert.equal(m.striker, 1);
  ball(4); ball(0); ball(0); ball(0); assert.equal(m.striker, 0);
  m.howOut = 'b test'; ball('W'); assert.equal(m.striker, 2); assert.equal(m.partner, 1);
});

test('a misfield with time for a run is a run', () => {
  let chances = 0, refused = 0;
  for (let s = 1; s <= 60; s++) {
    const rng = seeded(s), m = new Match(rng), bot = new Bot(m, rng, { cx: 1.3 + (s % 7) * 0.1, err: 0.12, power: 4 + (s % 6), lead: 0.1 + (s % 5) * 0.05 });
    let slip = 0, back = 0, was = '';
    for (let i = 0; i < 60000 && m.phase !== 'over'; i++) {
      bot.tick(); m.update(m.timeScale / 60);
      if (m.phase === 'play' && was !== 'play') { slip = 0; back = 0; }
      for (const e of m.events.splice(0)) if ((e.type === 'fumble' || e.type === 'drop') && !slip) slip = m.time;
      if (m.fielded && !back) back = m.time + m.throwTime(m.fielded.f);
      if (m.phase === 'dead' && was === 'play' && slip && back - slip > 2.4 && m.last !== 'W') { chances++; if (!m.last) refused++; }
      was = m.phase;
    }
  }
  assert.ok(chances > 30, `${chances} chances`);
  assert.ok(refused <= chances * 0.05, `${refused} of ${chances} refused`);
});

test('the bowler and keeper keep hold of the ball unless a run is close, and it never hangs in the air', () => {
  let kept = 0, threw = 0, field = 0;
  for (let s = 1; s <= 60; s++) {
    const rng = seeded(s), m = new Match(rng), bot = new Bot(m, rng, { cx: 1.3 + (s % 7) * 0.1, err: 0.12, power: 4 + (s % 6), lead: 0.1 + (s % 5) * 0.05 });
    let had = null, still = 0, y = 0;
    for (let i = 0; i < 60000 && m.phase !== 'over'; i++) {
      bot.tick(); m.update(m.timeScale / 60);
      const b = m.ball, g = m.fielded;
      if (m.phase === 'play' && g && b.held) had = { role: b.held.role, running: m.runner.active };
      if (had && (g?.from || m.phase === 'dead')) {
        if (had.role === 'field') field++; else if (g?.from) { threw++; assert.ok(had.running, `${had.role} threw with nobody running`); } else kept++;
        had = null;
      }
      still = m.phase !== 'runup' && !b.held && !b.stuck && b.y > 0.1 && b.y === y ? still + 1 : 0; y = b.y;
      assert.ok(still < 5, `ball hanging at ${b.y}`);
    }
  }
  assert.ok(kept > 100 && field > 100, `${kept} kept, ${threw} threw, ${field} from the field`);
});

test('a full toss over the waist is a no-ball: one extra, bowled again, no wicket, then a free hit', () => {
  let calls = 0, live = 0;
  for (let s = 1; s <= 25; s++) {
    const rng = seeded(s), m = new Match(rng), make = m.makeDelivery.bind(m);
    m.makeDelivery = () => (rng() < 0.3 ? { ...make(), name: 'Full toss', land: -6, speed: 26 } : make());
    const bot = new Bot(m, rng, { cx: 1.6, err: 0.09 });
    let was = '', before = {}, n = 0;
    for (let i = 0; i < 2e5 && m.phase !== 'over'; i++) {
      if (m.phase === 'delivery' && was !== 'delivery') before = { balls: m.balls, runs: m.runs, wickets: m.wickets, over: m.overLog.length, bowler: m.bowler, no: m.noball, free: m.freeHit };
      was = m.phase;
      bot.tick(); m.update(m.timeScale / 60);
      for (const e of m.events.splice(0)) if (e.type === 'noball') { calls++; n++; }
      if (m.phase !== 'dead' || was === 'dead') continue;
      assert.equal(m.balls, before.balls + (before.no ? 0 : 1));
      if (before.no || before.free) assert.equal(m.wickets, before.wickets);
      if (before.no) { live++; assert.equal(m.runs, before.runs + 1 + m.last); assert.ok(m.freeHit); m.advance(); if (m.phase !== 'over') { assert.equal(m.bowler, before.bowler); assert.equal(m.overLog.length, before.over + 1); } }
    }
    assert.equal(n, m.extras);
  }
  assert.ok(calls > 60, `${calls}`); assert.equal(calls, live);
});

test('sixes in a row are counted per batter, across changes of strike', () => {
  const m = new Match(seeded(1)), row = (i) => m.card.batters[i].streak || 0, ball = (r) => { m.noball = false; m.finish(r, 0); m.nextBall(); };
  ball(6); ball(6); assert.equal(row(0), 2);
  ball(1); assert.equal(row(0), 0);
  ball(6); assert.equal(row(1), 1); ball(6); assert.equal(row(1), 2);
  ball(4); assert.equal(row(1), 0);
});

test('a hit is only marked as a six when it clears the rope on the full', () => {
  const rng = seeded(3), m = new Match(rng), bot = new Bot(m, rng, { cx: 1.8, err: 0.05 }); let n = 0;
  for (let i = 0; i < 4e5 && n < 25; i++) {
    bot.tick(); m.update(m.timeScale / 60);
    for (const e of m.events.splice(0)) if (e.type === 'boundary') { assert.equal(m.hit.six, e.runs === 6); assert.ok(e.who); n++; }
    if (m.phase === 'over') m.reset();
  }
  assert.ok(n >= 25);
});

test('training nets: no overs, no end, one batter, and the switches do what they say', () => {
  for (const fielders of [false, true]) {
    const rng = seeded(7), m = new Match(rng), bot = new Bot(m, rng, { cx: 1.5, err: 0.09 });
    m.reset({ sides: [0, 1], you: [true, false], nets: { fielders } }); let was = '', stuck = 0;
    for (let i = 0; i < 1e6 && m.balls < 300; i++) {
      bot.tick(); m.update(m.timeScale / 60); m.events.length = 0;
      assert.equal(m.striker, 0); assert.equal(m.fielders.length, fielders ? 6 : 1); assert.notEqual(m.phase, 'over');
      if (m.phase === 'dead' && m.last === 6) assert.ok(!m.ball.stuck, 'a six stops in mid-air');
      stuck = m.phase === was ? stuck + 1 : 0; was = m.phase; assert.ok(stuck < 1200, `stuck in ${m.phase}`);
    }
    assert.equal(m.balls, 300); assert.ok(m.runs > 100 && m.wickets > (fielders ? 10 : 0), `${m.runs}/${m.wickets}`);
    assert.equal(m.card.batters[0].out, null); assert.ok(m.card.batters[0].balls >= 300); // no-balls are faced too
    if (!fielders) for (const r of [0, 1, 2, 4, 6]) assert.ok(m.history.includes(r), `never scored ${r}`);
  }
  const m = new Match(seeded(3)); m.reset({ sides: [0, 1], you: [true, false], nets: {} });
  for (const [length, lo, hi] of [['yorker', 1, 2], ['full', 3, 5], ['good', 5.2, 7.4], ['short', 7, 10.4]]) for (const bowler of ['fast', 'medium', 'spin']) for (let i = 0; i < 30; i++) {
    m.setNets({ length, bowler }); assert.equal(m.kind, bowler); assert.ok(m.delivery.land >= lo && m.delivery.land <= hi, `${length} ${m.delivery.land}`);
  }
  m.update(0.1); m.setNets({ fielders: true }); assert.equal(m.fielders.length, 6);
  m.reset(); assert.equal(m.nets, null);
});

const solo = (seed, format, pos = 2) => {
  const rng = seeded(seed), m = new Match(rng);
  m.reset({ ...drawTeams({ name: 'R Tester', pos, size: FORMATS[format].size }, rng), format });
  return [m, rng];
};
const paper = (m) => { m.setup.career = null; for (;;) { m.skip(); if (m.result) return m; m.startNext(); } }; // nobody at the crease

test('made-up teams: right size, no name twice, five to bowl, and you where you asked to bat', () => {
  for (const [format, size] of [['five', 6], ['ten', 11], ['twenty', 11], ['test', 11]]) for (let pos = 0; pos < size; pos++) for (let s = 1; s <= 10; s++) {
    const [m] = solo(s, format, pos), { side } = m.setup.career;
    assert.notEqual(m.setup.sides[0], m.setup.sides[1]);
    assert.equal(new Set(m.squads.flat().map((q) => q.name)).size, size * 2);
    m.squads.forEach((q) => { assert.equal(q.length, size); assert.equal(q.filter((x) => x.keeper).length, 1); assert.equal(q.filter((x) => x.kind).length, size === 6 ? 3 : 5); });
    assert.equal(m.squads[side].findIndex((q) => q.you), pos); assert.ok(!m.squads[1 - side].some((q) => q.you));
    assert.equal(m.fielders.length, 6); // eleven bat, but there are still six in the field
  }
});

test('ten overs: eleven bat, two overs a bowler, and the result adds up', () => {
  for (let s = 1; s <= 60; s++) {
    const m = paper(solo(s, 'ten')[0]);
    assert.equal(m.scores.length, 2);
    for (const t of m.scores) { assert.ok(t.balls <= 60 && t.wickets <= 10); assert.equal(t.card.batters.length, 11); assert.ok(t.card.bowlers.every((b) => b.balls <= 12)); }
    assert.ok(m.scores[0].wickets === 10 || m.scores[0].balls === 60);
    if (m.result.winner === 1) assert.equal(m.result.by, 10 - m.scores[1].wickets);
  }
});

test('twenty overs: four overs a bowler, believable scores, and either side can win', () => {
  let runs = 0, out = 0, chased = 0; const N = 400;
  for (let s = 1; s <= N; s++) {
    const m = paper(solo(s, 'twenty')[0]), [a] = m.scores;
    assert.equal(m.scores.length, 2);
    for (const t of m.scores) { assert.ok(t.balls <= 120 && t.wickets <= 10); assert.ok(t.card.bowlers.every((b) => b.balls <= 24)); }
    assert.ok(a.wickets === 10 || a.balls === 120);
    runs += a.runs; out += a.wickets === 10; chased += m.result.winner === 1;
  }
  assert.ok(runs / N > 150 && runs / N < 180, `averaged ${runs / N}`);
  assert.ok(out / N < 0.3, `all out ${out}`); assert.ok(chased / N > 0.35 && chased / N < 0.6, `chased ${chased}`);
});

test('a Test without free hits: a no-ball is still an extra and bowled again, but the next ball can get you out', () => {
  for (const freeHits of [true, false]) {
    let nos = 0, wickets = 0, ends = 0;
    for (let s = 1; s <= 80; s++) {
      const rng = seeded(s), m = new Match(rng);
      m.reset({ ...drawTeams({ name: 'R Tester', pos: 2, size: 11 }, rng), format: 'test', freeHits });
      m.setup.career = null;
      const finish = m.finish;
      let after = false, over = '';
      m.finish = function (symbol, wait) {
        if (after) { assert.equal(this.freeHit, freeHits); assert.equal(this.bowler, over); wickets += symbol === 'W' && !this.noball; }
        if (this.noball) assert.notEqual(symbol, 'W');
        const balls = this.balls, no = this.noball, extras = this.extras;
        finish.call(this, symbol, wait);
        assert.equal(this.balls, balls + (no ? 0 : 1)); assert.equal(this.extras, extras + (no ? 1 : 0));
        after = no; over = this.bowler; nos += no; ends += no && balls > 0 && balls % 6 === 0;
      };
      const start = m.startInnings; m.startInnings = function () { after = false; start.call(this); };
      for (;;) { m.skip(); if (m.result) break; m.startNext(); }
      const copy = new Match(rng); copy.load(m.save()); assert.equal(copy.freeHits, freeHits);
    }
    assert.ok(nos > 500 && ends > 20, `${nos} no-balls`);
    assert.equal(wickets > 0, !freeHits);
  }
});

test('Tests: two innings each, follow-ons, declarations, and draws when time runs out', () => {
  const seen = {}, N = 300, over = FORMATS.test.days * FORMATS.test.perDay * 6;
  for (let s = 1; s <= N; s++) {
    const m = paper(solo(s, 'test')[0]), r = m.result, tot = [m.total(0), m.total(1)], n = m.scores.map((t) => t.team), last = m.scores.at(-1);
    const kind = r.drawn ? 'draw' : r.winner === null ? 'tie' : r.innings ? 'innings' : r.unit; seen[kind] = (seen[kind] || 0) + 1;
    assert.ok(m.scores.reduce((a, t) => a + t.balls, 0) <= over); assert.ok(m.day <= 5); assert.ok(n.length <= 4);
    if (n[2] !== undefined && n[2] === n[1]) { seen.followOn = 1; assert.ok(m.scores[0].runs - m.scores[1].runs >= 200); }
    m.scores.forEach((t) => {
      if (t.declared) { seen.declared = 1; assert.ok(t.wickets < 10); }
      assert.equal(t.card.batters.reduce((a, b) => a + b.runs, 0) + t.extras, t.runs);
      assert.equal(t.card.bowlers.reduce((a, b) => a + b.balls, 0), t.balls);
    });
    if (kind === 'run') { assert.equal(tot[r.winner] - tot[1 - r.winner], r.by); assert.equal(last.wickets, 10); }
    if (kind === 'innings') { assert.equal(tot[r.winner] - tot[1 - r.winner], r.by); assert.equal(n.filter((t) => t === r.winner).length, 1); }
    if (kind === 'wicket') { assert.equal(r.by, 10 - last.wickets); assert.ok(tot[r.winner] > tot[1 - r.winner]); }
    if (kind === 'draw') assert.ok(m.spent >= over);
  }
  for (const k of ['draw', 'innings', 'run', 'wicket', 'followOn', 'declared']) assert.ok(seen[k], `never saw ${k}: ${JSON.stringify(seen)}`);
  assert.ok(seen.draw > N * 0.08 && seen.draw < N * 0.3, `${seen.draw} draws`);
});

test('a Test with you in it: you bat once an innings, and it survives a save at any point', () => {
  for (let s = 1; s <= 6; s++) {
    let [m, rng] = solo(s, 'test', s % 2 ? 0 : 5), bot = new Bot(m, rng, { cx: 1.5, err: 0.05, power: 8 }), saves = 0, at = -1;
    for (let i = 0; i < 4e5 && !m.result; i++) {
      if (m.phase === 'over') { assert.ok(!m.decide().result); m.startNext(); }
      if (m.sim) m.skip();
      if (m.phase === 'runup' && m.spent + m.balls !== at) {
        at = m.spent + m.balls;
        const next = new Match(rng), was = [m.runs, m.wickets, m.balls, m.left, m.day, m.lead]; next.load(JSON.parse(JSON.stringify(m.save()))); m = next; bot.match = m; saves++;
        assert.deepEqual([m.runs, m.wickets, m.balls, m.left, m.day, m.lead], was);
      }
      bot.tick(); m.update(m.timeScale / 60); m.events.length = 0;
    }
    assert.ok(m.result, 'never finished'); assert.ok(saves);
    const mine = m.scores.filter((t) => t.team === m.setup.career.side);
    assert.ok(mine.length <= 2); for (const t of mine) assert.equal(t.card.batters.filter((b) => b.you).length, 1);
  }
});
