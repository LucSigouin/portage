// Ink & Wash — things that grow and things the flood left, moved from art-r1/b2's island.js.
// Each builder adds its pieces to a Builder at the place it is given. props.ts builds a few variants
// of each at the origin and instances them over every island; landmarks.ts places the big ones.
import * as THREE from 'three';
import { nextId } from './geo.js';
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
  // Both silhouettes flare inside the trunk solid. The short cedar
  // leans back into a crook, the taller spar lost its top in a split.
  const cedar = H < 6;
  const id = nextId();
  const rings = [
    [-1.5, 0, 0, 0.135],
    [0.09, 0, 0, cedar ? 0.151 : 0.123],
    [0.43, cedar ? 0.018 : -0.021, cedar ? -0.025 : 0.036, cedar ? 0.172 : 0.132],
    [H * 0.36, cedar ? -0.104 : -0.257, cedar ? 0.102 : 0.29, cedar ? 0.142 : 0.099],
    [H * (cedar ? 0.46 : 0.56), cedar ? 0.13 : -0.48, cedar ? 0.12 : 0.505, cedar ? 0.15 : 0.081],
    [H * (cedar ? 0.56 : 0.78), cedar ? 0.19 : -0.82, cedar ? 0.01 : 1.04, cedar ? 0.136 : 0.062],
    [H * (cedar ? 0.64 : 1), cedar ? 0.125 : -1.27, cedar ? -0.033 : 1.61, cedar ? 0.117 : 0.04],
  ];
  const bark = ['#44423d', '#6e5c4d', '#8f806b', '#8e8071', '#a49885', '#b8a996'];
  const trunk = rings.map(([y, dx, dz, radius], i) =>
    Array.from({ length: 7 }, (_, k) => {
      const a = ((k % 6) * Math.PI) / 3;
      const r = radius * (0.98 + 0.097 * Math.cos(a * 3 + y * 0.9));
      const chip =
        i === 6
          ? (cedar ? [-0.15, 0.13, -0.23, 0.42, -0.035, -0.1] : [0, -0.07, 0.075, -0.12, -0.06, 0.14])[k % 6]
          : 0.048 * Math.sin(a * 2 + y);
      return new THREE.Vector3(x + dx + r * Math.cos(a), y + chip, z + dz + r * Math.sin(a));
    }),
  );
  // The water stain fades up into strands of sun-bleached sapwood.
  // Tint shared corners together so there is no painted ring seam.
  const start = b.c.length;
  b.grid(
    trunk,
    () => bark[3],
    () => id,
    { axis: 1, kind: KIND.SNAG },
  );
  const wet = new THREE.Color('#42352b'),
    dry = new THREE.Color(cedar ? '#aa9480' : '#b9b1a1');
  const tint = new THREE.Color();
  for (let i = start; i < b.c.length; i += 3) {
    const along = b.t[(4 * i) / 3 + 1];
    const u = b.t[(4 * i) / 3] - x,
      v = b.t[(4 * i) / 3 + 2] - z;
    const vein = Math.sin(23 * u - 16 * v + 0.38 * along);
    const rise = THREE.MathUtils.smoothstep(along, -0.08, 0.76 + 0.23 * vein);
    tint
      .copy(wet)
      .lerp(dry, rise)
      .multiplyScalar(0.79 + 0.13 * vein + (0.12 * along) / H);
    tint.toArray(b.c, i);
  }
  const cap = new THREE.BufferGeometry().setFromPoints(trunk.at(-1).slice(0, 6));
  cap.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4]);
  cap.computeVertexNormals();
  b.add(cap, '#cdad7c', { id, kind: KIND.SNAG, axis: 1 });

  // A limb grows out with a heavy elbow, forks and breaks to a
  // splinter. Each three-sided section is shared by the next bend.
  const limb = (path, color) => {
    const geometry = new THREE.BufferGeometry();
    const points = [],
      faces = [];
    for (const [i, [centre, radius]] of path.entries()) {
      const k = points.length;
      const tangent = path[Math.min(i + 1, path.length - 1)][0]
        .clone()
        .sub(path[Math.max(i - 1, 0)][0])
        .normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
      up.crossVectors(side, tangent);
      for (let j = 0; j < 3; j++) {
        const a = (j * Math.PI * 2) / 3;
        points.push(
          centre
            .clone()
            .addScaledVector(side, radius * Math.cos(a))
            .addScaledVector(up, radius * Math.sin(a)),
        );
        if (i) {
          const v = k + j,
            w = k + ((j + 1) % 3);
          faces.push(v - 3, v, w - 3, w - 3, v, w);
        }
      }
      if (i === path.length - 1) faces.push(k, k + 2, k + 1);
    }
    geometry.setFromPoints(points);
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    b.add(geometry, color, { id, kind: KIND.SNAG, axis: 1 });
  };
  // The roots arch out from the narrow collar. Their tips stay
  // below the troughs and inside the existing .30 m solid radius.
  for (let i = 0; i < 3; i++) {
    const a = i * 2.08 + (cedar ? 0.73 : 0.1);
    const root = (r, y, turn) => new THREE.Vector3(x + r * Math.sin(a + turn), y, z + r * Math.cos(a + turn));
    limb(
      [
        [root(0.232, -0.28, -0.05), 0.054],
        [root(0.219, 0.066, 0.09), 0.079],
        [root(0.187, 0.19 + 0.062 * Math.sin(a), 0.21), 0.071],
        [root(0.062, 0.62 + 0.26 * Math.sin(a), 0.42), 0.032],
      ],
      i === 1 ? '#76513a' : '#6e5842',
    );
  }
  if (cedar) {
    // A short strip of pale heartwood splinters alongside the dark bark.
    limb(
      [
        [new THREE.Vector3(x + 0.1, H * 0.565, z - 0.066), 0.068],
        [new THREE.Vector3(x + 0.026, H * 0.639, z - 0.139), 0.047],
        [new THREE.Vector3(x - 0.038, H * 0.703, z - 0.15), 0.008],
      ],
      '#c99b5f',
    );
  }
  const phase = rand() * 6.28;
  for (let i = 3; i < 6; i++) {
    if (cedar && i === 5) continue;
    const [y, dx, dz] = rings[i];
    const a = phase + (cedar ? 2.26 : 2.77) * i;
    const l = (i === 4 ? 1.2 : cedar ? 0.74 : i === 3 ? 0.39 : 1.02) * (0.79 + 0.4 * rand());
    const point = (t, h, bend) =>
      new THREE.Vector3(
        x + dx + Math.cos(a) * l * t - Math.sin(a) * bend,
        y + h * l,
        z + dz + Math.sin(a) * l * t + Math.cos(a) * bend,
      );
    const elbow = point(0.34, 0.29, 0.04),
      fork = point(0.76, 0.38, 0.025);
    limb(
      [
        [point(0, 0, 0), 0.092],
        [elbow, 0.063],
        [fork, 0.041],
        [point(1, i === 3 ? 0.26 : 0.67, -0.12), 0.018],
      ],
      bark[i],
    );
    if (i === 4)
      limb(
        [
          [elbow, 0.046],
          [point(0.61, 0.59, 0.21), 0.022],
          [point(0.65, 0.84, 0.23), 0.007],
        ],
        bark[5],
      );
    if (i === 3 && cedar)
      limb(
        [
          [fork, 0.029],
          [point(1.08, 0.47, 0.13), 0.007],
        ],
        bark[4],
      );
  }
}
