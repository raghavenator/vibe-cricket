// Tournaments: fixtures, tables, knockouts and player stats. No screens in here.
import { Match, OVERS, WICKETS } from './sim.js';
import { TEAMS } from './teams.js';

export const KINDS = {
  league: 'League', playoffs: 'League with playoffs', cup: 'Knockout cup',
};
export const uid = () => Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const resultText = (sides, r) => (r.drawn ? 'Match drawn' : r.winner === null ? 'Match tied' : r.innings ? `${TEAMS[sides[r.winner]].name} win by an innings and ${plural(r.by, r.unit)}` : `${TEAMS[sides[r.winner]].name} win by ${plural(r.by, r.unit)}`);

function shuffle(a, rng) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** `mine` lists the teams you bat for. `career` is a copy of the career batter, whose team is always in. */
export function createTournament({ name, kind, teams, mine = [], rounds = 1, career = null }, rng = Math.random) {
  const t = { id: uid(), name, kind, teams: [...teams], mine: [...mine], rounds, career, fixtures: [], stats: { bat: {}, bowl: {} }, champion: null, runnerUp: null, played: Date.now() };
  // Seasons saved before this format came in don't have the mark, and finish the way they started.
  if (kind === 'playoffs') t.secondChance = true;
  const draw = shuffle(teams, rng);
  if (kind === 'cup') buildCup(t, draw, rng); else buildLeague(t, draw, rounds, rng);
  schedule(t, rng);
  return t;
}

/**
 * Decide which matches are under lights, for any that have no time yet. In a league every team gets a mix.
 * The final is always at night, and the matches leading up to it are split.
 */
export function schedule(t, rng = Math.random) {
  const open = t.fixtures.filter((f) => f.night === undefined);
  if (!open.length) return;
  for (const f of open) if (f.scores) f.night = false; // played before there were lights
  const league = t.fixtures.filter(isLeague), free = open.filter((f) => isLeague(f) && !f.scores);
  if (free.length) {
    // Toss a coin for each match and swap any that make it more even. Of several tries, keep the most even one.
    const lean = (team) => league.reduce((n, f) => n + (f.sides.includes(team) ? (f.night ? 1 : -1) : 0), 0);
    let best = Infinity, times = [];
    for (let k = 0; k < 40; k++) {
      for (const f of free) f.night = rng() < 0.5;
      for (let moved = true; moved;) {
        moved = false;
        for (const f of free) if ((lean(f.sides[0]) + lean(f.sides[1])) * (f.night ? 1 : -1) > 2) { f.night = !f.night; moved = true; }
      }
      const rounds = {}; for (const f of league) rounds[f.stage] = (rounds[f.stage] || 0) + (f.night ? 1 : -1);
      const uneven = t.teams.reduce((n, team) => n + lean(team) ** 2, 0) + Object.values(rounds).reduce((n, r) => n + r * r, 0) / 2; // within a round counts too, but less
      if (uneven < best) { best = uneven; times = free.map((f) => f.night); }
    }
    free.forEach((f, i) => { f.night = times[i]; });
  }
  for (const f of open) {
    if (!f.scores && !isLeague(f)) f.night = f.stage === 'Eliminator' ? false : /^(Final|Qualifier)/.test(f.stage) || t.fixtures.filter((g) => g.stage === f.stage).indexOf(f) % 2 === 1;
  }
}

// sides: [bats first, bats second], decided by a coin toss. A knockout side can start out as null, fed by the
// winner of fixture from[i], or by its loser if that fixture is also `loserOf`.
const fixture = (t, stage, sides, from = null) => { const f = { id: t.fixtures.length, stage, sides, from, scores: null, winner: null, text: '' }; t.fixtures.push(f); return f; };
const toss = (sides, rng) => (rng() < 0.5 ? sides : [sides[1], sides[0]]);

function buildLeague(t, draw, rounds, rng) {
  const ring = draw.length % 2 ? [...draw, null] : draw, n = ring.length;
  for (let k = 0, no = 1; k < rounds; k++) {
    let order = [...ring];
    for (let r = 0; r < n - 1; r++, no++) {
      for (let i = 0; i < n / 2; i++) { const a = order[i], b = order[n - 1 - i]; if (a !== null && b !== null) fixture(t, `Round ${no}`, toss([a, b], rng)); }
      order = [order[0], order[n - 1], ...order.slice(1, n - 1)];
    }
  }
}

const SEEDS = { 2: [0, 1], 4: [0, 3, 1, 2], 8: [0, 7, 3, 4, 1, 6, 2, 5] };
const STAGE = { 2: 'Final', 4: 'Semi-final', 8: 'Quarter-final' };
function buildCup(t, seeds, rng) {
  let size = 2; while (size < seeds.length) size *= 2;
  // A slot is a team, or the fixture whose winner fills it. Spare slots mean a bye.
  let slots = SEEDS[size].map((i) => (i < seeds.length ? { team: seeds[i] } : null));
  while (slots.length > 1) {
    const next = [];
    for (let i = 0; i < slots.length; i += 2) {
      const [a, b] = [slots[i], slots[i + 1]];
      if (!a || !b) { next.push(a || b); continue; }
      const known = a.team !== undefined && b.team !== undefined, sides = [a.team ?? null, b.team ?? null];
      next.push({ fx: fixture(t, STAGE[slots.length], known ? toss(sides, rng) : sides, [a.fx ?? null, b.fx ?? null]).id });
    }
    slots = next;
  }
}

