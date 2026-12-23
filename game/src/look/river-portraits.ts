import * as THREE from 'three';
import { nextId, THIN } from './b2/geo.js';
import type { Triple } from './b2/geo.js';
import type { Brush } from './art/brush.ts';
import type { Reach } from '../data/river.ts';
import { stillAnimalMaterial } from './animals/material.ts';
import { loft, rgb, mixRgb, PAINTED, noise3, scaleRgb } from './animals/sculpt.ts';
import type { Spot } from './animals/sculpt.ts';
import { part, floor } from './river-art.ts';
import type { Scene } from './river-art.ts';

// Sections from nose to tail. Keep the wash on each moving part in its own frame.
type Section = [number, number, number, number];
const spine = (b: Brush, rows: Section[], paint: (p: Spot) => ReturnType<typeof rgb>, id: number, fur = false) => {
  loft(
    b,
    rows.map(([x, y, rx, ry]) => ({ at: [x, y, 0], rx, ry })),
    paint,
    { id, kind: fur ? PAINTED.FUR : 0, seed: 7, side: [0, 0, 1], steps: 3, around: 18 },
  );
};

export function bear(s: Scene, r: Reach) {
  const g = new THREE.Group();
  const dark = rgb('#1d2027'),
    warm = rgb('#5e4a3d'),
    muzzle = rgb('#ba8c63');
  const coat = ({ point: [x, y, z], normal: n }: Spot) =>
    mixRgb(dark, warm, 0.22 + 0.32 * n[1] + 0.51 * noise3(x * 8, y * 12, z * 6, 27));
  const body = part(s, (b) => {
    const id = nextId();
    spine(
      b,
      [
        [0.93, 0.085, 0.02, 0.02],
        [0.77, 0.11, 0.24, 0.27],
        [0.55, 0.12, 0.345, 0.415],
        [0.18, 0.05, 0.363, 0.445],
        [-0.19, 0.035, 0.377, 0.411],
        [-0.52, 0.055, 0.38, 0.476],
        [-0.76, 0.04, 0.314, 0.39],
        [-0.94, 0.02, 0.172, 0.28],
        [-1.01, 0.01, 0.01, 0.01],
      ],
      coat,
      id,
      true,
    );
    // A low forehead running out into the lighter, long muzzle.
    spine(
      b,
      [
        [1.414, -0.095, 0.024, 0.032],
        [1.325, -0.078, 0.124, 0.11],
        [1.18, -0.028, 0.167, 0.153],
        [1.065, 0.054, 0.194, 0.202],
        [0.9, 0.105, 0.255, 0.307],
        [0.694, 0.126, 0.228, 0.25],
        [0.5, 0.08, 0.14, 0.151],
      ],
      (p) => mixRgb(coat(p), muzzle, Math.max(0, (p.point[0] - 1.025) * 4.4 - p.point[1] * 1.8)),
      id,
      true,
    );
    b.sphere(0.075, '#19191c', { pos: [1.39, -0.065, 0], scale: [0.86, 0.75, 1.06], id });
    for (const d of [-1, 1]) {
      b.sphere(0.092, '#30252a', { pos: [0.884, 0.309, d * 0.167], scale: [0.87, 1.12, 0.79], id });
      b.sphere(0.055, '#755242', { pos: [0.924, 0.332, d * 0.197], scale: [0.79, 1, 0.68], id });
      b.sphere(0.023, '#130f10', { pos: [1.118, 0.09, d * 0.167], id });
      b.sphere(0.008, '#fbe5b8', { pos: [1.125, 0.099, d * 0.187], glow: 0.6, id: THIN });
      b.tube(
        [
          [1.38, -0.113, 0.059 * d],
          [1.264, -0.12, 0.111 * d],
          [1.167, -0.099, 0.14 * d],
        ],
        0.009,
        '#27181b',
        { id: THIN },
      );
    }
  });
  body.material = stillAnimalMaterial();
  g.add(body);
  const legs = [-0.58, 0.54, -0.58, 0.54].map((x, i) => {
    const front = x > 0;
    const leg = part(s, (b) => {
      const id = nextId();
      const bend = front ? -0.078 : 0.116;
      loft(
        b,
        [
          [0, 0.25, 0.058],
          [0, 0.08, 0.188],
          [bend, -0.18, 0.166],
          [bend, -0.33, 0.14],
          [-bend * 0.55, -0.52, 0.099],
          [-0.02, -0.686, 0.089],
          [0, -0.76, 0.076],
        ].map(([dx, y, w]) => ({ at: [dx, y, 0], rx: w * 0.77, ry: w * (y > -0.21 ? 1.25 : 1) })),
        coat,
        { kind: PAINTED.FUR, id, seed: 6, side: [0, 0, 1] },
      );
      b.sphere(0.12, '#261f22', { pos: [0.048, -0.728, 0], scale: [1.35, 0.54, 0.87], id });
      for (let j = -2; j <= 2; j++)
        b.beam([0.159, -0.724, 0.032 * j], [0.218, -0.753, 0.033 * j], 0.017, '#957e6a', { id, r2: 0.003 });
    });
    leg.material = stillAnimalMaterial();
    leg.position.set(x, 0, i < 2 ? -0.179 : 0.179);
    g.add(leg);
    return leg;
  });
  s.group.add(g);
  s.animate.push((t) => {
    const f = t % 60,
      x = f - 13,
      z = 0.52 + 0.24 * Math.sin(f * 0.49);
    g.visible = f < 27;
    g.position.set(x, floor(r, x, z) + 0.785, z);
    body.position.y = 0.022 * Math.sin(t * 7.6);
    body.rotation.z = 0.048 * Math.sin(t * 3.8);
    legs.forEach((leg, i) => {
      const phase = t * 3.8 + [0, 1.23, Math.PI, Math.PI + 1.23][i];
      leg.rotation.z = 0.338 * Math.sin(phase);
      const dx = leg.position.x + 0.72 * Math.sin(leg.rotation.z);
      leg.position.y =
        floor(r, x + dx, z + leg.position.z) -
        g.position.y +
        0.78 * Math.cos(leg.rotation.z) +
        0.128 * Math.max(0, Math.cos(phase));
    });
  });
}

