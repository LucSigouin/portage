import * as THREE from 'three';
import { blaze } from './blaze.ts';
import { GATE, GATE_CARRY, gateBow, gatePoint } from '../data/gate.ts';
import { terrainHeight } from '../sim/world.ts';
import { Brush } from './art/brush.ts';
import { KIND } from './b2/detail.js';
import { THIN, rng, nextId } from './b2/geo.js';
import type { Triple } from './b2/geo.js';

export { blaze };

// A bent stem tapering into a broken tip. The butt is buried in the
// bed. Offset each tooth around the break and follow the bend with the grain.
function crookedPole(brush: Brush, from: Triple, to: Triple, r: number, tone: string, index: number): Triple {
  const random = rng(9842 + index);
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const axis = b.clone().sub(a).normalize();
  const across = new THREE.Vector3(-axis.z, 0, axis.x).normalize();
  const up = across.clone().cross(axis);
  const span = a.distanceTo(b);
  const kink = a
    .clone()
    .lerp(b, 0.27 + random() * 0.36)
    .addScaledVector(across, (random() - 0.5) * span * 0.26)
    .addScaledVector(up, r * (0.22 + random() * 0.97));
  const sides = r > 0.1 ? 8 : 5;
  const twist = random() * Math.PI;
  const pointed = index % 5 === 0;
  const tip = b
    .clone()
    .addScaledVector(axis, r * (pointed ? 0.98 : 0.35))
    .addScaledVector(up, r * (random() - 0.5) * 0.36);
  const rings = [a, kink, b, tip].map((point, i) => {
    const ring = Array.from({ length: sides }, (_, j) => {
      const angle = (j * Math.PI * 2) / sides + twist;
      const radius = r * [1, 0.83, 0.53, 0][i] * (0.91 + random() * 0.16);
      return point
        .clone()
        .addScaledVector(across, Math.cos(angle) * radius)
        .addScaledVector(up, Math.sin(angle) * radius)
        .addScaledVector(axis, i === 2 ? (random() - 0.5) * r * (pointed ? 1 : 0.61) - (j % 3 === 1 ? 0.5 * r : 0) : 0);
    });
    return [...ring, ring[0]];
  });
  const id = nextId(),
    seed = random();
  const scar = pointed ? '#ddb781' : ['#856049', '#aa7242', '#be945f', '#583b28'][Math.abs(index) % 4];
  brush.grid(
    rings,
    (i, j) => (i === 2 ? (j % 3 === 0 ? '#a46b40' : scar) : tone),
    () => id,
    {
      kind: (i) => (i === 2 ? KIND.WOOD : KIND.BARK),
      tex: (i, j) => [rings[i][j].clone().sub(a).dot(axis), (j * r * Math.PI * 2) / sides, 0, seed],
    },
  );
  return kink.toArray();
}

// Bake shelter under the overlapping wood once. A small world-space
// height field catches wood crossing the mud and lower layers of brush.
// Keep the willow leaves and fine grass out of the occluder field.
function shadeBundles(brush: Brush, start: number, end: number) {
  const pitch = 320;
  const top = new Float32Array(640 * pitch).fill(-10);
  const cell = (i: number) => Math.floor((brush.p[i] - GATE.x) * 3 + 160) + pitch * Math.floor((brush.p[i + 2] - GATE.z) * 3 + 320);
  for (let i = start; i < end; i += 3) {
    const a = cell(i);
    top[a] = Math.max(top[a], brush.p[i + 1]);
  }
  for (let i = 0; i < end; i += 3) {
    const a = cell(i);
    const h = brush.p[i + 1] + 0.11;
    const shelter =
      Math.max(0, Math.min(1, top[a] - h)) +
      Math.max(0, Math.min(1, top[a - 1] - h)) +
      Math.max(0, Math.min(1, top[a + 1] - h)) +
      Math.max(0, Math.min(1, top[a - pitch] - h)) +
      Math.max(0, Math.min(1, top[a + pitch] - h));
    brush.c[i] *= 1 - 0.104 * shelter;
    brush.c[i + 1] *= 1 - 0.091 * shelter;
    brush.c[i + 2] *= 1 - 0.068 * shelter;
  }
}

