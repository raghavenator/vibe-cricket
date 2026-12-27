// Scorecard markup, shared by the match and the tournament screens.
import { TEAMS } from './teams.js';
import { colors } from './crest.js';

export const perOver = (runs, balls) => (balls > 0 ? ((runs / balls) * 6).toFixed(2) : '0.00');
export const overs = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;
export const td = (v) => `<td>${v}</td>`;
export const headRow = (first, cols) => `<tr><th scope="col">${first}</th>${cols.map((c) => `<th scope="col">${c}</th>`).join('')}</tr>`;

/** One innings as a cricket scorecard. */
export function scorecard(team, s) {
  const { batters, bowlers, falls } = s.card;
  const bat = batters.filter((b) => b.in).map((b) => `<tr class="${b.out ? '' : 'in'}${b.you ? ' you' : ''}"><th scope="row">${b.name}<small>${b.out || 'not out'}</small></th>${td(`<b>${b.runs}</b>`)}${td(b.balls)}${td(b.fours)}${td(b.sixes)}${td(b.balls ? Math.round((b.runs / b.balls) * 100) : '-')}</tr>`).join('');
  const waiting = batters.filter((b) => !b.in).map((b) => b.name).join(', ');
  const bowl = bowlers.map((b) => `<tr><th scope="row">${b.name}<small>${b.kind}</small></th>${td(overs(b.balls))}${td(b.runs)}${td(`<b>${b.wickets}</b>`)}${td(perOver(b.runs, b.balls))}</tr>`).join('');
  const fow = falls.map((f) => `${f.wicket}/${f.runs} (${f.name}, ${overs(f.balls)})`).join(', ');
  return `<table class="bat">${headRow('Batting', ['R', 'B', '4s', '6s', 'SR'])}${bat}</table>
    ${s.extras ? `<p class="line"><b>Extras</b> ${s.extras} (no-balls)</p>` : ''}
    <p class="total" style="${colors(team)}"><span>${TEAMS[team].name} total</span><b>${s.runs}/${s.wickets}${s.declared ? ' dec' : ''}</b><span>${overs(s.balls)} overs, ${perOver(s.runs, s.balls)} an over</span></p>
    ${waiting ? `<p class="line"><b>Yet to bat</b> ${waiting}</p>` : ''}
    ${fow ? `<p class="line"><b>Fall of wickets</b> ${fow}</p>` : ''}
    ${bowl ? `<table class="bowl">${headRow('Bowling', ['O', 'R', 'W', 'Econ'])}${bowl}</table>` : ''}
    ${s.sixes ? `<p class="line"><b>Longest six</b> ${Math.round(s.longest)} m</p>` : ''}`;
}

/** Fill a panel with scorecards, with a tab per innings once there are two. A Test has up to four, in any order. */
export function showScores(box, sides, sheets, first = sheets.length - 1) {
  const tabs = box.querySelector('.tabs'), body = box.querySelector('.scroll');
  const team = (i) => sides[sheets[i].team ?? i], again = (i) => sheets.slice(0, i).some((s) => s.team === sheets[i].team);
  const pick = (i) => {
    body.innerHTML = scorecard(team(i), sheets[i]); body.scrollTop = 0;
    [...tabs.children].forEach((t, k) => t.setAttribute('aria-pressed', k === i));
  };
  tabs.hidden = sheets.length < 2;
  tabs.replaceChildren(...sheets.map((s, i) => {
    const t = document.createElement('button');
    t.type = 'button'; t.textContent = `${TEAMS[team(i)].name}${sheets.length > 2 && again(i) ? ' 2nd' : ''} ${s.runs}/${s.wickets}`; t.onclick = () => pick(i);
    return t;
  }));
  pick(first);
}
