// The ground: turf, pitch, rope, boards, stands, crowd and sky.
import * as THREE from 'three';
import { FIELD, PITCH, CREASE, STUMP_H, CAGE } from './sim.js';
import { mat } from './figure.js';
import { Crowd } from './crowd.js';

const C = new THREE.Vector3(FIELD.cx, 0, 0);
const LIT = new THREE.MeshBasicMaterial({ color: 0xff3b2e });

function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

function speckle(g, w, h, n, colors, len) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * len);
  }
}

const JOKES = ['YES! NO! WAIT! SORRY!', 'DUCKS SOLD HERE', 'MY NAN CATCHES THOSE', 'WHO ATE THE TEA?', 'IT WAS MISSING LEG', 'SILLY MID-OFF? RUDE.', 'RAIN STOPPED PLAY AGAIN',
  'NIGHTWATCHMAN WANTED', 'SLIP, GULLY, SNACKS', 'FORGOT MY BOX. PRAY.', 'SANDPAPER NOT SOLD HERE', 'BAD LIGHT, WORSE SHOT', 'THIRD MAN GETS LONELY', 'LBW: LET\'S BLAME WIND',
  'UMPIRE NEEDS GLASSES', 'NO-BALL? NO PROBLEM', 'TAIL-ENDERS WELCOME', 'DROPPED IT AGAIN, DAVE', 'COW CORNER: NO COWS', 'FREE HUGS AT FINE LEG', 'I ONLY CAME FOR LUNCH',
  'OUT FOR A DUCK. QUACK.', 'SHORT LEG, TALL STORIES', 'GOOGLY EYES SOLD HERE', 'USED STUMPS FOR SALE', 'APPEAL NOW, THINK LATER', 'SLEDGING LESSONS: $5', 'MIND THE GOOGLY'];
