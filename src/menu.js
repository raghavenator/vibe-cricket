// Every screen outside a match: home, exhibition, tournaments and careers.
import { TEAMS } from './teams.js';
import { FORMATS } from './sim.js';
import { KINDS, uid, createTournament, nextFixture, through, form, isMine, schedule, simulate, setupFor, flip, batFirst, table, battingList, bowlingList, average, knocks, careerTotals } from './season.js';
import { crest, colors, duel, icon } from './crest.js';
import { headRow, td, perOver, overs, showScores } from './card.js';

const $ = (id) => document.getElementById(id);
const POSITIONS = ['Opener', 'Second opener', 'Number 3', 'Number 4'];
const btn = (act, label, v = '', cls = '', extra = '') => `<button type="button" data-do="${act}" data-v="${v}" class="${cls}" ${extra}>${label}</button>`;
const tag = (t) => `${crest(t)}${TEAMS[t].name}`;
/** A big menu row: a picture, a title and a line under it. */
const tile = (act, v, pic, title, sub, live = false) => btn(act, `${pic}<span><b>${title}</b><small>${sub}</small></span>`, v, `mode${live ? ' live' : ''}`);
const mean = (a) => Math.round(50 + (a.reduce((x, y) => x + y, 0) / a.length) * 50);
const ratings = (t) => [['Batting', mean(TEAMS[t].squad.map((p) => p.bat))], ['Bowling', mean(TEAMS[t].squad.filter((p) => p.kind).map((p) => p.bowl))]];
const chip = (act, t, on, off = false) => btn(act, tag(t), t, 'chip t', `aria-pressed="${on}" style="${colors(t)}" ${off ? 'disabled' : ''}`);
const pick = (act, opts, value) => `<div class="opts">${opts.map(([v, label]) => btn(act, label, v, 'chip', `aria-pressed="${String(v) === String(value)}"`)).join('')}</div>`;
const field = (label, body, hint = '', warn = false) => `<div class="field"><h3>${label}</h3>${body}${hint ? `<p class="hint${warn ? ' warn' : ''}">${hint}</p>` : ''}</div>`;
const strip = (s) => s.replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim();
const sr = (b) => (b.balls ? Math.round((b.runs / b.balls) * 100) : '-');
const high = (b) => (b.innings ? `${b.high}${b.highNo ? '*' : ''}` : '-');
const line = (s) => `${s.runs}/${s.wickets}`;

