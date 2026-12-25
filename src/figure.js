// People. Each figure is a handful of tapered limbs posed by joint positions,
// with two-bone IK for elbows and knees. Poses are written in world space.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const smooth = (t, a, b) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

const geo = {
  limb: (r1, r2) => new THREE.CylinderGeometry(r2, r1, 1, 12, 1),
  ball: new THREE.SphereGeometry(1, 16, 12),
};
const mats = new Map();
export function mat(color, rough = 0.85) {
  const key = color + '|' + rough;
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough }));
  return mats.get(key);
}

const t1 = V(), t2 = V(), t3 = V(), m4 = new THREE.Matrix4();

function roundBox(w, h, d, r = 0.03) {
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI);
  s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - r, bevelEnabled: true, bevelSize: r / 2, bevelThickness: r / 2, bevelSegments: 2, curveSegments: 5 });
  g.translate(0, 0, -(d - r) / 2);
  return g;
}

export class Figure {
  constructor(scene, { shirt, trousers, skin, cap, trim = 0xffffff, helmet = false, pads = false, gloves = 0, bat = false, hat = false }) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.yaw = 0;
    const add = (g, m, parent = this.group) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = true; o.frustumCulled = false;
      parent.add(o);
      return o;
    };
    const S = mat(shirt), T = mat(trousers), K = mat(skin, 0.7), W = mat(0xf4f1e8), TR = mat(trim);
    const pair = (fn) => [fn(), fn()];
    this.upperArm = pair(() => add(geo.limb(0.062, 0.05), S));
    this.foreArm = pair(() => add(geo.limb(0.046, 0.034), K));
    this.shoulder = pair(() => { const o = add(geo.ball, S); o.scale.setScalar(0.077); return o; });
    this.elbow = pair(() => { const o = add(geo.ball, K); o.scale.setScalar(0.046); return o; });
    this.hand = pair(() => { const o = add(geo.ball, gloves ? W : K); o.scale.setScalar(gloves || 0.05); return o; });
    this.cuff = pair(() => add(geo.limb(0.052, 0.052), TR));
    this.thigh = pair(() => add(geo.limb(0.092, 0.066), T));
    this.shin = pair(() => add(geo.limb(0.066, 0.046), T));
    this.knee = pair(() => { const o = add(geo.ball, T); o.scale.setScalar(0.067); return o; });
    this.foot = pair(() => {
      const g = new THREE.Group(); this.group.add(g);
      const shoe = add(roundBox(0.27, 0.085, 0.1, 0.035), W, g); shoe.position.set(0.05, 0, 0);
      const sole = add(new THREE.BoxGeometry(0.26, 0.018, 0.1), mat(0x4b5563), g); sole.position.set(0.05, -0.045, 0);
      return g;
    });
    // Torso: a soft barrel, flattened front to back.
    const prof = [[0, -0.02], [0.13, 0], [0.155, 0.08], [0.15, 0.2], [0.175, 0.36], [0.185, 0.45], [0.15, 0.53], [0.06, 0.57], [0, 0.575]].map(([x, y]) => new THREE.Vector2(x, y));
    this.torso = new THREE.Group(); this.group.add(this.torso); this.torso.matrixAutoUpdate = false;
    add(new THREE.LatheGeometry(prof, 20), S, this.torso).scale.set(1, 1, 0.68);
    const belt = add(new THREE.CylinderGeometry(0.153, 0.145, 0.07, 20), T, this.torso); belt.scale.z = 0.7; belt.position.y = 0.015;
    const band = add(new THREE.CylinderGeometry(0.176, 0.163, 0.055, 20), TR, this.torso); band.scale.z = 0.69; band.position.y = 0.29;
    this.neck = add(geo.limb(0.055, 0.05), K);

    this.head = new THREE.Group(); this.group.add(this.head);
    add(geo.ball, K, this.head).scale.set(0.108, 0.128, 0.098);
    const nose = add(geo.ball, K, this.head); nose.scale.set(0.025, 0.02, 0.016); nose.position.set(0.11, -0.012, 0);
    for (const z of [-0.038, 0.038]) { const e = add(geo.ball, mat(0x17202c, 0.4), this.head); e.scale.setScalar(0.013); e.position.set(0.098, 0.02, z); }
    const C = mat(cap, helmet ? 0.35 : 0.85);
    this.kit = { shirt: S, trousers: T, trim: TR, cap: C };
    const dome = add(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI * (helmet ? 0.56 : 0.47)), C, this.head);
    dome.scale.set(helmet ? 0.142 : 0.119, helmet ? 0.155 : 0.135, helmet ? 0.128 : 0.11); dome.position.y = 0.02;
    if (hat) {
      const brim = add(new THREE.CylinderGeometry(0.21, 0.22, 0.015, 24), C, this.head); brim.position.y = 0.05;
    } else {
      const peak = add(new THREE.CylinderGeometry(0.1, 0.1, 0.016, 18, 1, false, 0, Math.PI), C, this.head);
      peak.scale.set(1.15, 1, 0.95); peak.position.set(0.085, helmet ? 0.045 : 0.045, 0); peak.rotation.z = -0.15;
    }
    if (helmet) {
      const steel = mat(0xc9d2dc, 0.35);
      for (const y of [-0.015, -0.055, -0.095]) {
        const bar = add(new THREE.TorusGeometry(0.128, 0.0055, 6, 20, Math.PI), steel, this.head);
        bar.rotation.set(Math.PI / 2, 0, -Math.PI / 2); bar.position.set(0.03, y, 0); bar.scale.y = 1.05;
      }
      for (const z of [-0.118, 0.118]) { const g = add(geo.ball, C, this.head); g.scale.set(0.05, 0.065, 0.018); g.position.set(0.005, -0.04, z); }
    }
    if (pads) {
      this.pad = pair(() => {
        const g = new THREE.Group(); this.group.add(g);
        add(roundBox(0.11, 0.47, 0.19, 0.045), W, g).position.set(0.04, -0.02, 0);
        for (const [y, r] of [[0.235, 0.075], [0.3, 0.07]]) {
          const roll = add(new THREE.CapsuleGeometry(r, 0.07, 4, 12), W, g); roll.rotation.x = Math.PI / 2; roll.position.set(0.04, y, 0);
        }
        for (const y of [-0.14, 0.04]) add(new THREE.BoxGeometry(0.16, 0.022, 0.175), mat(0xcfc9b8), g).position.set(-0.03, y, 0);
        return g;
      });
    }
    if (bat) {
      this.bat = new THREE.Group(); this.group.add(this.bat); this.bat.matrixAutoUpdate = false;
      const willow = mat(0xe9c890, 0.6);
      const face = add(roundBox(0.045, 0.56, 0.125, 0.018), willow, this.bat); face.position.y = 0.555;
      const spine = add(roundBox(0.05, 0.4, 0.05, 0.02), willow, this.bat); spine.position.set(-0.022, 0.6, 0);
      const sticker = add(new THREE.BoxGeometry(0.05, 0.16, 0.127), mat(0xf26b3a, 0.6), this.bat); sticker.position.set(0.001, 0.42, 0);
      const sh = add(geo.limb(0.018, 0.05), willow, this.bat); sh.position.y = 0.25; sh.scale.set(0.8, 0.09, 1);
      const handle = add(new THREE.CylinderGeometry(0.019, 0.019, 0.36, 10), mat(0x1f2a44, 0.9), this.bat); handle.position.y = 0.06;
    }
  }

  /** Change team colours. Remembers which part is which the first time. */
  setKit(kit) {
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.role ??= Object.keys(this.kit).find((k) => this.kit[k] === o.material) || 'fixed';
      if (o.userData.role !== 'fixed') o.material = mat(kit[o.userData.role], o.material.roughness);
    });
  }

  seg(mesh, a, b) {
    t1.subVectors(b, a);
    const l = t1.length() || 1e-4;
    mesh.position.copy(a).addScaledVector(t1, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, t1.divideScalar(l));
    mesh.scale.y = l;
  }

  /** Middle joint of a two-bone chain, bent towards `pole`. Stretches if it must. */
  joint(a, b, l1, l2, pole, out) {
    t1.subVectors(b, a);
    const d = t1.length() || 1e-4;
    t1.divideScalar(d);
    const k = Math.max(1, d / (l1 + l2) + 0.002);
    const A = l1 * k, B = l2 * k, x = (A * A + d * d - B * B) / (2 * d);
    const h = Math.sqrt(Math.max(0, A * A - x * x));
    t2.copy(pole).addScaledVector(t1, -pole.dot(t1));
    if (t2.lengthSq() < 1e-6) t2.set(0, 0, 1);
    return out.copy(a).addScaledVector(t1, x).addScaledVector(t2.normalize(), h);
  }

  /**
   * p: pelvis, chest, head (Vector3), axis (left-to-right shoulder direction),
   * hands[2], feet[2], look (yaw), footYaw[2], kneePole, elbowPole. Index 0 is left.
   */
  pose(p) {
    const ax = t3.copy(p.axis).normalize();
    const up = V().subVectors(p.chest, p.pelvis);
    const h = up.length(); up.divideScalar(h);
    const right = ax.clone().addScaledVector(up, -ax.dot(up)).normalize();
    const rear = V().crossVectors(right, up);
    this.torso.matrix.makeBasis(right, up.clone().multiplyScalar(h / 0.5), rear).setPosition(p.pelvis);
    this.seg(this.neck, p.chest, p.head);
    this.head.position.copy(p.head);
    this.head.rotation.set(0, -p.look, p.nod || 0, 'YXZ');
    const el = V(), kn = V(), sh = V(), hip = V(), wr = V();
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      sh.copy(p.chest).addScaledVector(right, s * 0.185).addScaledVector(up, -0.045);
      this.shoulder[i].position.copy(sh);
      this.joint(sh, p.hands[i], 0.3, 0.29, p.elbowPole?.[i] || p.elbowPole0 || V(0, -1, 0), el);
      this.seg(this.upperArm[i], sh, el); this.elbow[i].position.copy(el);
      this.seg(this.foreArm[i], el, p.hands[i]);
      wr.lerpVectors(p.hands[i], el, 0.3);
      this.seg(this.cuff[i], wr, el.clone().lerp(p.hands[i], 0.45));
      this.hand[i].position.copy(p.hands[i]);
      hip.copy(p.pelvis).addScaledVector(right, s * 0.09);
      const ankle = p.feet[i];
      this.joint(hip, ankle, 0.45, 0.45, p.kneePole, kn);
      this.seg(this.thigh[i], hip, kn); this.knee[i].position.copy(kn);
      this.seg(this.shin[i], kn, ankle);
      this.foot[i].position.set(ankle.x, ankle.y - 0.02, ankle.z);
      this.foot[i].rotation.set(0, -p.footYaw[i], p.footPitch?.[i] || 0, 'YXZ');
      if (this.pad) {
        const y = V().subVectors(kn, ankle).normalize();
        const f = V(Math.cos(p.footYaw[i]), 0, Math.sin(p.footYaw[i])); f.addScaledVector(y, -f.dot(y)).normalize();
        const z = V().crossVectors(f, y);
        this.pad[i].quaternion.setFromRotationMatrix(m4.makeBasis(f, y, z));
        this.pad[i].position.lerpVectors(ankle, kn, 0.56);
      }
    }
  }

  setBat(hx, hy, hz, dir, back) {
    const y = dir.clone().normalize();
    const x = back.clone().addScaledVector(y, -back.dot(y)).normalize();
    this.bat.matrix.makeBasis(x, y, V().crossVectors(x, y)).setPosition(hx, hy, hz);
  }
}

