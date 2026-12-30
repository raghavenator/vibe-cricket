import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/sim.js';
import { TEAMS, squadFor } from '../src/teams.js';
import { createTournament, nextFixture, schedule, simulate, record, table, form, setupFor, flip, batFirst, isMine, battingList, bowlingList, knocks, careerTotals } from '../src/season.js';
import { Bot, seeded } from './bot.js';

const sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
const finish = (t, rng) => { let n = 0; for (let f; (f = nextFixture(t)); n++) { assert.ok(n < 60); simulate(t, f, rng); } return n; };

test('eight teams of six, each with a keeper and all three kinds of bowler', () => {
  assert.equal(TEAMS.length, 8);
  assert.equal(new Set(TEAMS.flatMap((t) => t.squad.map((p) => p.name))).size, 48);
  TEAMS.forEach((_, i) => { for (const c of [null, { name: 'Me', pos: 0 }, { name: 'Me', pos: 3 }]) {
    const s = squadFor(i, c);
    assert.equal(s.length, 6); assert.equal(s.filter((p) => p.keeper).length, 1);
    assert.deepEqual(s.map((p) => p.kind).filter(Boolean).sort(), ['fast', 'medium', 'spin']);
    if (c) assert.ok(s[c.pos].you);
  } });
});

test('every size and kind of tournament plays through to a champion', () => {
  for (const kind of ['league', 'playoffs', 'cup']) for (let n = 3; n <= 8; n++) for (let s = 1; s <= 8; s++) {
    const rng = seeded(s * 31 + n), t = createTournament({ name: 'T', kind, teams: [0, 1, 2, 3, 4, 5, 6, 7].slice(0, n), rounds: 1 + (s % 2) }, rng);
    const played = finish(t, rng), league = (n * (n - 1) / 2) * (1 + (s % 2));
    assert.equal(played, kind === 'cup' ? n - 1 : kind === 'league' ? league : league + (n > 3 ? 4 : 1), `${kind} ${n}`);
    assert.ok(t.teams.includes(t.champion) && t.teams.includes(t.runnerUp) && t.champion !== t.runnerUp);
    for (const f of t.fixtures) { assert.ok(f.sides[0] !== f.sides[1]); assert.ok(f.scores); }
    if (kind === 'cup') { // nobody plays on after losing
      const lost = new Set();
      for (const f of t.fixtures) { f.sides.forEach((x) => assert.ok(!lost.has(x))); lost.add(f.sides.find((x) => x !== f.winner)); }
    } else {
      const rows = table(t);
      assert.equal(sum(rows, 'points'), league * 2); assert.equal(sum(rows, 'won'), sum(rows, 'lost'));
      assert.ok(Math.abs(sum(rows, 'rf') - sum(rows, 'ra')) < 1e-9);
    }
  }
});

test('playoffs: 1 v 2 for the final, and the loser meets the winner of 3 v 4', () => {
  let again = 0;
  for (let s = 1; s <= 60; s++) {
    const rng = seeded(s), n = 4 + (s % 5), career = s % 2 ? { id: 'c', name: 'Me', team: 0, pos: 1 } : null;
    const t = createTournament({ name: 'T', kind: 'playoffs', teams: [0, 1, 2, 3, 4, 5, 6, 7].slice(0, n), career }, rng);
    for (let f; (f = nextFixture(t));) {
      if (!career || !f.sides.includes(0)) { simulate(t, f, rng); continue; }
      const m = new Match(rng); // the career batter's own matches, toss included
      flip(f, 0, 'heads', rng); batFirst(f, 0);
      m.reset(setupFor(t, f)); play(m, rng); m.startNext(); play(m, rng); record(t, f, m.scores, m.result, rng);
    }
    const seed = table(t).map((r) => r.team), [q1, el, q2, fin] = t.fixtures.slice(-4), out = (f) => f.sides.find((x) => x !== f.winner), set = (...a) => a.sort();
    assert.deepEqual([q1, el, q2, fin].map((f) => f.stage), ['Qualifier 1', 'Eliminator', 'Qualifier 2', 'Final']);
    assert.deepEqual(set(...q1.sides), set(seed[0], seed[1])); assert.deepEqual(set(...el.sides), set(seed[2], seed[3]));
    assert.deepEqual(set(...q2.sides), set(out(q1), el.winner)); assert.deepEqual(set(...fin.sides), set(q1.winner, q2.winner));
    assert.equal(t.champion, fin.winner); assert.equal(t.runnerUp, out(fin));
    if (t.champion === out(q1)) again++;
  }
  assert.ok(again > 0); // losing the first one doesn't stop you winning it
});

