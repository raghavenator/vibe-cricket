import * as THREE from 'three';
import { Match, FIELD, PITCH, CREASE, BALL_R, NETS, FORMATS } from './sim.js';
import { TEAMS, drawTeams } from './teams.js';
import { db } from './store.js';
import { record, resultText } from './season.js';
import { createMenu } from './menu.js';
import { crest, colors, duel } from './crest.js';
import { Comet } from './fx.js';
import { showScores, perOver, overs } from './card.js';
import { World } from './world.js';
import { Sound } from './audio.js';
import { Figure, mat, runPose, bowlPose, readyPose, keeperPose, reachPose, throwPose, cheerPose, umpirePose, batterPose, nonStrikerPose, runningBatter } from './figure.js';

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// --- scene -----------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(pixelRatio);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd9d3bd, 90, 330);
const air = new THREE.HemisphereLight(0xcfe6ff, 0x6f8a45, 1.55);
scene.add(air);
const sun = new THREE.DirectionalLight(0xffe2b0, 2.7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
// At night the key light is joined by two more floodlights from the far side, so everyone gets a rim of light and crossed shadows.
const floods = [[-22, 27, -20], [24, 27, -14]].map((from) => {
  const l = new THREE.DirectionalLight(0xdfeaff, 1.5);
  l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0005; l.shadow.normalBias = 0.03;
  l.visible = false; l.userData.from = from; scene.add(l, l.target); return l;
});
sun.userData.from = [-16, 30, 18];

const world = new World(scene);
const sound = new Sound();
const match = new Match();

const BLUE = TEAMS[0].kit, CORAL = TEAMS[1].kit;
const teamAt = (side) => TEAMS[match.setup.sides[side]];
const skins = [0x8d5a3b, 0xd9a47c, 0x6b4229, 0xc58a63, 0xe7bb98, 0x9a6545];
const batter = new Figure(scene, { ...BLUE, skin: 0xa86f4a, helmet: true, pads: true, gloves: 0.066, bat: true });
const partner = new Figure(scene, { ...BLUE, skin: 0xd9a47c, helmet: true, pads: true, gloves: 0.066, bat: true });
const umpire = new Figure(scene, { shirt: 0xf7f2e4, trousers: 0x23262e, trim: 0xf7f2e4, cap: 0xf7f2e4, skin: 0xe0ac86, hat: true });
const fieldFigs = skins.map((skin, i) => new Figure(scene, { ...CORAL, skin, gloves: i === 1 ? 0.085 : 0, pads: i === 1 }));

const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0xc4231b, roughness: 0.35, emissive: 0x4a0805 }));
ball.castShadow = true;
const seam = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 6, 28), mat(0xfff3dc));
ball.add(seam); scene.add(ball);
// Red by day. White under lights, or pink for a Test, as in the real thing.
const BALLS = { red: [0xc4231b, 0x4a0805, 0xfff3dc], white: [0xffffff, 0x8a8f98, 0x2c6b46], pink: [0xff3f8f, 0x8c1746, 0x16181f] };
let dark = false;
/** Turn the floodlights on or off. */
function light(night, test = false) {
  const [skin, glow, stitch] = BALLS[!night ? 'red' : test ? 'pink' : 'white'];
  ball.material.color.set(skin); ball.material.emissive.set(glow); seam.material = mat(stitch);
  if (night === dark) return;
  dark = night;
  world.setNight(night);
  scene.fog.color.set(night ? 0x060d1e : 0xd9d3bd);
  air.color.set(night ? 0x9dbcf5 : 0xcfe6ff); air.groundColor.set(night ? 0x2f4a34 : 0x6f8a45); air.intensity = night ? 0.5 : 1.55;
  sun.color.set(night ? 0xf1f6ff : 0xffe2b0); sun.intensity = night ? 1.7 : 2.7;
  for (const l of floods) l.visible = night;
}
const spot = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0x14220c, transparent: true, opacity: 0.4, depthWrite: false }));
spot.rotation.x = -Math.PI / 2; scene.add(spot);
const TRAIL = 16;
const trail = Array.from({ length: TRAIL }, (_, i) => {
  const m = new THREE.Mesh(ball.geometry, new THREE.MeshBasicMaterial({ color: 0xfff3dc, transparent: true, opacity: 0.42 * (1 - i / TRAIL), depthWrite: false }));
  scene.add(m); return m;
});
let trailPts = [];
const comet = new Comet(scene);
const dust = Array.from({ length: 10 }, () => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe5cc98, transparent: true, depthWrite: false }));
  m.visible = false; scene.add(m); return { m, t: 9, v: V() };
});
function puff(x, z, k = 1) {
  for (const d of dust) { d.t = 0; d.k = k; d.m.position.set(x, 0.03, z); d.v.set((Math.random() - 0.7) * 2, Math.random() * 1.6, (Math.random() - 0.5) * 1.4); }
}

// --- cameras -----------------------------------------------------------------------
// The batting view looks up the pitch at a slant. That keeps the game reading as
// side-on 2D while fitting a true 22 yards in shot with a decent-sized batter.
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 900);
const batCam = camera.clone();
const view = { yaw: 0.5, pitch: -0.04, pos: V(), fov: 35 };
const look = (yaw, pitch) => V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

function resize() {
  const w = window.innerWidth, h = window.innerHeight, aspect = w / h;
  renderer.setSize(w, h, false);
  const tall = clamp((1.5 - aspect) / 1.0, 0, 1);
  const cx = lerp(-3, -6.6, tall), d = lerp(12.6, 9, tall);
  const a0 = Math.atan2(-0.95 - cx, d), a1 = Math.atan2(22.6 - cx, d);
  view.yaw = (a0 + a1) / 2;
  view.fov = (2 * Math.atan(Math.tan((a1 - a0) / 2) / aspect) * 180) / Math.PI;
  view.pos.set(cx, lerp(2.3, 3.2, tall), d);
  view.pitch = lerp(0.012, -0.13, tall);
  for (const c of [camera, batCam]) { c.aspect = aspect; c.fov = view.fov; c.updateProjectionMatrix(); }
  batCam.position.copy(view.pos);
  batCam.lookAt(view.pos.clone().add(look(view.yaw, view.pitch)));
  batCam.updateMatrixWorld();
}
window.addEventListener('resize', resize);
resize();