// --- poses ---------------------------------------------------------------------

/** Local (forward, up, right) to world for someone at (x, z) facing `yaw`. */
function frame(x, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { at: (f, u, r) => V(x + c * f - s * r, u, z + s * f + c * r), fwd: V(c, 0, s), right: V(-s, 0, c), yaw };
}

export function runPose(x, z, yaw, phase, amt, extra = {}) {
  const F = frame(x, z, yaw), A = 0.42 * amt;
  const bob = Math.abs(Math.sin(phase)) * 0.06 * amt;
  const leg = (ph) => {
    const c = Math.cos(ph), s = Math.sin(ph);
    return [A * c - 0.02, 0.085 + Math.max(0, s) * 0.42 * amt];
  };
  const [lf, lu] = leg(phase), [rf, ru] = leg(phase + Math.PI);
  const sw = Math.cos(phase) * 0.36 * amt;
  const lean = 0.13 * amt;
  return {
    pelvis: F.at(0, 0.93 + bob, 0), chest: F.at(lean, 1.43 + bob, 0), head: F.at(lean * 1.35, 1.68 + bob, 0),
    axis: F.right.clone().addScaledVector(F.fwd, Math.cos(phase) * 0.25 * amt), look: yaw,
    hands: [F.at(lean + 0.1 * amt - sw, 1.0 + 0.16 * amt + bob - sw * 0.35, -0.25), F.at(lean + 0.1 * amt + sw, 1.0 + 0.16 * amt + bob + sw * 0.35, 0.25)],
    feet: [F.at(lf, lu, -0.1), F.at(rf, ru, 0.1)], footYaw: [yaw, yaw],
    footPitch: [-Math.max(0, Math.sin(phase)) * amt, -Math.max(0, Math.sin(phase + Math.PI)) * amt],
    kneePole: F.fwd, elbowPole0: F.fwd.clone().multiplyScalar(-1).setY(-0.3), F, ...extra,
  };
}

