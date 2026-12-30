// The whole match, with no rendering in it. Units are metres and seconds.
//
//   x  along the pitch: striker's stumps at 0, bowler's stumps at 20.12
//   y  up
//   z  towards the camera (the off side for our right-hander)
//
// Batting happens in the z = 0 plane. Once the ball is hit it gets a little z
// from the timing of the shot, so fielders have to actually go and get it.

import { squadFor } from './teams.js';

export const PITCH = 20.12;
export const CREASE = 1.22;
export const STUMP_H = 0.711;
export const FIELD = { cx: 10.06, r: 55 }; // rope: ~65 m straight, ~45 m behind
export const BALL_R = 0.065; // real ball is 0.036, doubled-ish so you can see it
export const BAT = { sweet: 0.56, toe: 0.84, half: 0.035 };
export const RELEASE = { x: 18.75, y: 2.05, z: 0.55 };
export const WICKETS = 5;
export const OVERS = 5;
/**
 * five: the usual game, six a side. ten and twenty: eleven a side. test: eleven a side, two innings each over five days.
 * risk and hit: how much simulated batters rein in wickets and boundaries, with a long innings to get through.
 * A real day is 90 overs, but this game moves faster. At 70, about one simulated Test in six is drawn, much like the real thing.
 */
export const FORMATS = {
  five: { label: '5 overs', size: 6, overs: 5 },
  ten: { label: '10 overs', size: 11, overs: 10 },
  twenty: { label: '20 overs', size: 11, overs: 20, risk: 0.66, hit: 0.7 },
  test: { label: 'Test match', size: 11, days: 5, perDay: 70 },
};
const CHANGE = 12; // balls lost from the day between innings in a Test
const FOLLOW_ON = 200;
export const WAIST = 1.0; // a full toss above this at the crease is a no-ball

const G = 9.81;
const DRAG = 0.0078;
const H = 1 / 480;
const RUN_TIME = 2.45, HURRY = 2.05; // seconds per run, and when a misfield has them sprinting
const SPEED_CAP = 40;

// The bat is a weight on the end of two arms, and the pointer drags it by the blade.
// These numbers were fitted to a recording of somebody playing Foddy's Top Spinner,
// so the lag, the heft and the follow-through match it. All per real second, so the
// slowed-down delivery does not change the feel.
const SWING = {
  pull: 82.5, damp: 2.44, max: 124, // spring from the pointer to the blade
  grip: 0.956, // how far down towards the sweet spot it pulls
  hands: 0.032, // weight of the arms next to the blade's 1
  air: 8.2, stiff: 49.7, // drag on the blade and on the arms
  lift: 0.2, // aim this far above the pointer, to make up for the blade's weight
  sag: 21, reach: 0.58, // the blade's weight, and how far the arms go
  hold: 520, holdX: 0.36, holdY: -0.11, // where the arms like to carry the hands, from the shoulder
};
const SWING_MIN = -240, SWING_MAX = 80;
const SAVED = ['team', 'target', 'scores', 'result', 'runs', 'balls', 'wickets', 'fours', 'sixes', 'longest', 'extras', 'freeHit', 'rebowl', 'overLog', 'history', 'card', 'striker', 'partner', 'spent', 'day'];
const POWER_SCALE = 0.29; // lower hits harder
const DEG = Math.PI / 180;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hyp = Math.hypot;
const ease = (v, a, b) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export const BOWLERS = {
  medium: { label: 'Medium pace', kph: [108, 122], run: 5.2, runTime: 2.3, scale: 0.6, keeper: -8.5 },
  fast: { label: 'Fast', kph: [130, 147], run: 6.4, runTime: 2.5, scale: 0.56, keeper: -12 },
  spin: { label: 'Spin', kph: [78, 92], run: 2.6, runTime: 1.7, scale: 0.74, keeper: -1.7 },
};
const ROTATION = ['medium', 'spin', 'fast', 'medium', 'fast'];

const FIELDS = [
  [[38, 13], [42, -13], [59, -4], [-28, 10]],
  [[36, -12], [56, 21], [59, -10], [-27, -8]],
  [[34, 12], [40, -6], [58, 14], [-30, 9]],
  [[41, 5], [55, -23], [56, 22], [-26, -11]],
];

/** One physics step for a loose ball. Returns true if it bounced. */
export function stepBall(b, dt, ey = 0.44, fh = 0.9) {
  if (b.rolling) {
    const s = hyp(b.vx, b.vz);
    const ns = Math.max(0, s - (2.6 + 0.045 * s) * dt);
    const k = s > 0 ? ns / s : 0;
    b.vx *= k; b.vz *= k;
    b.x += b.vx * dt; b.z += b.vz * dt; b.y = BALL_R;
    return false;
  }
  const s = hyp(b.vx, b.vy, b.vz);
  b.vx -= DRAG * s * b.vx * dt;
  b.vy -= (DRAG * s * b.vy + G) * dt;
  b.vz -= DRAG * s * b.vz * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.y < BALL_R && b.vy < 0) {
    b.y = BALL_R;
    b.vy = -b.vy * ey;
    b.vx *= fh; b.vz *= fh;
    if (b.vy < 0.6) { b.vy = 0; b.rolling = true; }
    return true;
  }
  return false;
}

const radius = (x, z) => hyp(x - FIELD.cx, z);

function launchFor(speed, landX) {
  let lo = -0.45, hi = 0.5;
  for (let i = 0; i < 26; i++) {
    const a = (lo + hi) / 2;
    const b = { x: RELEASE.x, y: RELEASE.y, z: 0, vx: -speed * Math.cos(a), vy: speed * Math.sin(a), vz: 0 };
    for (let n = 0; n < 900 && !stepBall(b, 1 / 240); n++);
    if (b.x > landX) lo = a; else hi = a;
  }
  return (lo + hi) / 2;
}

/** Training nets: one batter, no overs, nothing at stake. The first choice in each list is the default. */
export const NETS = { fielders: [false, true], bowler: ['any', 'fast', 'medium', 'spin'], length: ['any', 'yorker', 'full', 'good', 'short'] };
/** Where the cage stands: behind the stumps, and up the far side. */
export const CAGE = { back: -3.2, side: -3, front: 3.4, high: 3.4 };
const LENGTHS = { yorker: [0, 0.03], full: [0.2, 0.42], good: [0.42, 0.8], short: [0.8, 1] }; // slices of the roll in makeDelivery

