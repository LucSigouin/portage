import * as THREE from 'three';
import {
  banks,
  bypasses,
  eddy,
  logPosition,
  overhang,
  point,
  reaches,
  timber,
  windGap,
} from '../data/river.ts';
import { GATE } from '../data/gate.ts';
import type { Reach } from '../data/river.ts';
import { terrainHeight } from '../sim/world.ts';
import type { GameState } from '../sim/types.ts';
import { Brush } from './art/brush.ts';
import { KIND } from './b2/detail.js';
import { timber as log, clump } from './art/places/woodland.js';
import { crag, tuft } from './art/shore.js';
import { pine as drawPine, distantTree } from './art/nature.js';
import { spruce } from './b2/flora.js';
import { THIN } from './b2/geo.js';
import { mistMaterial } from './b2/palette.js';

export type Animate = (t: number, state: GameState) => void;
export type Scene = { group: THREE.Group; animate: Animate[] };
export type Site = Reach & { name: string; draw: (s: Scene) => void; range?: number };
export function site(name: string, r: Reach, draw: Site['draw'], range?: number): Site {
  return { ...r, name, draw, range };
}
export function part(s: Scene, draw: (b: Brush) => void, seed = 57, mist = false) {
  const b = new Brush(seed);
  draw(b);
  const m = b.mesh(mist ? mistMaterial : undefined);
  s.group.add(m);
  return m;
}
export function floor(r: Reach, a: number, b: number) {
  const p = point(r, a, b);
  return terrainHeight(p.x, p.z);
}
// The same mica, seams and warm top planes as the quarry and shore drawings.
const shades = ['#686875', '#a49080', '#998882', '#756970', '#61606a', '#b59c83'];
export function rock(b: Brush, x: number, z: number, r: number, h: number, y = 0) {
  const a = b.rand,
    turn = (a() - 0.5) * 1.1,
    tilt = (a() - 0.52) * 0.32;
  const stone = () => shades[Math.floor(a() * shades.length)];
  const depth = Math.min(0.65, h * 0.31 + 0.17);
  if (r < 3 || h < 2.3) {
    crag(
      b,
      [x, y - depth, z],
      r * 0.98,
      h + depth,
      r * 0.79,
      turn,
      stone(),
      tilt,
      h > 1 && a() < 0.13 ? 1 : 0,
      a() < 0.22,
    );
    if (r > 0.85)
      crag(
        b,
        [x + r * 0.42, y - depth, z + r * 0.48],
        r * 0.63,
        h * 0.43 + depth,
        r * 0.53,
        turn + 0.23,
        stone(),
        -0.08,
      );
    return;
  }
  // A buttress of layered stone with broken ledges, all sharing the same dip.
  const split = 0.38 + a() * 0.23;
  crag(b, [x, y - depth, z], r, h * split + depth, r * 0.96, turn, stone(), tilt, 0, a() < 0.19);
  crag(
    b,
    [x - r * 0.08, y + h * (split - 0.19), z - 0.15 * r],
    r * 0.92,
    h * (1.19 - split),
    r * 0.83,
    turn + 0.09,
    stone(),
    tilt,
    0,
    a() < 0.19,
  );
  for (let i = -1; i <= 1; i++) {
    const w = r * (0.32 + a() * 0.17),
      rise = h * (0.12 + a() * 0.51);
    const xx = x + i * r * 0.62,
      zz = z + (0.65 - 0.15 * Math.abs(i)) * r;
    crag(
      b,
      [xx, y - depth, zz],
      w,
      rise + depth,
      w * 0.87,
      turn + a() * 0.5,
      stone(),
      tilt,
      i === 0 && a() < 0.4 ? 2 : 0,
      a() < 0.14,
    );
    if (h > 4) for (let j = 0; j < 3; j++) tuft(b, [xx + (a() - 0.5) * w, y + rise - 0.04, zz], 1.5 + a() * 2, a() * 6);
  }
}
export function pine(b: Brush, x: number, y: number, z: number, h: number, lean = 0) {
  const old = b.root;
  const scale = h / 8.4,
    mat = new THREE.Matrix4().makeShear(0, 0, lean / h, 0, 0, 0);
  mat.multiply(new THREE.Matrix4().makeRotationY(b.rand() * 2.8 - 0.7));
  mat.scale(new THREE.Vector3(scale * 0.85, scale, scale * 0.85));
  mat.setPosition(x, y - 0.23, z);
  b.root = mat;
  if (h >= 9) drawPine(b);
  else {
    mat.scale(new THREE.Vector3(0.76, 0.76, 0.76));
    distantTree(b, 'pine', 0);
  }
  b.root = old;
}