const cam = { pos: view.pos.clone(), fov: view.fov, pitch: view.pitch, yaw: view.yaw, shake: 0 };
let following = false;
function moveCamera(dt) {
  const b = match.ball;
  let pos = view.pos, fov = view.fov, pitch = view.pitch, rate = 3.2;
  if (following) {
    const lead = 0.12;
    const f = V(b.x + b.vx * lead, Math.max(1, b.y * 0.55), b.z + b.vz * lead);
    const r = Math.hypot(f.x - FIELD.cx, f.z);
    if (r > 66) { f.x = FIELD.cx + ((f.x - FIELD.cx) * 66) / r; f.z *= 66 / r; }
    const close = match.last === 'W' && match.phase === 'dead';
    const dist = close ? 11 : clamp(17 + b.y * 1.1, 17, 42);
    pitch = -0.13; fov = Math.max(30, view.fov * 0.95);
    if (camera.aspect < 1) fov = 62;
    pos = f.addScaledVector(look(view.yaw, pitch), -dist);
    pos.y = Math.max(pos.y, 2.2);
    rate = 5.5;
  }
  const k = 1 - Math.exp(-dt * rate);
  cam.pos.lerp(pos, k); cam.fov += (fov - cam.fov) * k; cam.pitch += (pitch - cam.pitch) * k; cam.yaw += (view.yaw - cam.yaw) * k;
  cam.shake = Math.max(0, cam.shake - dt * 3);
  camera.position.copy(cam.pos);
  camera.position.y += Math.sin(performance.now() * 0.07) * cam.shake * 0.05;
  camera.fov = cam.fov; camera.updateProjectionMatrix();
  camera.lookAt(camera.position.clone().add(look(cam.yaw, cam.pitch)));
  camera.updateMatrixWorld();

  const aim = following ? V(b.x, 0, b.z) : V(8.5, 0, -1), size = following ? 18 : 15;
  for (const l of [sun, ...floods]) {
    const [x, y, z] = l.userData.from, s = l.shadow.camera;
    l.target.position.copy(aim); l.position.set(aim.x + x, y, aim.z + z);
    if (s.right !== size) { s.left = s.bottom = -size; s.right = s.top = size; s.near = 1; s.far = 80; s.updateProjectionMatrix(); }
  }
}

// --- input ---------------------------------------------------------------------------
const ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 0, 1), 0), ndc = new THREE.Vector2();
function toPlane(x, y) {
  ndc.set((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2);
  ray.setFromCamera(ndc, batCam);
  return ray.ray.intersectPlane(plane, V());
}
function setPointer(x, y) {
  const dx = x - 1.3, dy = y - 1.25, d = Math.hypot(dx, dy), k = d > 1.6 ? 1.6 / d : 1;
  match.pointer.x = 1.3 + dx * k; match.pointer.y = 1.25 + dy * k;
}
let mode = 'start';
let finger = null;
// Outside a match the bat lets go of the mouse at the edge of the menu, and the batter
// settles back into a stance. Out in the open you can still have a practice swing.
const REST = { x: 0.9, y: 0.35 };
let detached = true;
let mouse = null; // where it was last seen, to pick the bat up again after watching from the other end
const watching = () => mode === 'play' && match.sim;
function overMenu(e) {
  if (mode === 'play') return false;
  const card = document.querySelector('.sheet:not([hidden]) .card');
  return !!card && e.clientX > card.getBoundingClientRect().left - 90; // the slab leans out to the left
}
function settle(dt) {
  const k = 1 - Math.exp(-dt * 5), p = match.pointer;
  p.x += (REST.x - p.x) * k; p.y += (REST.y - p.y) * k;
}
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' && !finger && !(detached = overMenu(e))) finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', (e) => {
  const list = e.getCoalescedEvents?.() || [];
  const last = list.length ? list[list.length - 1] : e;
  if (e.pointerType === 'mouse') mouse = [last.clientX, last.clientY];
  if (watching()) { if (finger?.id === e.pointerId) { finger.x = last.clientX; finger.y = last.clientY; } return; }
  if (e.pointerType === 'mouse' && (detached = overMenu(e))) return;
  if (e.pointerType === 'mouse') { const p = toPlane(last.clientX, last.clientY); if (p) setPointer(p.x, p.y); return; }
  if (!finger || finger.id !== e.pointerId) return;
  // Touch is relative, so your thumb never has to cover the bat.
  const mid = [window.innerWidth * 0.3, window.innerHeight * 0.6];
  const a = toPlane(...mid), b = toPlane(mid[0] + last.clientX - finger.x, mid[1] + last.clientY - finger.y);
  if (a && b) setPointer(match.pointer.x + (b.x - a.x) * 1.35, match.pointer.y + (b.y - a.y) * 1.35);
  finger.x = last.clientX; finger.y = last.clientY;
});
for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => { if (finger?.id === e.pointerId) finger = null; });
for (const t of ['contextmenu', 'gesturestart']) window.addEventListener(t, (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (!e.target.closest('.card')) e.preventDefault(); }, { passive: false });

