import * as THREE from 'three';
import { BOLT, BRASS, GLASS, KIND, PAL, PAPER, STEEL, THIN, hullOf, only, partBuilder, rig } from './kit.ts';
import type { AttachmentBuilder, Triple } from './kit.ts';

type Board = ReturnType<typeof partBuilder>;
type Mark = [number, number];
type Locate = (u: number, v: number, lift?: number) => Triple;
type Ink = { points: Mark[]; colour: string; height: number };
const binding = { id: THIN, kind: KIND.PLAIN, flat: true };
const metal = { kind: KIND.METAL };
const sepia = '#795736';

/** The map table: a chart board across the rails, the lens on its arm, the lodestone hung over a bearing ring. */
export const mapTablePart: AttachmentBuilder = (context) => {
  const b = partBuilder(context, 116);
  const hull = hullOf(context);
  const [, y] = context.mount;
  // Only a narrow chart strip fits between the kneeler's back and stern hands
  // on the ribbed hull. Fold the lens and bearing ring close to its centre.
  const compact = context.hullTier === 2;
  const end = hull.seat(0) - (compact ? 0.515 : 0.64);
  const from = compact ? end - 0.126 : Math.min(Math.max(hull.seat(2) + 0.25, end - 0.34), end - 0.24);
  const depth = end - from;
  const z = from + depth / 2;
  const half = hull.halfBeam(z) + 0.03;
  b.box(half * 2, 0.028, depth, PAL.woodLight, { pos: [0, y, z], kind: KIND.WOOD, axis: 0 });
  for (const side of [-1, 1]) {
    // Two short saddles sit on the round gunwale. Follow its sheer and
    // taper at each bolt instead of extending one block through the rail.
    for (const endSign of [-1, 1]) {
      const station = z + endSign * (depth / 2 - (compact ? 0.029 : 0.044));
      const x = side * (hull.halfBeam(station) - 0.014);
      const seat = hull.gunwale(station) + 0.034;
      const height = Math.max(0.004, y - 0.014 - seat);
      b.box(0.048, height, 0.043, PAL.woodDark, { pos: [x, seat + height / 2, station] });
      b.box(0.043, 0.006, 0.042, BRASS, { pos: [side * (half - 0.046), y + 0.017, station], kind: KIND.METAL });
      b.bolt(side * (half - 0.046), y + 0.022, station, BOLT, 0.013);
      b.box(0.006, 0.049, 0.035, '#a16c35', { pos: [side * (half + 0.001), y + 0.01, station], kind: KIND.METAL });
      b.sphere(0.006, '#ffe196', { pos: [side * (half + 0.004), y + 0.006, station], kind: KIND.METAL }, 6);
    }
    b.box(0.021, 0.021, depth, PAL.woodDark, { pos: [side * (half - 0.01), y + 0.024, z] });
    b.box(0.013, 0.004, depth, BRASS, { pos: [side * (half - 0.011), y + 0.036, z], kind: KIND.METAL });
  }
  b.box(half * 2 - 0.042, 0.024, 0.015, PAL.wood, { pos: [0, y + 0.026, from + 0.0075] });
  b.box(half * 2 - 0.042, 0.005, 0.009, PAL.woodLight, { pos: [0, y + 0.04, from + 0.0075] });
  b.box(half * 2, 0.011, 0.005, PAL.woodDark, { pos: [0, y - 0.005, end] });
  // the chart: paper, a coast inked on it, islands in wash, the course in red
  // A folded strip for the ribbed boat, a full sheet on the longer
  // hull. Use one frame for the paper and ink, even on the narrow strip.
  const top = y + 0.022;
  const chartWidth = Math.min(compact ? 0.536 : 0.59, half * 2 - 0.31);
  const chartDepth = depth - (compact ? 0.038 : 0.052);
  const on = (u: number, v: number, lift = 0): Triple => [
    (u - 0.5) * chartWidth,
    top + 0.004 + lift,
    z + 0.01 + (v - 0.5) * chartDepth,
  ];
  b.box(chartWidth + 0.025, 0.006, chartDepth + 0.008, '#784b32', { ...binding, pos: on(0.5, 0.5, -0.009) });
  b.box(chartWidth + 0.008, 0.003, chartDepth + 0.004, '#d6af75', { ...binding, pos: on(0.5, 0.5, -0.005) });
  const chart = b.box(chartWidth, 0.004, chartDepth, PAPER, { pos: on(0.5, 0.5, -0.0025), flat: true });
  const inks = paintChart(b, chart, chartWidth, chartDepth, compact, on);
  magnifier(b, half, y, end, compact, on, inks);
  bearingDial(b, half, y, z, compact);
  // Fold the dividers in along the short sheet. Both needles and
  // the hinge rest on the paper, clear of the glass and bearing dial.
  const hinge = on(0.42, 0.82, 0.005);
  const range = compact ? 0.046 : 0.087;
  for (const side of [-1, 1]) {
    const shoulder: Triple = [hinge[0] + side * 0.024, hinge[1], hinge[2] - range * 0.61];
    const point: Triple = [hinge[0] + side * 0.039, top + 0.004, hinge[2] - range];
    b.beam(hinge, shoulder, 0.0055, BRASS, { ...metal, r2: 0.004 }, 6);
    b.beam(shoulder, point, 0.004, STEEL, { ...metal, r2: 0.0008 }, 6);
  }
  const screw = b.cyl(0.011, 0.011, 0.01, '#8e572b', { ...metal, pos: hinge }, 12);
  b.cyl(0.006, 0.006, 0.004, '#edc166', { ...metal, pos: on(0.42, 0.82, 0.011), id: screw }, 8);
  return only(b.mesh());
};