export class Match {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.events = [];
    this.pointer = { x: 0.9, y: 0.35 };
    this.reset();
  }

  /**
   * A new match. sides: which two teams, batting first then second. you: which of them you bat for.
   * squads: both sides in batting order, when they are made up for the day (the career batter is already in there).
   * freeHits: whether a no-ball earns one. night: under lights. It plays the same, and only the ground looks different.
   * career: { side, name, pos } when you play as a single batter; everyone else is simulated.
   */
  reset({ sides = [0, 1], you = [true, true], career = null, nets = null, format = 'five', squads = null, freeHits = true, night = false } = {}) {
    this.setup = { sides, you, career, ...(format !== 'five' && { format }), ...(squads && { squads }), ...(!freeHits && { freeHits }), ...(night && { night }), ...(nets && { nets: { fielders: false, bowler: 'any', length: 'any', ...nets } }) };
    this.squads = squads || sides.map((t, i) => squadFor(t, career?.side === i ? career : null));
    this.team = 0; this.target = null; this.scores = []; this.result = null; this.spent = 0; this.day = 1;
    this.startInnings();
  }

  /** On to the next innings: the chase, or whichever one is due in a Test. */
  startNext() {
    const { team, target } = this.decide();
    this.team = team; this.target = target;
    this.startInnings();
  }

  get format() { return FORMATS[this.setup.format || 'five']; }
  get freeHits() { return this.setup.freeHits !== false; }
  get isTest() { return this.setup.format === 'test'; }
  /** Wickets that end an innings. */
  get allOut() { return this.squads[this.team].length - 1; }
  /** Balls left: in the innings, or in the whole match for a Test. */
  get left() { const f = this.format; return f.overs ? f.overs * 6 - this.balls : f.days * f.perDay * 6 - this.spent - this.balls; }
  /** Overs left in today's play. */
  get today() { return Math.max(0, Math.ceil((this.day * this.format.perDay * 6 - this.spent - this.balls) / 6)); }
  /** Runs a side has made in its finished innings. */
  total(team) { return this.scores.reduce((n, s) => n + (s.team === team ? s.runs : 0), 0); }
  /** How far the batting side is ahead over the match so far. Negative when behind. */
  get lead() { return this.total(this.team) + this.runs - this.total(1 - this.team); }

  /** With an innings just finished: either { result }, or who bats next and what they need. */
  decide() {
    const s = this.scores, n = s.length, last = s[n - 1], a = last.team, ahead = this.total(a) - this.total(1 - a);
    const chased = () => {
      if (ahead > 0) return { result: { winner: a, by: last.all - last.wickets, unit: 'wicket' } };
      if (this.isTest && last.wickets < last.all) return { result: { winner: null, drawn: true } };
      return { result: ahead ? { winner: 1 - a, by: -ahead, unit: 'run' } : { winner: null } };
    };
    if (n === (this.isTest ? 4 : 2)) return chased();
    if (!this.isTest) return { team: 1, target: ahead + 1 };
    if (n === 3 && last.wickets >= last.all && ahead < 0) return { result: { winner: 1 - a, by: -ahead, unit: 'run', innings: true } };
    if (this.spent >= this.format.days * this.format.perDay * 6) return { result: { winner: null, drawn: true } };
    if (n === 1) return { team: 1, target: null };
    if (n === 2) return ahead <= -FOLLOW_ON ? { team: a, target: null, followOn: true } : { team: 1 - a, target: null };
    return { team: 1 - a, target: ahead + 1 };
  }

  /** Has the captain seen enough? Only between overs, and with more patience while you are at the crease. */
  declares() {
    if (!this.isTest || this.target !== null || this.rebowl || this.balls % 6) return false;
    const me = this.card.batters.find((b) => b.you && b.in && !b.out), more = me ? 100 : 0, n = this.scores.length, left = this.left / 6;
    if (me && me.runs % 100 >= 80) return false; // nobody declares on you in the nineties
    if (n === 0) return this.runs >= 500 + more;
    if (n === 1) return this.runs >= 450 + more && this.lead >= 200;
    return left >= 12 && this.lead >= Math.min(500, Math.max(230, left * 3.5 + 30)) + more;
  }

  get nets() { return this.setup.nets || null; }
  /** In the nets with nobody out there: just you, the bowler and the cage. */
  get alone() { return !!this.nets && !this.nets.fielders; }
  /** Change what the nets throw at you. A bowler still running in starts again; otherwise it waits for the next ball. */
  setNets(change) { Object.assign(this.nets, change); if (this.phase === 'runup') this.nextBall(); }
  /** How hard the bowling is trying. It builds through an innings, and stays put in the nets. */
  get level() {
    if (this.nets) return 1;
    if (this.isTest) return Math.min(3, this.card.batters[this.striker].balls / 40); // they work you out as you settle in
    return this.over * OVERS / this.format.overs;
  }

  /** Do you have any batting to do in this innings? */
  plays(side = this.team) { const { you, career } = this.setup; return career ? career.side === side : you[side]; }
  /** Is the batter on strike yours to control? */
  get mine() { return this.plays() && (!this.setup.career || !!this.card.batters[this.striker].you); }

  /** Everything needed to pick the match up again between balls. */
  save() {
    const s = { setup: this.setup, closed: this.phase === 'over' };
    for (const k of SAVED) s[k] = this[k];
    return JSON.parse(JSON.stringify(s));
  }
  load(s) {
    this.reset(s.setup);
    for (const k of SAVED) if (k in s) this[k] = s[k]; // games saved by older versions lack a few
    if (!('rebowl' in s)) this.rebowl = this.freeHit;
    this.scores.forEach((t, i) => { t.team ??= i; t.all ??= WICKETS; });
    this.events.length = 0;
    if (s.closed) this.phase = 'over'; else if (this.balls) this.advance(); else this.nextBall();
  }

  get won() { return this.target !== null && this.runs >= this.target; }

  closeInnings() {
    this.phase = 'over';
    const { runs, balls, wickets, fours, sixes, longest, extras, card } = this;
    const all = this.allOut, declared = wickets < all && !this.won && this.left > 0;
    this.scores.push({ team: this.team, runs, balls, wickets, all, ...(declared && { declared }), fours, sixes, longest, extras, card });
    this.spent += balls + (this.isTest ? CHANGE : 0);
    this.result = this.decide().result || null;
    this.emit(this.result ? 'gameover' : 'break');
  }

  startInnings() {
    this.runs = 0; this.balls = 0; this.wickets = 0;
    if (this.isTest) this.day = this.dayNow;
    this.fours = 0; this.sixes = 0; this.longest = 0; this.extras = 0; this.freeHit = this.rebowl = false;
    this.overLog = [];
    this.history = []; this.last = null; this.sim = this.back = this.held = false;
    const blank = ({ name, you }) => ({ name, runs: 0, balls: 0, fours: 0, sixes: 0, out: null, in: false, ...(you && { you }) });
    this.card = { batters: this.squads[this.team].map(blank), bowlers: [], falls: [] };
    this.striker = 0; this.partner = 1;
    this.card.batters[0].in = this.card.batters[1].in = true;
    this.acc = 0; this.time = 0;
    this.bat = { leanX: 0, crouch: 0, angle: -110, high: 0, top: SWING_MAX, cool: 0 };
    this.solveBat(0);
    this.bat.prev = this.batPose();
    this.nextBall();
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  rand(a, b) { return a + (b - a) * this.rng(); }
  /** The day of a Test the next ball belongs to. */
  get dayNow() { const { days, perDay } = this.format; return Math.min(days, 1 + Math.floor((this.spent + this.balls) / (perDay * 6))); }
  /** Between innings: the day the next one starts on. */
  get dayNext() { const { days, perDay } = this.format; return Math.min(days, 1 + Math.floor(this.spent / (perDay * 6))); }
  get over() { return Math.floor(this.balls / 6); }

  /** How fast game time runs. The delivery is slowed so real speeds are playable. */
  get timeScale() {
    if (this.phase === 'delivery') return Math.min(this.type.scale + this.level * 0.018, 0.95);
    if (this.phase === 'play') return this.playT < 0.2 ? 0.75 : this.fielded || this.ball.rolling ? 1.45 : 1.15;
    return 1;
  }

  nextBall() {
    const newOver = this.balls % 6 === 0 && !this.rebowl; // a no-ball has to be bowled again, so the over is still going
    if (newOver) this.overLog = [];
    const side = this.squads[1 - this.team], turn = side.length > 6 && this.turn(side); // six in the field, however many bat
    const want = this.nets?.bowler;
    this.kind = turn ? turn.kind : !want ? ROTATION[this.over % ROTATION.length] : want === 'any' ? ROTATION[Math.floor(this.rng() * 3)] : want;
    this.type = BOWLERS[this.kind];
    const f = FIELDS[this.over % FIELDS.length];
    this.phase = 'runup';
    this.bowlT = -this.type.runTime - 0.5;
    const bowler = turn || side.find((q) => q.kind === this.kind), keeper = side.find((q) => q.keeper);
    const names = [bowler, keeper, ...side.filter((q) => q !== bowler && q !== keeper)].map((q) => q.name);
    this.bowler = bowler.name; this.bowlSkill = bowler.bowl;
    this.fielders = [
      { role: 'bowler', x: 0, z: 0.75, react: 0.42, speed: 5.5 },
      { role: 'keeper', x: this.type.keeper, z: 0, react: 0.22, speed: 6 },
      ...f.map(([x, z]) => ({ role: 'field', x, z, react: 0.5, speed: 5.7 })),
    ].map((o, i) => ({ ...o, name: names[i], heading: Math.atan2(-o.z, -o.x), v: 0, state: 'idle', t: 0, cool: 0, last: Infinity, target: null }));
    this.fielders[1].heading = 0;
    if (this.alone) this.fielders.length = 1;
    this.moveBowler();
    this.runner = { active: false, p: 0, done: 0 };
    this.ball = { x: RELEASE.x, y: RELEASE.y, z: RELEASE.z, vx: 0, vy: 0, vz: 0, held: this.fielders[0] };
    this.hit = null; this.fielded = null; this.bowled = false;
    this.bat.cool = 0;
    // Balls you don't face are played out on the scoreboard: steadily while you wait
    // at the other end, quickly before you come in or once you are out.
    const pause = this.sim && this.last === 'W' && !this.held; // a live wicket has had its pause already
    const watching = this.sim; this.held = false;
    this.sim = !this.mine;
    this.delivery = this.sim ? null : this.makeDelivery();
    this.noball = !this.sim && this.tooHigh(); this.called = false;
    this.back = watching && !this.sim; // your turn again: the bowler waits while you get set
    if (this.back) this.bowlT -= 1.7;
    this.simT = pause ? 2.8 : this.card.batters[this.partner].you ? (this.isTest ? 0.5 : 0.9) : this.isTest ? 0.1 : 0.22; // time to read a wicket
    this.emit('newball', { newOver, sim: this.sim });
  }

  /** Whose over it is with five bowlers to share the work. In a Test they bowl in pairs, five overs each, then rest. */
  turn(side) {
    const five = side.filter((q) => q.kind).reverse(), n = this.over; // the quicks bat last and bowl first
    return five[(this.isTest ? Math.floor(n / 10) * 2 + (n % 2) : n) % five.length];
  }

  /** Does this ball reach the batter above the waist without bouncing? */
  tooHigh() {
    const d = this.delivery, a = launchFor(d.speed, d.land), b = { ...RELEASE, vx: -d.speed * Math.cos(a), vy: d.speed * Math.sin(a), vz: 0 };
    while (b.x > CREASE) if (stepBall(b, H)) return false;
    return b.y > WAIST;
  }
  /** No-balls and free hits can't get you out. */
  get safe() { return this.noball || this.freeHit; }

  makeDelivery() {
    const kph = this.rand(...this.type.kph) + Math.min(this.level * 0.8, 10);
    const only = LENGTHS[this.nets?.length], roll = only ? this.rand(...only) : this.rng();
    const spin = this.kind === 'spin';
    let name, land, ey = 0.56, fh = 0.87, speed = kph / 3.6;
    // Variety opens up as the innings goes on.
    const spice = clamp(0.35 + this.level * 0.12, 0, 1);
    if (roll < 0.1 * spice) { name = 'Yorker'; land = this.rand(1.0, 2.0); }
    else if (roll < 0.2 * spice + 0.03) { name = 'Full toss'; land = this.rand(-3.5, -1.5); }
    else if (roll < 0.42) { name = 'Full'; land = this.rand(3, 5); }
    else if (roll < 0.8) { name = 'Good length'; land = this.rand(5.2, 7.4); }
    else if (spin) { name = 'Short'; land = this.rand(7, 8.5); }
    else if (roll < 0.9) { name = 'Short'; land = this.rand(7.8, 9); ey = 0.6; }
    else { name = 'Bouncer'; land = this.rand(9.2, 10.4); ey = 0.72; fh = 0.9; }
    if (spin) {
      ey = this.rand(0.5, 0.66); fh = this.rand(0.74, 1);
      if (fh > 0.93 && land > 2) name = 'Skidder';
    } else if (this.level > 0 && this.rng() < 0.14) { speed *= 0.76; name = 'Slower ball'; }
    return { name, land, ey, fh, speed, kph: speed * 3.6, swing: this.rand(-0.35, 0.35) };
  }

  moveBowler() {
    const b = this.fielders[0], V = this.type.run, t = this.bowlT;
    b.x = t < 0 ? 19.1 - V * Math.max(t, -this.type.runTime) : 19.1 - V * (1 - Math.exp(-2.2 * t)) / 2.2;
    b.v = t < -this.type.runTime ? 0 : t < 0 ? V : V * Math.exp(-2.2 * t);
    b.heading = Math.PI;
  }

  update(dt) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= H) { this.acc -= H; this.step(H); }
  }

  // --- bat -----------------------------------------------------------------

  /**
   * Two weights, hands and blade, a fixed distance apart. A spring drags the blade
   * to the pointer, the hands follow as far as the arms allow, and the body leans
   * a little after the hands. Inside arm's reach the blade sits on the pointer;
   * beyond it the bat stretches out and points there. The turf does not stop it.
   *
   * For a short ball close in, the batter stands tall and gets the hands up above
   * the blade, and the wrists will not let the bat flip over.
   */
  solveBat(dt) {
    const b = this.bat, p = this.pointer, len = BAT.sweet;
    if (b.hx === undefined) {
      Object.assign(b, { hx: 1.2, hy: 0.85, hvx: 0, hvy: 0, bvx: 0, bvy: 0, bx: 1.2 + len * Math.cos(b.angle * DEG), by: 0.85 + len * Math.sin(b.angle * DEG) });
    }
    const h = dt / this.timeScale;
    if (h) {
      const S = SWING, g = S.grip;
      let fx = S.pull * (p.x - b.hx - (b.bx - b.hx) * g), fy = S.pull * (p.y + S.lift - b.hy - (b.by - b.hy) * g);
      const f = hyp(fx, fy);
      if (f > S.max) { fx *= S.max / f; fy *= S.max / f; }
      fx -= S.damp * (b.hvx + (b.bvx - b.hvx) * g);
      fy -= S.damp * (b.hvy + (b.bvy - b.hvy) * g);
      const high = ease(p.y, 0.8, 1.25) * ease(p.x, 0.85, 1.2) * (1 - ease(p.x, 1.9, 2.5));
      b.high += (high - b.high) * (1 - Math.exp(-h / 0.05));
      const holdX = S.holdX * (1 - 0.35 * b.high), holdY = S.holdY + (0.42 - S.holdY) * b.high, hold = S.hold * (1 + 5 * b.high);
      const wh = 1 / S.hands, slowH = Math.exp(-S.stiff * h), slowB = Math.exp(-S.air * h);
      this.placeShoulder();
      b.hvx = (b.hvx + (fx * (1 - g) * wh + hold * (b.shX + holdX - b.hx)) * h) * slowH;
      b.hvy = (b.hvy + (fy * (1 - g) * wh + hold * (b.shY + holdY - b.hy)) * h) * slowH;
      b.bvx = (b.bvx + fx * g * h) * slowB;
      b.bvy = (b.bvy + (fy * g - S.sag) * h) * slowB;
      const { hx, hy, bx, by } = b;
      b.hx += b.hvx * h; b.hy += b.hvy * h; b.bx += b.bvx * h; b.by += b.bvy * h;
      this.placeShoulder();
      for (let i = 0; i < 3; i++) {
        const dx = b.bx - b.hx, dy = b.by - b.hy, l = hyp(dx, dy) || 1, u = (l - len) / l / (wh + 1);
        b.hx += dx * u * wh; b.hy += dy * u * wh; b.bx -= dx * u; b.by -= dy * u;
        const ax = b.hx - b.shX, ay = b.hy - b.shY, a = hyp(ax, ay);
        if (a > S.reach) { b.hx = b.shX + ax * S.reach / a; b.hy = b.shY + ay * S.reach / a; }
      }
      // Wrists only turn so far.
      const turn = Math.atan2(b.by - b.hy, b.bx - b.hx) / DEG - b.angle;
      b.angle += turn - 360 * Math.round(turn / 360);
      const top = SWING_MAX + (-25 - SWING_MAX) * b.high;
      b.top += clamp(top - b.top, -500 * h, 500 * h);
      const lim = clamp(b.angle, SWING_MIN, b.top);
      if (lim !== b.angle) { b.angle = lim; b.bx = b.hx + len * Math.cos(lim * DEG); b.by = b.hy + len * Math.sin(lim * DEG); }
      b.hvx = (b.hx - hx) / h; b.hvy = (b.hy - hy) / h; b.bvx = (b.bx - bx) / h; b.bvy = (b.by - by) / h;
    } else this.placeShoulder();
    b.dx = Math.cos(b.angle * DEG);
    b.dy = Math.sin(b.angle * DEG);
  }

  placeShoulder() {
    const b = this.bat;
    b.shX = 1.08 + 0.22 * (b.hx - 1.2);
    b.shY = 1.27 + 0.1 * (b.hy - 0.9) + 0.12 * b.high;
    b.leanX = (b.shX - 0.98) / 0.8;
    b.crouch = 1.38 - b.shY;
  }

  /** Title screen and pauses: the bat still follows you, nothing else moves. */
  idle(dt) {
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= H) this.solveBat(Math.min(H, left));
    this.bat.prev = this.batPose();
  }

  batPose() { const { hx, hy, dx, dy } = this.bat; return { hx, hy, dx, dy }; }

  collideBat(px, py) {
    const bt = this.bat, a = bt.prev, b = this.ball;
    const s0 = a.dx * (py - a.hy) - a.dy * (px - a.hx);
    const rx = b.x - bt.hx, ry = b.y - bt.hy;
    const s1 = bt.dx * ry - bt.dy * rx;
    const u = rx * bt.dx + ry * bt.dy;
    if (u < 0 || u > BAT.toe + BALL_R * 0.6) return false;
    const R = BALL_R + BAT.half;
    if (Math.abs(s1) > R && s0 * s1 > 0) return false;
    if (Math.abs(s0) > 0.6) return false;
    const side = s0 >= 0 ? 1 : -1;
    let nx = -bt.dy * side, ny = bt.dx * side;
    // A touch of help: the face plays a little straighter than it really is.
    // More so up high, or every pull would go straight up.
    nx += Math.sign(nx) * (0.55 + 1.3 * ease(b.y, 0.75, 1.15));
    const nl = hyp(nx, ny);
    nx /= nl; ny /= nl;
    const power = this.timeScale / (H * POWER_SCALE); // judged on how fast you really swung
    const cvx = (bt.hx + bt.dx * u - (a.hx + a.dx * u)) * power;
    const cvy = (bt.hy + bt.dy * u - (a.hy + a.dy * u)) * power;
    const rvx = b.vx - cvx, rvy = b.vy - cvy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return false;

    // Apparent restitution: lively in the middle, dead at the toe and handle.
    const mid = Math.exp(-(((u - BAT.sweet) / 0.26) ** 2));
    const q = 0.02 + 0.27 * mid;
    const tx = -ny, ty = nx, vt = (rvx * tx + rvy * ty) * 0.75;
    let vx = cvx + tx * vt - q * vn * nx;
    let vy = cvy + ty * vt - q * vn * ny;
    if (vy < 0) vy *= 0.5; // a drive into the ground still races away
    if (vx > 0 && vy > vx) { const s = hyp(vx, vy); vx = s * 0.8; vy = s * 0.6; } // skiers become big hits
    let sp = hyp(vx, vy);
    if (sp > SPEED_CAP) { vx *= SPEED_CAP / sp; vy *= SPEED_CAP / sp; sp = SPEED_CAP; }

    // Early goes to leg, late goes to off, a mishit goes anywhere.
    const early = b.x - (bt.shX + 0.35);
    const az = clamp(-early * 1.1 + this.rand(-1, 1) * (0.08 + 0.4 * (1 - mid)), -0.75, 0.75);
    b.vz = vx * Math.sin(az) * Math.sign(vx || 1);
    b.vx = vx * Math.cos(az);
    b.vy = vy;
    b.x = bt.hx + bt.dx * u + nx * (R + 0.005);
    b.y = Math.max(BALL_R, bt.hy + bt.dy * u + ny * (R + 0.005));
    b.rolling = false;
    bt.cool = 0.25;
    this.hit = { speed: sp, mid, loft: Math.atan2(vy, hyp(vx, b.vz)), x: b.x, y: b.y, grounded: false };
    this.phase = 'play';
    this.playT = 0;
    this.misfield = false; this.nextLook = 0.25;
    this.plan();
    this.hit.carry = this.carry();
    this.emit('bat', { speed: sp, mid, loft: this.hit.loft });
    return true;
  }

  carry() {
    const b = { ...this.ball };
    for (let i = 0; i < 1500 && !stepBall(b, 1 / 120); i++);
    this.hit.six = radius(b.x, b.z) > FIELD.r; // lands over the rope, if nobody gets a hand to it
    return hyp(b.x, b.z);
  }

  // --- fielding --------------------------------------------------------------

  /** Look ahead along the ball's path and send the nearest two after it. */
  plan() {
    if (this.alone) { this.eta = Infinity; return; }
    const b = { ...this.ball }, path = [], dt = 1 / 60;
    let rope = false;
    for (let i = 0; i < 720; i++) {
      stepBall(b, dt);
      path.push({ t: (i + 1) * dt, x: b.x, y: b.y, z: b.z });
      if (radius(b.x, b.z) > FIELD.r) { rope = true; break; }
      if (b.rolling && hyp(b.vx, b.vz) < 0.05) break;
    }
    const end = path[path.length - 1];
    const bids = this.fielders.map((f) => {
      const react = Math.max(0, f.react - (this.playT || 0)) + f.cool;
      for (const p of path) {
        if (p.y > 2.3 || p.t < react) continue;
        const need = hyp(p.x - f.x, p.z - f.z);
        if (need <= Math.max(0, p.t - react) * f.speed + 0.55) return { f, t: p.t, p, ok: true };
      }
      const need = hyp(end.x - f.x, end.z - f.z);
      return { f, t: Math.max(end.t, react + need / f.speed), p: end, ok: !rope };
    }).sort((m, n) => (n.ok - m.ok) || m.t - n.t);
    this.fielders.forEach((f) => { f.target = null; });
    bids.slice(0, 2).forEach((q) => { q.f.target = { x: q.p.x, z: q.p.z }; });
    this.eta = bids[0].ok ? this.time + bids[0].t + this.throwTime(bids[0].p) : Infinity;
    this.toRope = rope && !bids[0].ok;
  }

  throwTime(p) {
    const tx = Math.abs(p.x) < Math.abs(p.x - PITCH) ? 0 : PITCH;
    return 0.5 + hyp(p.x - tx, p.z) / 26;
  }

  moveFielders(dt) {
    for (const f of this.fielders) {
      f.t += dt; f.cool = Math.max(0, f.cool - dt);
      if (f.role === 'bowler' && this.bowlT < 0.45) continue;
      const chase = this.phase === 'play' && !this.fielded && f.target && this.playT > f.react && !f.cool;
      let want = 0;
      if (chase) {
        const dx = f.target.x - f.x, dz = f.target.z - f.z, d = hyp(dx, dz);
        if (d > 0.12) { want = f.speed; f.heading = Math.atan2(dz, dx); }
      }
      f.v += (want - f.v) * (1 - Math.exp(-dt / 0.07));
      if (f.v < 0.05) f.v = 0;
      let nx = f.x + Math.cos(f.heading) * f.v * dt;
      let nz = f.z + Math.sin(f.heading) * f.v * dt;
      const r = radius(nx, nz), lim = FIELD.r - 0.5;
      if (r > lim) { nx = FIELD.cx + (nx - FIELD.cx) * lim / r; nz *= lim / r; }
      f.x = nx; f.z = nz;
      if (!want && f.v < 1 && this.phase !== 'runup' && this.ball.held !== f && f.state !== 'celebrate') f.heading = Math.atan2(this.ball.z - f.z, this.ball.x - f.x);
      if (f.state !== 'idle' && f.state !== 'celebrate' && f.t > 0.7) f.state = 'idle';
    }
  }

  tryField() {
    const b = this.ball, sp = hyp(b.vx, b.vy, b.vz);
    for (const f of this.fielders) {
      if (f.cool || this.playT < f.react * 0.7) continue;
      const d = hyp(b.x - f.x, b.z - f.z);
      if (d > 1.25 || b.y > 2.45) { f.last = Infinity; continue; }
      if (f.role === 'bowler' && sp > 22 && d > 0.55) continue; // no time to stick a hand out
      const closing = d < f.last - 1e-6;
      f.last = d;
      if (d > 0.4 && closing) continue; // wait for the closest point
      const air = !this.hit.grounded;
      const p = air
        ? 0.94 - 0.024 * Math.max(0, sp - 16) - 0.4 * Math.max(0, d - 0.4) - (b.y > 2.1 ? 0.12 : 0) - (f.role === 'bowler' ? 0.3 : 0)
        : 0.99 - 0.02 * Math.max(0, sp - 13) - 0.35 * Math.max(0, d - 0.5);
      f.t = 0;
      f.state = d > 0.75 ? 'dive' : 'reach';
      f.last = Infinity;
      if (this.rng() < clamp(p, 0.12, 0.98)) {
        b.held = f; b.vx = b.vy = b.vz = 0;
        if (air && this.safe) this.emit('safe');
        else if (air) { this.out('Caught', { by: f.role }); f.state = 'celebrate'; return; }
        this.fielded = { f, t: 0, from: null };
        this.eta = this.time + this.throwTime(f);
        this.emit('fielded', { by: f.role });
        return;
      }
      f.cool = 1.2; // has to turn and go after it
      this.misfield = true;
      const k = this.rand(0.2, 0.45), a = this.rand(-0.7, 0.7);
      const vx = b.vx * k, vz = b.vz * k;
      b.vx = vx * Math.cos(a) - vz * Math.sin(a);
      b.vz = vx * Math.sin(a) + vz * Math.cos(a);
      b.vy = air ? Math.abs(b.vy) * 0.2 + 1 : 0.8;
      b.rolling = false;
      this.emit(air ? 'drop' : 'fumble');
      this.plan();
      return;
    }
  }

  // --- results -----------------------------------------------------------------

  /** Book the ball against the striker and bowler, then work out who faces next. */
  record(symbol) {
    const c = this.card, bat = c.batters[this.striker], runs = symbol === 'W' ? 0 : symbol;
    let bowl = c.bowlers.find((b) => b.name === this.bowler);
    if (!bowl) c.bowlers.push((bowl = { name: this.bowler, kind: this.type.label, balls: 0, runs: 0, wickets: 0 }));
    bat.balls++; if (!this.noball) bowl.balls++;
    bat.runs += runs; bowl.runs += runs + (this.noball ? 1 : 0);
    if (symbol === 4) bat.fours++;
    if (symbol === 6) bat.sixes++;
    bat.streak = symbol === 6 ? (bat.streak || 0) + 1 : 0; // sixes off balls in a row
    if (this.nets) { if (symbol === 'W') bowl.wickets++; return; } // you stay in, and on strike
    if (symbol === 'W') {
      bowl.wickets++;
      bat.out = this.howOut;
      c.falls.push({ wicket: this.wickets, runs: this.runs, name: bat.name, balls: this.balls });
      const next = this.wickets + 1;
      if (next < c.batters.length && this.left > 0) { this.striker = next; c.batters[next].in = true; }
    } else if (runs % 2) this.changeEnds();
    if (this.balls % 6 === 0 && !this.noball) this.changeEnds();
  }

  changeEnds() { [this.striker, this.partner] = [this.partner, this.striker]; }

  finish(symbol, wait) {
    this.phase = 'dead';
    this.deadT = wait;
    // A no-ball is worth an extra run and has to be bowled again. 'N4' is a four off one.
    if (this.noball) { this.runs++; this.extras++; } else this.balls++;
    const mark = this.noball ? `N${symbol || ''}` : symbol;
    this.overLog.push(mark);
    this.history.push(mark);
    if (symbol === 'W') this.wickets++;
    else this.runs += symbol;
    this.last = symbol;
    this.record(symbol);
    this.rebowl = this.noball;
    this.freeHit = this.noball && this.freeHits;
    this.emit('dead', { symbol });
  }

  out(how, extra = {}) {
    this.runner.active = false;
    const f = extra.by && this.ball.held;
    this.howOut = !f ? `b ${this.bowler}` : extra.by === 'bowler' ? `c & b ${this.bowler}` : `c ${f.name} b ${this.bowler}`;
    this.emit('out', { how, ...extra });
    this.finish('W', this.nets ? 2 : 4.2); // long enough to read the batter's innings
  }

  boundary(runs) {
    this.runner.active = false;
    if (runs === 6) { this.sixes++; this.longest = Math.max(this.longest, this.hit.carry); } else this.fours++;
    this.emit('boundary', { runs, carry: this.hit.carry, who: this.card.batters[this.striker].name });
    this.finish(runs, 2);
  }

  /** Next ball, or the end of the innings. */
  advance() {
    if (this.nets) this.nextBall();
    else if (this.wickets >= this.allOut || this.won || this.left <= 0 || this.declares()) this.closeInnings();
    else {
      if (this.isTest && this.balls % 6 === 0 && this.dayNow > this.day) { this.emit('stumpsDrawn', { day: this.day }); this.day = this.dayNow; }
      this.nextBall();
    }
  }

  // --- simulated balls -------------------------------------------------------------

  /**
   * One ball decided by the players' ratings and how badly the runs are needed. When you are
   * watching, a finished over stays up for a moment so you can read its last ball.
   */
  simBall(watched = false) {
    const inside = this.card.batters[this.partner].you;
    const left = this.left, bat = this.squads[this.team][this.striker], part = this.balls / 6 | 0;
    const { risk = 1, hit = 1 } = this.format;
    const push = this.target ? clamp(((this.target - this.runs) / left - 0.8 * hit) / 1.4, 0.1, 1) : clamp(0.4 + part * 0.6 / this.format.overs - this.wickets * 0.25 / this.allOut, 0.2, 0.9);
    const edge = bat.bat - this.bowlSkill, who = bat.name;
    const odds = this.isTest ? this.testOdds(edge) : [['W', (0.045 + 0.075 * push - 0.06 * edge) * risk], [6, (0.03 + 0.12 * push + 0.05 * edge) * hit], [4, (0.09 + 0.1 * push + 0.07 * edge) * hit], [3, 0.01], [2, 0.08], [1, 0.36 - 0.08 * push]];
    this.noball = this.rng() < 0.012;
    let roll = this.rng(), symbol = 0;
    for (const [s, p] of odds) { if (roll < p) { symbol = s; break; } roll -= Math.max(0, p); }
    if (symbol === 'W' && this.safe) symbol = 0;
    if (symbol === 'W') {
      const side = this.squads[1 - this.team], f = side[Math.floor(this.rng() * side.length)].name;
      this.howOut = this.rng() < 0.3 ? `b ${this.bowler}` : f === this.bowler ? `c & b ${this.bowler}` : `c ${f} b ${this.bowler}`;
    } else if (symbol === 4) this.fours++;
    else if (symbol === 6) { this.sixes++; this.longest = Math.max(this.longest, this.rand(66, 92)); }
    this.finish(symbol, 0);
    this.emit('simball', { who, symbol });
    const done = (this.balls % 6 === 0 && !this.rebowl) || this.wickets >= this.allOut || this.won;
    if (watched && done) { this.deadT = symbol === 'W' ? 2.8 : (inside ? 1.8 : 0.9) * (this.isTest ? 0.5 : 1); this.held = true; } else this.advance();
  }

  /** Test batting: about three an over, a wicket every ten or so. They hurry with a target or a declaration in sight, and shut up shop when it is out of reach. */
  testOdds(edge) {
    let go = 0;
    if (this.target !== null) {
      const rate = (this.target - this.runs) / this.left * 6;
      go = rate > 8 || rate > 7.5 - this.wickets * 0.45 ? -1 : clamp((rate - 3) / 4, 0, 1);
    } else if (this.scores.length === 2 && this.lead > 180) go = 0.6;
    const k = go < 0 ? 0.5 : 1 + 0.8 * go, hit = 1 + 0.5 * edge;
    return [['W', clamp(0.0195 - 0.046 * edge, 0.006, 0.08) * (go < 0 ? 0.75 : 1 + 1.3 * go)],
      [6, (0.004 + 0.02 * Math.max(0, go)) * hit], [4, 0.055 * k * hit], [3, 0.01 * k], [2, 0.04 * k], [1, 0.19 * k]];
  }

  /** Play out every ball until one is yours, or the innings ends. */
  skip() {
    const had = this.events.length;
    if (this.sim && this.phase === 'dead') this.advance();
    while (this.phase !== 'over' && !this.mine) this.simBall();
    // Hundreds of balls can go by at once, so only the latest of each kind of news is worth telling.
    const news = this.events.splice(had), latest = new Map(news.map((e, i) => [e.type, i]));
    this.events.push(...news.filter((e, i) => latest.get(e.type) === i));
  }

  // --- main step -----------------------------------------------------------------

  step(dt) {
    this.time += dt;
    const b = this.ball, bt = this.bat;
    if (!this.runner.active && !(this.phase === 'dead' && this.runner.done)) this.solveBat(dt);
    bt.cool = Math.max(0, bt.cool - dt);

    if (this.phase === 'runup') {
      if (this.sim) { this.simT -= dt; if (this.simT <= 0) this.simBall(true); return; }
      this.bowlT += dt;
      this.moveBowler();
      if (this.bowlT >= 0) this.release();
    } else if (this.phase === 'delivery') this.stepDelivery(dt);
    else if (this.phase === 'play') this.stepPlay(dt);
    else if (this.phase === 'dead') {
      if (!b.held && !b.stuck) this.looseBall(dt);
      this.deadT -= dt;
      if (this.deadT <= 0) this.advance();
    }
    if (this.phase !== 'runup' && this.phase !== 'over') {
      this.bowlT += dt;
      if (this.bowlT < 0.45) this.moveBowler();
      this.moveFielders(dt);
    }
    bt.prev = this.batPose();
  }

  release() {
    const d = this.delivery, a = launchFor(d.speed, d.land);
    this.phase = 'delivery';
    this.ball = { ...RELEASE, vx: -d.speed * Math.cos(a), vy: d.speed * Math.sin(a), vz: 0, held: null, rolling: false };
    this.ball.bounced = false;
    this.emit('release', { kph: d.kph, name: d.name });
  }

  stepDelivery(dt) {
    const b = this.ball, d = this.delivery, px = b.x, py = b.y;
    if (stepBall(b, dt, b.bounced ? 0.5 : d.ey, b.bounced ? 0.85 : d.fh)) {
      if (!b.bounced) this.emit('bounce', { x: b.x, z: b.z });
      b.bounced = true;
    }
    const k = clamp((b.x - 2) / (RELEASE.x - 2), 0, 1);
    b.z = RELEASE.z * k + d.swing * Math.sin(Math.PI * k);
    const struck = !bt0(this.bat) && this.collideBat(px, py);
    if (this.noball && !this.called && (struck || b.x < 0.5)) { this.called = true; this.emit('noball'); }
    if (struck) return;
    if (this.hitStumps(px)) return;
    if (this.alone) { if (this.hitNet(b.z)) this.finish(0, 0.8); return; }
    const kp = this.fielders[1];
    if (b.x < kp.x + 0.35) {
      b.held = kp; b.vx = b.vy = b.vz = 0;
      kp.state = 'reach'; kp.t = 0;
      this.emit('beaten');
      this.finish(0, 1);
    }
  }

  /** The cage stops the ball dead and lets it drop. */
  hitNet(pz) {
    const b = this.ball, back = b.x < CAGE.back && b.z > CAGE.side && b.z < -CAGE.side, side = pz >= CAGE.side && b.z < CAGE.side && b.x < CAGE.front;
    if (b.y > CAGE.high || !(back || side)) return false;
    b.x = Math.max(b.x, CAGE.back); b.z = Math.max(b.z, CAGE.side);
    if (back) { b.vx = Math.abs(b.vx) * 0.06; b.vz *= 0.2; } else { b.vz = Math.abs(b.vz) * 0.06; b.vx *= 0.2; }
    b.vy *= 0.2; b.rolling = false;
    this.emit('net');
    return true;
  }

  /** Nobody to run against, so a hit is worth what it would usually fetch: 1 past the ring, more if it nearly gets there. */
  worth() {
    const b = this.ball, d = hyp(b.x, b.z);
    return d > 46 ? 3 : d > 30 ? 2 : d > 13 ? 1 : 0;
  }

  hitStumps(px) {
    const b = this.ball;
    if (px > 0 && b.x <= 0 && b.y < STUMP_H + BALL_R * 0.8 && Math.abs(b.z) < 0.17) {
      this.bowled = true;
      this.emit('stumps', { v: b.vx, y: b.y });
      b.vx *= 0.35; b.vy = Math.abs(b.vy) * 0.3 + 1.2; b.vz = this.rand(-1.5, 1.5);
      if (this.safe) { this.runner.active = false; this.emit('safe'); this.finish(this.runner.done, 1.4); } else this.out(this.hit ? 'Played on' : 'Bowled');
      return true;
    }
    return false;
  }

  looseBall(dt) {
    const b = this.ball;
    stepBall(b, dt);
    const r = radius(b.x, b.z);
    if (!this.nets && r > 62 && b.y < 2 + (r - 62) * 0.55) { b.stuck = true; b.vx = b.vy = b.vz = 0; this.emit('crowd'); }
  }

  stepPlay(dt) {
    const b = this.ball, px = b.x, pz = b.z;
    this.playT += dt;
    this.stepRunners(dt);
    if (this.fielded) {
      const g = this.fielded;
      g.t += dt;
      // No run-outs, so a fielder who would beat the runner holds on to it for a moment.
      const running = this.runner.active ? (1 - this.runner.p) * (this.misfield ? HURRY : RUN_TIME) : 0;
      if (g.t > 0.45 && b.held && g.keep === undefined) {
        // The bowler and keeper just hang on to it, unless there is a runner they might nearly beat.
        const gap = running - (this.throwTime(b.held) - 0.5);
        g.keep = b.held.role !== 'field' && !(this.runner.active && Math.abs(gap) < 0.4);
      }
      if (g.keep) {
        if (g.t > 0.6 && !this.runner.active) this.finish(this.runner.done, 0.9);
        return;
      }
      if (g.t > 0.45 && b.held && this.throwTime(b.held) - 0.5 > running - 0.35) {
        g.t = 0.45;
        const f = b.held;
        g.from = { x: f.x, y: 1.8, z: f.z, tx: Math.abs(f.x) < Math.abs(f.x - PITCH) ? 0.3 : PITCH - 0.3 };
        b.held = null; f.state = 'throw'; f.t = 0;
        g.dur = Math.max(0.12, hyp(f.x - g.from.tx, f.z) / 26);
      }
      if (g.home) stepBall(b, dt);
      else if (g.from) {
        const k = Math.min(1, (g.t - 0.45) / g.dur);
        b.x = g.from.x + (g.from.tx - g.from.x) * k;
        b.z = g.from.z * (1 - k);
        b.y = 1.8 + (0.8 - 1.8) * k + Math.sin(Math.PI * k) * g.dur * 1.6;
        if (k >= 1) { // it drops by the stumps, rather than hanging in the air
          g.home = true; b.rolling = false; b.vy = 0;
          b.vx = Math.sign(g.from.tx - g.from.x) * 1.2; b.vz = -Math.sign(g.from.z) * 1.2;
        }
      }
      if (g.home && !this.runner.active) this.finish(this.runner.done, 0.9);
      return;
    }
    if (stepBall(b, dt)) {
      if (!this.hit.grounded) this.emit('thud', { x: b.x, z: b.z, v: Math.abs(b.vy) });
      this.hit.grounded = true;
    }
    if (this.hitStumps(px)) return;
    if (radius(b.x, b.z) > FIELD.r) return void this.boundary(this.hit.grounded ? 4 : 6);
    if (this.alone) {
      if (this.hitNet(pz)) return void this.finish(0, 0.8);
      if (b.rolling && hyp(b.vx, b.vz) < 2) { const n = this.worth(); if (n) this.emit('run', { n }); this.finish(n, 0.7); }
      return;
    }
    this.tryField();
    // Look again as it unfolds, so everyone notices when the ball beats somebody.
    if (this.phase === 'play' && !this.fielded && this.playT > this.nextLook) { this.nextLook = this.playT + 0.25; this.plan(); }
  }

  /** The batters only take runs they can make, so there are no run-outs. */
  stepRunners(dt) {
    if (this.alone) return;
    const r = this.runner, pace = this.misfield ? HURRY : RUN_TIME;
    if (r.active) {
      r.p += dt / pace;
      if (r.p >= 1) { r.p = 0; r.active = false; r.done++; this.emit('run', { n: r.done }); }
    }
    // Go if they beat the throw. A fumble is a fresh chance, so they look again.
    if (!r.active && r.done < 3 && !this.fielded && this.playT > 0.25 && this.eta - this.time > pace + 0.05) {
      r.active = true; r.p = 0;
    }
  }
}

const bt0 = (bat) => bat.cool > 0;