/** Bowling action. t is seconds from release, V0 the run-up speed. */
export function bowlPose(x, z, t, V0, spin) {
  const yaw = Math.PI, F = frame(x, z, yaw);
  if (t < -0.52) return runPose(x, z, yaw, t * V0 * 2.1, Math.min(1, 0.35 + V0 * 0.11));
  const g = smooth(t, -0.52, -0.34); // gather and leap
  const d = smooth(t, -0.3, -0.05); // delivery stride
  const f = smooth(t, 0.02, 0.34); // follow through
  const jump = Math.max(0, Math.sin(clamp((t + 0.5) / 0.32, 0, 1) * Math.PI)) * (spin ? 0.08 : 0.24);
  // Bowling arm: hands by the chin, down, back, over the top, across the body.
  const a = t < -0.28 ? null : lerp(1.45 * Math.PI, 0.47 * Math.PI, smooth(t, -0.28, 0.02) * 0.5 + clamp((t + 0.28) / 0.28, 0, 1) * 0.5) - clamp(t / 0.16, 0, 1) * 2.35;
  const lean = lerp(-0.12 * g, 0.2, d) + f * 0.34;
  const py = 0.93 + jump - d * 0.05 - f * 0.05;
  const chest = [lean, py + 0.5 - f * 0.1, 0.02];
  const sh = [chest[0], chest[1] - 0.04, 0.2];
  const bowlHand = a === null
    ? F.at(lerp(0.1, 0.24, g), lerp(1.05, 1.42, g) + jump, 0.1)
    : F.at(sh[0] + Math.cos(a) * 0.6, sh[1] + Math.sin(a) * 0.6, lerp(sh[2], -0.12, f));
  const frontHand = F.at(
    lerp(lerp(0.2, 0.36, g), -0.28, smooth(t, -0.14, 0.04)),
    lerp(lerp(1.05, 1.95, g) + jump, 0.98, smooth(t, -0.14, 0.04)), -0.2);
  // Front (left) foot reaches and plants, back (right) foot drags through.
  const plant = t > -0.06;
  const ff = plant ? Math.max(-0.45, 0.5 - Math.max(0, t) * V0) : lerp(0.1, 0.62, d);
  const fu = plant ? 0.085 : 0.085 + jump + 0.3 * g * (1 - d * d);
  const bf = lerp(-0.1, -0.5, d) + f * 1.0;
  const bu = 0.085 + jump * 0.7 + (f > 0 ? Math.sin(f * Math.PI) * 0.45 : 0);
  return {
    pelvis: F.at(0, py, 0), chest: F.at(...chest), head: F.at(chest[0] + 0.05 + f * 0.08, chest[1] + 0.25 - f * 0.03, -0.04),
    axis: F.right.clone().addScaledVector(F.fwd, lerp(-1.1 * g, 0.5, smooth(t, -0.2, 0.08))), look: yaw,
    hands: [frontHand, bowlHand], feet: [F.at(ff, fu, -0.09), F.at(bf, bu, 0.1)], footYaw: [yaw, yaw - 0.5 * (1 - f)],
    kneePole: F.fwd, elbowPole0: F.fwd.clone().multiplyScalar(-1), F,
  };
}