export function foam(b: Brush, x: number, y: number, z: number, r: number) {
  b.sphere(
    1,
    b.rand() < 0.28 ? '#95d8d5' : '#effff1',
    {
      pos: [x, y, z],
      scale: [r, 0.022 + r * 0.025, r * (0.085 + 0.11 * b.rand())],
      rot: [0, b.rand() * 0.38 - 0.19, 0],
      id: THIN,
      glow: 0.36,
      kind: KIND.POND,
    },
    5,
  );
}

function rapid(s: Scene, index: number) {
  const r = reaches[index];
  part(
    s,
    (b) => {
      for (const p of banks[index]) {
        const dx = p.x - r.x,
          dz = p.z - r.z;
        const x = dx * Math.cos(r.angle) - dz * Math.sin(r.angle),
          z = dx * Math.sin(r.angle) + dz * Math.cos(r.angle);
        rock(b, x, z, p.radius, p.height);
        if (p.height > 6) pine(b, x, p.height - 0.5, z, 5 + b.rand() * 6, 1.6);
        if (p.height > 3 && p.radius > 4) {
          for (let i = 0; i < 4; i++)
            spruce(b, x + (b.rand() - 0.5) * 5, p.height - 0.8, z - 1.5 + b.rand(), 3 + b.rand() * 5, b.rand);
        }
      }
    },
    index + 180,
  );
  // A low standing curl along the upstream lip of the broken water.
  for (let j = 0; j < 3; j++) {
    const crest = part(
      s,
      (b) => {
        for (let k = 0; k < 22; k++) {
          const x = b.rand() * 46 - 23,
            z = (b.rand() - 0.5) * 31,
            span = 0.6 + b.rand() * 2;
          const rows = Array.from({ length: 6 }, (_, i) =>
            Array.from({ length: 13 }, (_, l) => {
              const f = l / 12,
                q = i / 5;
              return new THREE.Vector3(
                x + q * 1.64 + Math.sin(f * Math.PI) * 0.57,
                -0.22 +
                  Math.sin(f * Math.PI) * (0.11 + 0.41 * Math.sin(q * Math.PI) ** 1.5) * (r.rough ? 1 : 0.76) +
                  (b.rand() - 0.5) * 0.14,
                z + (f - 0.5) * span,
              );
            }).reverse(),
          );
          b.grid(
            rows,
            (i) => ['#487285', '#57838f', '#e4f1db', '#8fb9b6', '#48878d'][i],
            () => THIN,
            { kind: KIND.POND },
          );
        }
      },
      j + 18,
    );
    s.animate.push((t, state) => {
      const f = (t * (state.weather.kind === 'rain' || state.weather.kind === 'storm' ? 0.78 : 0.6) + j / 3) % 1;
      crest.position.set(f * 0.56, -0.47 + 0.48 * Math.sin(f * Math.PI), 0);
    });
  }
}