// --- hud ---------------------------------------------------------------------------
const CLASS = { 0: 'dot', 4: 'four', 6: 'six', W: 'out' };
/** Career mode: say plainly whether you are facing, watching, waiting or out. */
function drawStrike() {
  const me = match.sim && match.card.batters.find((b) => b.you), name = (i) => match.card.batters[i].name;
  $('strike').hidden = !me; $('hud').classList.toggle('off', !!me);
  if (!me) return;
  const [title, sub, skip] = me.out ? ["You're out", 'Your team bats on without you', 'Skip to the end']
    : me.in ? ['Off strike', `${name(match.striker)} is facing`, 'Skip to my turn']
      : ['Waiting to bat', `${name(match.striker)} is facing`, 'Skip to my turn'];
  // The over is finished and still on show: say what came off its last ball.
  const l = match.last, over = match.phase === 'dead' && `Last ball: ${l === 'W' ? 'wicket' : l ? plural(l, 'run') : 'no run'}`;
  $('strikeTitle').textContent = title; $('strikeSub').textContent = over || sub; $('skip').textContent = skip;
}
const tagAt = V();
/** A "You" tag over your batter's head between balls, whichever end you are at. */
function drawYou() {
  const at = match.setup.career && mode !== 'end' && match.phase === 'runup' ? [match.striker, match.partner].findIndex((i) => match.card.batters[i]?.you) : -1;
  $('you').hidden = at < 0;
  if (at < 0) return;
  tagAt.set(at ? PITCH - 1.75 : 1, at ? 2 : 1.95, at ? -1.9 : 0).project(camera);
  const x = clamp((tagAt.x + 1) / 2 * window.innerWidth, 30, window.innerWidth - 30), y = (1 - tagAt.y) / 2 * window.innerHeight;
  $('you').style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -130%)`;
}
function drawHud() {
  drawStrike();
  $('score').textContent = match.runs; $('wkts').textContent = match.wickets;
  $('nets').hidden = !match.nets; $('hud').classList.toggle('netted', !!match.nets);
  const test = match.isTest;
  $('oversLabel').textContent = match.nets ? 'Balls' : test ? `Day ${match.day}` : 'Overs'; $('rrLabel').textContent = match.nets ? 'Strike rate' : 'Run rate';
  $('overs').textContent = test ? overs(match.balls) : `${overs(match.balls)} / ${match.format.overs}`;
  $('rr').textContent = perOver(match.runs, match.balls); const bat = teamAt(match.team);
  const side = match.setup.sides[match.team];
  $('team').innerHTML = `${crest(side)}${bat.name}`; $('main').style.cssText = colors(side); $('bar').style.setProperty('--strap', bat.color);
  $('bestLabel').textContent = match.target ? 'To win' : 'Best';
  $('best').textContent = match.target ? `${Math.max(0, match.target - match.runs)} off ${match.left}` : Math.max(db.best, match.runs);
  if (test) { $('bestLabel').textContent = match.target ? 'To win' : match.lead < 0 ? 'Trail by' : 'Lead by'; $('best').textContent = match.target ? Math.max(0, match.target - match.runs) : Math.abs(match.lead); }
  if (match.nets) {
    $('team').textContent = 'Nets'; $('overs').textContent = match.balls; $('rr').textContent = match.balls ? Math.round((match.runs / match.balls) * 100) : 0;
    $('bestLabel').textContent = 'Longest'; $('best').textContent = `${Math.round(match.longest)} m`;
  }
  const left = match.left, runsLeft = match.target - match.runs;
  $('bar').classList.toggle('chase', !!match.target);
  $('need').hidden = !test && (!match.target || runsLeft <= 0 || left <= 0);
  for (const id of ['req', 'reqLabel']) $(id).hidden = test || $('need').hidden;
  $('req').textContent = perOver(runsLeft, left);
  $('need').textContent = `Need ${runsLeft} from ${left} ball${left === 1 ? '' : 's'}`;
  if (test) {
    const now = match.target ? `Need ${Math.max(0, runsLeft)} to win` : !match.scores.length ? 'First innings' : match.lead ? `${match.lead < 0 ? 'Trail' : 'Lead'} by ${Math.abs(match.lead)}` : 'Scores level';
    $('need').textContent = `${now}, ${plural(match.today, 'over')} left today`;
  }
  const fig = match.card.bowlers.find((b) => b.name === match.bowler);
  $('bowler').innerHTML = `<b>${match.bowler}</b> <small>${match.type.label}</small> <em>${fig ? `${fig.wickets}-${fig.runs}` : '0-0'}</em>`;
  $('pair').innerHTML = [match.striker, match.partner].sort((a, b) => a - b).map((i) => {
    const b = match.card.batters[i];
    return `<span class="${i === match.striker ? 'on' : ''}${b.you ? ' you' : ''}"><i>${b.name}</i> <b>${b.runs}</b> <small>${b.balls}</small></span>`;
  }).join('');
  $('balls').innerHTML = Array.from({ length: Math.max(6, match.overLog.length + (match.rebowl ? 1 : 0)) }, (_, i) => {
    const s = match.overLog[i];
    return s === undefined ? '<li></li>' : `<li class="${CLASS[s] || (String(s)[0] === 'N' ? 'no' : 'run')}"><span class="mark">${s === 0 ? '·' : s}</span></li>`;
  }).join('');
}
function call(text, sub = '', cls = '', hold = 1.6) {
  const el = $('call');
  el.className = cls; el.style.setProperty('--hold', hold + 's');
  el.textContent = text;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; el.append(s); }
  void el.offsetWidth; el.classList.add('show');
}
const fades = {};
function note(id, text, ms = 2200) {
  const el = $(id); el.textContent = text; el.classList.add('on');
  clearTimeout(fades[id]); fades[id] = setTimeout(() => el.classList.remove('on'), ms);
}

// The field from above. The ground itself never changes, so it is painted once and stamped each frame.
const MAP = 480, MID = MAP / 2, ROPE = 202, PER = ROPE / FIELD.r; // canvas size, its middle, the rope, and pixels to a metre
const map = $('map').getContext('2d'), mapX = (x) => MID + (x - FIELD.cx) * PER, mapY = (z) => MID + z * PER;
const disc = (g, x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const mapGround = (() => {
  const c = document.createElement('canvas'); c.width = c.height = MAP;
  const g = c.getContext('2d');
  disc(g, MID, MID, 238, '#0c1638'); disc(g, MID, MID, 228, '#26397a'); disc(g, MID, MID, 224, '#0c1638');
  g.save(); g.beginPath(); g.arc(MID, MID, 216, 0, 7); g.clip();
  g.fillStyle = '#2c6a31'; g.fillRect(0, 0, MAP, MAP); // outside the rope
  g.beginPath(); g.arc(MID, MID, ROPE, 0, 7); g.clip();
  for (let i = -5; i < 5; i++) { g.fillStyle = i % 2 ? '#4c9a44' : '#5cab4f'; g.fillRect(MID + i * 41, 0, 42, MAP); } // mown stripes
  g.fillStyle = 'rgba(255,255,255,.09)'; g.beginPath(); g.ellipse(MID, MID, 37.5 * PER, 27.4 * PER, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; g.setLineDash([9, 9]); g.stroke(); g.setLineDash([]); // the ring
  const light = g.createRadialGradient(MID, MID * 0.7, 40, MID, MID, ROPE);
  light.addColorStop(0, 'rgba(255,255,210,.16)'); light.addColorStop(0.65, 'rgba(0,0,0,0)'); light.addColorStop(1, 'rgba(0,25,10,.38)');
  g.fillStyle = light; g.fillRect(0, 0, MAP, MAP);
  g.fillStyle = 'rgba(0,30,10,.35)'; g.fillRect(mapX(0) - 5, MID - 10, PITCH * PER + 10, 25);
  g.fillStyle = '#e3c48c'; g.fillRect(mapX(0) - 5, MID - 12, PITCH * PER + 10, 24);
  g.fillStyle = '#fff'; for (const x of [CREASE, PITCH - CREASE]) g.fillRect(mapX(x) - 1.5, MID - 12, 3, 24);
  g.restore();
  return c;
})();
let mapPath = []; // where this hit has been
function drawMap() {
  const g = map, dead = match.phase === 'dead', b = match.ball;
  g.clearRect(0, 0, MAP, MAP); g.drawImage(mapGround, 0, 0);
  g.lineWidth = 7; g.strokeStyle = dead && match.last === 6 ? '#f26b3a' : dead && match.last === 4 ? '#ffd21f' : '#fff6de'; // the rope lights up
  g.beginPath(); g.arc(MID, MID, ROPE, 0, 7); g.stroke();
  // Past the rope the ball stops at the rim, so it never leaves the map.
  const far = Math.hypot(b.x - FIELD.cx, b.z) * PER, k = Math.min(1, 212 / (far || 1)), bx = MID + (b.x - FIELD.cx) * PER * k, by = MID + b.z * PER * k;
  if (match.phase === 'runup' || match.phase === 'delivery') mapPath = [];
  else if (match.hit && k === 1) mapPath.push(bx, by);
  if (mapPath.length > 2) {
    g.lineWidth = 5; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.moveTo(mapPath[0], mapPath[1]);
    for (let i = 2; i < mapPath.length; i += 2) g.lineTo(mapPath[i], mapPath[i + 1]);
    g.stroke();
  }
  const man = (x, z, color, r = 14, edge = '#0c1638') => { const px = mapX(x), py = mapY(z); disc(g, px + 1, py + 4, r + 3, 'rgba(0,25,10,.45)'); disc(g, px, py, r + 3, edge); disc(g, px, py, r, color); };
  for (const f of match.fielders) man(f.x, f.z, teamAt(1 - match.team).color);
  if (match.alone) man(1.2, 0, teamAt(0).color, 12, '#fff');
  else {
    const r = match.runner, along = lerp(1.2, PITCH - 1.2, r.done % 2 ? 1 - r.p : r.p);
    man(along, 2.6, teamAt(match.team).color, 11, '#fff'); man(PITCH - along, -2.6, teamAt(match.team).color, 11, '#fff');
  }
  if (match.phase !== 'runup') { disc(g, bx, by, 14, '#fff'); disc(g, bx, by, 10, '#d3202e'); }
}

// --- events from the match ---------------------------------------------------------
let slow = 0;
const crowd = (...a) => { if (!match.nets) sound.roar(...a); }; // nobody watches you practise
function shotRead(h) {
  const deg = (h.loft * 180) / Math.PI;
  const where = deg < 2 ? 'Kept down' : deg < 20 ? 'Flat' : deg < 52 ? 'In the air' : 'Skied it';
  const how = h.mid > 0.85 ? 'middled' : h.mid > 0.45 ? 'decent contact' : 'off the edge';
  return `${where}, ${how}`;
}
const lastOut = () => match.card.batters.find((b) => b.name === match.card.falls.at(-1).name);
/** The TV graphic for a finished innings. It waits a moment so the wicket call lands first. */
function showKnock(b, wait) {
  const t = teamAt(match.team), el = $('knock'), stat = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  el.style.setProperty('--team', t.color); el.style.setProperty('--ink', t.ink); el.style.setProperty('--wait', `${wait}s`);
  el.innerHTML = `<span class="side">${crest(match.setup.sides[match.team])}${t.name}</span><div class="who"><b>${b.name}</b><span>${b.out}</span></div>
    <p class="made"><b>${b.runs}</b><span>${plural(b.balls, 'ball')}</span></p>
    <dl>${stat('Fours', b.fours)}${stat('Sixes', b.sixes)}${stat('Strike rate', Math.round((b.runs / b.balls) * 100))}</dl>`;
  el.className = ''; void el.offsetWidth; el.className = 'show';
}
const ROW = ['', '', 'Back-to-back sixes', 'Three sixes in a row', 'Four sixes in a row', 'Five sixes in a row', 'Six sixes in a row'];
/** The full-width TV graphic for a four or a six. */
function showBoundary(runs, carry, b) {
  const el = $('boundary'), row = runs === 6 ? b.streak : 0;
  el.innerHTML = `<i class="sweep"></i><i class="sweep"></i><div class="lock"><p class="word">${[...(runs === 6 ? 'SIX' : 'FOUR')].map((l, i) => `<span style="--i:${i}">${l}</span>`).join('')}</p>
    <div class="info">${runs === 6 ? `<p class="far"><b>${Math.round(carry)}</b> metres</p>` : ''}<p class="bat"><b>${b.name}</b> ${b.runs} off ${b.balls}</p></div></div>${row > 1 ? `<p class="row">${ROW[row] || `${row} sixes in a row`}</p>` : ''}`;
  $('call').className = '';
  el.className = ''; void el.offsetWidth; el.className = `show ${runs === 6 ? 'six' : 'four'}${row > 1 ? ` hot h${Math.min(row, 4)}` : ''}`;
  const far = el.querySelector('.far b'), from = performance.now();
  if (far && !matchMedia('(prefers-reduced-motion: reduce)').matches) (function count(now) { // the distance winds up, like on TV
    const k = Math.min(1, Math.max(0, (now - from - 250) / 700));
    far.textContent = Math.round(carry * (1 - (1 - k) ** 3));
    if (k < 1 && far.isConnected) requestAnimationFrame(count);
  })(from);
}
const hideKnock = () => { $('knock').className = ''; };
const on = {
  newball(e) {
    if (match.nets) world.practice(true, match.alone);
    following = false; trailPts = []; comet.stop(); world.stumps.forEach((w) => world.resetWicket(w)); drawHud();
    const me = match.card.batters[match.striker];
    if (e.sim) return; // skipping ahead queues these up: only the last one is yours
    if (match.back) {
      if (mouse) { const p = toPlane(...mouse); if (p) setPointer(p.x, p.y); }
      call(me.balls || $('strikeTitle').textContent === 'Off strike' ? "You're on strike" : "You're in", match.freeHit ? "Get ready. It's a free hit, so you can't be out" : 'Get ready', 'small ready', 2.3);
      sound.click(); navigator.vibrate?.(60);
    } else if (match.freeHit) call('Free hit', "You can't be out on this one", '', 1.6);
    else if (me.you && !me.balls) call(`${me.name} to face`, ctx.kind === 'solo' ? `Batting for ${teamAt(match.team).name}` : '', 'small', ctx.kind === 'solo' ? 2.2 : 1.6);
  },
  noball() { note('speed', 'Over the waist: no-ball', 2600); call('No-ball', match.freeHits ? 'One extra, free hit next' : 'One extra, and bowled again', 'small', 1.5); crowd(0.4, 1.2); },
  safe() { sound.catch(); call('Not out', match.noball ? 'No-ball' : 'Free hit', 'small', 1.6); },
  simball({ who, symbol }) { note('read', `${who}: ${symbol === 'W' ? 'out' : symbol || 'no run'}`, 1400); if (symbol === 'W') showKnock(lastOut(), 0); if (symbol === 'W') sound.groan(); saveLive(); },
  release(e) { hideKnock(); note('speed', `${Math.round(e.kph)} km/h, ${e.name.toLowerCase()}`, 2600); },
  bounce(e) { sound.bounce(); puff(e.x, e.z); },
  thud(e) { sound.bounce(clamp(e.v / 9, 0.15, 0.8)); },
  bat(e) {
    sound.bat(e.speed, e.mid);
    note('read', shotRead(match.hit));
    const row = match.card.batters[match.striker].streak || 0;
    if (match.hit.six && row) comet.start(row + 1);
    if (e.speed > 24 && e.mid > 0.6) { cam.shake = 0.6; navigator.vibrate?.(18); }
  },
  stumps(e) { world.smash(world.stumps[0], e.v); sound.stumps(); slow = 0.7; cam.shake = 1; navigator.vibrate?.([30, 40, 60]); },
  fielded() { sound.catch(); },
  beaten() { sound.catch(); },
  drop() { sound.catch(); crowd(0.5, 1.4); call('Dropped', '', '', 1.1); },
  fumble() { sound.catch(); },
  net() { sound.bounce(0.5); },
  crowd() { crowd(1, 2.6); world.cheer(1.5); },
  run(e) { call(`+${e.n}`, '', '', 0.8); },
  boundary({ runs, carry, who }) {
    showBoundary(runs, carry, match.card.batters.find((b) => b.name === who));
    if (runs === 6) { crowd(1, 3); world.cheer(1.6); }
    else { crowd(0.7, 2.4); world.cheer(0.9); }
  },
  out({ how, by }) {
    if (how === 'Caught') sound.catch();
    call(how === 'Caught' && by === 'bowler' ? 'Caught & bowled' : how === 'Caught' && by === 'keeper' ? 'Caught behind' : how, '', '', 1.5);
    if (match.nets) return; // you just carry on
    showKnock(lastOut(), 0.9);
    sound.groan();
  },
  dead() { drawHud(); if (!match.sim) saveLive(); },
  stumpsDrawn({ day }) { call(`Stumps, day ${day}`, `${teamAt(match.team).name} ${match.runs}/${match.wickets}`, 'small', 2.2); },
  break() { showCard(); },
  gameover() { showCard(); },
};

// --- playing a match from start to finish --------------------------------------------
let ctx = null; // what this match belongs to: an exhibition, a one-off { kind: 'solo' }, or { tid, fid } in a tournament
const freshGround = () => { light(!!match.setup.night, match.isTest); world.practice(!!match.nets, match.alone); world.newMatch(match.setup.sides.map((t) => TEAMS[t].color)); }; // new signs, and fans in the right colours
const saveLive = () => !match.nets && db.setLive({ ctx, match: match.save() });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function begin(setup, where) {
  ctx = where;
  sound.start(); sound.click();
  match.events.length = 0;
  match.reset(setup); freshGround();
  playInnings();
}
/** Bat if any of it is yours, otherwise play it out on paper. */
function playInnings() {
  dressTeams();
  if (!match.plays()) { match.skip(); match.events.length = 0; showCard(); return; }
  setMode('play'); drawHud(); saveLive();
  if (match.target) call(`${match.target} to win`, `${teamAt(match.team).name} batting`, '', 2);
  else if (match.sim) call(`${teamAt(match.team).name} bat`, `You're in at number ${match.setup.career.pos + 1}`, 'small', 2.2);
}
/** One match as one batter, with two new teams every time. */
function goSolo({ name, pos, format, freeHits = true, night = false }) {
  begin({ ...drawTeams({ name, pos, size: FORMATS[format].size }), format, freeHits, night }, { kind: 'solo', name, pos, format, freeHits, night });
}
/** Straight in to bat. Nothing here touches a saved match, a tournament or your best score. */
function goNets() {
  const had = db.nets, keep = Object.fromEntries(Object.entries(NETS).map(([k, all]) => [k, all.includes(had[k]) ? had[k] : all[0]]));
  drawNets(keep);
  begin({ sides: [0, 1], you: [true, false], nets: keep }, { kind: 'nets' });
  call('Training Nets', 'Bat as long as you like', 'small', 1.8);
}
const SAY = { any: 'Any', yorker: 'Yorker', full: 'Full', good: 'Good', short: 'Short', fast: 'Fast', medium: 'Medium', spin: 'Spin', true: 'On', false: 'Off' };
const NAME = { fielders: 'Fielders', bowler: 'Bowler', length: 'Length' };
function drawNets(now) {
  $('nets').innerHTML = Object.keys(NETS).map((k) => `<button type="button" data-net="${k}" class="${now[k] === NETS[k][0] ? '' : 'on'}" title="${NAME[k]} (${NAME[k][0]})"><small>${NAME[k]}</small><b>${SAY[now[k]]}</b></button>`).join('');
}
function turnNet(k) {
  const all = NETS[k];
  match.setNets({ [k]: all[(all.indexOf(match.nets[k]) + 1) % all.length] });
  db.nets = match.nets; sound.click(); drawNets(match.nets);
}
$('nets').onclick = (e) => { const b = e.target.closest('[data-net]'); if (b) turnNet(b.dataset.net); };
function resumeSaved() {
  sound.start(); sound.click();
  ctx = db.live.ctx;
  match.load(db.live.match); freshGround();
  dressTeams();
  if (match.phase === 'over') { match.events.length = 0; showCard(); } else { setMode('play'); drawHud(); }
}

