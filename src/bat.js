// The cricket bat: a willow blade lofted from cross-sections, with a painted texture
// for the grain, splice and stickers, and a ribbed rubber grip.
// Local axes: y runs from the hands to the toe, +x is the face, z is the width.
import * as THREE from 'three';

const TOP = 0.245, TOE = 0.835, HALF = 0.0625; // same reach and width the match uses
const ease = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Half-width, edge depth, spine height and face position at `y`. */
function section(y) {
  const shoulder = Math.sqrt(1 - (1 - Math.min(1, (y - TOP) / 0.05)) ** 2);
  const toe = Math.sqrt(Math.max(0, 1 - Math.max(0, (y - 0.8) / 0.035) ** 2));
  const swell = Math.exp(-(((y - 0.66) / 0.13) ** 2)); // the meat, low in the blade
  const thin = 0.35 + 0.65 * ease((TOE - y) / 0.03);
  return {
    w: (0.017 + (HALF - 0.017) * shoulder) * (0.72 + 0.28 * toe),
    edge: (0.024 + 0.016 * swell) * thin, spine: (0.011 + 0.026 * swell) * thin,
    x: 0.016 + 0.05 * (y - 0.5) ** 2, // the bow
  };
}

function bladeGeometry() {
  const rows = [0, 0.004, 0.012, 0.024, 0.038, 0.052, ...Array.from({ length: 19 }, (_, i) => 0.08 + i * 0.026), 0.565, 0.576, 0.584, 0.59].map((d) => TOP + d);
  const F = 8, B = 12, E = 4;
  // Each panel is [from u, to u, points]: its own vertices, so the edges stay crisp.
  const panels = [
    [0, 0.4, F, (s, k) => [s.x + 0.003 * (1 - (2 * k - 1) ** 2), (2 * k - 1) * s.w]],
    [0.4, 0.5, E, (s, k) => [s.x - s.edge * k, s.w + Math.sin(k * Math.PI) * 0.003]],
    [0.5, 0.9, B, (s, k) => [s.x - s.edge - s.spine * (1 - Math.abs(2 * k - 1)) ** 1.25, (1 - 2 * k) * s.w]],
    [0.9, 1, E, (s, k) => [s.x - s.edge * (1 - k), -s.w - Math.sin(k * Math.PI) * 0.003]],
  ];
  const pos = [], uv = [], index = [];
  for (const [u0, u1, n, at] of panels) {
    const base = pos.length / 3;
    rows.forEach((y, r) => {
      const s = section(y);
      for (let i = 0; i <= n; i++) {
        const [x, z] = at(s, i / n);
        pos.push(x, y, z); uv.push(u0 + (u1 - u0) * (i / n), 1 - (y - TOP) / (TOE - TOP));
        if (r && i) { const d = base + r * (n + 1) + i, c = d - 1, b = d - n - 1, a = b - 1; index.push(a, c, b, b, c, d); }
      }
    });
  }
  // Close both ends.
  for (const y of [TOP, TOE]) {
    const s = section(y), ring = panels.flatMap(([, , n, at]) => Array.from({ length: n }, (_, i) => at(s, i / n))), base = pos.length / 3;
    for (const [x, z] of [[s.x - s.edge / 2, 0], ...ring]) { pos.push(x, y, z); uv.push(0.02, 0.4); }
    ring.forEach((_, i) => { const a = base + 1 + i, b = base + 1 + ((i + 1) % ring.length); index.push(base, ...(y === TOE ? [b, a] : [a, b])); });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

const NAVY = '#14235c', RED = '#e0202f', WHITE = '#ffffff';
function bladeTexture() {
  const c = document.createElement('canvas'), W = c.width = 640, H = c.height = 1024, g = c.getContext('2d');
  g.fillStyle = '#f4e0b4'; g.fillRect(0, 0, W, H);
  // Straight grain down the blade.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let x = 6; x < W; x += 13 + rnd() * 9) {
    g.strokeStyle = `rgb(150 100 45 / ${0.22 + rnd() * 0.25})`; g.lineWidth = 1.5 + rnd() * 2;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd() * 8 - 4, H * 0.3, x + rnd() * 8 - 4, H * 0.7, x + rnd() * 6 - 3, H); g.stroke();
  }
  const panel = (x, w, draw) => { g.save(); g.beginPath(); g.rect(x, 0, w, H); g.clip(); g.translate(x, 0); draw(w); g.restore(); };
  /** Lettering that runs down the blade. */
  const word = (text, x, y, size, color) => { g.save(); g.translate(x, y); g.rotate(Math.PI / 2); g.fillStyle = color; g.font = `italic 700 ${size}px Bahnschrift, "Arial Narrow", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0); g.restore(); };
  const broad = (w) => {
    // The splice: cane from the handle let into the willow as a long V.
    g.fillStyle = '#cf9f5e'; g.strokeStyle = '#8a5f2c'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(w * 0.34, 0); g.lineTo(w * 0.5, 215); g.lineTo(w * 0.66, 0); g.closePath(); g.fill(); g.stroke();
    // One big sticker, cut on the slant, with a red flash either end.
    const slant = (y0, y1, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(0, y0 + 46); g.lineTo(w, y0); g.lineTo(w, y1); g.lineTo(0, y1 + 46); g.fill(); };
    slant(236, 262, RED); slant(274, 560, NAVY); slant(572, 598, RED);
    word('VIBE', w / 2 + 6, 440, 138, WHITE);
  };
  panel(0, W * 0.4, broad); panel(W * 0.5, W * 0.4, broad);
  for (const x of [0.4, 0.9]) panel(W * x, W * 0.1, (w) => {
    g.fillStyle = RED; g.fillRect(0, 255, w, 26); g.fillRect(0, 585, w, 26); g.fillStyle = NAVY; g.fillRect(0, 293, w, 280);
    word('VIBE', w / 2 + 2, 433, 58, WHITE);
  });
  // Rubber guard on the toe.
  g.fillStyle = '#4a3a2a'; g.fillRect(0, H - 12, W, 12);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** A grip with rubber rings, a collar where it meets the blade and a rounded top. */
function gripGeometry() {
  const p = [[0, -0.056], [0.014, -0.055], [0.02, -0.048], [0.0205, -0.04]];
  for (let y = -0.034; y < 0.212; y += 0.0045) p.push([0.0178 + (Math.round((y + 0.034) / 0.0045) % 3 ? 0.0014 : -0.0012), y]);
  p.push([0.0195, 0.215], [0.0195, 0.224], [0.016, 0.226]);
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 14);
}

let shared;
/** Parts as [geometry, material]; the grip has no material, so it can take the team's colour. */
export function batParts() {
  shared ??= [
    [bladeGeometry(), new THREE.MeshStandardMaterial({ map: bladeTexture(), roughness: 0.55 })],
    [new THREE.CylinderGeometry(0.019, 0.0155, 0.036, 14).translate(0, 0.238, 0), new THREE.MeshStandardMaterial({ color: 0xcf9f5e, roughness: 0.7 })],
    [gripGeometry(), null],
  ];
  return shared;
}
