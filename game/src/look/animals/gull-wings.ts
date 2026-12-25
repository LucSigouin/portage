import { Vector3 } from 'three';
import type { Builder } from '../b2/geo.js';
import { emitGrid, gridNormals, mixRgb, PAINTED, rgb } from './sculpt.ts';

// Stations in millimetres, shoulder to wrist to the end of the hand.
// The secondaries emerge from under the trailing edge of the elbow.
// The last station of the arm and first station of the hand coincide.
const stations = [
  [18, 225, -1, 59, 65],
  [52, 231, 4, 82, 62],
  [91, 241, -4, 82, 50],
  [149, 255, -22, 73, 33],
  [230, 262, -44, 63, 23],
  [285, 259, -57, 57, 17],
  [330, 256, -63, 51, 15],
  [393, 253, -61, 45, 13],
  [439, 249, -53, 38, 11],
  [494, 245, -42, 27, 8],
  [532, 243, -32, 13, 4],
  [548, 241, -26, 2, 1],
];

// The outermost two primaries carry the white mirrors of the adult.
// Stagger the vanes around the wrist so no straight hinge shows in flight.
const handTips = [
  [674, -3],
  [664, 13],
  [641, 28],
  [614, 44],
  [583, 58],
  [544, 72],
  [501, 81],
  [456, 91],
  [418, 101],
  [384, 104],
];