/** Innings break and full time share one panel. */
function showCard() {
  const { scores, result, setup, isTest } = match, now = scores[scores.length - 1], names = setup.sides.map((t) => TEAMS[t].name), first = names[now.team];
  const solo = ctx.kind === 'solo', side = setup.career?.side;
  const record1 = !setup.career && match.plays() && now.runs > db.best;
  if (record1) db.best = now.runs;
  const t = ctx.tid && db.tournament(ctx.tid);
  if (!result) {
    const next = match.decide(), chaser = match.plays(next.team), second = names[next.team], ahead = match.total(now.team) - match.total(1 - now.team);
    $('endTitle').textContent = now.wickets >= now.all ? `${first} all out for ${now.runs}` : `${first} ${now.declared ? 'declare' : 'finish'} on ${now.runs}/${now.wickets}`;
    const state = next.followOn ? `They are ${-ahead} behind and have to follow on.` : next.target ? `${second} need ${next.target} to win${isTest ? `, with ${Math.ceil((match.left + match.balls) / 6)} overs left in the match` : ` from ${match.format.overs} overs`}.`
      : scores.length === 1 ? `${second} bat next.` : ahead ? `${first} ${ahead > 0 ? 'lead' : 'trail'} by ${Math.abs(ahead)}.` : 'Scores are level.';
    $('endSub').textContent = `${isTest ? `Day ${match.dayNext}. ` : ''}${state}${solo ? ` You bat for ${names[side]}.` : ''}${chaser ? (setup.career ? ' Time to pad up.' : ` You're batting for them${match.plays(0) ? ' now' : ''}.`) : ''}`;
    $('again').textContent = isTest ? (chaser ? 'Go out to bat' : `Simulate ${second}'s innings`) : chaser ? 'Start the chase' : 'Simulate the chase';
    saveLive();
  } else {
    $('endTitle').textContent = resultText(setup.sides, result);
    $('endSub').textContent = isTest ? (result.drawn ? 'Time ran out on day five.' : `Finished on day ${match.day}.`) : result.winner === 1 ? (now.balls < match.format.overs * 6 ? `Chased it down with ${plural(match.format.overs * 6 - now.balls, 'ball')} to spare.` : 'Chased it down off the last ball.') : result.winner === 0 ? 'The total was enough.' : 'Nothing between them.';
    if (t) {
      const f = record(t, t.fixtures[ctx.fid], scores, result);
      db.save();
      if (result.winner === null) $('endTitle').textContent = f.text;
      if (t.champion !== null) $('endSub').textContent = `${TEAMS[t.champion].name} win ${t.name}!`;
    }
    db.setLive(null);
    if (solo) $('endSub').textContent += ` You batted for ${names[side]}.`;
    $('again').textContent = t ? `Back to ${t.name}` : solo ? 'Play another' : 'Play again';
  }
  const knocks = scores.filter((s) => s.team === side && (result || s === now || !isTest)).map((s) => s.card.batters.find((b) => b.you));
  const mine = knocks.length === 1 && knocks[0], figure = (b) => (b.in ? `${b.runs}${b.out ? '' : ' not out'}` : 'did not bat');
  if (knocks.length === 2) $('endSub').textContent += ` ${knocks[0].name}'s two innings: ${knocks.map(figure).join(' and ')}.`;
  if (mine) $('endSub').textContent += mine.in ? ` ${mine.name} made ${mine.runs}${mine.out ? '' : ' not out'} from ${plural(mine.balls, 'ball')}.` : ` ${mine.name} didn't get to bat.`;
  if (record1) $('endSub').textContent += ' That is your best score yet.';
  $('toMenu').textContent = result && !t ? 'Main menu' : 'Save and exit to main menu';
  $('endDuel').innerHTML = duel(setup.sides, setup.sides.map((_, i) => scores.filter((s) => s.team === i).map((s) => (isTest && s.wickets >= s.all ? s.runs : `${s.runs}/${s.wickets}`)).join(' & ') || 'To bat'), result ? setup.sides[result.winner] : undefined);
  showScores($('end'), setup.sides, scores);
  $('call').className = '';
  setMode('end');
}