function paintChart(b: Board, chart: number, chartWidth: number, chartDepth: number, compact: boolean, on: Locate): Ink[] {
  // Flat washes share the sheet's ink ID. Keep the shoreline fine even
  // when the compact chart is concertina-folded to a third of its height.
  const inks: Ink[] = [];
  const wash = (points: Mark[], colour: string, height: number): void => {
    inks.push({ points, colour, height });
    const outline = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u * chartWidth, -v * chartDepth)));
    const shape = new THREE.ShapeGeometry(outline);
    b.add(shape, colour, { ...binding, id: chart, pos: on(0, 0, height), rot: [-Math.PI / 2, 0, 0] });
    shape.dispose();
  };
  const bank: Mark[] = [
    [0.025, 0.27],
    [0.09, 0.21],
    [0.11, 0.28],
    [0.16, 0.24],
    [0.205, 0.32],
    [0.247, 0.31],
    [0.26, 0.37],
    [0.29, 0.33],
    [0.32, 0.21],
    [0.39, 0.17],
    [0.444, 0.26],
    [0.407, 0.29],
    [0.44, 0.37],
    [0.505, 0.36],
    [0.529, 0.29],
    [0.57, 0.265],
    [0.626, 0.14],
    [0.704, 0.22],
    [0.714, 0.31],
    [0.75, 0.36],
    [0.841, 0.19],
    [0.86, 0.235],
    [0.922, 0.22],
    [0.975, 0.32],
  ];
  // Round off the points of land. Subdivide each corner along the two
  // adjoining stretches so the outline follows the same inlets as the wash.
  const coast: Mark[] = [bank[0]];
  for (let i = 1; i < bank.length - 1; i++) {
    const [u, v] = bank[i];
    for (const [x, y] of [bank[i - 1], bank[i + 1]]) {
      coast.push([u + (x - u) * 0.22, v + (y - v) * 0.22]);
    }
  }
  coast.push(bank[bank.length - 1]);
  const shore: Mark[] = [[0.025, 0.05], ...coast, [0.975, 0.05]];
  wash(
    [
      [0.025, 0.05],
      [0.025, 0.95],
      [0.975, 0.95],
      [0.975, 0.05],
    ],
    '#a0c9cb',
    0.0002,
  );
  wash(
    shore.map(([u, v]) => [u, v + 0.049]),
    '#dbe2cb',
    0.0006,
  );
  wash(shore, '#caca92', 0.0011);
  const inkWidth = compact ? 0.034 : 0.015;
  const lower = coast.map(([u, v]): Mark => [u, v + inkWidth]);
  const upper = coast.map(([u, v]): Mark => [u, v - inkWidth * 0.64]);
  wash([...lower, ...upper.reverse()], '#415b55', 0.0017);
  wash(
    [
      [0.025, 0.94],
      [0.14, 0.8],
      [0.16, 0.82],
      [0.23, 0.69],
      [0.31, 0.73],
      [0.35, 0.82],
      [0.47, 0.91],
      [0.56, 0.83],
      [0.575, 0.76],
      [0.67, 0.83],
      [0.71, 0.89],
      [0.83, 0.87],
      [0.9, 0.71],
      [0.975, 0.68],
      [0.975, 0.95],
      [0.025, 0.95],
    ],
    '#a3b385',
    0.001,
  );
  // The red passage threads the narrows, staying in open water.
  const islands: Mark[][] = [
    [
      [0.28, 0.48],
      [0.31, 0.39],
      [0.335, 0.33],
      [0.376, 0.38],
      [0.35, 0.41],
      [0.335, 0.47],
    ],
    [
      [0.444, 0.64],
      [0.465, 0.62],
      [0.49, 0.68],
      [0.46, 0.71],
    ],
    [
      [0.54, 0.505],
      [0.56, 0.45],
      [0.618, 0.36],
      [0.65, 0.38],
      [0.625, 0.49],
      [0.6, 0.47],
      [0.594, 0.52],
      [0.575, 0.565],
    ],
    [
      [0.69, 0.64],
      [0.75, 0.69],
      [0.733, 0.75],
      [0.67, 0.715],
    ],
    [
      [0.818, 0.4],
      [0.856, 0.37],
      [0.88, 0.295],
      [0.888, 0.412],
      [0.852, 0.46],
    ],
  ];
  for (const isle of islands) {
    const u = isle.reduce((sum, p) => sum + p[0], 0) / isle.length;
    const v = isle.reduce((sum, p) => sum + p[1], 0) / isle.length;
    const outline = (scale: number): Mark[] => isle.map(([x, y]) => [u + (x - u) * scale, v + (y - v) * scale]);
    wash(outline(1.21), '#efdfa6', 0.0013);
    wash(isle, '#456354', 0.0018);
    wash(outline(0.71), PAL.sage, 0.0023);
  }
  const passage: Mark[] = [
    [0.105, 0.73],
    [0.17, 0.611],
    [0.24, 0.564],
    [0.312, 0.602],
    [0.387, 0.565],
    [0.439, 0.491],
    [0.506, 0.537],
    [0.55, 0.619],
    [0.62, 0.615],
    [0.673, 0.53],
    [0.735, 0.481],
    [0.803, 0.563],
    [0.88, 0.531],
    [0.918, 0.48],
  ];
  for (let i = 1; i < passage.length; i++) {
    const [u, v] = passage[i - 1];
    const [x, w] = passage[i];
    const r = compact ? 0.031 : 0.013;
    const a = 0.25 * (u - x);
    wash(
      [
        [u, v - r],
        [u, v + r],
        [x + a, w + 0.24 * (v - w) + r * 0.62],
        [x + a, w + 0.24 * (v - w) - r * 0.62],
      ],
      '#ad311e',
      0.003,
    );
  }
  for (const k of [0, 7, 13]) {
    const pin = on(...passage[k], 0.003);
    b.cyl(0.007, 0.006, 0.002, '#ae381f', { ...binding, pos: pin }, 10);
  }
  // Hand-drawn scale and hachures on the dry side. The smaller chart
  // keeps just the graduation marks and the headlands.
  const rule = (u: number, v: number, w: number, d: number, colour: string): void =>
    wash(
      [
        [u, v],
        [u + w, v],
        [u + w, v + d],
        [u, v + d],
      ],
      colour,
      0.0027,
    );
  for (const u of [0.02, 0.975]) rule(u, 0.044, 0.005, 0.908, sepia);
  for (const v of [0.044, 0.95]) rule(0.02, v, 0.96, 0.008, sepia);
  for (let i = 1; i <= 18; i++) {
    const u = i * 0.05;
    rule(u, 0.05, 0.004, i % 5 ? 0.023 : 0.054, sepia);
  }
  if (!compact) {
    for (const [u, v] of [
      [0.13, 0.155],
      [0.16, 0.18],
      [0.19, 0.151],
      [0.244, 0.214],
      [0.29, 0.22],
      [0.477, 0.21],
      [0.51, 0.157],
      [0.73, 0.195],
      [0.817, 0.84],
      [0.219, 0.845],
      [0.264, 0.83],
    ]) {
      // Tops, trunk and a side of shade on each little survey tree.
      const h = 0.033 + 0.045 * Math.abs(Math.cos(63 * u));
      const w = 0.009 + 0.006 * Math.sin(24 * v) ** 2;
      const lean = 0.004 * Math.sin(47 * u);
      wash(
        [
          [u - w, v + 0.012],
          [u - w * 0.36, v + h * 0.57],
          [u - w * 0.58, v + h * 0.53],
          [u + lean, v + h],
          [u + w * 0.78, v + h * 0.43],
          [u + w * 0.48, v + h * 0.49],
          [u + w, v + 0.012],
        ],
        '#526345',
        0.0024,
      );
      wash(
        [
          [u + lean, v + h],
          [u, v + 0.014],
          [u + w * 0.82, v + 0.017],
        ],
        '#849052',
        0.00265,
      );
      rule(u - 0.002, v - 0.008, 0.004, 0.022, sepia);
    }
    // Shallows follow the bend on the landward side of the course.
    for (const [u, v] of [
      [0.147, 0.374],
      [0.161, 0.413],
      [0.172, 0.376],
      [0.18, 0.436],
      [0.197, 0.414],
      [0.206, 0.49],
      [0.684, 0.386],
      [0.703, 0.421],
      [0.724, 0.416],
      [0.825, 0.664],
      [0.845, 0.69],
      [0.836, 0.726],
    ]) {
      wash(
        [
          [u - 0.003, v],
          [u, v + 0.011],
          [u + 0.005, v],
          [u + 0.001, v - 0.008],
        ],
        '#577d78',
        0.002,
      );
    }
    for (let i = 0; i < 6; i++) rule(0.124 + 0.027 * i, 0.891, 0.027, 0.029, i % 2 ? '#f8efcc' : sepia);
    for (const [u, v] of [
      [0.23, 0.53],
      [0.333, 0.67],
      [0.42, 0.54],
      [0.618, 0.57],
      [0.775, 0.48],
      [0.819, 0.496],
    ]) {
      wash(
        [
          [u, v],
          [u + 0.042, v - 0.013],
          [u + 0.019, v + 0.012],
        ],
        '#e6e9ce',
        0.001,
      );
    }
  }
  // A few scuffs along the old folds catch the light over water.
  for (const [u, v] of [
    [0.35, 0.12],
    [0.35, 0.56],
    [0.67, 0.37],
    [0.67, 0.66],
  ]) {
    wash(
      [
        [u, v],
        [u + 0.002, v + 0.21],
        [u + 0.006, v + 0.03],
      ],
      '#eaddb6',
      0.0025,
    );
    wash(
      [
        [u - 0.003, v],
        [u, v + 0.17],
        [u + 0.001, v + 0.02],
      ],
      '#8d9080',
      0.0025,
    );
  }
  return inks;
}