test('recent form is the last five results, playoffs and all', () => {
  const rng = seeded(6), t = createTournament({ name: 'T', kind: 'playoffs', teams: [0, 1, 2, 3, 4, 5, 6, 7] }, rng);
  assert.deepEqual(form(t, 0), []);
  const all = Object.fromEntries(t.teams.map((x) => [x, []]));
  for (let f; (f = nextFixture(t));) {
    simulate(t, f, rng);
    for (const s of f.sides) all[s].push(f.winner === null ? 'T' : f.winner === s ? 'W' : 'L');
    for (const x of t.teams) assert.deepEqual(form(t, x), all[x].slice(-5));
  }
  assert.equal(form(t, t.champion).at(-1), 'W'); assert.equal(form(t, t.runnerUp).at(-1), 'L');
});

test('a season saved before the new playoffs finishes with semi-finals', () => {
  const rng = seeded(9), t = createTournament({ name: 'T', kind: 'playoffs', teams: [0, 1, 2, 3, 4, 5] }, rng);
  delete t.secondChance; finish(t, rng);
  assert.deepEqual(t.fixtures.slice(-3).map((f) => f.stage), ['Semi-final', 'Semi-final', 'Final']);
});

test('an eight-team cup is a full bracket with no byes', () => {
  const t = createTournament({ name: 'T', kind: 'cup', teams: [0, 1, 2, 3, 4, 5, 6, 7] }, seeded(3));
  assert.deepEqual(t.fixtures.map((f) => f.stage), [...Array(4).fill('Quarter-final'), 'Semi-final', 'Semi-final', 'Final']);
  assert.deepEqual(t.fixtures.slice(0, 4).flatMap((f) => f.sides).sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('tournament stats add up to the scorecards', () => {
  const rng = seeded(5), t = createTournament({ name: 'T', kind: 'playoffs', teams: [0, 1, 2, 3, 4, 5] }, rng);
  finish(t, rng);
  const total = sum(t.fixtures.flatMap((f) => f.scores), 'runs'), w = sum(t.fixtures.flatMap((f) => f.scores), 'wickets');
  assert.equal(sum(battingList(t), 'runs') + sum(t.fixtures.flatMap((f) => f.scores), 'extras'), total); assert.equal(sum(bowlingList(t), 'runs'), total);
  assert.equal(sum(bowlingList(t), 'wickets'), w); assert.equal(sum(battingList(t), 'outs'), w);
  assert.ok(battingList(t).every((b) => b.high <= b.runs && b.outs <= b.innings && b.innings <= b.matches));
});

test('a tied knockout still sends one team through', () => {
  const t = createTournament({ name: 'T', kind: 'cup', teams: [0, 1, 2, 3] }, seeded(2)), f = nextFixture(t), m = new Match(seeded(2));
  m.reset({ sides: f.sides, you: [false, false] }); m.skip(); m.startNext(); m.skip();
  record(t, f, m.scores, { winner: null });
  assert.ok(f.sides.includes(f.winner)); assert.match(f.text, /^Tied, .+ go through on/);
});

test('simulated scores are believable', () => {
  const rng = seeded(11); let runs = 0, w = 0, n = 0, chased = 0;
  for (let i = 0; i < 600; i++) {
    const m = new Match(rng); m.reset({ sides: [i % 8, (i + 1 + (i % 7)) % 8], you: [false, false] }); m.skip(); m.startNext(); m.skip();
    runs += m.scores[0].runs; w += m.scores[0].wickets; n++; if (m.result.winner === 1) chased++;
  }
  assert.ok(runs / n > 38 && runs / n < 58, `average ${runs / n}`); assert.ok(w / n > 1.5 && w / n < 3.8, `wickets ${w / n}`);
  assert.ok(chased / n > 0.35 && chased / n < 0.65, `chased ${chased / n}`);
});

const play = (m, rng, stop = () => false) => {
  const bot = new Bot(m, rng, { cx: 1.5, err: 0.08 });
  for (let i = 0; i < 2e5 && m.phase !== 'over' && !stop(); i++) { bot.tick(); m.update(m.timeScale / 60); }
};

test('in career mode you only ever face as your own batter, and the innings goes on without you', () => {
  let after = 0;
  for (let s = 1; s <= 12; s++) {
    const rng = seeded(s), t = createTournament({ name: 'T', kind: 'cup', teams: [0, 1, 2, 3], career: { id: 'c', name: 'Me', team: 2, pos: s % 4 } }, rng);
    let f; while ((f = nextFixture(t)) && !isMine(t, f)) simulate(t, f, rng);
    if (!f) continue;
    const m = new Match(rng); m.reset(setupFor(t, f));
    for (const side of [0, 1]) {
      if (side) m.startNext();
      if (!m.plays()) { m.skip(); assert.equal(m.phase, 'over'); continue; }
      const bot = new Bot(m, rng, { cx: 1.5, err: 0.08 });
      let outAt = null;
      for (let i = 0; i < 2e5 && m.phase !== 'over'; i++) {
        bot.tick(); m.update(m.timeScale / 60);
        if (['delivery', 'play'].includes(m.phase)) assert.ok(m.card.batters[m.striker].you, 'live ball for somebody else');
        const me = m.card.batters.find((b) => b.you);
        if (me.out && outAt === null) outAt = m.balls;
      }
      if (outAt !== null && m.scores.at(-1).balls > outAt) after++;
    }
    record(t, f, m.scores, m.result, rng);
    const [k] = knocks([t]), c = careerTotals(t.career, [t]);
    assert.equal(k.bat.name, 'Me'); assert.equal(c.runs, k.bat.runs); assert.equal(c.matches, 1);
  }
  assert.ok(after > 3, `${after} innings carried on`);
});

test('coming back on strike gives you time to get ready', () => {
  const rng = seeded(4), m = new Match(rng); let backs = 0, plain = 0;
  m.reset({ sides: [0, 1], you: [false, false], career: { side: 0, name: 'Me', pos: 1 } });
  const bot = new Bot(m, rng, { cx: 1.5, err: 0.08 });
  for (let i = 0, was = null; i < 2e5 && m.phase !== 'over'; i++) {
    const sim = m.sim; bot.tick(); m.update(m.timeScale / 60);
    if (m.phase === 'runup' && was !== m.balls && !m.sim) { const wait = -m.bowlT - m.type.runTime; if (m.back) { backs++; assert.ok(sim && wait > 1.9, `${wait}`); } else { plain++; assert.ok(wait < 0.6); } }
    if (m.phase === 'runup') was = m.balls;
  }
  assert.ok(backs > 0);
});

test('while you watch, a finished over stays up long enough to read its last ball', () => {
  let ends = 0;
  for (let s = 1; s <= 6; s++) {
    const rng = seeded(s), m = new Match(rng), bot = new Bot(m, rng, { cx: 1.5, err: 0.08 });
    m.reset({ sides: [0, 1], you: [false, false], career: { side: 0, name: 'Me', pos: 1 } });
    for (let i = 0, held = 0; i < 2e5 && m.phase !== 'over'; i++) {
      const showing = m.sim && m.phase === 'dead';
      if (showing) { held += 1 / 60; assert.ok(m.overLog.length >= 6 || m.wickets >= 5); } else if (held) { ends++; assert.ok(held > 0.8, `${held}`); held = 0; }
      bot.tick(); m.update(m.timeScale / 60);
    }
    assert.equal(m.scores.length, 1);
  }
  assert.ok(ends > 5, `${ends}`);
  const m = new Match(seeded(3)); // skipping never waits, even from the middle of the pause
  m.reset({ sides: [0, 1], you: [false, false], career: { side: 0, name: 'Me', pos: 3 } });
  for (let i = 0; i < 1e4 && !(m.sim && m.phase === 'dead'); i++) m.update(1 / 60);
  assert.equal(m.balls, 6); m.skip(); assert.ok(m.mine || m.phase === 'over');
});

test('a match saved after any ball carries on with the same card', () => {
  for (const at of [1, 6, 13]) {
    const rng = seeded(at), m = new Match(rng);
    m.reset({ sides: [4, 5], you: [true, true] });
    play(m, rng, () => m.phase === 'dead' && m.balls === at);
    const s = JSON.parse(JSON.stringify(m.save())), n = new Match(rng);
    n.load(s);
    assert.equal(n.balls, at); assert.equal(n.runs, m.runs); assert.deepEqual(n.card, m.card); assert.equal(n.striker, m.striker);
    m.advance(); assert.equal(n.phase, m.phase); assert.equal(n.bowler, m.bowler); assert.deepEqual(n.overLog, m.overLog);
    play(n, rng); assert.equal(n.scores.length, 1);
  }
});

test('the toss is fair, sticks, and decides who bats first', () => {
  const rng = seeded(17); let won = 0, first = 0; const n = 2000;
  for (let i = 0; i < n; i++) {
    const t = createTournament({ name: 'T', kind: 'cup', teams: [0, 1, 2, 3], career: { id: 'c', name: 'Me', team: 2, pos: 0 } }, rng);
    const f = t.fixtures.find((x) => x.sides.includes(2)), other = f.sides.find((s) => s !== 2), c = flip(f, 2, i % 2 ? 'heads' : 'tails', rng);
    assert.equal(c.winner === 2, c.call === c.landed);
    if (c.winner === 2) { won++; assert.equal(c.bats, null); batFirst(f, i % 4 < 2 ? 2 : other); }
    const was = JSON.stringify(f);
    flip(f, 2, 'heads', rng); batFirst(f, other); assert.equal(JSON.stringify(f), was);
    assert.equal(f.sides[0], c.bats); assert.deepEqual([...f.sides].sort(), [2, other].sort());
    assert.equal(f.sides[setupFor(t, f).career.side], 2);
    if (f.sides[0] === 2) first++;
  }
  assert.ok(Math.abs(won / n - 0.5) < 0.05, `won ${won}`); assert.ok(Math.abs(first / n - 0.5) < 0.05, `first ${first}`);
});

test('some matches are at night: every league side gets a mix, and the final is under lights', () => {
  for (const kind of ['league', 'playoffs', 'cup']) for (const n of kind === 'cup' ? [4, 8] : [3, 4, 5, 6, 7, 8]) for (let s = 1; s <= 30; s++) {
    const rng = seeded(s * 17 + n), t = createTournament({ name: 'T', kind, teams: [0, 1, 2, 3, 4, 5, 6, 7].slice(0, n), rounds: 1 + (s % 2) }, rng);
    const before = t.fixtures.map((f) => f.night);
    finish(t, rng);
    assert.deepEqual(t.fixtures.slice(0, before.length).map((f) => f.night), before); // times don't move
    assert.ok(t.fixtures.every((f) => typeof f.night === 'boolean') && t.fixtures.some((f) => f.night) && t.fixtures.some((f) => !f.night));
    for (const f of t.fixtures) { assert.equal(setupFor(t, f).night, f.night); if (f.stage === 'Final') assert.ok(f.night); }
    if (kind !== 'cup' && n > 3) for (const team of t.teams) {
      const own = t.fixtures.filter((f) => f.stage.startsWith('Round') && f.sides.includes(team)), dark = own.filter((f) => f.night).length;
      assert.ok(dark > 0 && dark < own.length, `${kind} ${n}: ${dark} of ${own.length}`);
    }
  }
});

test('a tournament saved before night matches gets times for what is left, and keeps what was played by day', () => {
  const rng = seeded(9), t = createTournament({ name: 'T', kind: 'league', teams: [0, 1, 2, 3] }, rng);
  simulate(t, t.fixtures[0], rng); for (const f of t.fixtures) delete f.night;
  schedule(t, rng);
  assert.equal(t.fixtures[0].night, false); assert.ok(t.fixtures.every((f) => typeof f.night === 'boolean') && t.fixtures.some((f) => f.night));
});