export function readyPose(x, z, yaw, t) {
  const F = frame(x, z, yaw), b = Math.sin(t * 2.4 + x) * 0.012;
  return {
    pelvis: F.at(-0.16, 0.76 + b, 0), chest: F.at(0.14, 1.17 + b, 0), head: F.at(0.26, 1.4 + b, 0), axis: F.right, look: yaw,
    hands: [F.at(0.32, 0.72 + b, -0.12), F.at(0.32, 0.72 + b, 0.12)], feet: [F.at(0, 0.085, -0.24), F.at(0, 0.085, 0.24)],
    footYaw: [yaw - 0.25, yaw + 0.25], kneePole: F.fwd, elbowPole: [F.right.clone().negate(), F.right], F,
  };
}

export function keeperPose(x, z, yaw, t, rise) {
  const F = frame(x, z, yaw), b = Math.sin(t * 2.2) * 0.01, py = lerp(0.42, 0.8, rise) + b;
  return {
    pelvis: F.at(-0.14, py, 0), chest: F.at(0.1, py + 0.46, 0), head: F.at(0.2, py + 0.7, 0), axis: F.right, look: yaw,
    hands: [F.at(0.42, lerp(0.3, 0.75, rise) + b, -0.07), F.at(0.42, lerp(0.3, 0.75, rise) + b, 0.07)],
    feet: [F.at(0, 0.085, -0.22), F.at(0, 0.085, 0.22)], footYaw: [yaw - 0.35, yaw + 0.35],
    kneePole: F.fwd.clone().setY(0.4), elbowPole: [F.right.clone().negate(), F.right], F,
  };
}

