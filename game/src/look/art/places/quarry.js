import { QUARRY_BENCHES, QUARRY_WINCH } from '../../../data/world.ts';
import { T, K, model, half, metal, nextId, twig, rod, moved, sides, ring, disc, sheet, pointBetween, shift } from '../drawing.js';
import { shale } from '../finds.js';
import { heightAt } from './pit.js';
import { winch, sheave } from './machinery.js';
import { wood, cedar, pitch, fir, heart, iron, rust, pick, clump, timber } from './woodland.js';

const granite = ['#aa907c', '#80756b', '#c8957b', '#837e73', '#705f65', '#97897e', '#a8968b'];
const lichen = ['#737934', '#96a14a', '#b4ae4a', '#677c44'];
// The drawing faces +Z, then turns a half turn and moves -9.25 m into
// the cut. Use the same block centres and top samples as groundHeight.
const { front: edge, depth, rows, firstColumnX, columns, columnWidth, lip } = QUARRY_BENCHES;
const front = (i) => -9.25 - edge - depth * i;
const centre = (x) => firstColumnX + Math.max(0, Math.min(columns - 1, Math.round((x - firstColumnX) / columnWidth))) * columnWidth;
const level = (x, i) => heightAt(centre(x), front(i) - depth) + lip;
const split = new T.DodecahedronGeometry(1);

function firTree(b, p, h) {
  moved(b, p, [0, 0, 0], () => {
    const id = nextId();
    twig(b, [0, -0.39, 0], [0.086 * h, h * 0.95, 0], 0.05 * h, 0.024 * h, pitch, { id, kind: K.BARK }, 6);
    for (let i = 0; i < 4; i++) {
      const r = h * (0.259 - i * 0.042),
        y = h * (0.352 + i * 0.157);
      b.cone(
        r,
        h * 0.42,
        ['#2f5540', '#3e643e', '#527446', '#718044'][i],
        { id, pos: [y * 0.086, y, 0], rot: [0.09, i * 1.742, 0.045 - i * 0.047], scale: [1, 1, 0.78], kind: K.NEEDLE },
        7,
      );
    }
  });
}
// Clip a quartz seam directly into every triangular plane it crosses.
// The vein changes direction over a fold but never floats off the face.
function vein(b, tri, id) {
  const value = ([x, y, z]) => y - 0.176 * x + 0.191 * z - 6.824 + 0.511 * Math.sin(x * 0.45) + 0.178 * Math.cos(x * 1.371);
  let strip = tri;
  for (const limit of [-0.148, 0.148]) {
    const poly = [];
    for (let j = 0; j < strip.length; j++) {
      const a = strip[j],
        c = strip[(j + 1) % strip.length],
        u = value(a) - limit,
        v = value(c) - limit;
      if (u * limit <= 0) poly.push(a);
      if (u * v < 0) poly.push(pointBetween(a, c, u / (u - v)));
    }
    strip = poly;
  }
  if (strip.length < 3) return;
  const raised = strip.map((p) => shift(p, 0, 0.028, 0.044));
  for (let j = 2; j < strip.length; j++)
    sheet(
      b,
      [
        [raised[0], raised[j - 1]],
        [raised[j], raised[j]],
      ],
      '#f2dab1',
      id,
      K.STONE,
    );
}