export const nextFixture = (t) => t.fixtures.find((f) => !f.scores && f.sides[0] !== null && f.sides[1] !== null) || null;
/** Will you be batting in this one? */
export const isMine = (t, f) => (t.career ? f.sides.includes(t.career.team) : f.sides.some((s) => t.mine.includes(s)));
const isLeague = (f) => f.stage.startsWith('Round');

/** Match options for a fixture. `both` lets you bat for two teams you don't otherwise control. */
export function setupFor(t, f, both = false) {
  const side = t.career ? f.sides.indexOf(t.career.team) : -1;
  return {
    sides: f.sides, you: f.sides.map((s) => !t.career && (both || t.mine.includes(s))),
    career: side >= 0 ? { side, name: t.career.name, pos: t.career.pos } : null,
    night: !!f.night,
  };
}

/**
 * The toss, for a match you play in. `team` calls it. Lose, and the other side picks for themselves.
 * It is kept on the fixture, so backing out does not get you another go.
 */
export function flip(f, team, call, rng = Math.random) {
  if (f.toss) return f.toss;
  const landed = rng() < 0.5 ? 'heads' : 'tails', other = f.sides.find((s) => s !== team);
  f.toss = { team, call, landed, winner: call === landed ? team : other, bats: null };
  if (f.toss.winner === other) batFirst(f, rng() < 0.5 ? other : team);
  return f.toss;
}
/** Settle who bats first after the toss. */
export function batFirst(f, team) {
  if (f.toss.bats !== null) return;
  f.toss.bats = team;
  if (f.sides[0] !== team) { f.sides = [f.sides[1], f.sides[0]]; f.from?.reverse(); }
}

/** Play a whole fixture on paper. */
export function simulate(t, f, rng = Math.random) {
  const m = new Match(rng);
  m.reset({ ...setupFor(t, f), you: [false, false], career: null });
  if (t.career && f.sides.includes(t.career.team)) throw new Error('that one is yours to play');
  m.skip(); m.startNext(); m.skip();
  return record(t, f, m.scores, m.result, rng);
}

/** Book a finished match: result, stats, and whatever it decides next. */
export function record(t, f, scores, result, rng = Math.random) {
  if (f.scores) return f;
  t.played = Date.now();
  f.scores = scores; f.text = resultText(f.sides, result); f.winner = result.winner === null ? null : f.sides[result.winner];
  if (f.winner === null && !isLeague(f)) {
    // Knockouts need a winner: most boundaries, then fewest wickets lost, then whoever batted second.
    const hits = scores.map((s) => s.fours + s.sixes), w = scores.map((s) => s.wickets);
    const i = hits[0] !== hits[1] ? +(hits[1] > hits[0]) : w[0] !== w[1] ? +(w[1] < w[0]) : 1;
    f.winner = f.sides[i];
    f.text = `Tied, ${TEAMS[f.winner].name} go through on ${hits[0] !== hits[1] ? 'boundaries' : w[0] !== w[1] ? 'wickets lost' : 'batting second'}`;
    if (f.stage === 'Final') f.text = f.text.replace('go through', 'win');
  }
  tally(t, f);
  for (const g of t.fixtures) {
    if (!g.from?.includes(f.id)) continue;
    g.sides[g.from.indexOf(f.id)] = g.loserOf === f.id ? f.sides.find((s) => s !== f.winner) : f.winner;
    if (!g.sides.includes(null)) g.sides = settle(g, rng);
  }
  if (t.kind !== 'cup' && t.fixtures.every((g) => g.scores)) {
    const order = table(t).map((r) => r.team);
    if (t.kind === 'league') { t.champion = order[0]; t.runnerUp = order[1]; }
    else if (!t.fixtures.some((g) => g.stage === 'Final')) {
      if (t.secondChance && through(t) === 4) {
        // First and second play for a place in the final. The loser gets another go, against the winner of third v fourth.
        const q1 = fixture(t, 'Qualifier 1', toss([order[0], order[1]], rng)), el = fixture(t, 'Eliminator', toss([order[2], order[3]], rng));
        const q2 = fixture(t, 'Qualifier 2', [null, null], [q1.id, el.id]); q2.loserOf = q1.id;
        fixture(t, 'Final', [null, null], [q1.id, q2.id]);
      } else if (through(t) === 4) {
        const a = fixture(t, 'Semi-final', toss([order[0], order[3]], rng)), b = fixture(t, 'Semi-final', toss([order[1], order[2]], rng));
        fixture(t, 'Final', [null, null], [a.id, b.id]);
      } else fixture(t, 'Final', toss([order[0], order[1]], rng));
    }
  }
  schedule(t, rng);
  if (f.stage === 'Final') { t.champion = f.winner; t.runnerUp = f.sides.find((s) => s !== f.winner); }
  return f;
}
/** Both finalists known: toss for who bats first, keeping `from` lined up. */
function settle(g, rng) { if (rng() < 0.5) { g.from.reverse(); return [g.sides[1], g.sides[0]]; } return g.sides; }