/** One mesh. The fine mud surface follows the same profile that beaches the hull,
 * including between the much coarser samples of the lake bed. */
export function buildGate(groundAt = terrainHeight): THREE.Mesh {
  const brush = new Brush(714);
  const rand = rng(3405);
  const spot = (offset: number, across: number, lift: number): Triple => {
    const along = offset + gateBow(across);
    const { x, z } = gatePoint(along, across);
    const edge = THREE.MathUtils.smoothstep(Math.abs(offset), 6.55, 9);
    const raised = Math.max(groundAt(x, z) + 0.06, terrainHeight(x, z) + lift);
    return [x, raised - edge * 0.36, z];
  };
  // Settle the silt in overlapping shelves. Both wet margins stay within
  // the solid face, including the last turn onto dry land.
  const bed = (u: number, v: number) => {
    const fan = Math.sin(v * 0.41 + u * 0.65) * 0.13 + Math.cos(v * 0.89 - u * 1.22) * 0.086;
    const edge = THREE.MathUtils.smoothstep(Math.abs(u), 3, 6.6) * THREE.MathUtils.smoothstep(9 - Math.abs(u), 0, 2);
    return spot(u + 0.43 * edge * Math.sin(v * 1.24), v, 0.136 + fan + (0.101 - edge * 0.071) * Math.sin(v * 2.9 - u * 0.63));
  };
  const stride = 2;
  const rows = Array.from({ length: GATE.halfSpan * 2 * stride + 1 }, (_, row) => {
    const across = row / stride - GATE.halfSpan;
    return Array.from({ length: 19 }, (_, col) => new THREE.Vector3(...bed(col - 9, across)));
  });
  // Wet peat colours belong to the grid vertices. Interpolate across
  // shared edges so the one-metre cells never print through the stain.
  brush.grid(
    rows,
    () => '#ffffff',
    () => THIN,
    { kind: KIND.SOIL },
  );
  const wet = new THREE.Color('#352924'),
    clay = new THREE.Color('#785637');
  const moss = new THREE.Color('#585331'),
    tone = new THREE.Color();
  for (let i = 0; i < brush.p.length; i += 3) {
    const x = brush.p[i],
      h = brush.p[i + 1],
      z = brush.p[i + 2];
    const shade = 0.51 + 0.28 * Math.sin(z * 0.8 + x * 0.33) + 0.2 * Math.cos(z * 0.72 - x * 1.45);
    tone
      .copy(wet)
      .lerp(clay, THREE.MathUtils.smoothstep(h + shade * 0.34, 0.09, 0.85))
      .lerp(moss, shade ** 3 * 0.93)
      .multiplyScalar(0.83 + 0.29 * shade);
    tone.toArray(brush.c, i);
  }

  // Anchor one end against the *triangulated* face, even on a hollow.
  const seat = (u: number, v: number, lift: number): Triple => {
    const row = Math.floor(v * stride) + GATE.halfSpan * stride,
      col = Math.floor(u) + 9;
    const t = v * stride - Math.floor(v * stride),
      s = u - Math.floor(u);
    const at = rows[row + 1][col]
      .clone()
      .multiplyScalar(Math.min(t, 1 - s))
      .addScaledVector(rows[row][col + 1], Math.min(s, 1 - t))
      .addScaledVector(rows[row][col], Math.max(0, 1 - t - s))
      .addScaledVector(rows[row + 1][col + 1], Math.max(0, t + s - 1));
    return [at.x, at.y + lift, at.z];
  };
  const logStart = brush.p.length / 3;
  // Waterlogged poles lie along the bank. Shorter limbs criss-cross them,
  // with pale gnawed ends sticking up above the silhouette.
  const detail = rng(57320);
  const fork = (a: Triple, b: Triple, r: number, tone: string) => {
    const side = detail() < 0.5 ? 1 : -1;
    const branch: Triple = new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), 0.36 + detail() * 0.44).toArray();
    const lean = 0.12 + detail() * 0.31;
    const knuckle: Triple = [
      branch[0] + (b[0] - a[0]) * lean + side * 0.36,
      branch[1] + r + detail() * 0.31,
      branch[2] + (b[2] - a[2]) * lean,
    ];
    brush.beam(branch, knuckle, r * 0.63, tone, { kind: KIND.BARK, r2: r * 0.26 }, 6);
    if (detail() > 0.53) {
      brush.beam(
        knuckle,
        [knuckle[0] + side * 0.13, knuckle[1] + detail() * 0.42, knuckle[2] + 0.31],
        r * 0.27,
        tone,
        { kind: KIND.BARK, r2: 0.009 },
        5,
      );
    }
  };
  const bark = ['#492f23', '#75412a', '#87583a', '#a3754a', '#644531'];
  const stem = rng(8812);
  for (let i = 0; i < 940; i++) {
    const across = (rand() * 2 - 1) * (GATE.halfSpan - 3.4);
    const offset = (rand() - 0.5) * 12;
    const long = i % 4 === 0;
    const dx = 0.38 + rand() * (long ? 1.95 : 0.92);
    const dz = (rand() - 0.5) * (long ? 1.65 : 3.6);
    const r = long ? 0.1 + rand() * 0.12 : 0.034 + rand() * 0.058;
    const from = seat(offset - dz, across - dx, r * 0.14 - 0.066);
    const to = seat(offset + dz, across + dx, r * 0.7 + rand() ** 2 * (long ? 0.26 : 0.51));
    const tone = rand() < 0.14 ? '#d4aa70' : bark[Math.floor(rand() * bark.length)];
    if (long || i % 5 === 0) {
      const bend = crookedPole(brush, from, to, r, tone, i);
      if ((long && detail() > 0.29) || i % 11 === 0) fork(bend, to, r, tone);
    } else {
      if (r < 0.059) {
        brush.beam(from, to, r, tone, { kind: KIND.BARK, r2: r * 0.27 }, 4);
      } else {
        const bend: Triple = new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), 0.24 + stem() * 0.5).toArray();
        bend[0] += 0.47 * (stem() - 0.5);
        bend[1] += stem() * 0.23;
        bend[2] += 0.45 * (stem() - 0.5);
        const id = brush.beam(from, bend, r, tone, { kind: KIND.BARK, r2: r * 0.71 }, 5);
        brush.beam(bend, to, r * 0.72, tone, { kind: KIND.BARK, r2: r * 0.34, id }, 4);
      }
      if (i % 11 === 0) fork(from, to, r, tone);
    }
  }
  // Lean branches in towards a shared crest. Keep a clear low saddle
  // between each high bundle so this reads in silhouette from the canoe.
  const weave = rng(844);
  for (const [v, peak, span, height] of [
    [-72, 0.32, 4, 0.95],
    [-58, -1.2, 7, 1.66],
    [-37, 0.9, 3, 0.64],
    [-18, -0.15, 5, 1.12],
    [-4, -0.76, 8, 1.84],
    [12, 1.34, 3, 0.82],
    [26, 0.2, 5, 1.28],
    [52, 1.2, 6, 1.09],
    [63, -0.1, 8, 2.2],
    [76, -0.87, 3, 0.66],
  ]) {
    // Plug the centre with dark, irregular hummocks. Leave spaces under
    // the top poles where daylight can catch the bark.
    for (let j = -2; j <= 2; j++) {
      const pos = seat(peak + 0.41 * Math.sin(v + j), v + j * span * 0.29, -0.16);
      const rise = height * (0.72 - 0.099 * j * j);
      brush.sphere(
        1,
        j === -2 || j === 1 ? '#483026' : '#58402b',
        {
          pos,
          scale: [0.82 + 0.41 * rise, rise, span * 0.31],
          rot: [0.09 * j, 0.23, 0.079 * j],
          kind: KIND.SOIL,
          id: THIN,
        },
        9,
      );
    }
    // Fallen trees pin each bundle from opposite banks. Fold the
    // trunk around the shoulder of the mound, then bury it in brush.
    const drift = rng(13542 + v);
    for (const side of [-1, 1]) {
      const direction = drift() < 0.5 ? 1 : -1;
      for (let j = 0; j < span + 2; j++) {
        const h = j / (span + 2),
          t = drift() * 2 - 1;
        const u = peak + side * (1.02 + 3.2 * h);
        const from = seat(u - 0.62 * side, v + span * t * 0.67 - direction * (2.28 + drift() * 1.8), -0.11);
        const to = seat(
          u + side * (0.92 - drift()),
          v + t * span * 0.55 + direction * (1 + drift()),
          0.12 + height * (1 - h) * (0.84 - 0.49 * t * t),
        );
        const r = 0.11 + 0.142 * drift();
        const tone = ['#513930', '#473127', '#77523a', '#8a5b3b', '#5a4032'][j % 5];
        const elbow = crookedPole(brush, from, to, r, tone, 4019 + v * 27 + side * (j + 1));
        fork(elbow, to, r, tone);
      }
    }
    for (let j = 0; j < span * 6; j++) {
      const position = 2 * weave() - 1;
      const side = j % 2 ? 1 : -1;
      const u = peak + side * (1.7 + weave() * 2.6);
      const from = seat(u, v + position * span, -0.042);
      const to = seat(
        peak - side * (0.16 + weave() * 0.93),
        v + position * span * 0.65 + weave() * 2 - 1,
        height * (1 - position * position) * (0.55 + 0.57 * weave()),
      );
      const r = 0.054 + weave() ** 2 * 0.122;
      const tone = bark[Math.floor(weave() * bark.length)];
      brush.beam(from, to, r, tone, { kind: KIND.BARK, r2: r * 0.47 }, 7);
      if (j % 4 === 1) fork(from, to, r, tone);
    }
  }
  shadeBundles(brush, logStart * 3, brush.p.length);
  const willowStart = brush.p.length;
  // Suckers sprout in damp pockets. Opposing rows of narrow leaves
  // twist along each fine red stem and lighten towards the tip.
  const willow = rng(718);
  for (const v of [
    -77, -53, -51, -36, -18, -12, -2.5, 4, 16, 21, 32, 43, 57, 66, 69, 78, -60, -58.5, -34.7, -20.1, -6, -5.4, 0.2, 0.8, 14, 19, 40,
    42, 63, 65, 77,
  ]) {
    const u = Math.abs(v) < 10 ? -3.25 + (willow() - 0.5) * 2.1 : (willow() - 0.5) * 7.2;
    const height = 0.37 + willow() ** 1.41 * 2.38;
    const root = seat(u, v, -0.1);
    for (let shoot = 0; shoot < 7; shoot++) {
      const tip: Triple = [
        root[0] + willow() * 1.7 - 0.85,
        root[1] + height * (0.55 + willow() * 0.62),
        root[2] + willow() * 1.84 - 0.92,
      ];
      brush.beam(root, tip, 0.032, '#794032', { kind: KIND.BARK, r2: 0.008, id: THIN }, 4);
      const turn = willow() * Math.PI;
      for (let k = 0; k < 10; k++) {
        const leaf = new THREE.Vector3(...root).lerp(new THREE.Vector3(...tip), 0.35 + k * 0.07);
        const a = turn + k * 2.48 + 0.25 * Math.cos(v * k);
        const length = (0.22 + willow() * 0.25) * Math.min(1, height * 0.93);
        const reach = new THREE.Vector3(Math.sin(a), 0.2 + 0.07 * k, Math.cos(a)).multiplyScalar(length);
        const width = new THREE.Vector3(-Math.cos(a), 0.26, Math.sin(a)).multiplyScalar(length * 0.233);
        const mid = leaf.clone().addScaledVector(reach, 0.46);
        mid.y += length * 0.14;
        const end = leaf.clone().add(reach);
        const colour =
          (v < -44 || v > 57) && k % 3 ? (k < 6 ? '#a35333' : '#cc8032') : k < 4 ? '#586136' : willow() > 0.44 ? '#899143' : '#b3a652';
        brush.grid(
          [
            [leaf, leaf.clone().addScaledVector(width, 0.08)],
            [mid.clone().sub(width), mid.clone().add(width)],
            [end, end.clone().addScaledVector(width, 0.03)],
          ],
          () => colour,
          () => THIN,
          { kind: KIND.LEAF },
        );
      }
    }
  }
  const driftStart = brush.p.length;
  // On the exposed lip, groups of stripped drift poles lead the eye
  // from the foam back into the taller, bark-covered wood.
  const driftwood = rng(5275);
  for (const side of [-1, 1]) {
    for (let v = -78; v <= 78; v += 3.6 + driftwood() * 4.9) {
      const angle = driftwood() < 0.5 ? 1 : -1;
      const count = 2 + Math.floor(driftwood() * 4);
      const radius = 0.096 + driftwood() * 0.097;
      for (let j = 0; j < count; j++) {
        const u = 5.1 + driftwood() * 1.33;
        const along = v + driftwood() * 1.3;
        const from = seat(side * u, along, -0.07);
        const to = seat(side * Math.min(8.38, u + 0.63 + driftwood() * 2.35), along + angle * (1.21 + driftwood() * 2.54), 0.066);
        const r = radius * (1 - j / count);
        if (j === 0) crookedPole(brush, from, to, r, side > 0 ? '#715044' : '#6e4932', 5275 + Math.round(v * 11));
        else {
          const joint: Triple = new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), 0.38 + j * 0.096).toArray();
          joint[0] += 0.21 * Math.cos(v + j);
          joint[1] += 0.93 * r;
          const colour = j === 1 ? '#94714a' : '#51362b';
          const id = brush.beam(from, joint, r, colour, { kind: KIND.DRIFT, r2: r * 0.68 }, 5);
          brush.beam(joint, to, r * 0.69, colour, { kind: KIND.DRIFT, r2: r * 0.13, id }, 4);
        }
      }
    }
  }
  // Irregular bars of wet shingle break the contour of the silt.
  const chip = new THREE.OctahedronGeometry(1);
  const gravel = rng(551);
  for (const side of [-1, 1]) {
    for (let v = -80; v < 80; v += 2.4 + gravel() * 7.4) {
      const base = side * (4.65 + gravel() * 2.04);
      const stones = 4 + Math.floor(gravel() * 12);
      for (let j = 0; j < stones; j++) {
        const r = (0.16 + gravel() * 0.64) * (1 - (0.81 * j) / stones);
        const pos = seat(base + gravel() * 1.5 - 0.75, v + gravel() * 3 - 1.5, -0.05);
        const rock = ['#504942', '#827466', '#625c56', '#796452'][Math.floor(gravel() * 4)];
        const moss = j < 4 && gravel() < 0.57;
        if (j > 2) {
          // Small chips have broken edges. A flattened octahedron is
          // enough to catch one highlight, with its base below the mud.
          brush.add(chip, rock, {
            pos,
            rot: [gravel() * 0.37, gravel() * Math.PI, side * -0.21],
            scale: [r * 1.24, r * (0.26 + gravel() * 0.51), r * (0.54 + gravel() * 0.48)],
            kind: KIND.STONE,
            id: THIN,
          });
          continue;
        }
        brush.sphere(
          r,
          moss ? '#66643b' : rock,
          {
            pos,
            scale: [1.26, 0.31 + gravel() * 0.44, 0.67 + gravel() * 0.5],
            rot: [gravel() * 0.37, gravel() * Math.PI, side * -0.21],
            kind: KIND.STONE,
          },
          6,
        );
      }
    }
  }
  const driftEnd = brush.p.length;
  // Small warm splinters catch in tide pockets. Set each pair of
  // ends independently to sit against the shelf under the bark.
  const scraps = rng(12232);
  for (const side of [-1, 1]) {
    for (let v = -81; v < 81; v += 2.3 + scraps() * 6.5) {
      const centre = 4.2 + scraps() * 2.18;
      const count = 4 + Math.floor(scraps() * 13);
      const bias = scraps() - 0.5;
      for (let j = 0; j < count; j++) {
        const u = side * (centre + scraps() * 1.3 - 0.65);
        const w = v + scraps() * 2.6 - 1.3;
        const p = seat(u, w, 0.016);
        const q = seat(u + bias * 0.38 + 0.19 * (scraps() - 0.5), w + 0.064 + scraps() ** 2 * 0.38, 0.024);
        const colour = j % 5 === 1 ? '#d09d60' : j % 2 ? '#90633a' : '#493122';
        brush.plank(p, q, 0.035 + scraps() * 0.045, 0.034, colour, { kind: KIND.DRIFT, id: THIN, twist: scraps() });
      }
    }
  }
  chip.dispose();
  // Fans of sedge in the breaks between rafts. Reach outward over
  // the water in an arc, with an ochre fringe of last year's stems.
  // Project each solid triangle onto a coarse local grid. Skip blades
  // whose swept footprint touches timber. Preserve the placement random
  // stream even if an entire clump is obstructed.
  const pitch = 512;
  const occupied = new Uint8Array(1024 * pitch);
  const col = (x: number) => Math.floor((x - GATE.x) * 5 + pitch / 2);
  const row = (z: number) => Math.floor((z - GATE.z) * 5 + pitch);
  function mark(start: number, end: number) {
    const p = brush.p;
    for (let i = start; i < end; i += 9) {
      const x0 = col(Math.min(p[i], p[i + 3], p[i + 6])),
        x1 = col(Math.max(p[i], p[i + 3], p[i + 6]));
      const z0 = row(Math.min(p[i + 2], p[i + 5], p[i + 8])),
        z1 = row(Math.max(p[i + 2], p[i + 5], p[i + 8]));
      for (let z = z0; z <= z1; z++) occupied.fill(1, z * pitch + x0, z * pitch + x1 + 1);
    }
  }
  mark(logStart * 3, willowStart);
  mark(driftStart, driftEnd);
  const sedge = rng(121);
  for (const side of [-1, 1]) {
    for (let v = -81; v < 81; v += 3 + sedge() ** 2 * 8) {
      const base = side * (4.73 + sedge() * 1.98);
      const count = 1 + Math.floor(sedge() * 5);
      for (let j = 0; j < count; j++) {
        const u = base + sedge() * 0.73 - 0.36,
          w = v + sedge() * 2.4 - 1.2;
        const size = 0.39 + sedge() * 0.84;
        // Find a sheltered opening of the right width, preferring
        // the original patch, then a gap a little nearer the water.
        let centre: Triple | undefined;
        for (let i = 0; i < 19; i++) {
          const q = seat(Math.min(7.38, Math.abs(u) + (i % 5) * 0.48) * side, w + Math.sin(i * 2.4) * (i / 12), -0.094);
          const x = col(q[0]),
            z = row(q[2]);
          if (q[1] < -0.21) continue;
          let clear = true;
          for (let k = z - 1; k <= z + 1; k++) {
            const a = k * pitch + x;
            if (occupied[a - 1] || occupied[a] || occupied[a + 1]) clear = false;
          }
          if (clear) {
            centre = q;
            break;
          }
        }
        for (let k = 0; k < 15; k++) {
          const a = k * 2.4 + sedge() * 0.7;
          const reach = size * (0.13 + k * 0.04);
          const h = size * (0.67 + sedge() * 0.57) * (1.06 - k * 0.045);
          if (!centre) continue;
          let clear = true;
          for (let d = 0; d <= reach + 0.19; d += 0.085) {
            const x = centre[0] + Math.sin(a) * d,
              z = centre[2] + Math.cos(a) * d;
            if (occupied[row(z) * pitch + col(x)]) {
              clear = false;
              break;
            }
          }
          if (!clear) continue;
          const root = centre;
          const strip = [0, 0.52, 1].map((t) => {
            const radius = 0.09 + t * t * reach;
            const p = new THREE.Vector3(...root).add(
              new THREE.Vector3(Math.sin(a) * radius, h * (1.67 * t - t * t * 0.67), Math.cos(a) * radius),
            );
            const w = new THREE.Vector3(Math.cos(a), -0.27, -Math.sin(a)).multiplyScalar(size * (0.04 - 0.036 * t * t));
            return [p.clone().sub(w), p.add(w)];
          });
          const tone = k > 11 ? '#a28240' : k < 6 ? '#737737' : '#55582e';
          brush.grid(
            strip,
            () => tone,
            () => THIN,
            { kind: KIND.LEAF },
          );
        }
      }
    }
  }
  const signStart = brush.p.length / 3;
  blaze(brush, GATE_CARRY, false);
  blaze(brush, GATE_CARRY, true);
  const mesh = brush.mesh();
  mesh.name = 'The Gate';
  mesh.userData.shadowStarts = [logStart];
  mesh.userData.signStart = signStart;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