function rockFace(b, i) {
  const z = front(i);
  for (let j = 0; j < columns; j++) {
    const x = firstColumnX + columnWidth * j;
    const left = x - columnWidth / 2, right = x + columnWidth / 2;
    const high = level(x, i);
    const low = Math.min(heightAt(left, z), heightAt(right, z)) - 1.5;
    const id = nextId();
    // Keep all the rough stone on the vertical face. The full top,
    // including its lip, is the level surface the walker stands on.
    b.box(columnWidth, high - low, depth, i === rows - 1 ? '#82865b' : pick(b, granite),
      { id, pos: [x, (high + low) / 2, z - depth / 2], kind: K.STONE });
    let previous;
    for (let k = 0; k <= 4; k++) {
      const u = left + k * columnWidth / 4;
      const seam = k === 0 || k === 4;
      const offset = seam ? 0 : b.rand() * 0.72 - 0.36;
      const bulge = seam ? 0.04 : 0.16 + 0.31 * b.rand();
      const cut = [
        [u, low, z + 0.03],
        [u + offset, high - 1.53 - b.rand() * 0.51, z + bulge],
        [u + offset * 0.7, high - 0.29 - b.rand() * 0.49, z + bulge * 0.82],
        [u, high, z],
      ];
      if (previous) {
        const shade = pick(b, granite);
        for (let r = 0; r < 3; r++) {
          const tris = [[previous[r], cut[r], previous[r + 1]], [previous[r + 1], cut[r], cut[r + 1]]];
          const g = new T.BufferGeometry();
          g.setAttribute('position', new T.Float32BufferAttribute(tris.flat(2), 3));
          g.computeVertexNormals();
          b.add(g, r === 2 ? '#c3ae96' : shade, { id, kind: K.STONE });
          for (const t of tris) vein(b, t, id);
        }
        if (k % 2) {
          twig(b, shift(cut[1], 0, 0.03, 0.025), shift(cut[2], 0, 0, 0.025), 0.046, 0.023, '#524b47', { id }, 4);
          b.add(split, pick(b, lichen), { id, pos: [u - 1, high - .044, z - .2], scale: [.72, .12, .47], kind: K.SOIL });
        }
        for (let n = 0; n < 3; n++) {
          const rx = u - .15 - b.rand() * 1.7, rz = z + .23 + b.rand() * .41;
          const ry = i ? level(rx, i - 1) : heightAt(rx, rz);
          const f = .14 + .39 * b.rand();
          b.add(split, pick(b, granite), { pos: [rx, ry - .1, rz], rot: [.349, b.rand() * 2, -.466],
            scale: [1.55 * f, .84 * f, f], kind: K.STONE });
        }
      }
      previous = cut;
    }
    if (i === rows - 1 || (i === 1 && j % 3 === 0)) firTree(b, [x + 1, high - .12, z - 1.4], (i === rows - 1 ? 2.93 : 1.5) + b.rand() * 2.5);
  }
}
function ladder(b, x, i) {
  const h = level(x, i),
    floor = level(x, i - 1) - 0.727,
    z = front(i);
  const at = (k, y) => [x + k * 0.425, y, z + 1.013 + 0.332 * (h - y)];
  const id = nextId();
  for (const k of sides) {
    twig(b, at(k, floor), at(k, h + 0.841), 0.083, 0.071, cedar, { id, ...wood });
    twig(b, at(k, h - 0.073), [x + k * 0.425, h - 0.679, z - 1], 0.073, 0.062, pitch, { id });
  }
  for (let y = floor + 0.284; y < h + 0.24; y += 0.371) twig(b, at(-1, y), at(1, y), 0.062, 0.059, heart, { id, ...wood }, 6);
}
function shoring(b, x, z) {
  const id = nextId();
  const top = level(x, 0) - 0.456;
  for (const j of [-1, 0, 1]) {
    const q = x + j * 3.207;
    const foot = heightAt(q, z) - 0.894;
    b.plank([q, foot, z], [q, top, z], 0.389, 0.391, cedar, { id, ...wood });
    b.box(0.484, 0.253, 0.471, iron, { id, pos: [q, top - 0.375, z], ...metal });
    timber(b, [q, top - 0.047, z], [q, top - 0.51, z - 2.84], 0.173, pitch, 0);
    if (j === 1) continue;
    for (const s of sides) {
      b.plank(
        [q, s > 0 ? foot + 0.577 : top - 0.123, z + 0.194],
        [q + 3.22, s > 0 ? top - 0.123 : foot + 0.577, z + 0.194],
        0.211,
        0.189,
        fir,
        { id, ...wood },
      );
    }
  }
  b.box(7.577, 0.418, 0.599, pitch, { id, pos: [x, top + 0.064, z], ...wood });
  b.box(7.435, 0.119, 0.691, fir, { id, pos: [x, top + 0.297, z], ...wood });
  for (const s of sides)
    timber(b, [x + s * 3.224, heightAt(x + s * 3.224, z + 2.75) - 0.422, z + 2.75], [x + s * 3.224, top - 0.268, z], 0.191, cedar, 0);
}
function headframe(b) {
  const drumX = -QUARRY_WINCH.x, drumZ = -QUARRY_WINCH.z - 9.25;
  const x = drumX + 5.433,
    z = drumZ - .487,
    y = heightAt(x, z);
  moved(b, [x, y, z], [0, 0, 0], () => {
    const id = nextId(),
      braces = nextId(),
      top = 6.285;
    const foot = (s, k, h) => [s * (1.711 - h * 0.161), h, k * (1.317 - h * 0.114)];
    for (const s of sides) {
      for (const k of sides) {
        b.plank(foot(s, k, -0.671), foot(s, k, top), 0.326, 0.314, cedar, { id, ...wood });
        for (const h of [0.711, 3.53, 5.538]) b.box(0.427, 0.185, 0.457, iron, { id: braces, pos: foot(s, k, h), ...metal });
        b.plank(foot(s, k, 0.698), foot(s, -k, 3.52), 0.166, 0.187, fir, { id: braces, ...wood });
        b.plank(foot(s, k, 3.52), foot(-s, k, 5.702), 0.183, 0.191, fir, { id: braces, ...wood });
      }
      for (const h of [0.699, 3.514, 5.6]) {
        b.plank(foot(s, -1, h), foot(s, 1, h), 0.197, 0.227, cedar, { id, ...wood });
        if (h > 0.8) b.plank(foot(1, s, h), foot(-1, s, h), 0.237, 0.215, cedar, { id, ...wood });
      }
      for (let j = 0; j < 3; j++) {
        b.box(0.222, 0.209, 2.296, cedar, { id, pos: [s * 0.93, 0.024 + 0.283 * j, 0], ...wood, axis: 2 });
        b.box(2.239, 0.209, 0.227, j === 1 ? pitch : fir, { id, pos: [0, 0.161 + 0.283 * j, s * 0.887], ...wood });
      }
    }
    b.box(1.723, 0.197, 1.697, '#292428', { id, pos: [0, 0.347, 0] });
    b.box(2.314, 0.342, 1.949, pitch, { id, pos: [0, top - 0.163, 0], ...wood });
    for (const t of sides) b.box(0.334, 1.021, 0.322, fir, { id, pos: [0, top + 0.405, t * 0.281], ...wood });
    sheave(b, [0, top + 0.734, 0.49], 0.878);
    twig(b, [-0.684, top + 1.33, 0.49], [-5.433, heightAt(drumX, drumZ) - y + 1.321, 0.487], 0.063, 0.057, iron, { id });
    twig(b, [0.841, top + 0.734, 0.526], [0.841, top, 0.526], 0.064, 0.061, iron, { id });
    twig(b, [0.43, top, 0.532], [0.43, 2.611, 0.532], 0.052, 0.052, iron, { id });
    ring(b, [0.43, 2.159, 0.531], 0.479, 0.056, iron, id);
    const bucket = nextId();
    b.cyl(0.483, 0.369, 0.841, rust, { id: bucket, pos: [0.43, 1.656, 0.529], ...metal }, 10);
    for (const [r, h] of [
      [0.466, 2.05],
      [0.399, 1.416],
    ])
      ring(b, [0.43, h, 0.529], r, 0.046, iron, bucket, [half, 0, 0]);
    disc(b, [0.43, 2.081, 0.529], 0.392, 0.042, pitch, bucket, [0, 0, 0]);
    for (const s of sides) timber(b, [s * 2.973, -0.758, -1.757], foot(s, -1, 5.642), 0.217, cedar, 0);
  });
  const h = heightAt(drumX, drumZ);
  for (const s of sides) b.box(1.514, 1.157, 0.276, pitch, { pos: [drumX, h - 0.546, drumZ + s * 0.917], ...wood });
  winch(b, [drumX, h, drumZ], -half);
}
function spoil(b) {
  // A barrow and pick beside the waste tipped from the shaft.
  const x = -1.711,
    z = 9.969;
  moved(b, [x, heightAt(x, z), z], [0, -0.465, 0], () => {
    const id = nextId();
    for (const s of sides) {
      twig(b, [-1.532, 0.683, s * 0.417], [1.036, 0.311, s * 0.223], 0.073, 0.069, cedar, { id });
      twig(b, [-0.447, -0.261, s * 0.351], [-0.39, 0.537, s * 0.341], 0.066, 0.065, iron, { id });
    }
    const rim = (a, y, c) => [
      [-a, y, -c],
      [a, y, -c],
      [a, y, c],
      [-a, y, c],
      [-a, y, -c],
    ];
    sheet(b, [rim(0.456, 0.46, 0.297), rim(0.736, 0.986, 0.497)], rust, id, K.METAL);
    disc(b, [0.889, 0.318, 0], 0.347, 0.226, iron, id);
    disc(b, [0.889, 0.318, 0.118], 0.181, 0.05, rust, id);
    for (const k of sides) shale(b, [k * 0.308, 0.961, 0], [0.369, 0.234, 0.352], k, '#998575');
    twig(b, [-1.315, -0.384, 0.639], [-0.771, 1.499, 0.333], 0.057, 0.048, heart, { id });
    rod(
      b,
      [
        [-1.208, 1.524, 0.333],
        [-0.771, 1.499, 0.333],
        [-0.317, 1.248, 0.333],
      ],
      0.061,
      iron,
      id,
      K.METAL,
    );
  });
  for (let j = 0; j < 64; j++) {
    const dx = b.rand() * 7.336 - 3.668,
      dz = b.rand() * 5.08 - 2.54,
      r = b.rand() * 0.717 + 0.227;
    const p = 3.714 + dx,
      q = 11.941 + dz;
    const h = Math.max(0, 1.126 - 0.11 * dx * dx - 0.18 * dz * dz);
    b.add(split, pick(b, ['#bfac8b', '#aaa18f', '#cab69d', '#af9b7b']), {
      pos: [p, heightAt(p, q) + h * 0.65, q],
      rot: [0.2, b.rand() * 4, 0.34],
      scale: [1.306 * r, r + h * 0.746, r],
      kind: K.STONE,
    });
  }
  for (const [a, c] of [
    [13, 9],
    [16, 8],
    [-16, 12],
    [6, 11],
    [-19, 6],
  ])
    clump(b, [a, heightAt(a, c) - 0.144, c], 1.182);
}
export function quarry() {
  return model(361, (b) => {
    for (let i = 0; i < rows; i++) rockFace(b, i);
    ladder(b, -13.81, 1);
    ladder(b, 4.922, 2);
    shoring(b, 12.833, 5.184);
    headframe(b);
    spoil(b);
  });
}