/** A team's latest results in this tournament, oldest first: 'W', 'L' or 'T'. Playoffs count. */
export const form = (t, team, n = 5) => t.fixtures.filter((f) => f.scores && f.sides.includes(team)).slice(-n)
  .map((f) => (f.winner === null ? 'T' : f.winner === team ? 'W' : 'L'));

/** How many teams go through from the table to the playoffs. */
export const through = (t) => (t.teams.length > (t.secondChance ? 3 : 4) ? 4 : 2);

/** League table: two points a win, one a tie, then net run rate. */
export function table(t) {
  const rows = Object.fromEntries(t.teams.map((team) => [team, { team, played: 0, won: 0, lost: 0, tied: 0, points: 0, rf: 0, bf: 0, ra: 0, ba: 0 }]));
  for (const f of t.fixtures) {
    if (!f.scores || !isLeague(f)) continue;
    f.sides.forEach((team, i) => {
      const r = rows[team], a = f.scores[i], b = f.scores[1 - i];
      // Bowled out counts as using every over.
      const used = (s) => (s.wickets >= WICKETS ? OVERS * 6 : s.balls);
      r.played++; r.rf += a.runs; r.bf += used(a); r.ra += b.runs; r.ba += used(b);
      if (f.winner === null) { r.tied++; r.points++; } else if (f.winner === team) { r.won++; r.points += 2; } else r.lost++;
    });
  }
  return Object.values(rows).map((r) => ({ ...r, nrr: r.played ? (r.rf / r.bf - r.ra / r.ba) * 6 : 0 }))
    .sort((a, b) => b.points - a.points || b.nrr - a.nrr || b.rf - a.rf || a.team - b.team);
}

function tally(t, f) {
  f.scores.forEach((s, i) => {
    const team = f.sides[i], other = f.sides[1 - i];
    for (const b of s.card.batters) addKnock((t.stats.bat[`${team}:${b.name}`] ??= newBat(b.name, team, b.you)), b);
    for (const b of s.card.bowlers) {
      const w = (t.stats.bowl[`${other}:${b.name}`] ??= { name: b.name, team: other, matches: 0, balls: 0, runs: 0, wickets: 0, best: [0, 0] });
      w.matches++; w.balls += b.balls; w.runs += b.runs; w.wickets += b.wickets;
      if (w.matches === 1 || b.wickets > w.best[0] || (b.wickets === w.best[0] && b.runs < w.best[1])) w.best = [b.wickets, b.runs];
    }
  });
}
export const newBat = (name, team, you) => ({ name, team, ...(you && { you: true }), matches: 0, innings: 0, outs: 0, runs: 0, balls: 0, fours: 0, sixes: 0, high: 0, highNo: false, fifties: 0, hundreds: 0, ducks: 0 });
export function addKnock(r, b) {
  r.matches++;
  if (!b.in) return r;
  r.innings++; r.runs += b.runs; r.balls += b.balls; r.fours += b.fours; r.sixes += b.sixes;
  if (b.out) { r.outs++; if (!b.runs) r.ducks++; }
  if (b.runs >= 100) r.hundreds++; else if (b.runs >= 50) r.fifties++;
  if (b.runs > r.high || (b.runs === r.high && !b.out)) { r.high = b.runs; r.highNo = !b.out; }
  return r;
}
export const battingList = (t) => Object.values(t.stats.bat).filter((b) => b.innings).sort((a, b) => b.runs - a.runs || a.balls - b.balls);
export const bowlingList = (t) => Object.values(t.stats.bowl).sort((a, b) => b.wickets - a.wickets || a.runs / a.balls - b.runs / b.balls);
export const average = (b) => (b.outs ? (b.runs / b.outs).toFixed(1) : b.innings ? `${b.runs}*` : '-');

/** Every knock the career batter has played in these tournaments, oldest first. */
export function knocks(list) {
  return list.flatMap((t) => t.fixtures.filter((f) => f.scores && f.sides.includes(t.career.team)).map((f) => {
    const i = f.sides.indexOf(t.career.team);
    return { t, f, against: f.sides[1 - i], bat: f.scores[i].card.batters.find((b) => b.you), won: f.winner === null ? null : f.winner === t.career.team };
  }));
}
export const careerTotals = (career, list) => knocks(list).reduce((r, k) => addKnock(r, k.bat), newBat(career.name, career.team, true));