function magnifier(b: Board, half: number, y: number, end: number, compact: boolean, on: Locate, inks: Ink[]): void {
  // the lens on a jointed brass arm, over the chart
  const foot: Triple = [half - 0.13, y + 0.014, end - 0.06];
  const pivot = b.cyl(0.027, 0.031, 0.012, '#784932', { ...metal, pos: [foot[0], foot[1] + 0.006, foot[2]] }, 16);
  b.cyl(0.013, 0.022, 0.031, BRASS, { ...metal, pos: [foot[0], foot[1] + 0.025, foot[2]], id: pivot }, 16);
  const elbow: Triple = [foot[0] - 0.02, foot[1] + 0.13, foot[2] - 0.02];
  const [focusX, , focusZ] = on(0.781, 0.531);
  const eye: Triple = [focusX, foot[1] + 0.1, focusZ];
  const socket: Triple = [eye[0] + 0.064, eye[1] + 0.003, eye[2] + (compact ? 0.002 : 0.012)];
  b.beam(foot, elbow, 0.008, BRASS, { ...metal, r2: 0.006 }, 9);
  b.beam(elbow, socket, 0.008, '#91612c', { ...metal, r2: 0.0055 }, 8);
  b.beam([elbow[0], elbow[1] + 0.004, elbow[2]], [socket[0], socket[1] + 0.004, socket[2]], 0.004, '#f6d779', metal, 6);
  for (const point of [elbow, socket]) {
    const [x, py, pz] = point;
    const joint = b.cyl(0.015, 0.015, 0.022, BRASS, { ...metal, pos: point, rot: [Math.PI / 2, 0, 0] }, 12);
    for (const side of [-1, 1]) {
      b.cyl(0.008, 0.008, 0.005, STEEL, { ...metal, id: joint, pos: [x, py, pz + side * 0.012], rot: [Math.PI / 2, 0, 0] }, 6);
    }
  }
  // A turned brass bezel, dark recess and curved blue-green glass.
  const bezel = b.cyl(0.056, 0.054, 0.018, '#805126', { pos: eye, kind: KIND.METAL }, 32);
  const bezelTop: Triple = [eye[0], eye[1] + 0.009, eye[2]];
  const brasswork = { kind: KIND.METAL, id: bezel };
  b.torus(0.052, 0.0055, BRASS, { pos: bezelTop, rot: [Math.PI / 2, 0, 0], ...brasswork }, 32);
  b.torus(0.055, 0.0025, '#ffe097', { pos: eye, rot: [Math.PI / 2, 0, 0], ...brasswork }, 32, 4);
  b.cyl(0.048, 0.048, 0.003, '#314b4a', { ...binding, id: bezel, pos: bezelTop }, 32);
  const glass: Triple = [eye[0], eye[1] + 0.011, eye[2]];
  b.sphere(0.045, '#77b5b5', { ...binding, pos: glass, id: bezel, scale: [1, 0.117, 1], glow: 0.08 }, 22);
  // Project the actual ink below the lens into its bezel at 1.7×.
  // Clip in the plane of the glass just once as the fitting is built.
  // This keeps the optical detail within the single opaque hull draw.
  for (const { points, colour, height } of inks) {
    let polygon = points.map(([u, v]) => {
      const [x, , pz] = on(u, v);
      return new THREE.Vector2(x - eye[0], eye[2] - pz).multiplyScalar(1.7);
    });
    for (let i = 0; i < 24 && polygon.length >= 3; i++) {
      const a = (i * Math.PI) / 12;
      const n = new THREE.Vector2(Math.cos(a), Math.sin(a));
      const inside: THREE.Vector2[] = [];
      let tail = polygon[polygon.length - 1];
      for (const head of polygon) {
        const start = tail.dot(n) - 0.041;
        const stop = head.dot(n) - 0.041;
        if (start < 0 !== stop < 0) inside.push(tail.clone().lerp(head, start / (start - stop)));
        if (stop < 0) inside.push(head);
        tail = head;
      }
      polygon = inside;
    }
    if (polygon.length < 3) continue;
    const image = new THREE.ShapeGeometry(new THREE.Shape(polygon));
    const tint = new THREE.Color(colour).lerp(new THREE.Color('#bde6e4'), 0.23);
    b.add(image, '#' + tint.getHexString(), {
      ...binding,
      id: bezel,
      glow: 0.12,
      pos: [glass[0], glass[1] + 0.006 + height, glass[2]],
      rot: [-Math.PI / 2, 0, 0],
    });
    image.dispose();
  }
  // Specular crescents ride just above the lens surface.
  for (const [start, span, r, tint] of [
    [0.78, 1.24, 0.036, '#fffbdb'],
    [4.7, 0.82, 0.039, GLASS],
  ] as const) {
    const sweep: Triple[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = start + (span * i) / 8;
      sweep.push([glass[0] + r * Math.cos(a), glass[1] + 0.009, glass[2] + r * Math.sin(a)]);
    }
    b.tube(sweep, 0.0026, tint, { ...binding, id: bezel, glow: 0.28, steps: 10 }, 4);
  }
}