/** Bend any pose towards a ball: hands reach out, body tips over for a dive. */
export function reachPose(p, ball, k, dive) {
  const to = V(ball.x, clamp(ball.y, 0.12, 2.5), ball.z);
  const dir = V(to.x - p.pelvis.x, 0, to.z - p.pelvis.z), l = dir.length();
  if (l > 0.01) dir.divideScalar(l);
  if (dive) {
    const low = clamp(to.y, 0.25, 1.1);
    p.pelvis.lerp(V(p.pelvis.x + dir.x * 0.15, low * 0.8 + 0.1, p.pelvis.z + dir.z * 0.15), k);
    p.chest.lerp(p.pelvis.clone().addScaledVector(dir, 0.48).setY(low * 0.9 + 0.12), k);
    p.head.lerp(p.pelvis.clone().addScaledVector(dir, 0.68).setY(low + 0.24), k);
    p.feet.forEach((f, i) => f.lerp(p.pelvis.clone().addScaledVector(dir, -0.75 + i * 0.18).setY(0.2 + i * 0.12), k));
  } else if (to.y < 0.7) {
    p.pelvis.y = lerp(p.pelvis.y, 0.6, k); p.chest.y = lerp(p.chest.y, 0.98, k); p.head.y = lerp(p.head.y, 1.2, k);
  } else {
    p.pelvis.y = lerp(p.pelvis.y, 0.93, k); p.chest.y = lerp(p.chest.y, 1.43, k); p.head.y = lerp(p.head.y, 1.68, k);
  }
  const c = p.chest, v = to.clone().sub(c), d = v.length();
  if (d > 0.62) v.multiplyScalar(0.62 / d);
  v.add(c);
  p.hands[0].lerp(v.clone().addScaledVector(p.axis, -0.05), k);
  p.hands[1].lerp(v.clone().addScaledVector(p.axis, 0.05), k);
  return p;
}

export function throwPose(x, z, yaw, t) {
  const p = runPose(x, z, yaw, 0.6, 0.7), k = smooth(t, 0, 0.22);
  const a = lerp(0.8 * Math.PI, -0.25 * Math.PI, k);
  p.hands[1] = p.F.at(0.05 + Math.cos(a) * 0.56, 1.4 + Math.sin(a) * 0.56, 0.2);
  return p;
}

export function cheerPose(x, z, yaw, t) {
  const p = runPose(x, z, yaw, 0, 0.1), h = Math.abs(Math.sin(t * 6)) * 0.28 * Math.exp(-t * 0.5);
  for (const v of [p.pelvis, p.chest, p.head, ...p.feet]) v.y += h;
  p.hands = [p.F.at(0.1, 2.0 + h, -0.32), p.F.at(0.1, 2.0 + h, 0.32)];
  return p;
}

export function umpirePose(x, z, signal, t) {
  const p = runPose(x, z, Math.PI, 0, 0.05), k = smooth(t, 0.35, 0.8);
  const rest = [p.F.at(-0.12, 0.98, -0.1), p.F.at(-0.12, 0.98, 0.1)];
  let to = rest;
  if (signal === 'W') to = [rest[0], p.F.at(0.22, 1.92, 0.14)];
  if (signal === 6) to = [p.F.at(0.05, 2.02, -0.24), p.F.at(0.05, 2.02, 0.24)];
  if (signal === 4) to = [rest[0], p.F.at(0.42, 1.35, Math.sin(t * 9) * 0.3)];
  if (signal === 'N') to = [rest[0], p.F.at(0.02, 1.4, 0.72)];
  p.hands = rest.map((r, i) => r.lerp(to[i], k));
  return p;
}