const PAINT = [['#12324a', '#ffe9bd'], ['#f26b3a', '#2a0f04'], ['#fff6e4', '#1d5a46'], ['#1d5a46', '#ffd45e']];
function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = { uTime: { value: 0 }, uJoy: { value: 0 }, uWave: { value: 0 }, uLit: { value: 1.3 }, uNight: { value: 0 } };
    this.dark = false; this.dims = []; // [material, its daytime colour, how much of it is left at night]
    this.after = new THREE.Group(); // only out at night: halos, beams and phone lights
    this.after.visible = false;
    this.joy = 0;
    this.arena = new THREE.Group(); this.cage = new THREE.Group(); // one or the other: a full stadium, or training nets
    scene.add(this.arena, this.cage); this.arena.add(this.after);
    this.sky(); this.turf(); this.rope(); this.stands(); this.surrounds(); this.nets(); this.practice(false);
    this.stumps = [this.wicket(0), this.wicket(PITCH)];
  }

  add(geometry, material, x = 0, y = 0, z = 0, to = this.scene) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    to.add(m);
    return m;
  }

  /** A material that fades to `k` of its colour once the sun is down. */
  dim(m, k) { this.dims.push([m, m.color.clone(), k]); return m; }

  /** Day, or under the lights. */
  setNight(on) {
    if (on === this.dark) return;
    this.dark = on; this.after.visible = on;
    this.uniforms.uNight.value = +on; this.uniforms.uLit.value = on ? 0.62 : 1.3;
    for (const [m, day, k] of this.dims) m.color.copy(day).multiplyScalar(on ? k : 1);
    this.lamp.color.set(on ? 0xffffff : 0xfffbe8);
    for (const [m, k] of this.glows) m.emissiveIntensity = on ? k : 0;
    this.screen.color.set(on ? 0x10141f : 0xfbfaf4); // a dark screen behind a white ball
    this.clouds.children.forEach((g, i) => { g.visible = !on || i % 3 === 0; });
    this.cloud.color.set(on ? 0x24345c : 0xfff3e0); this.cloud.opacity = on ? 0.35 : 0.8;
    for (const w of this.stumps) this.resetWicket(w);
  }

  sky() {
    const m = new THREE.ShaderMaterial({
      uniforms: { uNight: this.uniforms.uNight, uTime: this.uniforms.uTime },
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 p; uniform float uNight; uniform float uTime;
        float hash(vec3 q){ return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main(){
          float h = clamp(normalize(p).y, 0., 1.);
          vec3 c = mix(vec3(.93,.80,.62), vec3(.52,.74,.88), smoothstep(0., .22, h));
          c = mix(c, vec3(.16,.42,.72), smoothstep(.15, .8, h));
          if (uNight > .5) {
            c = mix(vec3(.030,.062,.135), vec3(.007,.016,.05), smoothstep(0., .3, h)); // the ground's own glow, then the dark
            c = mix(c, vec3(.002,.004,.016), smoothstep(.25, .9, h));
            vec3 q = normalize(p) * 130., cell = floor(q);
            float s = hash(cell), d = length(fract(q) - .5);
            c += vec3(.8,.88,1.) * step(.985, s) * smoothstep(.32, .05, d) * (.45 + .3 * sin(uTime * (1. + s * 3.) + s * 900.)) * smoothstep(.06, .3, h);
          }
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.dome = this.add(new THREE.SphereGeometry(400, 32, 20), m);
    this.dome.renderOrder = -1;
    const cloud = this.cloud = new THREE.MeshBasicMaterial({ color: 0xfff3e0, transparent: true, opacity: 0.8, fog: false });
    const puff = new THREE.SphereGeometry(1, 14, 10);
    this.clouds = new THREE.Group();
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (1.02 + 0.98 * (i / 10)), g = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const s = 7 + Math.random() * 8, o = new THREE.Mesh(puff, cloud);
        o.scale.set(s * 1.7, s * 0.42, s * 0.6); o.position.set((k - 2) * 9, Math.random() * 3, k * 0.5); g.add(o);
      }
      g.position.set(Math.cos(a) * 300, 75 + Math.random() * 80, Math.sin(a) * 300);
      g.lookAt(0, g.position.y, 0);
      this.clouds.add(g);
    }
    this.scene.add(this.clouds);
  }

  turf() {
    const tile = canvasTexture(1024, 512, (g, w, h) => {
      g.fillStyle = '#5d9c3c'; g.fillRect(0, 0, w / 2, h);
      g.fillStyle = '#6dae47'; g.fillRect(w / 2, 0, w / 2, h);
      speckle(g, w, h, 16000, ['rgba(30,70,20,.16)', 'rgba(190,220,120,.13)', 'rgba(50,100,30,.16)'], 5);
    }, [30, 60]);
    const lawn = new THREE.MeshStandardMaterial({ map: tile, roughness: 1 });
    // Under lights the middle is brightest and the edges fall away.
    lawn.onBeforeCompile = (s) => {
      s.uniforms.uNight = this.uniforms.uNight;
      s.vertexShader = 'varying vec2 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt = position.xy;');
      s.fragmentShader = 'varying vec2 vAt; uniform float uNight;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.9, .98, .97), vec3(.2, .29, .36), smoothstep(6., 60., length(vAt))), uNight);');
    };
    const grass = this.add(new THREE.PlaneGeometry(300, 300), lawn, FIELD.cx, 0, 0);
    grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true;

    const strip = canvasTexture(2048, 320, (g, w, h) => {
      g.fillStyle = '#d2b581'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 9000, ['rgba(120,85,40,.16)', 'rgba(255,240,200,.2)', 'rgba(110,130,60,.14)'], 2);
      for (const cx of [0.12, 0.3, 0.7, 0.88]) { // worn patches on a length
        const r = g.createRadialGradient(w * cx, h / 2, 5, w * cx, h / 2, 150);
        r.addColorStop(0, 'rgba(140,98,52,.42)'); r.addColorStop(1, 'rgba(140,98,52,0)');
        g.fillStyle = r; g.fillRect(0, 0, w, h);
      }
      g.strokeStyle = 'rgba(80,55,25,.25)'; g.lineWidth = 1.2;
      for (let i = 0; i < 40; i++) {
        let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 5; k++) g.lineTo((x += Math.random() * 30 - 15), (y += Math.random() * 24 - 12));
        g.stroke();
      }
    });
    const pitch = this.add(new THREE.PlaneGeometry(PITCH + 3.4, 3.05), new THREE.MeshStandardMaterial({ map: strip, roughness: 1 }), PITCH / 2, 0.006, 0);
    pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true;

    const chalk = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    const line = (x, z, w, d) => { const l = this.add(new THREE.PlaneGeometry(w, d), chalk, x, 0.012, z); l.rotation.x = -Math.PI / 2; l.receiveShadow = true; };
    for (const [s, dir] of [[0, 1], [PITCH, -1]]) {
      line(s, 0, 0.05, 2.64);
      line(s + dir * CREASE, 0, 0.05, 3.66);
      for (const z of [-1.32, 1.32]) line(s, z, 2.44, 0.05);
    }
    // 30-yard circle, marked with discs
    const disc = new THREE.CylinderGeometry(0.16, 0.16, 0.02, 12);
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      this.add(disc, chalk, FIELD.cx + Math.cos(a) * 37.5, 0.01, Math.sin(a) * 27.4);
    }
  }

  /** A material that lights up from inside at night. */
  glow(m, k) { m.emissiveIntensity = 0; (this.glows ||= []).push([m, k]); return m; }

  rope() {
    // Three strands laid in a twist, each one rounded and made of finer yarns twisted the other way.
    const lay = (w, h, shade) => {
      const px = new ImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h, across = ((u + v) * 3) % 1, round = Math.sin(Math.PI * across) ** 0.6, yarn = 0.5 + 0.5 * Math.sin((u * 9 - v * 6) * Math.PI * 2);
        const c = shade(round, yarn), i = (y * w + x) * 4;
        px.data[i] = c[0]; px.data[i + 1] = c[1]; px.data[i + 2] = c[2]; px.data[i + 3] = 255;
      }
      return px;
    };
    const turns = [Math.round((2 * Math.PI * FIELD.r) / 0.95), 1];
    const strands = canvasTexture(128, 128, (g, w, h) => g.putImageData(lay(w, h, (r, y) => { const k = 0.38 + 0.56 * r + 0.06 * y; return [255 * k, 246 * k, 222 * k * (0.9 + 0.1 * r)]; }), 0, 0), turns);
    const relief = canvasTexture(128, 128, (g, w, h) => g.putImageData(lay(w, h, (r, y) => { const k = 255 * (0.85 * r + 0.15 * y); return [k, k, k]; }), 0, 0), turns);
    relief.colorSpace = THREE.NoColorSpace;
    const r = this.add(new THREE.TorusGeometry(FIELD.r, 0.19, 12, 360), new THREE.MeshStandardMaterial({ map: strands, bumpMap: relief, bumpScale: 3, roughness: 0.85 }), C.x, 0.17, 0);
    r.rotation.x = Math.PI / 2; r.castShadow = r.receiveShadow = true;

    // Padded wedges behind it, in the two sides' colours.
    this.pads = canvasTexture(1024, 64, () => {}, [36, 1]);
    const at = FIELD.r + 0.32, wedge = new THREE.LatheGeometry([[at, 0], [at + 0.3, 0.47], [at + 0.42, 0.47], [at + 0.7, 0]].map((p) => new THREE.Vector2(...p)), 216);
    const uv = wedge.attributes.uv; // the front face gets the whole picture, the rest its top edge
    for (let i = 0; i < uv.count; i++) uv.setY(i, i % 4 === 0 ? 0 : 1);
    const pad = this.add(wedge, new THREE.MeshStandardMaterial({ map: this.pads, roughness: 0.7, side: THREE.DoubleSide }), C.x, 0, 0);
    pad.castShadow = pad.receiveShadow = true;

    // Sixteen boards: eight on each half of the ground, three times round.
    this.boards = [0, 1].map((half) => {
      const board = canvasTexture(4096, 96, () => {}, [-3, 1]);
      const b = this.add(new THREE.CylinderGeometry(58.2, 58.2, 1.42, 100, 1, true, half * Math.PI, Math.PI), this.glow(new THREE.MeshStandardMaterial({ map: board, emissiveMap: board, emissive: 0xffffff, side: THREE.BackSide, roughness: 0.8 }), 0.5), C.x, 0.71, 0, this.arena);
      b.receiveShadow = true;
      return board;
    });
  }

  /** New signs, and a crowd in the two sides' colours. The first half is the one you see while batting. */
  newMatch(colors) {
    const seen = this.jokes?.slice(0, 7) || [], front = shuffle(JOKES.filter((j) => !seen.includes(j))).slice(0, 7);
    this.jokes = [...front, ...shuffle(JOKES.filter((j) => !front.includes(j))).slice(0, 7)];
    this.boards.forEach((board, half) => {
      const { width: w, height: h } = board.image, g = board.image.getContext('2d');
      ['VIBE CRICKET', ...this.jokes.slice(half * 7, half * 7 + 7)].forEach((text, i) => {
        const [bg, fg] = PAINT[i % 4];
        g.fillStyle = bg; g.fillRect((i * w) / 8, 0, w / 8, h);
        g.fillStyle = fg; g.font = '800 46px "Bahnschrift","Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, ((i + 0.5) * w) / 8, 35, w / 8 - 28); // high up, clear of the pads in front
      });
      board.needsUpdate = true;
    });
    this.crowd.support(colors);
    this.paintPads(colors);
  }

  /** Four pads to a picture: one for each side, with a white one in between. */
  paintPads(colors) {
    const { width: w, height: h } = this.pads.image, g = this.pads.image.getContext('2d'), n = w / 4;
    [colors[0], '#fff8e6', colors[1], '#fff8e6'].forEach((color, i) => {
      g.fillStyle = new THREE.Color(color).getStyle(); g.fillRect(i * n, 0, n, h);
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(i * n, 0, n, 7);
      g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(i * n, h - 9, n, 9);
      g.fillStyle = 'rgba(10,20,40,.75)'; g.fillRect(i * n, 0, 4, h);
    });
    this.pads.needsUpdate = true;
  }

  stands() {
    const from = Math.PI * 0.22, arc = Math.PI * 1.56, TIERS = 11;
    const pts = [new THREE.Vector2(61.6, 0), new THREE.Vector2(61.6, 1.5)];
    for (let i = 0; i < TIERS; i++) { const r = 62.6 + i * 1.8, y = 1.5 + i * 1.0; pts.push(new THREE.Vector2(r, y), new THREE.Vector2(r, y + 1)); }
    pts.push(new THREE.Vector2(84, 12.5), new THREE.Vector2(84, 17));
    // Rows of seats, painted on: each strip of the texture is one step of the terrace.
    const steps = pts.length - 1, S = 16;
    const seating = canvasTexture(256, steps * S, (g, w, h) => {
      g.fillStyle = '#a9b3bf'; g.fillRect(0, 0, w, h);
      for (let k = 0; k < TIERS; k++) {
        const y = h - (2 + 2 * k + 1) * S; // the riser behind each row
        g.fillStyle = '#77828f'; g.fillRect(0, y, w, S);
        g.fillStyle = '#8ea9cc'; for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 4, y + 5, 24, S - 5);
      }
    }, [44, 1]);
    const seg = this.add(new THREE.LatheGeometry(pts, 120, from, arc), this.dim(new THREE.MeshStandardMaterial({ map: seating, roughness: 1, side: THREE.DoubleSide, flatShading: true }), 0.2), C.x, 0, 0, this.arena);
    seg.receiveShadow = true;
    // Roof in bays, with gaps so it reads as several stands.
    const roof = this.dim(new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.8, side: THREE.DoubleSide }), 0.3);
    const fascia = this.glow(new THREE.MeshStandardMaterial({ color: 0x1f5673, emissive: 0x2f9dff, roughness: 0.8, side: THREE.DoubleSide }), 0.9); // a lit band round the roof
    const post = mat(0xdfe5ea);
    for (let i = 0; i < 9; i++) {
      if (i === 4) continue;
      const a = from + (arc * (i + 0.06)) / 9, l = (arc * 0.88) / 9;
      this.add(new THREE.LatheGeometry([new THREE.Vector2(69, 18.6), new THREE.Vector2(85, 16.6)], 14, a, l), roof, C.x, 0, 0, this.arena);
      this.add(new THREE.LatheGeometry([new THREE.Vector2(69, 17.5), new THREE.Vector2(69, 18.7)], 14, a, l), fascia, C.x, 0, 0, this.arena);
      for (const k of [0.1, 0.5, 0.9]) {
        const t = a + l * k;
        this.add(new THREE.CylinderGeometry(0.14, 0.14, 13, 6), post, C.x + Math.sin(t) * 72, 12, Math.cos(t) * 72, this.arena);
      }
    }
    // Banks of floodlights along the front of the roof, where you can see them from the crease.
    const bank = [];
    for (let i = 0; i < 9; i++) for (let k = 0; i !== 4 && k < 15; k++) if (k % 5 !== 4) { const t = from + (arc * (i + 0.1 + 0.8 * (k / 14))) / 9; bank.push([C.x + Math.sin(t) * 68.6, 19.5, Math.cos(t) * 68.6, t]); }
    this.lamp = new THREE.MeshBasicMaterial({ color: 0xfffbe8, fog: false });
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, 0.85, 0.3), this.lamp, bank.length), o = new THREE.Object3D(), glows = new THREE.BufferGeometry();
    bank.forEach(([x, y, z, t], i) => { o.position.set(x, y, z); o.rotation.y = t; o.updateMatrix(); heads.setMatrixAt(i, o.matrix); });
    this.arena.add(heads);
    glows.setAttribute('position', new THREE.Float32BufferAttribute(bank.flatMap(([x, y, z, t]) => [x - Math.sin(t) * 0.6, y, z - Math.cos(t) * 0.6]), 3));
    const shine = new THREE.Points(glows, new THREE.PointsMaterial({ map: this.flare(), size: 17, color: 0xb9d2ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.after.add(shine);
    // Sight screens
    this.screen = new THREE.MeshStandardMaterial({ color: 0xfbfaf4, roughness: 0.85 });
    for (const x of [FIELD.cx + 59.6, FIELD.cx - 59.6]) this.add(new THREE.BoxGeometry(0.3, 6, 13), this.screen, x, 3.2, 0, this.arena);

    const seats = [];
    for (let k = 0; k < TIERS - 1; k++) {
      const r = 63.5 + k * 1.8, n = Math.floor((arc * r) / 1.05);
      for (let i = 0; i < n; i++) {
        const t = from + (arc * (i + 0.5)) / n;
        if (Math.random() < 0.14 || Math.abs(((i / n) * 9) % 1) < 0.045) continue;
        if (k < 5 && Math.abs(Math.cos(t) * r) < 7) continue; // behind the screens
        seats.push([C.x + Math.sin(t) * r, 2.5 + k, Math.cos(t) * r, t]);
      }
    }
    this.crowd = new Crowd(this.arena, seats, this.uniforms);
    this.phones(seats);
  }

  /** Phone torches held up in the stands, and camera flashes that go mad when something happens. */
  phones(seats) {
    const at = [], seed = [];
    for (const [x, y, z] of seats) if (Math.random() < 0.085) { at.push(x, y + 1.75, z); seed.push(Math.random()); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
    const { uTime, uJoy } = this.uniforms, m = new THREE.ShaderMaterial({
      uniforms: { uTime, uJoy }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float seed; uniform float uTime; uniform float uJoy; varying float vOn;
        void main(){
          vec3 p = position; p.x += sin(uTime * 1.3 + seed * 60.) * .14;
          float torch = step(seed, .3) * .6;
          float beat = fract(uTime * (.09 + uJoy * .7) * (.6 + seed) + seed * 97.);
          vOn = max(torch, smoothstep(.02, 0., abs(beat - .5)) * 1.3);
          vec4 v = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * v;
          gl_PointSize = min(22., (420. + 700. * vOn) / -v.z);
        }`,
      fragmentShader: 'varying float vOn; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.86, .93, 1.), vOn * pow(max(0., 1. - d), 1.6)); }',
    });
    const p = new THREE.Points(g, m); p.frustumCulled = false; this.after.add(p);
  }

  /** A soft round glow. */
  flare() {
    return this.soft ||= canvasTexture(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [k, a] of [[0, 1], [0.12, 0.62], [0.3, 0.22], [0.6, 0.06], [1, 0]]) r.addColorStop(k, `rgba(226,238,255,${a})`);
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    });
  }

  surrounds() {
    const leaf = [0x3f7a3a, 0x4c8a3f, 0x5b9446].map((c) => this.dim(new THREE.MeshLambertMaterial({ color: c, flatShading: true }), 0.1));
    const trunk = new THREE.CylinderGeometry(0.7, 1, 8, 7), bark = this.dim(new THREE.MeshLambertMaterial({ color: 0x6b4a2f }), 0.1);
    const crown = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 70; i++) {
      const t = Math.PI * (0.98 + 1.04 * Math.random()), r = 98 + Math.random() * 40, s = 7 + Math.random() * 6;
      const o = this.add(crown, leaf[i % 3], C.x + Math.cos(t) * r, 11 + Math.random() * 5, Math.sin(t) * r);
      o.scale.set(s, s * 1.25, s); o.rotation.y = i;
      this.add(trunk, bark, o.position.x, 4, o.position.z);
    }
    const steel = this.dim(new THREE.MeshStandardMaterial({ color: 0xb8c3cc, roughness: 0.85 }), 0.35), lamp = this.lamp;
    const halo = new THREE.SpriteMaterial({ map: this.flare(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    const long = 62, cone = new THREE.ConeGeometry(21, long, 40, 1, true).translate(0, -long / 2, 0).rotateX(-Math.PI / 2);
    const beam = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 n; varying vec3 e; varying float t; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -v.xyz; t = position.z / 62.; gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying vec3 n; varying vec3 e; varying float t; void main(){ float f = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(.68, .82, 1., .16 * pow(max(0., 1. - t), 1.7) * f * f); }',
    });
    for (const t of [0.18, 0.4, 0.62, 0.85]) {
      const a = -Math.PI * t, x = C.x + Math.cos(a) * 90, z = Math.sin(a) * 90;
      this.add(new THREE.CylinderGeometry(0.5, 0.9, 42, 8), steel, x, 21, z, this.arena);
      const g = new THREE.Group();
      const back = new THREE.Mesh(new THREE.BoxGeometry(11, 7, 0.6), steel); g.add(back);
      for (let i = 0; i < 15; i++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.85, 12), lamp); l.position.set(((i % 5) - 2) * 2.1, (Math.floor(i / 5) - 1) * 2.1, 0.35); g.add(l); }
      g.position.set(x, 44, z); g.lookAt(C.x, 8, 0); this.arena.add(g);
      const shine = new THREE.Group(), s = new THREE.Sprite(halo); shine.position.copy(g.position); shine.quaternion.copy(g.quaternion);
      s.scale.set(38, 34, 1); s.position.z = 1.5; shine.add(s, new THREE.Mesh(cone, beam)); this.after.add(shine);
    }
  }

  /** Swap the stadium for the training ground, or back. `alone`: no fielders, so the cage goes up. */
  practice(on, alone = true) { this.arena.visible = !on; this.cage.visible = on && alone; }

  /** Three lanes side by side, yours nearest: netting on steel posts, a strip and a set of stumps in each. */
  nets() {
    const { back, side, front, high } = CAGE, LANES = 3, wide = 5, long = front - back, end = side - (LANES - 1) * wide;
    const mesh = (w, h) => {
      const t = canvasTexture(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(20,38,34,.95)'; g.lineWidth = 7; g.strokeRect(0, 0, 64, 64); }, [w / 0.2, h / 0.2]);
      return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    };
    const steel = mat(0xe4eaee, 0.5), pole = new THREE.CylinderGeometry(0.045, 0.045, high, 8);
    const put = (g, m, x, y, z) => { const o = this.add(g, m, x, y, z, this.cage); o.castShadow = m === steel; return o; };
    const rail = (len, x, z, along) => { const r = put(new THREE.CylinderGeometry(0.035, 0.035, len, 8), steel, x, high, z); r.rotation[along] = Math.PI / 2; };
    const walls = mesh(long, high), deep = -side - end;
    for (let i = 0; i < LANES; i++) {
      const z = side - i * wide;
      put(new THREE.PlaneGeometry(long, high), walls, (back + front) / 2, high / 2, z);
      for (const x of [back, (back + front) / 2, front]) put(pole, steel, x, high / 2, z);
      rail(long, (back + front) / 2, z, 'z');
    }
    put(pole, steel, back, high / 2, -side);
    put(new THREE.PlaneGeometry(deep, high), mesh(deep, high), back, high / 2, (end - side) / 2).rotation.y = Math.PI / 2;
    rail(deep, back, (end - side) / 2, 'x');
    const worn = new THREE.MeshStandardMaterial({ color: 0xcdb07c, roughness: 1 }), wood = mat(0xf0c878, 0.55), stump = new THREE.CylinderGeometry(0.021, 0.021, STUMP_H, 8);
    for (let i = 0; i < LANES - 1; i++) {
      const z = side - wide * (i + 0.5), strip = put(new THREE.PlaneGeometry(PITCH + 2, 2.6), worn, PITCH / 2, 0.006, z);
      strip.rotation.x = -Math.PI / 2; strip.receiveShadow = true;
      for (const x of [0, PITCH]) for (const dz of [-0.095, 0, 0.095]) put(stump, wood, x, STUMP_H / 2, z + dz).castShadow = true;
    }
  }

  wicket(x) {
    const wood = mat(0xf0c878, 0.55), g = new THREE.Group(), parts = [];
    for (const z of [-0.095, 0, 0.095]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, STUMP_H, 10), wood);
      s.userData.home = [0, STUMP_H / 2, z]; parts.push(s);
    }
    for (const z of [-0.05, 0.05]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), mat(0xf26b3a, 0.5));
      b.userData.home = [0, STUMP_H + 0.012, z]; b.userData.bail = true; parts.push(b);
    }
    for (const p of parts) { p.userData.wood = p.material; p.castShadow = true; g.add(p); }
    g.position.x = x; this.scene.add(g);
    const w = { parts, live: false };
    this.resetWicket(w);
    return w;
  }

  resetWicket(w) {
    w.live = false;
    for (const p of w.parts) { p.material = p.userData.wood; p.position.set(...p.userData.home); p.rotation.set(p.userData.bail ? Math.PI / 2 : 0, 0, 0); p.userData.v = null; }
  }

  smash(w, vx) {
    w.live = true;
    if (this.dark) for (const p of w.parts) p.material = LIT; // stumps that light up when they are hit
    const d = Math.sign(vx) || -1, k = Math.min(1, Math.abs(vx) / 28);
    w.parts.forEach((p, i) => {
      const bail = p.userData.bail;
      if (!bail && i !== 1 && Math.random() < 0.35) return;
      p.userData.v = { x: d * (bail ? 3 : 4) * (0.5 + k * Math.random() * 1.3), y: (bail ? 4.5 : 2.4) * (0.6 + 0.5 * k), z: (Math.random() - 0.5) * 3, r: -d * (5 + Math.random() * 9), q: (Math.random() - 0.5) * 8 };
    });
  }

  cheer(k) { this.joy = Math.max(this.joy, k); }

  update(dt, simDt, focus) {
    this.uniforms.uTime.value += dt;
    this.joy = Math.max(0, this.joy - dt * 0.32);
    this.uniforms.uJoy.value = Math.min(1, this.joy);
    // Added up frame by frame: time multiplied by a changing speed would make the flags thrash as a cheer fades.
    this.uniforms.uWave.value += dt * (1.4 + this.uniforms.uJoy.value * 2.2);
    this.clouds.position.x = Math.sin(this.uniforms.uTime.value * 0.01) * 20;
    this.dome.position.set(focus.x, 0, focus.z);
    for (const w of this.stumps) {
      if (!w.live) continue;
      for (const p of w.parts) {
        const v = p.userData.v;
        if (!v) continue;
        v.y -= 9.81 * simDt;
        p.position.x += v.x * simDt; p.position.y += v.y * simDt; p.position.z += v.z * simDt;
        p.rotation.z += v.r * simDt; p.rotation.x += v.q * simDt;
        if (p.position.y < 0.05) {
          p.position.y = 0.05; v.y *= -0.3; v.x *= 0.6; v.z *= 0.6; v.r *= 0.4; v.q *= 0.4;
          if (Math.abs(v.y) < 0.4) { p.rotation.z = Math.PI / 2; p.userData.v = null; }
        }
      }
    }
  }
}
