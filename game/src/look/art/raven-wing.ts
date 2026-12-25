// The flight rig supplies the arch, twist and wrist weights. Draw each
// vane in that space, measuring along the span and back along the chord.
import type { Vector3 } from 'three';
import type { Builder } from '../b2/geo.js';
import { emitGrid, gridNormals, mixRgb, PAINTED, rgb } from '../animals/sculpt.ts';

type WingPoint = (x: number, height: number, z: number) => Vector3;

// Distance along the shaft, width and reflected light.
const primary = [[0,.46,.16], [.34,1,.38], [.59,.92,.85], [.84,.55,1], [.967,.32,.76], [1,.035,.38]];
const secondary = [[0,.29,.11], [.43,1,.3], [.78,.94,.83], [.951,.62,.62], [1,.071,.31]];
const covert = [[0,.39,.34], [.33,.86,.89], [.67,1,.79], [.88,.74,.51], [1,.08,.07]];

// A broken satin wash unites the shoulder and wrist. Turn the grain
// over the leading edge towards the ends of the short upper coverts.
export function ravenShoulder(b: Builder, id: number, side: number, surface: Vector3[][]): void {
  const dark = rgb('#1d293c');
  const blue = rgb('#344d66');
  const panel = surface.map((row, i) => row.map((_, j) => {
    const top = Math.sin(side * j * Math.PI / 4);
    return mixRgb(dark, blue, .31 + top * .37 + .13 * Math.cos(2 * i + 3 * j));
  }));
  const grain = surface.map(row => row.map((p): [number, number] =>
    [p.z * 4, side * p.x * 4 - p.z * 1.2]));
  emitGrid(b, surface, gridNormals(surface, true), panel, grain, id, PAINTED.FUR, .41);
}

export function ravenFlight(b: Builder, id: number, side: number, hand: boolean, point: WingPoint): void {
  const ink = rgb('#141c2e');
  const grey = rgb('#1f2e44');
  function feather(i: number, x: number, z: number, dx: number, dz: number, h: number, width: number, cover: boolean) {
    const rows = cover ? covert : hand ? primary : secondary;
    const length = Math.hypot(dx, dz);
    const sway = Math.sin(i * 2.21 + .26 * side);
    const shape = rows.map(([t, w]) => {
      const arc = Math.sin(t * Math.PI);
      const curl = hand ? .052 * arc * (1 - z) : .023 * arc;
      const root = cover ? .057 * (1 - t) ** 3 : 0;
      const height = h + (cover ? .053 : .026) * arc - t * t * (cover ? .037 : .044) - root;
      return [-1, 0, 1].map(col => {
        const k = -side * col;
        const across = (k * w * width * (k < 0 ? .78 : 1.09) + arc * sway * .019) / length;
        const lift = height - Math.abs(k) * w * (cover ? .032 : .017);
        return point(x + dx * t - dz * across, lift, z + dz * t + dx * across - curl);
      });
    });
    const sheen = cover ? rgb(i % 3 === 1 ? '#374e6a' : '#314862') : rgb(i % 3 ? '#283c57' : '#30435b');
    const tones = rows.map(([, , light]) => [-1, 0, 1].map(k =>
      mixRgb(cover ? grey : ink, sheen, light * (k === 0 ? 1 : k === side ? .16 : .54))));
    const grain = rows.map(([t, w]) => [-1, 0, 1].map((k): [number, number] => [t * length, k * w * width]));
    emitGrid(b, shape, gridNormals(shape, false), tones, grain, id, PAINTED.FUR, .5 + .47 * sway);
  }

  if (hand) {
    // Separate the outer fingers. Lay the shorter inner ones over the wrist.
    const fan = [[1.017,-.218], [1.12,-.103], [1.102,.071], [1.037,.223], [.944,.354],
      [.834,.46], [.682,.538], [.509,.578], [.341,.595], [.18,.616]];
    for (const [i, [tx, tz]] of fan.entries()) {
      const f = i / 9;
      const x = .24 - .23 * f, z = -.131 + .269 * f;
      feather(i, x, z, tx - x, tz - z, .023 - .073 * f, .093 + f * .052, false);
    }
    // Sweep an irregular arc over the primary roots, with two shorter
    // feathers where the coverts turn in towards the elbow.
    const tips = [[.61,-.178], [.68,-.056], [.65,.054], [.54,.171], [.487,.278], [.34,.36], [.183,.422]];
    for (const [i, [x, z]] of tips.entries()) {
      const start = .136 - .023 * i;
      feather(i, start, -.149 + .028 * i, x - start, z + .149 - .028 * i, .069 - .006 * i, .122, true);
    }
    return;
  }
  const ends = [.531, .599, .561, .487, .412, .461, .376, .419];
  for (const [i, end] of ends.entries()) {
    const x = (i + .4) / ends.length;
    const span = .666 + .109 * Math.sin(3.1 * x) - .12 * x + .028 * Math.sin(x * 5);
    feather(i, x, -.069, .138 * x - .067, span, .005 - .02 * x, .119, false);
    feather(i, x, -.24, .01 + .125 * Math.sin(3.14 * x), end + .24, .091 - .026 * x, .132, true);
  }
}