function dressTeams() {
  // Tests are played in white, with the team's colours on the cap and trim.
  const wear = (kit) => (match.isTest ? { ...kit, shirt: 0xf4f0e2, trousers: 0xece7d6, trim: kit.shirt } : kit);
  const bat = wear(teamAt(match.team).kit), field = wear(teamAt(1 - match.team).kit);
  batter.setKit(bat); partner.setKit(bat);
  fieldFigs.forEach((f) => f.setKit(field));
}

function setMode(m) {
  mode = m; detached = m !== 'play'; finger = null;
  if (m === 'start' || m === 'end') { hideKnock(); $('boundary').className = ''; comet.stop(); }
  $('menu').hidden = m !== 'start'; $('paused').hidden = m !== 'paused'; $('end').hidden = m !== 'end';
  $('hud').hidden = m === 'start';
  document.body.classList.toggle('playing', m === 'play');
  document.body.classList.toggle('ended', m === 'end');
}
const dress = (t) => batter.setKit(TEAMS[t].kit);
const menu = createMenu({ db, begin, nets: goNets, solo: goSolo, resume: resumeSaved, dress, light });
const toMenu = (screen, arg) => { if (match.nets) { match.reset(); freshGround(); dressTeams(); } match.events.length = 0; $('call').className = ''; following = false; setMode('start'); menu.go(screen, arg); };
$('again').onclick = () => {
  if (!match.result) { sound.start(); sound.click(); match.events.length = 0; match.startNext(); playInnings(); }
  else if (ctx.tid) toMenu('tournament', ctx.tid);
  else if (ctx.kind === 'solo') goSolo(ctx);
  else begin(match.setup, ctx);
};
$('toMenu').onclick = () => toMenu('home');
$('leave').onclick = () => { sound.start(); toMenu('home'); };
$('skip').onclick = () => { match.skip(); $('skip').blur(); };
/** How the session is going, in place of a scorecard. */
function showSession() {
  const cells = [['Runs', match.runs], ['Balls', match.balls], ['Strike rate', match.balls ? Math.round((match.runs / match.balls) * 100) : '-'], ['Fours', match.fours], ['Sixes', match.sixes], ['Times out', match.wickets], ['Longest six', match.longest ? `${Math.round(match.longest)} m` : '-']];
  $('paused').querySelector('.tabs').hidden = true;
  $('paused').querySelector('.scroll').innerHTML = `<dl class="stats" style="${colors(0)}">${cells.map(([k, v]) => `<div class="${k === 'Runs' ? 'key' : ''}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}
$('fresh').onclick = () => { begin(match.setup, ctx); $('fresh').blur(); };
const pause = () => { if (mode === 'play') {
  $('pausedTitle').textContent = match.nets ? 'Training Nets' : 'Drinks break'; $('fresh').hidden = !match.nets; $('leave').textContent = match.nets ? 'Main menu' : 'Save and exit to main menu';
  if (match.nets) showSession(); else showScores($('paused'), match.setup.sides, [...match.scores, match]);
  setMode('paused'); sound.suspend(); } };
const resume = () => { sound.start(); setMode('play'); };
$('pause').onclick = pause; $('resume').onclick = resume;
$('mute').onclick = () => { sound.mute(!sound.muted); $('mute').title = sound.muted ? 'Sound on (M)' : 'Mute (M)'; $('mute').setAttribute('aria-pressed', sound.muted); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape' || e.key === 'p') { if (mode === 'play') pause(); else if (mode === 'paused') resume(); }
  if (e.key === 'm') $('mute').click();
  const k = match.nets && mode === 'play' && !e.repeat && { f: 'fielders', b: 'bowler', l: 'length' }[e.key.toLowerCase()];
  if (k) turnNet(k);
});