export function falls(s: Scene, high: number) {
  part(s, (b) => {
    const a = b.rand;
    for (let i = -5; i <= 5; i++) {
      const w = Math.abs(i);
      const h = high * (w < 2 ? 0.91 : 0.96 + a() * 0.57 + w * 0.036);
      rock(b, i * 4, -1.3, 4.6, h);
      if (w >= 2) {
        if (w % 2 === 0) pine(b, i * 4, h - 0.4, -2, 6 + a() * 6, i * 0.64);
        for (let j = 0; j < 6; j++) spruce(b, i * 4 + a() * 4 - 2, h - 1, -1 - a() * 3, 3 + a() * 6, a);
      }
    }
    for (let i = 0; i < 22; i++) {
      const x = (a() - 0.5) * 38;
      if (Math.abs(x) > 5) rock(b, x, 4 + a() * 3, 1 + a() * 2, 0.55 + a() * 1.7);
    }
    // Unequal curtains break over two steps of bedrock. The local distance
    // down the sheet is the coordinate for the moving bands of foam.
    const sheet = (
      left: number,
      width: number,
      lip: number,
      toe: number,
      back: number,
      front: number,
      seed: number,
    ) => {
      const rows = Array.from({ length: 23 }, (_, i) =>
        Array.from({ length: 31 }, (_, j) => {
          const f = i / 22,
            u = j / 30,
            x = left + u * width;
          const seam = 0.15 * Math.sin(x * 3 + seed) + 0.07 * Math.sin(x * 8.62) + 0.12 * Math.sin(x * 1.3);
          return new THREE.Vector3(
            x + (u - 0.5) * f + 0.13 * Math.sin(f * 4 + x * 2),
            lip + (toe - lip) * f * f + 0.19 * seam,
            back + (front - back) * f + seam * (0.4 + f) + 0.23 * Math.sin(x),
          );
        }),
      );
      b.grid(
        rows,
        () => '#87b6b8',
        () => THIN,
        { kind: KIND.CASCADE, tex: (i, j) => [left + (width * j) / 30, (i / 22) * (lip - toe), 0, seed] },
      );
    };
    const lip = high * 1.16;
    crag(b, [-1, -1, 4.75], 4.9, lip * 0.42, 2.25, -0.11, '#535060', -0.16);
    sheet(-5.7, 2.2, lip - 0.29, -0.29, 1.2, 7.8, 1);
    sheet(-3.16, 5.65, lip, lip * 0.22, 1.46, 6, 2);
    sheet(2.67, 2.31, lip - 0.19, -0.33, 1.12, 8.43, 3);
    sheet(-3.8, 3.65, lip * 0.43, -0.31, 5, 9.48, 4);
    sheet(-0.02, 3.37, lip * 0.35, -0.31, 4.69, 8.83, 5);
    rock(b, -3.58, 7, 1.32, lip * 0.32);
    rock(b, 4.8, 7.4, 1.46, lip * 0.24);
    for (let i = 0; i < 84; i++) foam(b, a() * 12 - 6, 0.05 + a() * 0.14, 8 + a() ** 2 * 6, 0.25 + a() * 1.04);
  });
  for (let i = 0; i < 4; i++) {
    const mist = part(
      s,
      (b) => {
        for (let j = 0; j < 58; j++)
          b.sphere(
            0.016 + b.rand() * 0.058,
            '#f3f9e8',
            { pos: [b.rand() * 11 - 5.5, b.rand() * 0.69, b.rand() * 1.7], scale: [1, 1.8, 1], glow: 0.26, id: THIN },
            4,
          );
      },
      155 + i,
    );
    s.animate.push((t) => {
      const f = (t * 1.26 + i / 4) % 1;
      mist.position.set(0.4 * f, -1 + Math.sin(f * Math.PI) * 1.73, 7.7 + f * 2.52);
    });
  }
  part(
    s,
    (b) => {
      for (let i = -2; i <= 2; i++)
        b.sphere(1, '#daeee4', { pos: [2 * i, 0.69, 8.63], scale: [3.2, 1.2 + b.rand() * 1.2, 2.62] }, 10);
    },
    61,
    true,
  );
}

