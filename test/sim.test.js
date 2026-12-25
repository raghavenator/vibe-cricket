import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, WICKETS, OVERS, SQUADS, FIELD, PITCH, BAT, STUMP_H } from '../src/sim.js';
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
    assert.equal(m.phase, 'over'); assert.ok(m.wickets === WICKETS || m.balls === OVERS * 6); assert.equal(m.history.length, m.balls);
    assert.equal(m.history.reduce((a, b) => a + (b === 'W' ? 0 : b), 0), m.runs);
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
  assert.ok(late < 0.15 && front > 0.3, `${late} ${front}`);
});

test('the bat never stretches or goes underground', () => {
  const rng = seeded(9), m = new Match(rng);
  for (let i = 0; i < 4000; i++) {
    m.pointer = { x: rng() * 5 - 1, y: rng() * 4 - 0.5 };
    m.idle(1 / 60);
    const b = m.bat;
    assert.ok(Object.values(b.prev).every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(b.dx, b.dy) - 1) < 0.35, 'blade length');
    assert.ok(b.hy + b.dy * BAT.toe > -0.12, 'toe above turf');
  }
});

test('sideways sweeps the bat through its arc at any height', () => {
  const m = new Match(seeded(1));
  for (const y of [0.4, 0.9, 1.4]) {
    const angles = [0.4, 1.0, 1.35, 1.7, 2.1].map((x) => { for (let i = 0; i < 120; i++) { m.pointer = { x, y }; m.idle(1 / 60); } return m.bat.angle; });
    angles.forEach((a, i) => i && assert.ok(a > angles[i - 1], angles.join()));
    assert.ok(angles[0] < -150 && Math.abs(angles[2] + 95) < 12 && angles[4] > -55, angles.join());
  }
});
test('the middle of the blade comes through level with the pointer', () => {
  const m = new Match(seeded(1));
  for (const y of [0.4, 0.8, 1.2, 1.5]) {
    for (let i = 0; i < 120; i++) { m.pointer = { x: 1.8, y }; m.idle(1 / 60); }
    const blade = m.bat.hy + m.bat.dy * BAT.sweet;
    assert.ok(Math.abs(blade - y) < 0.14, `${y}: ${blade}`);
  }
});
test('close to the body, raising the pointer lifts the hands and keeps the bat upright', () => {
  const m = new Match(seeded(1)), hands = [];
  for (const y of [0.5, 0.8, 1.1, 1.4, 1.7]) {
    for (let i = 0; i < 120; i++) { m.pointer = { x: 1.4, y }; m.idle(1 / 60); }
    hands.push(m.bat.hy);
    if (y < 1.5) assert.ok(m.bat.angle > -115 && m.bat.angle < -60, `${y}: ${m.bat.angle}`);
  }
  hands.forEach((h, i) => i && assert.ok(h > hands[i - 1], hands.join()));
  assert.ok(hands[4] - hands[0] > 0.6, hands.join());
});

test('the bat has weight, and feels the same in the run-up and the delivery', () => {
  const swing = (phase) => {
    const m = new Match(seeded(1));
    const aim = (deg) => { m.pointer = { x: deg < -100 ? 0.4 : 2.2, y: 0.8 }; };
    for (let i = 0; i < 200; i++) { aim(-200); m.idle(1 / 60); }
    m.phase = phase;
    let t = 0;
    while (m.bat.angle < -40 && t < 3) { aim(-30); m.idle(m.timeScale / 240); t += 1 / 240; }
    return t;
  };
  const a = swing('runup'), b = swing('delivery');
  assert.ok(a > 0.22 && a < 0.4, `${a}s`);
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
    m.startChase();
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
    innings(m, bot); m.startChase(); innings(m, bot);
    m.scores.forEach((t, team) => {
      const { batters, bowlers, falls } = t.card;
      assert.ok(t.balls <= OVERS * 6);
      for (const side of [batters, bowlers]) { assert.equal(sum(side, 'runs'), t.runs); assert.equal(sum(side, 'balls'), t.balls); }
      assert.equal(sum(bowlers, 'wickets'), t.wickets); assert.equal(falls.length, t.wickets);
      assert.equal(sum(batters, 'fours'), t.fours); assert.equal(sum(batters, 'sixes'), t.sixes);
      assert.equal(batters.filter((b) => b.out).length, t.wickets);
      if (t.wickets < WICKETS) assert.equal(batters.filter((b) => b.in && !b.out).length, t.balls === OVERS * 6 && batters.filter((b) => b.in).length === t.wickets + 1 ? 1 : 2);
      for (const b of batters) if (b.out) assert.match(b.out, /^(b|c & b|c .+ b) /);
      assert.ok(bowlers.every((b) => SQUADS[1 - team].includes(b.name) && b.balls <= 12));
    });
  }
});

test('strike changes on odd runs and at the end of the over', () => {
  const m = new Match(seeded(1)), ball = (r) => { m.finish(r, 0); m.nextBall(); };
  ball(1); assert.equal(m.striker, 1);
  ball(2); assert.equal(m.striker, 1);
  ball(4); ball(0); ball(0); ball(0); assert.equal(m.striker, 0);
  m.howOut = 'b test'; ball('W'); assert.equal(m.striker, 2); assert.equal(m.partner, 1);
});