window.addEventListener('resize', () => { if (mode === 'paused') renderer.render(scene, camera); }); // resizing wipes the picture

// --- people ---------------------------------------------------------------------------
const JOINTS = ['pelvis', 'chest', 'head', 'axis'];
/** Ease between animations so nobody snaps from one pose to the next. */
function setPose(fig, p, name, dt) {
  if (fig.anim !== name) { fig.anim = name; fig.blend = fig.lastPose ? 1 : 0; }
  if (fig.blend > 0 && fig.lastPose) {
    const k = 1 - fig.blend, q = fig.lastPose;
    const mix = (a, b) => b.copy(a.clone().lerp(b, k));
    const near = q.pelvis.distanceTo(p.pelvis) < 1.5;
    if (near) { for (const j of JOINTS) mix(q[j], p[j]); for (let i = 0; i < 2; i++) { mix(q.hands[i], p.hands[i]); mix(q.feet[i], p.feet[i]); } }
    fig.blend = near ? Math.max(0, fig.blend - dt * 3.2) : 0;
  }
  fig.lastPose = p;
  fig.pose(p);
}
const proj = V();
function onScreen(fig, x, z) {
  proj.set(x, 1, z).project(camera);
  const seen = proj.z < 1 && Math.abs(proj.x) < 1.25 && Math.abs(proj.y) < 1.8;
  fig.group.visible = seen;
  return seen;
}