export function trout(b: Brush) {
  const id = nextId(),
    flank = rgb('#507770'),
    belly = rgb('#f3b76a'),
    back = rgb('#1c4544');
  spine(
    b,
    [
      [0.387, 0.012, 0.01, 0.005],
      [0.316, 0.023, 0.046, 0.061],
      [0.235, 0.015, 0.064, 0.096],
      [0.08, 0, 0.081, 0.117],
      [-0.147, 0, 0.061, 0.094],
      [-0.315, 0.012, 0.032, 0.042],
      [-0.395, 0, 0.02, 0.039],
    ],
    ({ normal: [, y], point: [x] }) =>
      scaleRgb(y < 0 ? mixRgb(flank, belly, -y * 1.4) : mixRgb(flank, back, y), 0.92 + 0.14 * Math.sin(62 * x)),
    id,
  );
  for (const d of [-1, 1]) {
    b.sphere(0.023, '#dca454', { pos: [0.287, 0.043, 0.054 * d], id });
    b.sphere(0.016, '#0e2526', { pos: [0.287, 0.043, 0.065 * d], id });
    b.tube(
      [
        [0.35, 0, 0.028 * d],
        [0.281, -0.006, 0.058 * d],
        [0.23, 0.009, 0.065 * d],
      ],
      0.006,
      '#422522',
      { id },
    );
    b.tube(
      [
        [0.216, 0.08, 0.046 * d],
        [0.187, 0.018, 0.075 * d],
        [0.204, -0.058, 0.063 * d],
      ],
      0.006,
      '#bd8f56',
      { id },
    );
    for (let i = 0; i < 36; i++) {
      const x = 0.177 - b.rand() * 0.392,
        y = b.rand() * 0.108 - 0.047;
      const z = 0.08 * Math.sqrt(Math.max(0.06, 1 - (x / 0.34) ** 2 - (y / 0.116) ** 2));
      b.sphere(0.006 + b.rand() * 0.005, i % 4 ? '#f5cb6d' : '#ff6845', { pos: [x, y, d * z], id: THIN }, 6);
    }
    b.sphere(0.07, '#a84521', { scale: [1, 0.34, 0.14], pos: [0.109, -0.056, d * 0.078], rot: [0, d * 0.4, 0.48], id });
  }
  const fin = (points: Triple[]) => {
    const start = new THREE.Vector3(...points[0]);
    b.grid(
      points.slice(1).map((pt) => [start, new THREE.Vector3(...pt)]),
      (i) => (i % 2 ? '#c65c32' : '#963923'),
      () => id,
    );
    for (const p of points.slice(1)) b.beam(points[0], p, 0.006, '#e8893c', { r2: 0.002, id });
  };
  fin([
    [-0.33, 0.011, 0],
    [-0.47, 0.107, 0],
    [-0.498, 0.096, 0],
    [-0.47, 0.03, 0],
    [-0.46, 0.005, 0],
    [-0.498, -0.101, 0],
    [-0.472, -0.112, 0],
  ]);
  fin([
    [0.066, 0.09, 0],
    [-0.027, 0.2, 0],
    [-0.104, 0.187, 0],
    [-0.11, 0.148, 0],
    [-0.094, 0.09, 0],
  ]);
}