export function riverSites(): Site[] {
  const list = reaches.map((r, i) => site(r.name, r, (s) => rapid(s, i)));
  list.push(
    site('Gate logjam', { ...GATE, angle: -Math.atan2(0.96, 0.28) }, (s) => {
      part(s, (b) => {
        for (let i = 0; i < 32; i++) {
          const x = -12 + b.rand() * 22,
            y = 0.52 + b.rand() * 1.7,
            z = 2 + b.rand() * 4;
          const dz = (b.rand() - 0.5) * 5;
          log(
            b,
            [x - 5, y - 0.7, z - dz],
            [x + 5, y + 0.23, z + dz],
            0.16 + b.rand() * 0.18,
            i % 2 ? '#74503e' : '#543e32',
          );
          for (let j = 0; j < 4; j++) {
            const f = b.rand() * 2 - 1;
            b.beam(
              [x + f * 5, y - 0.23 + 0.46 * f, z + dz * f],
              [x + f * 5 + 0.63, y + 0.6 + b.rand(), z + dz * f + 0.6],
              0.084,
              '#514134',
              { r2: 0.023 },
            );
          }
        }
      });
    }),
  );
  for (const trail of bypasses)
    for (const backwards of [false, true]) {
      const path = backwards ? [...trail.path].reverse() : trail.path;
      const [p, q] = path,
        angle = Math.atan2(q.x - p.x, q.z - p.z) + Math.PI;
      const marker = { ...p, angle };
      list.push(
        site(trail.id + (backwards ? ' return' : ' carry'), marker, (s) =>
          part(s, (b) => {
            const h = floor(marker, 2, -3);
            b.beam([2, h - 1, -3.14], [2, h + 2.85, -3.14], 0.13, '#7c5131', { kind: KIND.BARK });
            b.box(2.24, 1.13, 0.15, '#442c21', { pos: [2, h + 2.37, -3] });
            b.box(2.13, 1.04, 0.17, '#fbc04e', { pos: [2, h + 2.37, -3], glow: 0.21, kind: KIND.PAINT });
            const ink = '#34271f';
            b.stencil('CARRY', [1.37, h + 2.015, -2.906], [1, 0, 0], [0, 1, 0], 0.33, ink);
            const boat = Array.from({ length: 2 }, (_, i) =>
              Array.from({ length: 15 }, (_, j) => {
                const t = j / 7 - 1;
                return new THREE.Vector3(2 + t * 0.76, h + 2.48 + 0.21 * t ** 4 + i * 0.145 * (1 - t ** 4), -2.904);
              }),
            );
            b.grid(
              boat,
              () => ink,
              () => THIN,
            );
            for (const side of [-1, 1]) {
              for (const dy of [-0.37, 0.37]) b.bolt(2 + 0.93 * side, h + 2.37 + dy, -2.91, ink, 0.036);
              for (let i = 0; i < 16; i++) {
                const x = side * (1.7 + b.rand() * 3.4),
                  z = -b.rand() * 9;
                const y = floor(marker, x, z);
                if (y > 0.04) clump(b, [x, y - 0.04, z], 0.34 + b.rand() * 0.51);
              }
            }
          }),
        ),
      );
    }
  list.push(
    site('The boil', { ...eddy, angle: 0 }, (s) => {
      // A few leaves carried round above the dark circulating water.
      const m = part(s, (b) => {
        for (let i = 0; i < 42; i++) {
          const r = 3 + b.rand() * 10,
            a = b.rand() * 6.28;
          b.sphere(
            0.095,
            '#dd9545',
            { pos: [r * Math.sin(a), 0.076, r * Math.cos(a)], scale: [1.4, 0.24, 0.73], rot: [0, a, 0], id: THIN },
            5,
          );
        }
      });
      s.animate.push((t) => {
        m.rotation.y = -t * 0.115;
      });
    }),
    site('Wind gap', windGap, (s) => {
      for (let j = 0; j < 2; j++) {
        const m = part(
          s,
          (b) => {
            for (let i = 0; i < 138; i++)
              b.sphere(
                1,
                i % 4 ? '#e0f9ef' : '#dd9234',
                {
                  pos: [b.rand() * 54 - 27, 0.14 + (i % 4 ? 0 : b.rand() * 2), b.rand() * 58 - 29],
                  scale: [0.047, 0.035, i % 4 ? 1.1 : 0.16],
                  id: THIN,
                },
                5,
              );
          },
          34 + j,
        );
        s.animate.push((t) => {
          const f = (t * 0.24 + j * 0.5) % 1;
          m.position.set(0, -0.26 + Math.sin(Math.PI * f) * 0.33, f * 25 - 12);
        });
      }
    }),
    site('Drift timber', { ...timber, angle: 0 }, (s) => {
      const m = part(s, (b) => {
        log(b, [-3.5, 0, 0], [3.5, 0, 0], 0.34, '#624235');
        for (let i = 0; i < 35; i++) {
          const x = b.rand() * 6.4 - 3.5,
            angle = b.rand() * Math.PI;
          const y = 0.33 * Math.sin(angle),
            z = 0.33 * Math.cos(angle);
          b.beam([x, y, z], [x + b.rand() * 0.72, y + 0.01, z], 0.041, i % 3 ? '#483326' : '#bf8b51', {
            r2: 0.011,
            id: THIN,
          });
        }
        for (let i = 0; i < 5; i++)
          b.beam(
            [i - 2, 0, 0],
            [i - 2 + (b.rand() - 0.5) * 1.5, 0.18 + b.rand() * 0.87, b.rand() * 1.5 - 0.75],
            0.1,
            '#693927',
            { r2: 0.055 },
          );
      });
      s.animate.push((t) => {
        const p = logPosition(t);
        m.position.set(p.x - timber.x, 0.09 * Math.sin(t * 2), p.z - timber.z);
        m.rotation.x = 0.14 * Math.sin(t);
      });
    }),
    site('Windthrow', overhang, (s) =>
      part(s, (b) => {
        b.beam([0, 1, -3], [0, 0.24, 17], 0.79, '#53301f', { kind: KIND.BARK, r2: 0.21 }, 10);
        for (let i = 0; i < 54; i++) {
          const a = b.rand() * 6.28,
            r = 0.5 + b.rand() * 2.2;
          const x = r * Math.cos(a),
            y = 1 + r * Math.sin(a),
            z = -2 - b.rand() * 1.85;
          b.tube(
            [
              [0, 1, -2],
              [x * 0.55, y * 0.7, z + 0.31],
              [x, y, z],
              [x * 1.21, y - 0.35, z + 0.34],
            ],
            0.049 + b.rand() * 0.065,
            i % 2 ? '#563d30' : '#98704c',
            { steps: 5 },
            4,
          );
          if (i % 4 === 0) clump(b, [x * 0.54, y * 0.7, z + 0.31], 0.46 + b.rand() * 0.32);
        }
        for (let i = 0; i < 29; i++) {
          const j = i % 2 ? 1 : -1,
            root = i < 14;
          const z = root ? -2 : b.rand() * 15;
          b.beam(
            [0, root ? 1 : 0.58, z],
            [j * (0.4 + b.rand() * 2), b.rand() * (root ? 4 : 2), z + (root ? -2 : 2)],
            root ? 0.24 : 0.13,
            '#75472c',
            { r2: 0.03 },
          );
        }
      }),
    ),
  );
  return list;
}
