import type { LakePoint, LakePortage } from './lakes.ts';

export interface Reach extends LakePoint {
  angle: number;
}
export const reaches = [
  { x: -165, z: 1093, angle: 0.571, name: 'Spruce Riffle', rough: false },
  { x: -120, z: 405, angle: 2.678, name: 'Split Rock', rough: false },
  { x: -173, z: 4, angle: 0.303, name: 'Twin Chutes', rough: true },
  { x: -45, z: -747, angle: 2.627, name: 'Granite Narrows', rough: true },
] as const;

export const bypasses: LakePortage[] = [
  {
    id: 'twin-chutes',
    kind: 'portage',
    from: 'c-waist',
    to: 'c-braid-north',
    path: [
      { x: -246.1, z: -28.8 },
      { x: -251, z: -48 },
      { x: -232, z: -69 },
      { x: -195, z: -75 },
      { x: -165, z: -86 },
      { x: -150, z: -81 },
      { x: -143.7, z: -69.9 },
    ],
  },
  {
    id: 'granite-narrows',
    kind: 'portage',
    from: 'c-braid-north',
    to: 'c-head',
    path: [
      { x: 16.6, z: -754.3 },
      { x: 18, z: -772 },
      { x: -11, z: -787 },
      { x: -34, z: -805 },
      { x: -55, z: -820 },
      { x: -70.4, z: -803.7 },
    ],
  },
];

export function point(r: Reach, along: number, across: number) {
  const c = Math.cos(r.angle),
    s = Math.sin(r.angle);
  return { x: r.x + along * c + across * s, z: r.z - along * s + across * c };
}

export function relative(r: Reach, x: number, z: number) {
  const c = Math.cos(r.angle),
    s = Math.sin(r.angle);
  return { along: (x - r.x) * c - (z - r.z) * s, across: (x - r.x) * s + (z - r.z) * c };
}

export const eddy = { x: 445, z: 847 };
export const windGap = { x: 251, z: 449, angle: 2.774 };
export const shoal = { x: -362, z: 406, angle: 0 };
export const timber = { x: 460, z: -260, angle: 1.842 };
export const overhang = { x: -507, z: 94, angle: 1.204 };
export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function sandHeight(x: number, z: number) {
  if (Math.abs(x - shoal.x) > 24 || Math.abs(z - shoal.z) > 24) return -Infinity;
  const { along, across } = relative(shoal, x, z);
  return 0.34 - 0.65 * ((along / 7) ** 2 + (across / 18) ** 2);
}

// Each outcrop is shared by the ink drawing, walker and hull. Leave a deep slot down the middle.
export interface Rock extends LakePoint {
  radius: number;
  height: number;
}
export const banks = reaches.map((r, index) => {
  const rocks: Rock[] = [];
  const add = (a: number, b: number, radius: number, height: number) =>
    rocks.push({ ...point(r, a, b), radius, height });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const radius = 1.1 + ((i * 17 + side * 7 + index * 3 + 12) % 5) * 0.42;
      add(
        -23 + i * 10 + (side + 1) * 2,
        side * ((r.rough ? 11 : 8) + ((i * 7 + side * 4 + index + 9) % 5) * 3.7),
        radius,
        radius * 0.78,
      );
    }
    if (r.rough) {
      for (let i = -2; i <= 2; i++)
        add(
          10 * i,
          side * (20 + Math.abs(i) * 2),
          6.4,
          index === 3 ? 14 - i * i * 2 + side * 1.5 : 3 + Math.cos(i * 4),
        );
      for (let j = 0; j < (index === 3 ? 2 : 4); j++) add(-3 + j * 2, side * (30 + 9 * j), 6, 3 + (j % 2) * 2);
    }
  }
  return rocks;
});

export function logPosition(t: number) {
  return point(timber, 17 * Math.sin(t * 0.043), 11 * Math.sin(t * 0.087));
}

export function roar(x: number, z: number) {
  let level = 0;
  for (const r of reaches) level = Math.max(level, clamp01((85 - Math.hypot(x - r.x, z - r.z)) / 58));
  return level;
}

export const granite = { x: -196, z: 1045, angle: 0.571 };
export const birch = { x: -470, z: 1195, angle: 0.549 };
export const burn = { x: 483, z: 876, angle: 0.927 + Math.PI };
export const marsh = { x: -68, z: 707, angle: 1.012 };
export const cedar = { x: 219, z: 543, angle: 2.774 };
export const snag = { x: 426, z: -250, angle: 1.842 };
export const trestle = { x: -433, z: -961, angle: 2.034 };
export const chimney = { x: 80, z: 6, angle: Math.PI - 0.083 };
export const chute = { x: 529, z: 569, angle: 1.837 + Math.PI };
export const tower = { x: -244, z: -1055, angle: 2.034 + Math.PI };
export const field = { x: -376, z: 1348, angle: Math.PI + 0.549 };

export const creek = { x: -140, z: 445, angle: 2.678 };
// Shore-side collision limits. The rows run parallel to the bank except for the slide and pilings.
function line(r: Reach, x: number, z: number, dx: number, dz: number, count: number, radius: number) {
  return Array.from({ length: count }, (_, i) => ({ ...point(r, x + i * dx, z + i * dz), radius }));
}
export const obstacles = [
  { r: granite, parts: [...line(granite, -25, -1, 5, 0, 11, 5.1), ...line(granite, -25, 4.6, 5, 0, 11, 2.5)] },
  { r: creek, parts: line(creek, -20, 2.9, 4, 0, 11, 6.25) },
  { r: field, parts: line(field, -13, 4.5, 4, 0, 8, 6.4) },
  { r: cedar, parts: line(cedar, -4, 1.5, 2, 0, 5, 2.4) },
  { r: chimney, parts: line(chimney, -1, -2, 1, 0, 3, 1.1) },
  {
    r: chute,
    parts: [
      ...line(chute, 0, -4, 0, 2, 7, 2.3),
      ...line(chute, -5.5, 0, 0, 1.4, 13, 0.5),
      ...line(chute, 5, 0, 2, 0, 2, 1.8),
    ],
  },
  { r: trestle, parts: line(trestle, -18, 0.5, 6, 0, 7, 2.65) },
  { r: marsh, parts: line(marsh, -5, 3, 2, 0, 4, 1.65) },
];