/** The striker. Hands and blade come straight from the simulation. */
export function batterPose(fig, bat, t) {
  const z0 = -0.36;
  const back = smooth(bat.hx + bat.dx * 0.6, 0.75, 0.2); // backlift sits behind the stumps' line
  const hz = lerp(-0.02, -0.16, back), tz = lerp(0, -0.42, back);
  const lx = bat.leanX, breathe = Math.sin(t * 2) * 0.006;
  const pelvis = V(0.96 + lx * 0.62, 0.9 - bat.crouch * 0.95 + breathe, z0 - 0.02);
  const chest = V(bat.shX - 0.03, bat.shY + 0.03 + breathe, z0 + 0.04);
  const head = V(chest.x + 0.1, chest.y + 0.24, z0 + 0.13);
  // Playing forward: front elbow bent high, back arm reaching across underneath,
  // front shoulder up. Backlift: back elbow comes out behind, front arm folds across.
  const fwd = smooth(bat.angle, -150, -75);
  const open = clamp((bat.hx - bat.shX) * 1.1, -0.3, 0.75);
  const dir = V(bat.dx, bat.dy, tz - hz).normalize();
  const H = V(bat.hx, bat.hy, hz);
  fig.pose({
    pelvis, chest, head, look: 0.12, nod: -0.12,
    axis: V(-Math.cos(open), lerp(0.1, -0.42, fwd), Math.sin(open)), // left shoulder leads
    hands: [H.clone().addScaledVector(dir, -0.045), H.clone().addScaledVector(dir, 0.055)],
    feet: [V(1.28 + Math.max(0, lx) * 1.05 + Math.min(0, lx) * 0.3, 0.085, -0.3), V(0.72 + Math.min(0, lx) * 0.5 + Math.max(0, lx) * 0.12, 0.085, -0.42)],
    footYaw: [0.55, 1.45], kneePole: V(0.7, 0.1, 0.8), elbowPole: [V(lerp(0.7, 0.2, fwd), lerp(-0.5, 1, fwd), 0.2), V(lerp(-1, -0.2, fwd), lerp(0.35, -1, fwd), 0.3)],
  });
  fig.setBat(H.x, H.y, H.z, dir, V(-bat.dy, bat.dx, 0));
}

/**
 * The non-striker waiting: a stride outside the crease, facing the striker, with
 * the bat reached back so its toe is grounded behind the line.
 */
export function nonStrikerPose(fig, crease, z, t) {
  const x = crease - 0.52, F = frame(x, z, Math.PI), b = Math.sin(t * 1.8) * 0.006;
  const toe = V(crease + 0.2, 0.03, z + 0.36), hand = V(crease - 0.12, 0, z + 0.31);
  const flat = Math.hypot(toe.x - hand.x, toe.z - hand.z);
  hand.y = toe.y + Math.sqrt(0.84 ** 2 - flat ** 2);
  fig.pose({
    pelvis: F.at(-0.06, 0.84 + b, 0), chest: F.at(0.06, 1.31 + b, -0.03), head: F.at(0.16, 1.55 + b, -0.02),
    axis: F.right.clone().addScaledVector(F.fwd, 0.45), look: Math.PI, nod: -0.05,
    hands: [hand, F.at(0.24, 0.8 + b, 0.13)],
    feet: [F.at(-0.2, 0.085, -0.13), F.at(0.27, 0.085, 0.13)], footYaw: [Math.PI + 0.25, Math.PI - 0.2],
    kneePole: F.fwd, elbowPole: [V(0.5, 0.2, 0.5), F.fwd.clone().multiplyScalar(-1).setY(-0.3)],
  });
  const dir = toe.sub(hand);
  fig.setBat(hand.x, hand.y, hand.z, dir, V(-1, 0.4, 0));
}

export function runningBatter(fig, x, z, yaw, phase, amt) {
  const p = runPose(x, z, yaw, phase, amt);
  fig.pose(p);
  const h = p.hands[1];
  fig.setBat(h.x, h.y, h.z, p.F.fwd.clone().setY(-0.75), V(0, 1, 0).addScaledVector(p.F.fwd, 0.5));
}
