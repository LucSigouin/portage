// Ink & Wash — things that grow and things the flood left, moved from art-r1/b2's island.js.
// Each builder adds its pieces to a Builder at the place it is given. props.ts builds a few variants
// of each at the origin and instances them over every island; landmarks.ts places the big ones.
import * as THREE from 'three';
import { THIN } from './geo.js';
import { PAL } from './palette.js';
import { KIND } from './detail.js';

// `coarse` keeps every random draw and every second point of each ring (the long tips of the outer one):
// the same bough with half the triangles, for trees a few hundred metres off.
function boughGeo(r, h, n, rand, lx = 0, lz = 0, coarse = false) {
  const inner = [];
  const outer = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rand() * 0.3;
    const rr = r * 0.5 * (0.85 + rand() * 0.3);
    if (!coarse || k % 2 === 1) inner.push(Math.cos(a) * rr + lx * 0.4, h * 0.42, Math.sin(a) * rr + lz * 0.4);
  }
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2 + rand() * 0.3;
    const rr = r * (k % 2 ? 1.18 : 0.66) * (0.86 + rand() * 0.3);
    const drop = (k % 2 ? -0.2 : 0.12) * h + (rand() - 0.5) * h * 0.18;
    if (!coarse || k % 2 === 1) outer.push(Math.cos(a) * rr + lx, coarse ? drop * 0.5 : drop, Math.sin(a) * rr + lz);
  }
  n = inner.length / 3;
  const pos = [0, h, 0, ...inner, ...outer];
  const idx = [];
  for (let k = 0; k < n; k++) {
    const k1 = (k + 1) % n;
    idx.push(0, 1 + k, 1 + k1);
    idx.push(1 + k, 1 + n + k, 1 + k1);
    idx.push(1 + k1, 1 + n + k, 1 + n + k1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const WIND = -1; // boughs, flags and smoke lean toward -x

export function spruce(b, x, y, z, H, rand, coarse = false) {
  b.cyl(0.03, 0.1 + H * 0.007, H, PAL.bark, { pos: [x, y + H / 2, z], kind: KIND.BARK }, 6);
  const k = Math.round(6 + H * 0.35);
  const y0 = H * 0.2;
  const R = 0.85 + H * 0.085;
  const lean = (rand() - 0.5) * 0.5;
  for (let i = 0; i < k; i++) {
    const f = i / (k - 1);
    const r = R * Math.pow(1 - f, 0.8) + 0.16;
    const hh = ((H - y0) / k) * 2.0;
    const yy = y + y0 + f * (H - y0) * 0.98 - hh * 0.35;
    const colr = [PAL.pine, PAL.pineDark, PAL.pine, '#567264'][i % 4];
    b.add(boughGeo(r, hh, 12 + (i % 2), rand, WIND * 0.14 * r, 0, coarse), colr, { pos: [x + lean * f, yy, z], rot: [0, rand() * 6.28, 0], kind: KIND.NEEDLE });
  }
}

export function whitePine(b, x, y, z, H, rand, coarse = false) {
  const lx = WIND * (0.7 + rand() * 0.5);
  const pt = (f) => [x + lx * f * f, y - 0.4 + (H + 0.4) * f, z + Math.sin(f * 3) * 0.15];
  let prev = pt(0);
  for (let i = 1; i <= 6; i++) {
    const p = pt(i / 6);
    b.beam(prev, p, 0.16 - (i - 1) * 0.022, PAL.bark, { r2: 0.16 - i * 0.022, id: 0.07, kind: KIND.BARK }, coarse ? 5 : 7);
    prev = p;
  }
  // dead stubs low on the trunk
  for (let i = 0; i < 3; i++) {
    const p = pt(0.2 + i * 0.09);
    const s = i % 2 ? 1 : -1;
    const stub = [p[0] + s * (0.5 + rand() * 0.5), p[1] + 0.25, p[2] + (rand() - 0.5) * 0.6];
    b.beam(p, stub, 0.035, PAL.bark, { r2: 0.012, id: 0.07, kind: KIND.BARK }, 5);
  }
  const tone = [PAL.pineDark, PAL.pine, '#567264', PAL.pine];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const f = 0.42 + (i / n) * 0.56;
    const p = pt(f);
    const taper = 1 - (i / n) * 0.62;
    const s = i % 2 ? 1 : -1; // alternate sides, but the wind wins
    const reach = (1.1 + rand() * 0.8) * taper;
    const cx = p[0] + s * reach * 0.55 + WIND * (0.35 + rand() * 0.5) * taper;
    const cz = p[2] + (rand() - 0.5) * 1.2 * taper;
    const r = (1.25 + rand() * 0.6) * taper + 0.25;
    b.beam(p, [cx, p[1] + 0.12, cz], 0.04, PAL.bark, { r2: 0.015, id: 0.07, kind: KIND.BARK }, 5);
    b.add(boughGeo(r, 0.62, 9, rand, WIND * 0.3 * r, 0, coarse), tone[i % 4], { pos: [cx, p[1] - 0.12, cz], rot: [(rand() - 0.5) * 0.25, rand() * 6.28, (rand() - 0.5) * 0.25], scale: [1.25, 0.8, 0.9], kind: KIND.NEEDLE });
  }
  const top = pt(1);
  b.add(boughGeo(0.75, 1.1, 8, rand, WIND * 0.25, 0), PAL.pine, { pos: [top[0], top[1] - 0.45, top[2]], kind: KIND.NEEDLE });
}

export function birch(b, x, y, z, H, rand, coarse = false) {
  const lx = (rand() - 0.5) * 1.4;
  const lz = (rand() - 0.5) * 0.9;
  const pt = (f) => [x + lx * f * f, y - 0.3 + (H + 0.3) * f, z + lz * f];
  const pts = [pt(0), pt(0.35), pt(0.7), pt(1)];
  const tid = b.tube(pts, 0.085, PAL.birch, { steps: coarse ? 5 : 10, flat: true, kind: KIND.BIRCH }, coarse ? 5 : 6);
  for (let i = 0; i < 6; i++) {
    const p = pt(0.07 + i * 0.12 + rand() * 0.04);
    const band = 0.035 + rand() * 0.03;
    if (!coarse || i % 2 === 0) b.cyl(0.091, 0.091, band, '#4c4741', { pos: p, id: tid, flat: true, kind: KIND.PLAIN }, coarse ? 5 : 6);
  }
  const leaf = [PAL.ochre, PAL.ochreLight, '#c9ac45', PAL.ochre, '#dcb95a', PAL.ochreLight, '#bfa94c'];
  for (let i = 0; i < 7; i++) {
    const f = 0.62 + (i / 7) * 0.42;
    const p = pt(f);
    const a = rand() * 6.28;
    const rr = 0.35 + rand() * 0.75;
    const r = 0.62 + rand() * 0.5;
    b.sphere(r, leaf[i], { pos: [p[0] + Math.cos(a) * rr, p[1] + (rand() - 0.3) * 0.5, p[2] + Math.sin(a) * rr], scale: [1.25, 0.8, 1.1], rot: [0, rand() * 3, 0], kind: KIND.LEAF }, coarse ? 6 : 9);
  }
  // a couple of bare twigs
  const m = pt(0.6);
  if (coarse) return;
  b.beam(m, [m[0] + 0.7, m[1] + 0.8, m[2] + 0.2], 0.03, PAL.birch, { r2: 0.012, id: tid, kind: KIND.BIRCH }, 5);
  b.beam(m, [m[0] - 0.6, m[1] + 0.9, m[2] - 0.3], 0.03, PAL.birch, { r2: 0.012, id: tid, kind: KIND.BIRCH }, 5);
}

export function snag(b, x, z, H, rand) {
  const tx = (rand() - 0.5) * 0.9;
  const tz = (rand() - 0.5) * 0.7;
  const id = b.beam([x, -1.5, z], [x + tx, H, z + tz], 0.17, '#aba69c', { r2: 0.05, kind: KIND.DRIFT }, 7);
  for (let i = 0; i < 3; i++) {
    const f = 0.45 + rand() * 0.45;
    const p = [x + tx * f, -1.5 + (H + 1.5) * f, z + tz * f];
    const a = rand() * 6.28;
    const l = 0.5 + rand() * 0.9;
    b.beam(p, [p[0] + Math.cos(a) * l, p[1] + l * 0.55, p[2] + Math.sin(a) * l], 0.045, '#aba69c', { r2: 0.015, id, kind: KIND.DRIFT }, 5);
  }
}



