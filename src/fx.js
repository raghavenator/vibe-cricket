// The comet trail behind the ball when a batter hits sixes in a row.
import * as THREE from 'three';

const N = 50, SPARKS = 160, STEP = 1 / 90;
// Head to tail. Two in a row burns orange, three blue, four or more violet and gold.
const FIRE = [
  [0xfff6c8, 0xffc93a, 0xff6a1f, 0xb3200e],
  [0xffffff, 0x9be8ff, 0x2f8cff, 0x1a2fb0],
  [0xfffbe0, 0xffd54a, 0xe04bff, 0x4a16a8],
].map((set) => set.map((c) => new THREE.Color(c)));
const c = new THREE.Color(), side = new THREE.Vector3(), dir = new THREE.Vector3(), eye = new THREE.Vector3();

function ramp(set, k, out) {
  const f = Math.min(0.999, Math.max(0, k)) * (set.length - 1), i = Math.floor(f);
  return out.lerpColors(set[i], set[i + 1], f - i);
}
function glowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

export class Comet {
  constructor(scene) {
    const basic = { transparent: true, depthWrite: false, fog: false, vertexColors: true, side: THREE.DoubleSide };
    const strip = () => {
      const g = new THREE.BufferGeometry(), idx = [];
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 8), 4));
      for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial(basic));
      m.frustumCulled = false; m.visible = false; scene.add(m); return m;
    };
    this.outer = strip(); this.inner = strip(); this.inner.renderOrder = 2; this.outer.renderOrder = 1;
    const map = glowTexture();
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
    this.glow.visible = false; this.glow.renderOrder = 1; scene.add(this.glow);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARKS * 4), 4));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ map, size: 0.5, transparent: true, depthWrite: false, fog: false, vertexColors: true }));
    this.points.frustumCulled = false; this.points.visible = false; this.points.renderOrder = 3; scene.add(this.points);
    this.sparks = Array.from({ length: SPARKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 9, life: 1 }));
    this.path = []; this.level = 0; this.t = 0; this.next = 0; this.fade = 0;
  }
  get on() { return this.level > 0; }
  start(streak) { this.stop(); this.level = streak; this.set = FIRE[Math.min(streak - 2, FIRE.length - 1)]; this.fade = 1; }
  stop() { this.level = 0; this.path.length = 0; this.acc = 0; for (const s of this.sparks) s.t = 9; for (const o of [this.outer, this.inner, this.glow, this.points]) o.visible = false; }

  /** at: where the ball is, or null once it has stopped. size: how big it is drawn. */
  update(dt, at, size, camera) {
    if (!this.level) return;
    this.t += dt; this.acc += dt;
    if (at) {
      const last = this.path[0];
      // Fill the gap evenly, so the flame is the same length on slow and fast screens.
      const n = Math.min(6, Math.floor(this.acc / STEP));
      for (let i = 1; i <= n; i++) this.path.unshift(last ? last.clone().lerp(at, i / n) : at.clone());
      this.acc -= n * STEP;
      this.path.length = Math.min(this.path.length, N);
      for (let i = 0; i < n * (this.level > 2 ? 3 : 2); i++) this.spark(at, size);
    } else { this.fade -= dt * 1.6; this.path.splice(-2); }
    if (this.fade <= 0) { this.stop(); return; }
    const wide = size * (2.7 + Math.min(this.level, 5) * 0.3);
    this.ribbon(this.outer, wide, 0.24, 1, at, camera, 0.36);
    this.ribbon(this.inner, wide * 0.5, 0.1, 1, at, camera, 0.04);
    this.glow.visible = !!at;
    if (at) { this.glow.position.copy(at); this.glow.scale.setScalar(size * (10 + Math.sin(this.t * 40) * 0.7)); this.glow.material.color.copy(this.set[1]); this.glow.material.opacity = 0.9; }
    this.drawSparks(dt, size);
  }

  ribbon(mesh, width, wobble, alpha, at, camera, shift) {
    const pts = this.path, pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color;
    mesh.visible = pts.length > 2;
    if (!mesh.visible) return;
    for (let i = 0; i < N; i++) {
      const j = Math.min(i, pts.length - 1), p = i === 0 && at ? at : pts[j], k = j / (pts.length - 1);
      dir.subVectors(pts[Math.max(0, j - 1)], pts[Math.min(pts.length - 1, j + 1)]);
      eye.subVectors(camera.position, p);
      side.crossVectors(dir, eye).normalize();
      // Flames lick: the edges ripple back along the tail.
      const lick = 1 + wobble * 2.4 * Math.sin(k * 26 - this.t * 34) * k, nose = Math.sqrt(Math.min(1, 0.06 + k / 0.13)), w = width * nose * (1 - k) ** 0.75 * lick;
      const off = wobble * width * Math.sin(k * 15 - this.t * 24) * k * 2;
      pos.setXYZ(i * 2, p.x + side.x * (w + off), p.y + side.y * (w + off), p.z + side.z * (w + off));
      pos.setXYZ(i * 2 + 1, p.x - side.x * (w - off), p.y - side.y * (w - off), p.z - side.z * (w - off));
      ramp(this.set, k * 0.8 + shift, c);
      const a = alpha * this.fade * Math.min(1, (1 - k) * 1.7);
      col.setXYZW(i * 2, c.r, c.g, c.b, a); col.setXYZW(i * 2 + 1, c.r, c.g, c.b, a);
    }
    pos.needsUpdate = col.needsUpdate = true;
  }

  spark(at, size) {
    const s = this.sparks[(this.next = (this.next + 1) % SPARKS)], r = () => Math.random() - 0.5;
    s.p.copy(at).add(side.set(r(), r(), r()).multiplyScalar(size * 2));
    s.v.set(r() * 7, r() * 7 + 1, r() * 7); s.t = 0; s.life = 0.4 + Math.random() * 0.6;
  }
  drawSparks(dt, size) {
    const { position, color } = this.points.geometry.attributes;
    this.points.visible = true; this.points.material.size = size * 3.6;
    this.sparks.forEach((s, i) => {
      s.t += dt; const k = s.t / s.life;
      if (k < 1) { s.v.y -= 6 * dt; s.p.addScaledVector(s.v, dt); }
      position.setXYZ(i, s.p.x, s.p.y, s.p.z);
      ramp(this.set, 0.2 + k * 0.6, c);
      color.setXYZW(i, c.r, c.g, c.b, k < 1 ? Math.min(1, (1 - k) * 2) * this.fade : 0);
    });
    position.needsUpdate = color.needsUpdate = true;
  }
}