/** db: saved games. begin(setup, ctx): start a match. resume(): carry on the saved one. */
export function createMenu({ db, begin, nets, solo, resume, dress, light }) {
  let screen = 'home', arg = null, tab = 'fixtures', shown = '';
  const ex = { sides: [0, 1], bat: 'both', night: false };
  // Tournaments saved before night matches get their times now. One already under way stays as it was.
  for (const t of db.tournaments) {
    const on = db.live?.ctx.tid === t.id && t.fixtures[db.live.ctx.fid];
    if (on) on.night = !!db.live.match.setup.night;
    schedule(t);
  }
  let tossed = false; // just flipped, so spin the coin
  let tf = null, cf = null; // the forms being filled in
  const was = db.solo, sf = { name: strip(String(was.name || '')), format: FORMATS[was.format] ? was.format : 'five', pos: Number.isInteger(was.pos) ? was.pos : 2, freeHits: was.freeHits !== false, night: was.night === true, error: '' };
  const ABOUT = {
    five: 'Six a side. You bat once.',
    ten: 'Eleven a side. You bat once.',
    twenty: 'Eleven a side. You bat once.',
    test: 'Eleven a side, two innings each, five days. You bat once in each of your team\'s innings.',
  };
  const TIMES = [['day', 'Day'], ['night', 'Night']], timeOf = (night) => (night ? 'night' : 'day');
  const when = (f) => `<span class="when ${timeOf(f.night)}" role="img" aria-label="${f.night ? 'Night' : 'Day'} match" title="${f.night ? 'Night' : 'Day'} match">${icon(timeOf(f.night))}</span>`;
  const spotNote = (pos, size) => (pos < 2 ? 'You open the batting, so you are in from the first ball.' : pos >= size - 3 ? 'Down with the bowlers. You may not get in at all.' : 'You wait for your turn. You can skip ahead to it.');

  const go = (s, a = null) => { screen = s; arg = a; tab = 'fixtures'; draw(); };
  const liveFor = (t, f) => db.live?.ctx.tid === t.id && db.live.ctx.fid === f.id;
  const replaces = () => (db.live ? '<p class="hint warn">Starting this drops the match you have paused.</p>' : '');
  const status = (t) => {
    if (t.champion !== null) return `${TEAMS[t.champion].name} won it`;
    const done = t.fixtures.filter((f) => f.scores).length;
    return done ? `${done} of ${t.fixtures.length} matches played` : 'Not started';
  };
  const usedNames = () => new Set(TEAMS.flatMap((t) => t.squad.map((p) => p.name.toLowerCase())));

  // --- screens: each returns { title, sub, back, body, foot } -------------------------
  const screens = {
    home() {
      const open = [...db.tournaments].filter((t) => t.champion === null).sort((a, b) => (b.played || 0) - (a.played || 0))[0];
      const l = db.live && db.live.match, names = l?.setup.sides.map((s) => TEAMS[s].name);
      return {
        big: true,
        body: `${l ? tile('resume', '', icon('play'), `Carry on: ${names[0]} v ${names[1]}`, `${names[l.team]} ${l.runs}/${l.wickets} after ${overs(l.balls)} overs`, true) : ''}
          ${open && db.live?.ctx.tid !== open.id ? tile('go', `tournament:${open.id}`, icon('play'), `Continue ${open.name}`, `${open.career ? `${open.career.name}'s career. ` : ''}${status(open)}`, !l) : ''}
          ${btn('nets', `${icon('nets')}<span><b>Training Nets</b><small>Straight in to bat, just you and a bowler</small></span>`, '', 'mode cage')}
          ${tile('go', 'exhibition', icon('versus'), 'Exhibition', 'One match between any two teams')}
          ${tile('go', 'solo', icon('batter'), 'Solo Exhibition', 'Be one batter for one match, even a Test')}
          ${tile('go', 'tournaments', icon('trophy'), 'Tournaments', 'Leagues, playoffs and knockout cups')}
          ${tile('go', 'careers', icon('star'), 'Career', 'Be one batter and build a record')}
          ${tile('go', 'help', icon('bat'), 'How to bat', 'Read this first if you are new')}
          <p class="turn">Turn your phone sideways for the best view.</p>${db.ok ? '' : '<p class="hint warn">This browser is not letting the game save, so progress goes when you close the page.</p>'}`,
      };
    },
    help: () => ({
      title: 'How to bat', back: 'home', sub: '<span class="mouse">Your mouse is the bat. Move it to play the shot.</span><span class="touch">Slide a finger anywhere to swing the bat.</span>',
      body: `<ul>
        <li><b>Swing a touch early</b><span>the bat is heavy, so let it build</span></li>
        <li><b>Match the height of the ball</b><span>low to drive, chest high to pull</span></li>
        <li><b>Hit it late</b><span>and it stays on the ground</span></li>
        <li><b>Hit it out in front</b><span>to send it into the air</span></li>
        <li><b>Full toss over the waist</b><span>is a no-ball: an extra run, then a free hit you can't be out on</span></li></ul>`,
    }),
    exhibition() {
      const [a, b] = ex.sides;
      const half = (t, i) => `<div style="${colors(t)}"><p class="role">${i ? 'Bats second' : 'Bats first'}</p><div class="spin">${btn('ex-step', '', `${i}:-1`, '', `aria-label="Previous team to bat ${i ? 'second' : 'first'}"`)}${crest(t)}${btn('ex-step', '', `${i}:1`, '', `aria-label="Next team to bat ${i ? 'second' : 'first'}"`)}</div><b>${TEAMS[t].name}</b><dl class="rate">${ratings(t).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`;
      return {
        title: 'Exhibition', kit: ex.bat === '1' ? b : a, night: ex.night, back: 'home', sub: 'Five overs a side.',
        body: `<div class="duel pick">${half(a, 0)}${half(b, 1)}<i></i></div><div class="mid">${btn('ex-swap', 'Swap batting order', '', 'plain')}</div>`
          + field('You bat for', pick('ex-bat', [['both', 'Both teams'], ['0', TEAMS[a].name], ['1', TEAMS[b].name]], ex.bat), ex.bat === 'both' ? '' : 'The other innings is simulated, and that is where the ratings count.')
          + field('Time', pick('ex-time', TIMES, timeOf(ex.night)), ex.night ? 'Under the lights, with a white ball.' : '') + replaces(),
        foot: btn('ex-play', 'Start match', '', 'go'),
      };
    },
    solo() {
      const size = FORMATS[sf.format].size; sf.pos = Math.min(sf.pos, size - 1);
      return {
        title: 'Solo Exhibition', night: sf.night, test: sf.format === 'test', back: 'home', sub: 'You get two new teams and a coin toss. You play as one batter and the rest is simulated.',
        body: field('Your name', `<input id="name" maxlength="14" autocomplete="off" value="${sf.name}" aria-label="Your name">`, sf.error, true)
          + field('Match', pick('s-format', Object.entries(FORMATS).map(([k, f]) => [k, f.label]), sf.format), ABOUT[sf.format])
          + (sf.format === 'test' ? `<div class="field"><label class="check"><input type="checkbox" id="freehits"${sf.freeHits ? ' checked' : ''}><span>Free hits after no-balls</span></label><p class="hint">Real Tests don't have them.</p></div>` : '')
          + field('Time', pick('s-time', TIMES, timeOf(sf.night)), sf.night ? `Under the lights, with a ${sf.format === 'test' ? 'pink' : 'white'} ball.` : '')
          + field('Batting position', pick('s-pos', Array.from({ length: size }, (_, i) => [i, i + 1]), sf.pos), spotNote(sf.pos, size)) + replaces(),
        foot: btn('s-play', 'Start match', '', 'go'),
      };
    },
    tournaments() {
      const list = db.tournaments.filter((t) => !t.career).reverse();
      return {
        title: 'Tournaments', back: 'home', sub: list.length ? '' : 'Set up a league or a cup, pick who you bat for, and simulate the rest.',
        body: list.map((t) => tile('go', `tournament:${t.id}`, t.champion === null ? icon('trophy') : crest(t.champion), t.name, `${KINDS[t.kind]}, ${t.teams.length} teams. ${status(t)}`)).join(''),
        foot: btn('new-t', 'New tournament', '', 'go'),
      };
    },
    create() {
      const c = tf.careerId && db.career(tf.careerId), n = tf.teams.length;
      // A cup only runs as a full bracket, so nobody gets a bye.
      const short = tf.kind === 'cup' && n !== 4 && n !== 8 ? 'A cup needs four or eight teams.' : n < 3 ? 'Pick at least three.' : '';
      const finals = n > 3 ? 'Then 1st plays 2nd for a place in the final. The loser gets a second chance, against the winner of 3rd v 4th.' : 'The top two play a final.';
      return {
        title: 'New tournament', back: c ? `career:${c.id}` : 'tournaments', sub: c ? `${c.name} plays for ${TEAMS[c.team].name}.` : '',
        body: field('Name', `<input id="name" maxlength="24" autocomplete="off" value="${tf.name}" aria-label="Tournament name">`)
          + field('Format', pick('t-kind', Object.entries(KINDS), tf.kind), tf.kind === 'league' ? 'Everyone plays everyone. Top of the table wins.' : tf.kind === 'playoffs' ? `Everyone plays everyone. ${finals}` : 'Lose once and you are out.')
          + (tf.kind === 'cup' ? '' : field('Each pair meets', pick('t-rounds', [[1, 'Once'], [2, 'Twice']], tf.rounds)))
          + field(`Teams (${n})`, `<div class="opts">${TEAMS.map((_, i) => chip('t-team', i, tf.teams.includes(i), c && c.team === i)).join('')}</div>`, short, !!short)
          + (c ? '' : field('You bat for', `<div class="opts">${tf.teams.map((i) => chip('t-mine', i, tf.mine.includes(i))).join('')}</div>`, 'Pick as many as you like. Their opponents are simulated.')),
        foot: btn('t-create', 'Create tournament', '', 'go', short ? 'disabled' : ''),
      };
    },
    tournament() {
      const t = db.tournament(arg); if (!t) return screens.tournaments();
      const cup = t.kind === 'cup', tabs = [['fixtures', 'Matches'], ...(cup ? [] : [['table', 'Table']]), ['batting', 'Batting'], ['bowling', 'Bowling']];
      const next = nextFixture(t), top = battingList(t)[0], tw = bowlingList(t)[0];
      let foot = '';
      if (next) {
        const vs = next.sides.map((s) => TEAMS[s].name).join(' v '), mine = isMine(t, next), later = t.fixtures.some((f) => !f.scores && f !== next && (f.sides.includes(null) || isMine(t, f)));
        if (liveFor(t, next)) foot = btn('resume', `Carry on ${vs}`, '', 'go');
        else if (mine) foot = replaces() + btn('t-play', `Play ${vs}`, next.id, 'go') + (t.career ? '' : btn('t-sim', 'Simulate it instead', next.id, 'plain'));
        else foot = btn('t-skip', later ? 'Simulate to your next match' : 'Simulate the rest', '', 'go') + btn('t-sim', `Simulate only ${vs}`, next.id, 'plain') + (t.career ? '' : btn('t-both', 'Play it, batting for both', next.id, 'plain'));
      } else foot = t.career ? btn('go', 'Back to career', `career:${t.career.id}`, 'go') : btn('t-again', 'Play it again', '', 'go');
      const body = { fixtures: fixtures, table: standings, batting: batting, bowling: bowling }[tab](t);
      return {
        title: t.name, exit: true, tabbed: true, night: next?.night, kit: t.career?.team ?? next?.sides.find((s) => t.mine.includes(s)) ?? t.champion ?? t.mine[0],
        hero: t.champion !== null ? `<div class="won" style="${colors(t.champion)}">${crest(t.champion)}<p><b>${TEAMS[t.champion].name}</b>Champions</p>${icon('trophy')}</div>` : next ? duel(next.sides) : '',
        back: t.career ? `career:${t.career.id}` : 'tournaments',
        sub: t.champion !== null ? `${top ? `Most runs: ${top.name}, ${top.runs}.` : ''}${tw ? ` Most wickets: ${tw.name}, ${tw.wickets}.` : ''}` : `${KINDS[t.kind]}. ${t.career ? `${t.career.name} plays for ${TEAMS[t.career.team].name}` : t.mine.length ? `You bat for ${t.mine.map((s) => TEAMS[s].name).join(', ')}` : 'All matches simulated'}.`,
        tabs: tabs.map(([v, l]) => btn('tab', l, v, '', `aria-pressed="${tab === v}"`)).join(''),
        body: body + (t.career ? '' : `<p class="end">${btn('t-del', 'Delete tournament', t.id, 'plain')}</p>`), foot,
      };
    },
    toss() {
      const [tid, fid, both] = arg.split('/'), t = db.tournament(tid), f = t.fixtures[fid], me = caller(t, f), c = f.toss, name = (s) => TEAMS[s].name;
      const other = f.sides.find((s) => s !== me), won = c && c.winner === me;
      const told = !c ? `${name(me)} call it. Heads or tails?` : won ? `It's ${c.landed}. ${name(me)} win the toss${c.bats === null ? '. What will you do?' : ` and will ${c.bats === me ? 'bat' : 'bowl'} first.`}`
        : `It's ${c.landed}. ${name(other)} win the toss and choose to ${c.bats === other ? 'bat' : 'bowl'} first.`;
      return {
        title: 'The toss', kit: me, night: f.night, hero: duel([me, other]), back: `tournament:${tid}`, exit: true, sub: `${t.name}, ${f.stage.toLowerCase()}. ${f.night ? 'A night match, under the lights.' : 'A day match.'}`,
        body: `<div class="toss"><div class="coin${c ? ' done' : ''}${tossed ? ' spun' : ''}" aria-hidden="true">${c ? c.landed[0].toUpperCase() : '?'}</div><p role="status" class="${tossed ? 'late' : ''}">${told}</p></div>`,
        foot: !c ? `<div class="pair-b">${btn('flip', 'Heads', 'heads', 'go')}${btn('flip', 'Tails', 'tails', 'go')}</div>`
          : c.bats === null ? `<div class="pair-b">${btn('elect', 'Bat first', me, 'go')}${btn('elect', 'Bowl first', other, 'go')}</div>` : replaces() + btn('t-start', 'Start match', `${fid}/${both}`, 'go'),
      };
    },
    remove() {
      const t = db.tournament(arg), c = db.career(arg);
      return {
        title: `Delete ${(t || c).name}?`, back: t ? `tournament:${arg}` : `career:${arg}`,
        sub: t ? 'Its results and stats go with it. You can\'t undo this.' : 'All of this batter\'s tournaments and stats go too. You can\'t undo this.', body: '',
        foot: btn('del-yes', 'Delete', arg, 'go') + btn('go', 'Keep it', t ? `tournament:${arg}` : `career:${arg}`, 'plain'),
      };
    },
    card() {
      const [tid, fid] = arg.split('/'), t = db.tournament(tid), f = t.fixtures[fid];
      return { title: f.text, night: f.night, back: `tournament:${tid}`, sub: `${t.name}, ${f.stage.toLowerCase()}`, hero: duel(f.sides, f.scores.map(line), f.winner), body: '', scores: f };
    },
    careers() {
      return {
        title: 'Career', back: 'home', sub: db.careers.length ? '' : 'Create a batter, join a team and enter tournaments. You play as that one batter and the rest is simulated.',
        body: [...db.careers].reverse().map((c) => { const r = careerTotals(c, db.careerTournaments(c.id)); return tile('go', `career:${c.id}`, crest(c.team), c.name, `${TEAMS[c.team].name}, ${POSITIONS[c.pos].toLowerCase()}. ${r.runs} runs in ${r.innings} innings`); }).join(''),
        foot: btn('new-c', 'New batter', '', 'go'),
      };
    },
    batter: () => ({
      title: 'New batter', kit: cf.team, back: 'careers', sub: '',
      body: field('Name', `<input id="name" maxlength="14" autocomplete="off" value="${cf.name}" aria-label="Batter's name">`, cf.error || '')
        + field('Team', `<div class="opts">${TEAMS.map((_, i) => chip('c-team', i, cf.team === i)).join('')}</div>`)
        + field('Batting position', pick('c-pos', POSITIONS.map((p, i) => [i, p]), cf.pos), 'Higher up means more balls to face. It is only five overs.'),
      foot: btn('c-create', 'Start career', '', 'go'),
    }),
    career() {
      const c = db.career(arg); if (!c) return screens.careers();
      const list = db.careerTournaments(c.id), r = careerTotals(c, list), all = knocks(list).reverse(), open = list.find((t) => t.champion === null);
      const cells = [['Matches', r.matches], ['Runs', r.runs], ['Average', average(r)], ['Strike rate', sr(r)], ['Highest', high(r)], ['50s / 100s', `${r.fifties} / ${r.hundreds}`], ['Fours', r.fours], ['Sixes', r.sixes], ['Titles', list.filter((t) => t.champion === c.team).length]];
      return {
        title: c.name, kit: c.team, back: 'careers', exit: true, sub: `${tag(c.team)}, ${POSITIONS[c.pos].toLowerCase()}`,
        body: `<dl class="stats" style="${colors(c.team)}">${cells.map(([k, v]) => `<div class="${k === 'Runs' ? 'key' : ''}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`
          + (list.length ? `<table class="click">${headRow('Tournaments', ['Inn', 'Runs', 'Avg', 'SR', 'HS'])}${[...list].reverse().map((t) => { const b = careerTotals(c, [t]); return `<tr><th scope="row">${btn('go', `${t.name}<small>${t.champion === c.team ? 'Champions' : status(t)}</small>`, `tournament:${t.id}`, 'link')}</th>${td(b.innings)}${td(`<b>${b.runs}</b>`)}${td(average(b))}${td(sr(b))}${td(high(b))}</tr>`; }).join('')}</table>` : '')
          + (all.length ? `<table>${headRow('Recent innings', ['R', 'B', '4s', '6s'])}${all.slice(0, 12).map(({ bat, against, won }) => `<tr><th scope="row">v ${TEAMS[against].name}<small>${bat.in ? bat.out || 'not out' : 'did not bat'}, ${won === null ? 'tied' : won ? 'won' : 'lost'}</small></th>${bat.in ? td(`<b>${bat.runs}${bat.out ? '' : '*'}</b>`) + td(bat.balls) + td(bat.fours) + td(bat.sixes) : td('-').repeat(4)}</tr>`).join('')}</table>` : '')
          + `<p class="end">${btn('t-del', 'Delete batter', c.id, 'plain')}</p>`,
        foot: open ? btn('go', `Continue ${open.name}`, `tournament:${open.id}`, 'go') + btn('new-ct', 'Enter another tournament', c.id, 'plain') : btn('new-ct', 'Enter a tournament', c.id, 'go'),
      };
    },
  };

  // --- tournament tabs ------------------------------------------------------------------
  const RESULT = { W: 'won', L: 'lost', T: 'tied' };
  /** The last five results as bubbles, latest on the right. `pad` leaves gaps for games not played yet. */
  const bubbles = (t, team, pad = false) => {
    const f = form(t, team); if (!f.length && !pad) return '';
    const gaps = pad ? '<i></i>'.repeat(5 - f.length) : '';
    return `<span class="form" role="img" aria-label="${f.length ? `Recent results, latest last: ${f.map((r) => RESULT[r]).join(', ')}` : 'No results yet'}">${gaps}${f.map((r) => `<i class="${r}"><span class="mark">${r}</span></i>`).join('')}</span>`;
  };
  const ROUTE = {
    'Qualifier 1': '1st v 2nd. Win and you are in the final, lose and you play qualifier 2.',
    Eliminator: '3rd v 4th. Win and you play qualifier 2, lose and you are out.',
    'Qualifier 2': 'The winner takes the last place in the final.',
  };
  function fixtures(t) {
    let stage = ''; const next = nextFixture(t);
    const side = (f, i) => {
      if (f.sides[i] === null) return `<span class="tbd">${f.loserOf === f.from[i] ? 'Loser' : 'Winner'} of ${label(t, t.fixtures[f.from[i]])}</span>`;
      return `<span class="${f.scores && f.winner !== f.sides[i] ? 'lost' : ''}">${tag(f.sides[i])}${f.scores ? `<b>${line(f.scores[i])}</b>` : f === next ? bubbles(t, f.sides[i]) : ''}</span>`;
    };
    return `<div class="fixtures">${t.fixtures.map((f) => {
      const h = f.stage !== stage ? `<h3>${f.stage}${t.fixtures.filter((g) => g.stage === f.stage).length > 1 && !f.stage.startsWith('Round') ? 's' : ''}</h3>${ROUTE[f.stage] ? `<p class="line">${ROUTE[f.stage]}</p>` : ''}` : ''; stage = f.stage;
      const inner = `${when(f)}<span class="two">${side(f, 0)}${side(f, 1)}</span><small>${f.scores ? f.text : isMine(t, f) ? (t.career ? 'You play in this one' : 'You bat in this one') : ''}</small>`;
      return h + (f.scores ? btn('go', inner, `card:${t.id}/${f.id}`, 'fx') : `<div class="fx${f === next ? ' next' : ''}">${inner}</div>`);
    }).join('')}</div>`;
  }
  const label = (t, f) => { const same = t.fixtures.filter((g) => g.stage === f.stage); return `${f.stage.toLowerCase()}${same.length > 1 ? ` ${same.indexOf(f) + 1}` : ''}`; };
  const standings = (t) => `<table>${headRow('Team', ['P', 'W', 'L', 'T', 'NRR', 'Pts', 'Form'])}${table(t).map((r, i) => `<tr class="${t.kind === 'playoffs' && i === through(t) - 1 ? 'cut' : ''}"><th scope="row">${tag(r.team)}</th>${td(r.played)}${td(r.won)}${td(r.lost)}${td(r.tied)}${td((r.nrr > 0 ? '+' : '') + r.nrr.toFixed(2))}${td(`<b>${r.points}</b>`)}${td(bubbles(t, r.team, true))}</tr>`).join('')}</table><p class="line">${t.kind === 'playoffs' ? `The top ${through(t) === 4 ? 'four' : 'two'} go through${t.secondChance && through(t) === 4 ? ', and the top two get a second chance' : ''}. ` : ''}Level on points, net run rate decides. Form is the last five games, latest on the right.</p>`;
  const none = '<p class="hint">Nothing yet. Play or simulate a match first.</p>';
  const batting = (t) => { const l = battingList(t); return l.length ? `<table class="wide-t">${headRow('Batter', ['Inn', 'Runs', 'Avg', 'SR', '4s', '6s', 'HS'])}${l.map((b) => `<tr class="${b.you ? 'you' : ''}"><th scope="row">${crest(b.team)}${b.name}</th>${td(b.innings)}${td(`<b>${b.runs}</b>`)}${td(average(b))}${td(sr(b))}${td(b.fours)}${td(b.sixes)}${td(high(b))}</tr>`).join('')}</table>` : none; };
  const bowling = (t) => { const l = bowlingList(t); return l.length ? `<table class="wide-t">${headRow('Bowler', ['O', 'Runs', 'Wkts', 'Avg', 'Econ', 'Best'])}${l.map((b) => `<tr><th scope="row">${crest(b.team)}${b.name}</th>${td(overs(b.balls))}${td(b.runs)}${td(`<b>${b.wickets}</b>`)}${td(b.wickets ? (b.runs / b.wickets).toFixed(1) : '-')}${td(perOver(b.runs, b.balls))}${td(b.best.join('/'))}</tr>`).join('')}</table>` : none; };

  // --- actions ----------------------------------------------------------------------------
  /** The side that calls the toss: yours, or whoever is listed first if you bat for both. */
  const caller = (t, f) => t.career?.team ?? f.toss?.team ?? f.sides.find((s) => t.mine.includes(s)) ?? f.sides[0];
  const tossFor = () => { const [tid, fid] = arg.split('/'), t = db.tournament(tid); return [t, t.fixtures[fid]]; };
  const toggle = (a, v) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v].sort((x, y) => x - y));
  const newForm = (career = null) => ({ name: `${career ? 'Season' : 'Tournament'} ${(career ? db.careerTournaments(career.id) : db.tournaments.filter((t) => !t.career)).length + 1}`, kind: 'playoffs', rounds: 1, teams: TEAMS.map((_, i) => i), mine: career ? [] : [0], careerId: career?.id || null });
  const dropLive = (test) => { if (db.live && test(db.live.ctx)) db.setLive(null); };
  const simOne = (t, f) => { dropLive((c) => c.tid === t.id && c.fid === f.id); simulate(t, f); };
  const start = (t, fid, both) => { const f = t.fixtures[fid]; begin(setupFor(t, f, both), { tid: t.id, fid: f.id }); };

  const acts = {
    go(v) { const i = v.indexOf(':'); if (i < 0) go(v); else go(v.slice(0, i), v.slice(i + 1)); },
    resume: () => resume(), nets: () => nets(),
    tab(v) { tab = v; draw(); },
    'ex-step'(v) { // the next team along, skipping the one they are playing
      const [i, d] = v.split(':').map(Number), n = TEAMS.length;
      do ex.sides[i] = (ex.sides[i] + d + n) % n; while (ex.sides[0] === ex.sides[1]);
      draw();
    },
    'ex-swap'() { ex.sides.reverse(); if (ex.bat !== 'both') ex.bat = ex.bat === '0' ? '1' : '0'; draw(); },
    'ex-bat'(v) { ex.bat = v; draw(); },
    'ex-time'(v) { ex.night = v === 'night'; draw(); }, 's-time'(v) { sf.night = v === 'night'; draw(); },
    'ex-play'() { begin({ night: ex.night, sides: [...ex.sides], you: [0, 1].map((i) => ex.bat === 'both' || +ex.bat === i) }, { kind: 'exhibition' }); },
    's-format'(v) { sf.format = v; draw(); }, 's-pos'(v) { sf.pos = +v; draw(); },
    's-play'() {
      sf.name = strip(sf.name); sf.error = sf.name ? '' : 'Give your batter a name.';
      if (sf.error) { draw(); $('name').focus(); return; }
      const { name, pos, format, freeHits, night } = sf;
      db.solo = { name, pos, format, freeHits, night }; solo({ name, pos, format, night, freeHits: format !== 'test' || freeHits }); // only Tests give you the choice
    },
    'new-t'() { tf = newForm(); go('create'); },
    'new-ct'(id) { tf = newForm(db.career(id)); go('create'); },
    't-kind'(v) { tf.kind = v; draw(); }, 't-rounds'(v) { tf.rounds = +v; draw(); },
    't-team'(v) { tf.teams = toggle(tf.teams, +v); tf.mine = tf.mine.filter((m) => tf.teams.includes(m)); draw(); },
    't-mine'(v) { tf.mine = toggle(tf.mine, +v); draw(); },
    't-create'() {
      const c = tf.careerId ? db.career(tf.careerId) : null;
      const t = createTournament({ ...tf, name: strip(tf.name) || 'Tournament', rounds: tf.kind === 'cup' ? 1 : tf.rounds, career: c && { ...c } });
      db.tournaments.push(t); db.save(); go('tournament', t.id);
    },
    exit() { db.save(); go('home'); },
    't-play'(v) { go('toss', `${arg}/${v}/`); }, 't-both'(v) { go('toss', `${arg}/${v}/both`); },
    flip(v) { const [t, f] = tossFor(); flip(f, caller(t, f), v); db.save(); tossed = true; draw(); tossed = false; },
    elect(v) { const [, f] = tossFor(); batFirst(f, +v); db.save(); draw(); },
    't-start'(v) { const [fid, both] = v.split('/'); start(tossFor()[0], fid, !!both); },
    't-sim'(v) { const t = db.tournament(arg); simOne(t, t.fixtures[v]); db.save(); draw(); },
    't-skip'() { const t = db.tournament(arg); for (let f; (f = nextFixture(t)) && !isMine(t, f);) simOne(t, f); db.save(); draw(); },
    't-again'() { const o = db.tournament(arg), t = createTournament(o); db.tournaments.push(t); db.save(); go('tournament', t.id); },
    't-del'(v) { go('remove', v); },
    'del-yes'(v) {
      const t = db.tournament(v), gone = t ? [v] : db.careerTournaments(v).map((x) => x.id);
      dropLive((c) => gone.includes(c.tid));
      db.tournaments = db.tournaments.filter((x) => !gone.includes(x.id)); db.careers = db.careers.filter((c) => c.id !== v);
      db.save(); go(t ? 'tournaments' : 'careers');
    },
    'new-c'() { cf = { name: '', team: 0, pos: 0, error: '' }; go('batter'); },
    'c-team'(v) { cf.team = +v; draw(); }, 'c-pos'(v) { cf.pos = +v; draw(); },
    'c-create'() {
      const name = strip(cf.name);
      cf.error = !name ? 'Give your batter a name.' : usedNames().has(name.toLowerCase()) ? 'Another player already has that name.' : '';
      if (cf.error) { draw(); $('name').focus(); return; }
      const c = { id: uid(), name, team: cf.team, pos: cf.pos };
      db.careers.push(c); db.save(); go('career', c.id);
    },
  };

  const root = $('menu');
  function draw() {
    const s = screens[screen](), key = `${screen}:${arg}:${tab}`, same = key === shown, at = root.querySelector('.scroll')?.scrollTop || 0;
    const had = document.activeElement?.dataset?.do && root.contains(document.activeElement) ? { ...document.activeElement.dataset } : null;
    shown = key;
    dress(s.kit ?? 0); light(!!s.night, !!s.test);
    root.innerHTML = `${s.big ? '<h1 class="logo"><span>Vibe</span><span>Cricket</span></h1>' : ''}<div class="card menu${s.big ? ' home' : ''}${s.tabbed ? ' tabbed' : ''}${same ? '' : ' enter'}">
      ${s.back ? `<div class="top">${btn('go', 'Back', s.back, 'back')}${s.exit ? btn('exit', 'Save and exit to main menu', '', 'back') : ''}</div>` : ''}${s.title ? `<h2>${s.title}</h2>` : ''}${s.sub ? `<p class="how">${s.sub}</p>` : ''}${s.hero || ''}
      <div class="tabs" ${s.tabs ? '' : 'hidden'}>${s.tabs || ''}</div><div class="scroll" tabindex="-1">${s.body}</div>${s.foot ? `<div class="acts">${s.foot}</div>` : ''}</div>`;
    if (s.scores) showScores(root, s.scores.sides, s.scores.scores, 0);
    const box = root.querySelector('.scroll'), nx = box.querySelector('.next') || (box.querySelector('.fixtures') && !same && [...box.querySelectorAll('.fx')].at(-1));
    if (nx && !(same && had?.do === 'tab')) box.scrollTop = nx.offsetTop - box.clientHeight / 2 + 30;
    if (same) { if (!nx) root.querySelector('.scroll').scrollTop = at; if (had) [...root.querySelectorAll('button')].find((b) => b.dataset.do === had.do && b.dataset.v === had.v)?.focus(); }
  }
  root.addEventListener('click', (e) => { const b = e.target.closest('button[data-do]'); if (b) acts[b.dataset.do](b.dataset.v); });
  root.addEventListener('input', (e) => { if (e.target.id === 'name') ({ batter: cf, solo: sf }[screen] || tf).name = strip(e.target.value + '.').slice(0, -1); });
  root.addEventListener('change', (e) => { if (e.target.id === 'freehits') sf.freeHits = e.target.checked; });
  root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'name') root.querySelector('.go:not([disabled])')?.click(); });
  return { go, draw };
}
