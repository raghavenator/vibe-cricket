// Dev helper: import('/test/page.js') on ?debug to let the bot play in the page.
import { Bot, seeded } from './bot.js';
const g = window.game, m = g.match;
export function setup(opts = {}, seed = 3) {
  if (g.mode === 'end' && !m.result) document.getElementById('again').click(); else g.begin(opts.setup || { sides: [0, 1], you: [true, true] }, { kind: 'exhibition' });
  g.freeze();
  window.bot = new Bot(m, seeded(seed), { cx: 1.5, err: 0.01, power: 22, ...opts });
  window.adv = (cond, max = 3000) => {
    g.thaw(); let i = 0;
    do { window.bot.tick(); g.tick(1 / 60); i++; } while (!cond(m) && i < max);
    if (g.mode === 'play') g.freeze();
    return `${m.phase} bowlT ${m.bowlT.toFixed(2)} ball ${m.ball.x.toFixed(1)},${m.ball.y.toFixed(1)},${m.ball.z.toFixed(1)} score ${m.runs}/${m.wickets}`;
  };
}
/** Contact sheet: shoot(x, y, z, size) grabs a close-up of a world point. */
let sheet, n = 0;
export function newSheet() { sheet?.remove(); sheet = document.createElement('canvas'); sheet.width = 1440; sheet.height = 810; sheet.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:99'; document.body.append(sheet); n = 0; window.sheetEl = sheet; }
export function shoot(x, y, z, dist = 7, cols = 4) {
  const c = g.camera.clone(), w = 1440 / cols, h = 405;
  c.position.set(x - dist * 0.5, y + 0.8, z + dist * 0.85); c.fov = 30; c.aspect = w / h; c.updateProjectionMatrix(); c.lookAt(x, y, z);
  const el = g.renderer.domElement, scene = g.sun.parent;
  g.renderer.setSize(w, h, false); g.renderer.render(scene, c);
  sheet.getContext('2d').drawImage(el, (n % cols) * w, Math.floor(n / cols) * h, w, h); n++;
  window.dispatchEvent(new Event('resize'));
}
/** Add the actual game view to the sheet. */
export function snap(cols = 3) {
  const w = 1440 / cols, h = 405;
  sheet.getContext('2d').drawImage(g.renderer.domElement, (n % cols) * w, Math.floor(n / cols) * h + 40, w, w * 9 / 16); n++;
}
/** Play in real time through genuine pointer events. type: 'mouse' or 'touch'. */
export async function live(type, seconds, opts = {}) {
  const real = m.pointer, want = { x: 0.5, y: 0.7 };
  const bot = new Bot(new Proxy(m, { set: (t, k, v) => (k === 'pointer' ? (Object.assign(want, v), true) : ((t[k] = v), true)) }), Math.random, { cx: 1.5, err: 0.02, power: 20, ...opts });
  const px = (p) => { const v = g.sun.position.clone().set(p.x, p.y, 0).project(g.batCam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  const send = (t, x, y) => document.getElementById('game').dispatchEvent(new PointerEvent(t, { pointerType: type, pointerId: 7, clientX: x, clientY: y, bubbles: true }));
  let fx = innerWidth * 0.75, fy = innerHeight * 0.6, hits = 0, worst = 0, frames = 0, last = performance.now(), ph = '';
  if (type === 'touch') send('pointerdown', fx, fy);
  const end = performance.now() + seconds * 1000, log = [];
  while (performance.now() < end && g.mode === 'play') {
    await new Promise(requestAnimationFrame);
    const now = performance.now(); worst = Math.max(worst, now - last); last = now; frames++;
    bot.tick();
    if (type === 'mouse') send('pointermove', ...px(want));
    else { const a = px(real), b = px(want); fx += (b[0] - a[0]) / 1.35; fy += (b[1] - a[1]) / 1.35; send('pointermove', fx, fy); }
    if (m.phase !== ph) { if (m.phase === 'play') hits++; if (m.phase === 'dead') log.push(m.last); ph = m.phase; }
  }
  if (type === 'touch') send('pointerup', fx, fy);
  return { hits, log, runs: m.runs, wickets: m.wickets, fps: Math.round(frames / seconds), worst: Math.round(worst), mode: g.mode };
}