let clock = 0;
function drawPeople(dt) {
  const b = match.ball, live = match.phase === 'play' || match.phase === 'dead';
  match.fielders.forEach((f, i) => {
    const fig = fieldFigs[i];
    if (!onScreen(fig, f.x, f.z)) { fig.lastPose = null; return; }
    if (f.role === 'bowler' && match.bowlT < 0.42) {
      const standing = match.bowlT < -match.type.runTime;
      setPose(fig, standing ? runPose(f.x, f.z, Math.PI, 0, 0.05) : bowlPose(f.x, f.z, match.bowlT, match.type.run), standing ? 'stand' : 'bowl', dt);
      return;
    }
    let p, name;
    if (f.state === 'celebrate') { p = cheerPose(f.x, f.z, f.heading, f.t); name = 'cheer'; if (b.held === f) { b.x = p.hands[1].x; b.y = p.hands[1].y; b.z = p.hands[1].z; } }
    else if (f.state === 'throw') { p = throwPose(f.x, f.z, f.heading, f.t); name = 'throw'; }
    else if (f.state === 'reach' || f.state === 'dive') {
      const k = Math.min(1, f.t * 14) * clamp((0.7 - f.t) * 5, 0, 1);
      p = reachPose(f.role === 'keeper' ? keeperPose(f.x, f.z, f.heading, clock, 0.7) : runPose(f.x, f.z, f.heading, 0, 0.2), b.held === f ? { x: f.x + Math.cos(f.heading) * 0.5, y: 1.0, z: f.z + Math.sin(f.heading) * 0.5 } : b, k, f.state === 'dive');
      name = f.state;
    } else if (f.v > 0.4) {
      f.phase = (f.phase || 0) + f.v * dt * 1.9;
      p = runPose(f.x, f.z, f.heading, f.phase, Math.min(1, f.v / 6)); name = 'run';
      const near = Math.hypot(b.x - f.x, b.z - f.z);
      if (near < 2.4 && live) p = reachPose(p, b, clamp((2.4 - near) / 1.6, 0, 0.85), false);
    } else if (f.role === 'keeper') { p = keeperPose(f.x, f.z, f.heading, clock, match.phase === 'delivery' ? 0.45 : live ? 1 : 0); name = 'keep'; }
    else { p = readyPose(f.x, f.z, f.heading, clock); name = 'ready'; }
    setPose(fig, p, name, dt);
  });

  for (const fig of fieldFigs.slice(match.fielders.length)) { fig.group.visible = false; fig.lastPose = null; }

  const r = match.runner, running = live && (r.active || r.done);
  const n = r.done, prog = r.active ? r.p : 0, out = n % 2 === 0;
  const A = 1.0, B = PITCH - 1.0, along = out ? prog : 1 - prog;
  const partnerX = lerp(n ? B : PITCH - 2.3, A, along); // already backing up on the first run
  if (running) {
    const wide = Math.min(1, (n + prog) * 6), ph = (n + prog) * 24, amt = r.active ? 1 : 0.1;
    runningBatter(batter, lerp(A, B, along), lerp(-0.36, 1.75, wide), out ? 0 : Math.PI, ph, amt);
    runningBatter(partner, partnerX, -1.9, out ? Math.PI : 0, ph + 1, amt);
  } else {
    batterPose(batter, match.bat, clock);
    // Bat grounded behind the line until the ball is bowled, then back up a couple of steps.
    const backUp = match.phase === 'delivery' || match.phase === 'play';
    partner.creep = backUp ? Math.min(0.55, (partner.creep || 0) + dt * 1.3) : match.phase === 'runup' ? 0 : partner.creep || 0;
    if (partner.creep) runningBatter(partner, PITCH - CREASE - 0.52 - partner.creep, -1.9, Math.PI, partner.creep * 5, backUp && partner.creep < 0.55 ? 0.35 : 0.12);
    else nonStrikerPose(partner, PITCH - CREASE, -1.9, clock);
  }
  onScreen(batter, running ? lerp(A, B, along) : 1, 0);
  onScreen(partner, running ? partnerX : PITCH - 1.7, -1.9);
  if (match.alone) partner.group.visible = false;
  if (match.nets) umpire.group.visible = false;
  else if (onScreen(umpire, PITCH + 2.4, -0.45)) setPose(umpire, umpirePose(PITCH + 2.4, -0.45, match.phase === 'dead' ? (match.noball && match.last < 4 ? 'N' : match.last) : null, match.phase === 'dead' ? 2.4 - match.deadT + 0.3 : 0), 'ump', dt);
}

