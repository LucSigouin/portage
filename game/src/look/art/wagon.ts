/** The family's old cedar-panelled wagon. Local +z is down the ramp, so the
 * tailgate and its empty rack read in silhouette from the first camera. */
import * as THREE from 'three';
import { WAGON } from '../../data/road.ts';
import { KIND } from '../b2/detail.js';
import { nextId, THIN } from '../b2/geo.js';
import type { Triple } from '../b2/geo.js';
import { cutawayMaterial } from '../b2/palette.js';
import { nearGroundAt } from '../ground.ts';
import { Brush } from './brush.ts';

export function familyWagon(): THREE.Mesh {
  const b = new Brush(508);
  const enamel = '#b44629',
    lip = '#d66435',
    sill = '#772e22',
    chrome = '#bcbcad',
    cream = '#f5d9a4';
  const glass = '#394f50',
    reflection = '#657c78',
    black = '#2b292b',
    wood = '#994622',
    trim = '#d39752';
  const thin = { id: THIN, kind: KIND.METAL },
    body = nextId();
  const rod = (p: Triple, q: Triple, r = 0.018, c = chrome) => b.beam(p, q, r, c, thin, 6);
  const half = Math.PI / 2;

  // Cross-sections of stamped panels. Round the corners and roll the roof
  // into its gutters without an extra outline along each fold.
  function shell(rows: number[][], colour: string, id = body): void {
    const sections = rows.map(([y, x, rear, front, r]) =>
      [
        [-x + r, rear],
        [-x, rear + r],
        [-x, front - r],
        [-x + r, front],
        [x - r, front],
        [x, front - r],
        [x, rear + r],
        [x - r, rear],
        [-x + r, rear],
      ].map(([w, z]) => new THREE.Vector3(w, y, z)),
    );
    b.grid(
      sections.reverse(),
      () => colour,
      () => id,
      { kind: KIND.PAINT },
    );
    const [y, w, back, front, r] = rows.at(-1)!;
    b.box(2 * w - r, 0.008, front - back - r, colour, { pos: [0, y, (front + back) / 2], id, kind: KIND.PAINT });
  }
  b.box(1.69, 0.21, 4.29, black, { pos: [0, 0.31, 0] });
  shell(
    [
      [0.34, 0.83, -2.22, 2.19, 0.12],
      [0.49, 0.92, -2.32, 2.3, 0.07],
      [0.96, 0.93, -2.33, 2.27, 0.085],
      [1.07, 0.89, -2.3, 2.22, 0.09],
    ],
    enamel,
  );
  shell(
    [
      [1.06, 0.88, -2.26, 1.17, 0.09],
      [1.58, 0.766, -2.13, 0.74, 0.095],
    ],
    glass,
    nextId(),
  );
  shell(
    [
      [1.57, 0.81, -2.21, 0.82, 0.14],
      [1.62, 0.795, -2.2, 0.794, 0.155],
      [1.68, 0.68, -2.1, 0.72, 0.18],
    ],
    cream,
    nextId(),
  );
  b.box(1.39, 0.036, 1.08, lip, { pos: [0, 1.075, 1.645], id: body, kind: KIND.PAINT });
  for (const s of [-1, 1]) {
    // Doors, hand-grained inserts, chrome rub strip, mirrors, windshield posts.
    const x = 0.934 * s;
    b.box(0.022, 0.37, 4.29, wood, { pos: [x, 0.771, -0.032], kind: KIND.WOOD, axis: 2, id: body });
    for (const y of [0.588, 0.951]) rod([x, y, -2.19], [x, y, 2.12], 0.025, trim);
    for (const y of [0.725, 0.823]) rod([x * 1.012, y, -2.17], [x * 1.012, y, 2.09], 0.006, '#713318');
    rod([x, 1.013, -2.23], [x, 1.013, 2.18]);
    rod([x, 0.397, -2.25], [x, 0.397, 2.18], 0.025, sill);
    for (const z of [-1.11, -0.14, 1.05]) {
      rod([x * 1.016, 0.42, z], [x * 1.016, 1.042, z], 0.008, '#61271e');
      if (z < 0.5) {
        b.box(0.03, 0.048, 0.183, black, { pos: [0.961 * s, 0.885, z + 0.22], ...thin });
        rod([0.98 * s, 0.9, z + 0.14], [0.98 * s, 0.9, z + 0.3]);
      }
    }
    for (const [lo, hi] of [
      [-2.17, -2.02],
      [-1.1, -1.04],
      [-0.14, -0.19],
      [1.093, 0.668],
    ]) {
      rod([s * 0.865, 1.057, lo], [s * 0.766, 1.568, hi], 0.055, enamel);
      rod([s * 0.882, 1.077, lo + 0.039], [s * 0.78, 1.572, hi + 0.03], 0.012, chrome);
    }
    for (const z of [-1.85, -1.76, -0.79, 0.37])
      rod([0.864 * s, 1.2, z], [0.79 * s, 1.522, z + 0.231], 0.012, reflection);
    rod([0.805 * s, 1.58, -2.103], [0.805 * s, 1.58, 0.72]);
    rod([0.882 * s, 1.12, 0.9], [1.025 * s, 1.198, 0.867], 0.033);
    b.box(0.177, 0.127, 0.078, chrome, { pos: [1.073 * s, 1.222, 0.87] });
    b.box(0.143, 0.096, 0.015, reflection, { pos: [1.073 * s, 1.222, 0.829], ...thin });
    // Raised wheel lips, rubber, whitewall pinstripe and steel hub.
    for (const z of [-1.48, 1.51]) {
      const wheel: Triple = [0.88 * s, 0.338, z],
        rot: Triple = [0, 0, half];
      b.cyl(0.411, 0.411, 0.034, black, { pos: [0.953 * s, 0.36, z], rot }, 20);
      const lipPoints: Triple[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = (Math.PI * i) / 10;
        lipPoints.push([s * 0.967, 0.361 + Math.sin(a) * 0.414, z + Math.cos(a) * 0.414]);
      }
      b.tube(lipPoints, 0.037, enamel, { id: body, steps: 18 });
      b.tube(
        lipPoints.map(([x, y, z]): Triple => [x + s * 0.034, y, z]),
        0.012,
        chrome,
        { ...thin, steps: 18 },
      );
      b.cyl(0.337, 0.337, 0.224, black, { pos: wheel, rot }, 22);
      b.torus(0.246, 0.011, '#d2c19b', { pos: [0.996 * s, 0.338, z], rot: [0, half, 0], ...thin }, 18);
      b.cyl(0.199, 0.199, 0.034, '#66665e', { pos: [s, 0.338, z], rot }, 16);
      b.sphere(0.153, chrome, { pos: [1.024 * s, 0.338, z], scale: [0.29, 1, 1], kind: KIND.METAL });
      b.cyl(0.062, 0.062, 0.065, '#7b7770', { pos: [1.042 * s, 0.338, z], rot, ...thin }, 10);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        b.cyl(
          0.019,
          0.019,
          0.01,
          black,
          { pos: [1.021 * s, 0.338 + 0.171 * Math.cos(a), z + 0.171 * Math.sin(a)], rot, ...thin },
          6,
        );
      }
    }
    // Round headlights, amber indicators and the three-piece tail lamps.
    for (const x of [0.54, 0.76]) {
      b.cyl(0.103, 0.103, 0.042, chrome, { pos: [x * s, 0.811, 2.294], rot: [half, 0, 0] }, 14);
      b.cyl(0.085, 0.085, 0.018, cream, { pos: [x * s, 0.811, 2.32], rot: [half, 0, 0], glow: 0.15 }, 14);
    }
    b.box(0.18, 0.37, 0.058, chrome, { pos: [s * 0.781, 0.787, -2.32] });
    for (const [i, c] of ['#db4325', '#f9df9c', '#b62e1c'].entries())
      b.box(0.142, 0.088, 0.025, c, { pos: [s * 0.781, 0.683 + i * 0.111, -2.36], glow: 0.26, id: THIN });
    // Two padded crossbars, no canoe. Hooked feet clamp onto the rain gutters.
    rod([s * 0.705, 1.736, -1.924], [s * 0.705, 1.736, 0.49], 0.028);
    for (const z of [-1.68, 0.359]) {
      rod([s * 0.807, 1.594, z], [s * 0.709, 1.777, z], 0.043, black);
      b.box(0.105, 0.105, 0.143, '#595449', { pos: [s * 0.706, 1.773, z] });
      rod([0.72 * s, 1.802, z], [0.762 * s, 1.937, z], 0.032);
      b.beam([0.33 * s, 1.783, z], [0.596 * s, 1.783, z], 0.052, '#55483c');
    }
    b.box(1.89, 0.16, 0.159, chrome, { pos: [0, 0.463, s * 2.344], kind: KIND.METAL });
    b.box(1.79, 0.045, 0.028, black, { pos: [0, 0.459, s * 2.428], ...thin });
    b.box(0.374, 0.18, 0.039, '#e4d4a2', { pos: [0, 0.482, s * 2.451] });
  }
  for (const z of [-1.68, 0.359]) b.beam([-0.74, 1.783, z], [0.74, 1.783, z], 0.036, chrome);
  b.box(0.837, 0.26, 0.045, black, { pos: [0, 0.821, 2.284] });
  for (let i = 0; i < 5; i++) b.box(0.827, 0.014, 0.012, chrome, { pos: [0, 0.718 + i * 0.05, 2.311], ...thin });
  b.box(1.306, 0.346, 0.04, wood, { pos: [0, 0.775, -2.333], kind: KIND.WOOD, id: body });
  for (const y of [0.589, 0.956]) rod([-0.674, y, -2.356], [0.674, y, -2.356], 0.025, trim);
  b.box(0.252, 0.056, 0.048, chrome, { pos: [0, 0.895, -2.374] });
  rod([-0.756, 1.084, -2.262], [0.756, 1.084, -2.262]);
  for (const x of [-0.611, -0.49, 0.246]) rod([x, 1.194, -2.236], [x + 0.219, 1.541, -2.155], 0.017, reflection);
  b.stencil('KL 27', [0.131, 0.447, -2.478], [-1, 0, 0], [0, 1, 0], 0.076, glass);
  const mesh = b.mesh(cutawayMaterial);
  const { x, z } = WAGON;
  const rear = nearGroundAt(x, z - 1.48),
    front = nearGroundAt(x, z + 1.51);
  mesh.name = 'Kettle Lake · family wagon';
  mesh.position.set(x, (rear + front) / 2 + 0.005, z);
  mesh.rotation.set(
    Math.atan2(rear - front, 2.99),
    0,
    Math.atan2(nearGroundAt(x + 0.91, z) - nearGroundAt(x - 0.91, z), 1.82),
  );
  return mesh;
}
