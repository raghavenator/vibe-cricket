// Dev helper: import('/test/flow.js') on ?debug to click through menus and play whole matches quickly.
import { Bot, seeded } from './bot.js';
const g = window.game, m = g.match, $ = (id) => document.getElementById(id);
let bot;
export const newBot = (seed = 4, o = {}) => { bot = new Bot(m, seeded(seed), { cx: 1.5, err: 0.05, power: 8, ...o }); };
newBot();
/** Click the visible button whose label starts with `text`. */
export function hit(text) {
  const b = [...document.querySelectorAll('#menu button, #end button, #paused button')].find((q) => q.offsetParent && !q.disabled && q.textContent.trim().startsWith(text));
  if (!b) return `MISSING ${text}`;
  b.click(); return g.mode === 'start' ? document.querySelector('#menu h1, #menu h2').textContent : g.mode;
}
/** Run frames with the bot batting until `cond`, then freeze. */
export function play(cond = () => false, max = 60000) {
  if (g.mode === 'paused') g.thaw();
  const draw = g.renderer.render; g.renderer.render = () => {}; // much faster without drawing
  for (let i = 0; i < max && g.mode === 'play' && !cond(m); i++) { bot.tick(); g.tick(1 / 60); }
  g.renderer.render = draw; if (g.mode === 'play') { g.tick(1 / 60); g.freeze(); }
  return `${g.mode} ${m.phase} ${m.runs}/${m.wickets} (${m.balls})`;
}
/** Finish the current match from wherever it is. */
export function match() {
  for (let i = 0; i < 6 && g.mode !== 'start'; i++) { if (g.mode === 'end') { if (m.result) break; $('again').click(); } else play(); }
  return [$('endTitle').textContent, $('endSub').textContent];
}