function drawBall(dt) {
  const b = match.ball, held = b.held && fieldFigs[match.fielders.indexOf(b.held)];
  let x = b.x, y = b.y, z = b.z;
  if (held?.lastPose && b.held.state !== 'celebrate') { const h = held.lastPose.hands[1]; ({ x, y, z } = h); if (match.phase !== 'runup') ({ x, y, z } = held.lastPose.hands[0].clone().lerp(h, 0.5)); }
  ball.position.set(x, y, z);
  ball.visible = !held || !!held.lastPose; // whoever has it is out of shot, so the ball is too
  const dist = camera.position.distanceTo(ball.position), small = held ? 0.05 : Math.max(BALL_R, Math.min(following ? 1 : 0.1, dist * 0.0052 * (camera.fov / 32)));
  ball.scale.setScalar(small);
  ball.rotation.z += dt * 14; ball.rotation.x += dt * 5;
  spot.visible = !held && y < 40; spot.position.set(x, 0.02, z); spot.scale.setScalar(small * (1 + Math.min(y, 20) * 0.07)); spot.material.opacity = 0.45 / (1 + y * 0.08);
  if (held || b.stuck) trailPts.length = 0; else trailPts.unshift(ball.position.clone());
  if (trailPts.length > TRAIL + 1) trailPts.length = TRAIL + 1;
  trail.forEach((m, i) => { const p = trailPts[i + 1]; m.visible = !!p && !comet.on; if (m.visible) { m.position.copy(p); m.scale.setScalar(small * 0.8 * (1 - i / (TRAIL + 3))); } });
  comet.update(dt, held || b.stuck ? null : ball.position, small, camera);
  for (const d of dust) {
    d.t += dt; d.m.visible = d.t < 0.5;
    if (d.m.visible) { d.v.y -= 3 * dt; d.m.position.addScaledVector(d.v, dt); d.m.scale.setScalar((0.03 + d.t * 0.16) * d.k); d.m.material.opacity = 0.6 * (1 - d.t / 0.5); }
  }
}

// --- loop --------------------------------------------------------------------------------
let prev = performance.now(), scale = 1, frames = 0, spent = 0, slowRuns = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const gap = now - prev; prev = now;
  if (mode === 'paused') return;
  tick(Math.min(0.05, gap / 1000));
  if (gap < 200) { frames++; spent += gap; } // ignore stalls from a hidden tab
  if (frames >= 90) { easeQuality(spent / frames); frames = spent = 0; }
}

/** Slow device? Drop the extra night shadows first, then resolution, then all shadows. */
function easeQuality(ms) {
  slowRuns = ms > 27 && mode === 'play' ? slowRuns + 1 : 0;
  if (slowRuns < 2) return;
  slowRuns = 0;
  if (dark && floods[0].castShadow) for (const l of floods) l.castShadow = false;
  else if (pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.5); renderer.setPixelRatio(pixelRatio); resize(); } else sun.castShadow = false;
}

function tick(dt) {
  clock += dt;
  let sim = 0;
  if (mode === 'play') {
    slow = Math.max(0, slow - dt);
    scale += (match.timeScale * (slow > 0 ? 0.35 : 1) - scale) * (1 - Math.exp(-dt * 14));
    sim = dt * scale;
    if (match.sim) settle(dt);
    match.update(sim);
    for (const e of match.events.splice(0)) on[e.type]?.(e);
    if (match.phase === 'play' && match.playT > 0.12 && (match.hit.speed > 11 || match.playT > 0.9)) following = true;
  } else { if (detached) settle(dt); match.idle(dt); }
  moveCamera(dt);
  world.update(dt, sim, camera.position);
  drawPeople(Math.max(sim, 0.001));
  drawBall(sim);
  if (mode !== 'start') { drawMap(); drawYou(); }
  renderer.render(scene, camera);
}
freshGround(); drawHud(); menu.draw();
requestAnimationFrame(frame);
if (new URLSearchParams(location.search).has('debug')) window.game = { world, match, db, begin, menu, camera, batCam, renderer, view, tick, sun, get mode() { return mode; }, freeze() { mode = 'paused'; }, thaw() { mode = 'play'; } };