export function gullWing(b: Builder, side: number, hand: boolean, id: number, juvenile: boolean): void {
  const point = (x: number, y: number, z: number) => new Vector3((x * side) / 1000, y / 1000, z / 1000);
  const leading = (hand ? stations.slice(6) : stations.slice(0, 7)).map(([x, y, z, w, h]) =>
    Array.from({ length: 9 }, (_, i) => {
      const a = (side * Math.PI * i) / 4;
      // Fan around the root of the neck. Draw the leading shoulder
      // down into the chest and let the rear arc rise along the back.
      const root = Math.max(0, 1 - x / 195);
      const fore = Math.max(0, -Math.cos(a));
      const upper = Math.sin(a);
      return point(x + root * (24 * fore - 13 * upper),
        y + h * upper - 22 * root * fore, z + w * Math.cos(a) + 18 * root * upper);
    }),
  );
  const back = rgb(juvenile ? '#836950' : '#7895af');
  const breast = rgb(juvenile ? '#c2aa8e' : '#fff7e8');
  const sky = rgb(juvenile ? '#bc9c78' : '#bdd0dd');
  const tones = leading.map(row => row.map((p, j) => {
    const a = j * Math.PI / 4;
    const top = Math.sin(side * a);
    const glint = .42 - .26 * Math.cos(a) + .13 * Math.sin(p.x * 54 + p.z * 31);
    const saddle = Math.max(0, 1 - Math.abs(p.x) * 5);
    return mixRgb(breast, mixRgb(back, sky, glint - .26 * saddle), .68 + .81 * top);
  }));
  const grain = leading.map(row => row.map((p): [number, number] => [4.2 * p.x, 6 * (p.z + .28 * p.x * side)]));
  const normals = gridNormals(leading, true);
  if (!hand) {
    for (let i = 0; i < 3; i++) {
      leading[i].forEach((p,j) => {
        const flank = new Vector3(.74 * p.x, p.y - .207, .18 * p.z).normalize();
        normals[i][j].lerp(flank, [.97, .78, .48][i]).normalize();
      });
    }
  }
  emitGrid(b, leading, normals, tones, grain, id, PAINTED.FUR, b.rand());

  if (!hand) {
    // Sweep the scapulars back from the collar. At the inner edge
    // they follow the spine, then bend with the opening upper arm.
    for (let j = 0; j < 2; j++) {
      const blade = [
        [27, 290, -61, 9], [66, 298, -9, 36],
        [86, 280, 62, 29], [94, 245, 116, 4],
      ].map(([x,y,z,w], i) => [-1,0,1].map(q => {
        const k = q * side;
        return point(x + k*w + j*(11 + 13*i), y - (k*k*4 + k*2) - 4*j, z - k*w*.37 - j*11);
      }));
      const tint = blade.map((row,i) => row.map((_,k) => mixRgb(back, sky,
        [.04, .29, .48, .59][i] + (k === 1 ? .12 : -.02))));
      const grain = blade.map(row => row.map((p): [number,number] => [p.z * 5, p.x * 4.3]));
      emitGrid(b, blade, gridNormals(blade,false), tint, grain, id, PAINTED.FUR, b.rand());
    }
    // A soft panel under the armpit joins the bases of the
    // secondaries. Let its narrow outer edge sink under the wrist.
    const lining = [
      [43, 153, -51, 139, 39], [84, 162, -59, 163, 43],
      [117, 193, -69, 158, 37], [171, 218, -74, 152, 28],
      [245, 227, -73, 128, 17], [305, 231, -63, 105, 9],
    ].map(([x, y, z, length, lift]) => [0, .34, .71, 1].map(f => {
      const t = side < 0 ? 1 - f : f;
      return point(x + 17 * t, y + lift * (.36 - .5 * Math.sin(Math.PI * t) + .78*t), z + length*t);
    }));
    const down = rgb(juvenile ? '#b39b7e' : '#d3dfdf');
    const colour = lining.map(row => row.map((_,j) => mixRgb(breast, down, j === 1 || j === 2 ? .28 : .72)));
    const tex = lining.map(row => row.map((p): [number,number] => [p.z * 5, p.x * 4.3]));
    emitGrid(b, lining, gridNormals(lining, false), colour, tex, id, PAINTED.FUR, b.rand());
  }

  function vane(
    i: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    width: number,
    short: boolean,
  ) {
    // The shaft bows towards the tip and the lee vane is broader.
    const scale = width / Math.hypot(dx, dz);
    const mirror = hand && !juvenile && i < 2;
    const rows = short
      ? [
          [0, 0.43],
          [.53 + .07 * Math.sin(i), 1],
          [1, .178 + .053 * Math.sin(i * 2.59)],
        ]
      : [
          [0, 0.32],
          [0.39, 0.97],
          [mirror ? 0.76 + i * 0.036 : 0.65, 1],
          [mirror ? .875 : hand ? .846 : .891, .97],
          [hand ? .968 : .976, hand ? .61 : .78],
          [1, hand ? .239 : .369],
        ];
    const surface = rows.map(([t, w]) =>
      [-1, 0, 1].map((k) => {
        const d = k * side * w * scale * (k * side < 0 ? .87 : 1.11);
        const tip = Math.pow(t, 3);
        const rake = hand ? .016 * tip : .029 * tip;
        const arch = Math.sin(t * Math.PI);
        return point(
          x + t * dx + dz * d - dx * rake * k * side,
          y + t * dy + arch * 3.8 - 2.9 * w * Math.abs(k),
          z + t * dz - dx * d - dz * rake * k * side - arch * (hand ? 11 : 3),
        );
      }),
    );
    const seed = b.rand();
    if (short || !hand || i > 5) {
      // Graduate from shade under the preceding row to a silver edge.
      // Break up the line of light along the trailing row.
      const shade = short ? back : rgb(juvenile ? '#513c35' : '#91a6b6');
      const edge = short ? sky : rgb(juvenile ? '#d7b991' : '#fffae8');
      const tint = surface.map((row,j) => row.map((_,k) => {
        const sharp = short ? [.08,.46,.59] : [.03,.29,.31,.48,.81,1];
        const flick = .085 * Math.cos(i * 2.61 + j * .56);
        const light = k === 1 ? .13 : -.077;
        return mixRgb(shade, edge, sharp[j] + flick + light);
      }));
      const grain = surface.map((row,r) => row.map((_,j): [number,number] =>
        [rows[r][0] * Math.hypot(dx, dz) * .005, (j - 1) * rows[r][1] * width * .006]));
      emitGrid(b, surface, gridNormals(surface, false), tint, grain, id, PAINTED.FUR, seed);
      return;
    }
    b.grid(
      surface,
      (j, edge) => {
        if (juvenile) return j === 4 ? '#bcaa93' : i % 2 ? '#56423c' : '#63504a';
        if (j === 4 || (mirror && j === 2 && (i === 0 || edge === (side > 0 ? 0 : 1)))) return '#fff8e6';
        if (j >= Math.floor(i * .47)) return i % 2 ? '#263143' : '#172538';
        return edge ? '#e3e5df' : '#c7d4db';
      },
      () => id,
      {
        kind: PAINTED.FUR,
        tex: (r, j) => [rows[r][0] * Math.hypot(dx, dz) * .005,
          (j - 1) * rows[r][1] * width * .006, 0, seed],
      },
    );
  }

  for (let i = 0; i < 10; i++) {
    const f = i / 9;
    const x = hand ? 451 - 110 * f : 72 + 250 * f;
    const z = hand ? -57 + 43 * f : -13 - 26 * f;
    const y = hand ? 245 - 4 * f : 250 + Math.sin(f * Math.PI) * 9;
    const [u, v] = hand ? handTips[i] : [96 + 249 * f + 13 * Math.sin(f * 2.4), 142 + 9 * Math.sin(f * 5.71) - 28 * f + 2.21 * Math.sin(i * 2.31)];
    const drop = hand ? -8 - 10 * f : -6 - 10 * f;
    const w = hand ? 17.6 + 13 * f : 25.1 - 1.27 * f;
    vane(i, x, y, z, u - x, drop, v - z, w, false);
    vane(i, x, y + (hand ? 10 : 19 - 6 * f), z + 2, (u - x) * .62, drop * .51 - 4, (v - z) * (.647 + .069 * Math.sin(i * 3.78)), w * 1.05, true);
  }
}