function bearingDial(b: Board, half: number, y: number, z: number, compact: boolean): void {
  // the lodestone on a thread from a little gallows, over a ring of bearings
  // Keep the ring away from the paper and wholly on the rail, even
  // on the narrow strip. Leave the two end bolts and the lip clear.
  const radius = compact ? 0.038 : 0.059;
  const centre: Triple = [-(half - 0.14), y + 0.017, z + 0.009];
  const [cx, cy, cz] = centre;
  const post: Triple = [cx - radius - 0.019, y + 0.014, cz - 0.024];
  const dial = b.cyl(radius, radius + 0.004, 0.007, '#52372b', { pos: centre, kind: KIND.WOOD }, 32);
  b.cyl(radius * 0.96, radius * 0.96, 0.003, PAPER, { ...binding, id: dial, pos: [cx, cy + 0.005, cz] }, 32);
  b.torus(radius * 0.96, 0.0035, BRASS, { ...metal, id: dial, pos: [cx, cy + 0.006, cz], rot: [Math.PI / 2, 0, 0] }, 32);
  const bearing = (a: number, r: number): Triple => [cx + r * radius * Math.sin(a), cy + 0.007, cz - r * radius * Math.cos(a)];
  // Split each point of the compass rose into two colours. Both halves
  // meet at the same ridge and appear on a single face of the dial.
  const petal = (a: number, span: number, reach: number, colour: string): void => {
    const face = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(...bearing(a, 0)),
      new THREE.Vector3(...bearing(a + span, 0.24)),
      new THREE.Vector3(...bearing(a, reach)),
    ]);
    face.setIndex(span > 0 ? [0, 1, 2] : [0, 2, 1]);
    face.computeVertexNormals();
    b.add(face, colour, { ...binding, id: dial });
    face.dispose();
  };
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const reach = i === 0 ? 0.88 : i % 2 ? 0.56 : 0.77;
    petal(a, Math.PI / 8, reach, i === 0 ? '#af351f' : i % 2 ? '#935f32' : '#243c49');
    petal(a, -Math.PI / 8, reach, i === 0 ? '#e88554' : i % 2 ? '#d5ad60' : '#6d9995');
    for (let j = 1; j < 4; j++) {
      const tick = a + (Math.PI * j) / 16;
      b.beam(bearing(tick, j === 2 ? 0.75 : 0.808), bearing(tick, 0.88), 0.001, sepia, { ...binding, id: dial }, 3);
    }
  }
  const arm: Triple = [cx, post[1] + 0.165, cz];
  b.beam(post, [post[0], post[1] + 0.17, post[2]], 0.009, PAL.woodDark, {}, 6);
  b.beam([post[0], arm[1], post[2]], arm, 0.007, PAL.woodDark, {}, 6);
  const stone: Triple = [cx, cy + 0.044, cz];
  // Hand-rubbed highlights catch the sun on short arcs of both rims.
  for (const [start, arc] of [
    [0.29, 0.99],
    [2.7, 0.52],
    [4.1, 0.31],
  ]) {
    const glint: Triple[] = [];
    for (let k = 0; k <= 6; k++) {
      const p = bearing(start + (arc * k) / 6, 0.96);
      p[1] += 0.0025;
      glint.push(p);
    }
    b.tube(glint, 0.0013, '#fff3b0', { ...binding, id: dial, glow: 0.22, steps: 7 }, 4);
  }
  // Braced walnut arm with a brass ferrule and suspension eye.
  const head: Triple = [post[0], arm[1], post[2]];
  const collar = b.cyl(0.014, 0.015, 0.014, BRASS, { ...metal, pos: head }, 12);
  b.cyl(0.011, 0.013, 0.004, '#ffdc7b', { ...metal, pos: [head[0], head[1] + 0.008, head[2]], id: collar }, 14);
  b.cyl(0.006, 0.007, 0.004, '#543323', { ...metal, pos: [head[0], head[1] + 0.012, head[2]], id: collar }, 8);
  b.cyl(0.012, 0.017, 0.024, BRASS, { ...metal, pos: [post[0], post[1] + 0.012, post[2]], id: collar }, 12);
  b.beam([post[0], arm[1] - 0.052, post[2]], [(post[0] + cx) * 0.5, arm[1], (post[2] + cz) * 0.5], 0.005, BRASS, metal, 6);
  b.torus(0.006, 0.0019, BRASS, { ...metal, pos: [cx, arm[1] - 0.009, cz] }, 10, 4);
  b.sphere(0.008, BRASS, { ...metal, pos: arm }, 8);
  rig(b, [cx, arm[1] - 0.014, cz], [cx, stone[1] + 0.011, cz], 0.0025);
  const lode = b.sphere(
    0.023,
    '#3d3f47',
    { pos: stone, scale: [0.34, 0.4, compact ? 1.11 : 1.49], rot: [0, 0.5, 0], kind: KIND.STONE },
    10,
  );
  b.cyl(0.004, 0.006, 0.004, BRASS, { ...metal, pos: [cx, stone[1] + 0.011, cz] }, 10);
  b.torus(0.009, 0.0017, BRASS, { pos: stone, scale: [1, 1.12, 1], rot: [0, 0.5, 0], ...metal }, 14, 4);
  const tip = compact ? 0.025 : 0.035;
  b.sphere(0.0056, PAL.rust, { pos: [cx - 0.48 * tip, stone[1], cz - 0.88 * tip], id: lode, flat: true, kind: KIND.PLAIN }, 7);
}
