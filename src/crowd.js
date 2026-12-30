// The crowd: a few thousand seated fans, drawn cheaply. Every fan is one small low-poly
// figure, instanced a block at a time so stands behind the camera cost nothing, and all
// the movement (hopping, cheering arms, waving flags) happens on the graphics card.
import * as THREE from 'three';

/** Merge [geometry, part, arm side] into one. `part` picks the colour, `arm` says which shoulder it swings from. */
function merge(list) {
  const pos = [], nor = [], part = [], arm = [], index = [];
  for (const [g, p, a = 0] of list) {
    const base = pos.length / 3, n = g.attributes.position.count;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    for (let i = 0; i < n; i++) { part.push(p); arm.push(a); }
    index.push(...Array.from(g.index.array, (i) => i + base));
  }
  const out = new THREE.BufferGeometry();
  const put = (name, a, size) => out.setAttribute(name, new THREE.Float32BufferAttribute(a, size));
  put('position', pos, 3); put('normal', nor, 3); put('part', part, 1); put('arm', arm, 1);
  return out.setIndex(index);
}
const SHIRT = 0, SKIN = 1, HAIR = 2, DARK = 3;
/** A fan sitting on y = 0, facing +z. About 100 triangles. */
const fan = () => merge([
  [new THREE.CylinderGeometry(0.21, 0.17, 0.56, 5).scale(1, 1, 0.72).translate(0, 0.62, 0), SHIRT],
  [new THREE.BoxGeometry(0.36, 0.3, 0.42).translate(0, 0.28, 0.16), DARK],
  [new THREE.SphereGeometry(0.145, 6, 4).scale(1, 1.15, 1).translate(0, 1.05, 0.01), SKIN],
  [new THREE.SphereGeometry(0.17, 6, 2, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(-0.4).translate(0, 1.08, -0.015), HAIR],
  ...[-1, 1].map((s) => [new THREE.CylinderGeometry(0.06, 0.05, 0.5, 3, 1, true).translate(s * 0.24, 0.62, 0.05), SKIN, s]),
]);
/** A flag on a stick, held over a fan's head. */
const flag = () => merge([
  [new THREE.CylinderGeometry(0.025, 0.025, 1.9, 3, 1, true).translate(0, 1.75, 0.15), DARK],
  [new THREE.PlaneGeometry(1.5, 0.9, 6, 1).translate(0.76, 2.2, 0.15), SHIRT],
]);

const shirts = [0xf7f1e3, 0xf7f1e3, 0x3f86d6, 0x8b95a5, 0x2f7d5c, 0xb93a4c, 0x39405a, 0xffd45e];
const skins = [0x8d5a3b, 0xc58a63, 0xe3b48f, 0x6b4229, 0xd9a47c];
const hair = [0x1d1a1c, 0x1d1a1c, 0x3a2519, 0x5b3a22, 0xb58a4a, 0x8f8f94];
const pick = (a) => a[(Math.random() * a.length) | 0];

export class Crowd {
  /** seats: [x, y, z, angle round the ground][]; `uniforms` carries uTime, uJoy, uWave (how far the flags have swung) and uLit (how bright the stands are). */
  constructor(scene, seats, uniforms) {
    const skinned = (material, move) => {
      material.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms);
        s.vertexShader = 'uniform float uTime; uniform float uLit; uniform float uJoy; uniform float uWave; attribute float part; attribute float arm; attribute vec3 aSkin; attribute vec3 aHair; attribute float aSeed;\n' + s.vertexShader
          .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = part < .5 ? vColor.rgb : part < 1.5 ? aSkin : part < 2.5 ? aHair : vec3(.06, .075, .14);\n vColor.rgb *= uLit;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>\n ${move}`);
      };
      material.customProgramCacheKey = () => move;
      return material;
    };
    const people = skinned(new THREE.MeshLambertMaterial(), `
      float beat = uTime * (6. + aSeed * 3.) + aSeed * 40.;
      float keen = clamp(uJoy * (1.5 - aSeed), 0., 1.);
      float up = max(keen, step(.97, aSeed) * (.55 + .45 * sin(uTime * .7 + aSeed * 900.)));
      if (arm != 0.) {
        float a = arm * up * (2.55 + .35 * sin(beat * 1.3));
        vec2 d = transformed.xy - vec2(arm * .2, .84);
        transformed.xy = vec2(arm * .2, .84) + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a));
      }
      transformed.x += sin(uTime * (.6 + aSeed) + aSeed * 50.) * .05 * transformed.y;
      transformed.y += abs(sin(beat)) * keen * .5;`);
    const cloth = skinned(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), `
      float t = uTime * 5. + aSeed * 40.;
      if (part < .5) { transformed.z += sin(transformed.x * 4. - t) * .16 * transformed.x; transformed.y += sin(transformed.x * 3. - t) * .06 * transformed.x; }
      transformed.x += sin(uWave + aSeed * 30.) * (.12 + uJoy * .25) * (transformed.y - .8);
      transformed.y += uJoy * .4;`);
    const build = (geometry, material, list, size) => {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length), o = new THREE.Object3D(), c = new THREE.Color();
      const skin = [], hat = [], seed = [];
      list.forEach(([x, y, z, t], i) => {
        o.position.set(x + (Math.random() - 0.5) * 0.18, y, z + (Math.random() - 0.5) * 0.18);
        o.rotation.y = t + Math.PI + (Math.random() - 0.5) * 0.6; o.scale.setScalar(size * (0.88 + Math.random() * 0.24)); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(0xffffff));
        skin.push(...c.set(pick(skins)).toArray()); hat.push(...c.set(pick(hair)).toArray()); seed.push(Math.random());
      });
      const g = geometry.clone(), put = (name, a, n) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(a), n));
      put('aSkin', skin, 3); put('aHair', hat, 3); put('aSeed', seed, 1);
      mesh.geometry = g; scene.add(mesh);
      return mesh;
    };
    const blocks = Array.from({ length: 10 }, () => []), lo = Math.min(...seats.map((s) => s[3])), hi = Math.max(...seats.map((s) => s[3])) + 1e-6;
    for (const s of seats) blocks[Math.min(9, Math.floor(((s[3] - lo) / (hi - lo)) * 10))].push(s);
    const body = fan();
    this.blocks = blocks.filter((b) => b.length).map((b) => build(body, people, b, 1.12));
    this.flags = build(flag(), cloth, seats.filter(() => Math.random() < 0.022), 1.1);
  }

  /** Dress the crowd for a match: about two thirds wear one side's colours, some with a matching cap. */
  support(colors) {
    const c = new THREE.Color();
    for (const mesh of [...this.blocks, this.flags]) {
      const hat = mesh.geometry.attributes.aHair;
      for (let i = 0; i < mesh.count; i++) {
        const r = Math.random(), side = r < 0.33 ? 0 : r < 0.66 ? 1 : -1;
        const team = mesh === this.flags ? i % 2 : side;
        mesh.setColorAt(i, c.set(team < 0 ? pick(shirts) : colors[team]));
        const cap = Math.random();
        c.set(cap < 0.2 && team >= 0 ? colors[team] : cap < 0.32 ? 0xf3ead2 : pick(hair)); hat.setXYZ(i, c.r, c.g, c.b);
      }
      mesh.instanceColor.needsUpdate = true; hat.needsUpdate = true;
    }
  }
}