// The upper wing is a curved sheet. The primaries part at the tips.
export function bird(s: Scene, kind: 'duck' | 'goose' | 'eagle') {
  const eagle = kind === 'eagle',
    goose = kind === 'goose';
  const g = new THREE.Group();
  const crown = eagle ? '#f6edd4' : goose ? '#242631' : '#105149';
  const under = eagle ? '#4f3931' : goose ? '#d9cbb2' : '#d8cbbd';
  const mantle = eagle ? '#35282c' : goose ? '#675447' : '#655c50';
  const y = goose ? 0.228 : eagle ? 0.087 : 0.14,
    z = goose ? -0.756 : eagle ? -0.413 : -0.37;
  const bill = goose ? '#242129' : '#e2952d';
  const body = part(s, (b) => {
    const id = nextId();
    const plumage = ({ normal: n, along }: Spot) =>
      mixRgb(rgb(under), rgb(!eagle && !goose && along < 0.31 ? '#803a2a' : mantle), n[1] * 0.6 + 0.58);
    loft(
      b,
      [
        [-0.303, 0.05, 0.035, 0.052],
        [-0.221, 0.023, 0.13, 0.139],
        [-0.046, 0, 0.158, 0.165],
        [0.142, 0.01, 0.12, 0.117],
        [0.34, 0.021, 0.05, 0.045],
      ].map(([z, y, rx, ry]) => ({ at: [0, y, z], rx, ry })),
      plumage,
      { kind: 0, id, seed: 4, around: 14 },
    );
    loft(
      b,
      [
        [z - 0.061, y, 0.031, 0.034],
        [z - 0.031, y, 0.077, 0.074],
        [z + 0.037, y + 0.014, 0.087, 0.087],
        [z + 0.132, y * 0.85, 0.074, 0.074],
        [-0.214, 0.066, 0.101, 0.109],
        [-0.109, 0.033, 0.086, 0.086],
      ].map(([z, y, rx, ry]) => ({ at: [0, y, z], rx, ry })),
      ({ normal: n, along }) => scaleRgb(rgb(eagle && along > 0.61 ? mantle : crown), 0.91 + 0.2 * n[1]),
      { kind: 0, id, seed: 2, around: 14 },
    );
    b.sphere(0.067, bill, { pos: [0, y - 0.012, z - 0.102], scale: [0.61, eagle ? 0.54 : 0.28, 1.15], id });
    if (eagle)
      b.tube(
        [
          [0, y + 0.014, z - 0.097],
          [0, y + 0.006, z - 0.158],
          [0, y - 0.029, z - 0.18],
          [0, y - 0.058, z - 0.17],
        ],
        0.014,
        bill,
        { id },
      );
    for (const d of [-1, 1]) {
      b.sphere(0.014, eagle ? '#e6a032' : '#171521', { pos: [d * 0.069, y + 0.019, z - 0.028], id });
      b.sphere(0.009, '#171522', { pos: [d * 0.079, y + 0.02, z - 0.029], id });
      b.sphere(0.0035, '#fff6d5', { pos: [d * 0.086, y + 0.024, z - 0.03], id: THIN, glow: 0.6 });
      if (goose) b.sphere(0.044, '#eddfc7', { pos: [d * 0.065, y - 0.031, z + 0.027], scale: [0.46, 0.6, 1.35], id });
      if (eagle) {
        b.beam([d * 0.052, -0.064, 0.097], [d * 0.086, -0.159, 0.084], 0.029, '#73503b', { r2: 0.021, id });
        b.beam([d * 0.086, -0.159, 0.084], [d * 0.096, -0.228, -0.094], 0.014, '#df9223', { id });
        for (let j = -1; j <= 1; j++)
          b.tube(
            [
              [d * 0.096, -0.228, -0.094],
              [d * 0.096 + j * 0.027, -0.235, -0.126],
              [d * 0.096 + j * 0.033, -0.26, -0.135],
            ],
            0.007,
            '#3d3031',
            { id },
          );
        b.beam([d * 0.069, y + 0.042, z - 0.064], [d * 0.088, y + 0.051, z + 0.027], 0.012, '#cfbc93', { id });
      }
    }
    for (let j = -4; j <= 4; j++) {
      const f = j / 4;
      b.sphere(
        1,
        eagle ? '#f4ead0' : '#302831',
        { pos: [f * 0.073, 0.013, 0.343], scale: [0.027, 0.013, 0.143 - 0.03 * f * f], rot: [0, f * 0.31, 0], id },
        8,
      );
    }
  });
  g.add(body);
  const wings = [-1, 1].map((d) => {
    const wing = part(s, (b) => {
      const id = nextId();
      const shape = [
        [0.08, -0.18, 0.147, 0.053],
        [0.29, -0.18, 0.25, 0.127],
        [0.49, -0.22, 0.236, 0.112],
        [0.73, -0.142, 0.146, 0.057],
        [0.84, -0.068, 0.071, 0.038],
      ];
      const rows = shape.map(([x, front, back, y]) =>
        Array.from({ length: 5 }, (_, i) => {
          const f = i / 4;
          return new THREE.Vector3(d * x, y + 0.038 * Math.sin(f * Math.PI), front * (1 - f) + back * f);
        }),
      );
      b.grid(
        rows,
        (i, j) => (j === 3 ? '#362c31' : j === 2 && i > 0 && !goose && !eagle ? '#34435e' : mantle),
        () => id,
      );
      for (let i = 0; i < 9; i++) {
        const f = i / 8;
        const origin = new THREE.Vector3(d * 0.51, 0.096, -0.183 + 0.34 * f);
        const tip = new THREE.Vector3(
          d * (1.024 - 0.34 * f + 0.099 * Math.sin(f * Math.PI)),
          0.011 + 0.041 * Math.cos(f * 3.1),
          -0.124 + 0.488 * f,
        );
        const feather = [0, 0.34, 0.72, 0.91, 1].map((u, j) => {
          const p = origin.clone().lerp(tip, u),
            w = [0.012, 0.057, 0.044, 0.028, 0.001][j];
          return [-1, 0, 1].map(
            (k) =>
              new THREE.Vector3(
                p.x + d * w * f * k,
                p.y + 0.026 * Math.sin(u * Math.PI) + 0.008 * (1 - k * k),
                p.z - w * k,
              ),
          );
        });
        b.grid(
          feather,
          (j, k) => (j === 3 ? '#201f27' : k ? '#443738' : '#30292e'),
          () => id,
        );
      }
      for (let j = 0; j < 9; j++)
        b.sphere(
          1,
          j % 2 ? mantle : '#50403b',
          { pos: [d * (0.127 + j * 0.049), 0.083, 0.144], scale: [0.041, 0.014, 0.16], rot: [0, d * 0.23, 0], id },
          6,
        );
    });
    wing.scale.x = eagle ? 1.06 : goose ? 0.92 : 0.63;
    g.add(wing);
    return wing;
  });
  s.group.add(g);
  return {
    g,
    flap: (a: number) => {
      for (const [i, w] of wings.entries()) {
        const folded = a < -1.11;
        w.rotation.set(0, folded ? (i ? -1 : 1) * 1.29 : 0, folded ? 0 : (i ? 1 : -1) * a, 'YXZ');
        w.scale.z = folded ? 0.46 : 1;
        if (folded) w.scale.x = 0.39;
        else w.scale.x = eagle ? 1.06 : goose ? 0.92 : 0.63;
      }
    },
  };
}
