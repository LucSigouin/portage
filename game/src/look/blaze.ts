import * as THREE from 'three';
import type { LakePortage } from '../data/lakes.ts';
import { blazeFrame } from '../data/gate.ts';
import { nearGroundAt } from './ground.ts';
import type { Brush } from './art/brush.ts';
import { KIND } from './b2/detail.js';
import { THIN, rng } from './b2/geo.js';
import type { Triple } from './b2/geo.js';

/** A yellow portage blaze, the black silhouette of a paddler carrying a canoe.
 * Paint both faces so the sign reads on the return trip too. */
export function blaze(brush: Brush, link: LakePortage, reverse: boolean): void {
  const { x, z, heading } = blazeFrame(link, reverse);
  const y = nearGroundAt(x, z);
  brush.root = new THREE.Matrix4().makeRotationY(-heading).setPosition(x, y, z);
  const ground = (a: number, b: number) =>
    nearGroundAt(x + a * Math.cos(heading) - b * Math.sin(heading), z + a * Math.sin(heading) + b * Math.cos(heading)) - y;
  // Slivers of rock and a wedge on the soft side of the hole.
  const bank = rng(Math.abs(Math.round(41 * x - 59 * z)));
  for (let i = 0; i < 16; i++) {
    const angle = bank() + i * 2.4;
    const r = i < 4 ? 0.09 + bank() * 0.064 : 0.026 + bank() * 0.046;
    const radius = 0.116 + r + (i < 4 ? -0.038 : 0.19 * bank());
    const a = radius * Math.sin(angle),
      b = radius * Math.cos(angle);
    brush.sphere(
      r,
      ['#615146', '#9b8066', '#756557', '#53493e'][i % 4],
      {
        pos: [a, ground(a, b) - 0.008, b],
        scale: [1.1, 0.34 + bank() * 0.33, 0.96],
        rot: [bank() * 0.26, angle, 0.13],
        kind: KIND.STONE,
        id: r > 0.08 ? undefined : THIN,
      },
      7,
    );
  }
  const wear = rng(Math.abs(Math.round(59 * x + 731 * z)));
  // Taper from one section of cedar. Stain the lower fibres without
  // cutting the grain in two where rainwater has soaked into the foot.
  const taper = (h: number) => 0.127 - h * 0.027;
  const post = new THREE.CylinderGeometry(taper(2.47), taper(-0.42), 2.89, 18, 18);
  const start = brush.p.length;
  brush.add(post, '#885337', { pos: [0, 1.025, 0], kind: KIND.BARK, axis: 1 });
  post.dispose();
  for (let i = start; i < brush.p.length; i += 3) {
    const h = brush.p[i + 1] - y + 0.065 * Math.cos(brush.p[i] * 24 + brush.p[i + 2] * 16);
    const stain = 1 - THREE.MathUtils.smoothstep(h, 0.025, 0.46);
    brush.c[i] *= 1 - 0.57 * stain;
    brush.c[i + 1] *= 1 - 0.53 * stain;
    brush.c[i + 2] *= 1 - 0.42 * stain;
  }
  for (let j = 0; j < 15; j++) {
    const angle = 2.4 * j;
    const h = 0.12 + wear() * 1.14;
    const at = (y: number): Triple => [Math.cos(angle) * taper(y) * 0.98, y, Math.sin(angle) * taper(y) * 0.98];
    brush.beam(
      at(h),
      at(Math.min(1.39, h + wear() * 0.44)),
      0.006 + wear() * 0.009,
      j % 4 === 0 ? '#c68f58' : '#4d3327',
      { id: THIN, r2: 0.002 },
      4,
    );
  }
  for (const side of [-1, 1]) {
    // A healed branch and the raised collar left by its growth.
    const h = 0.46 + 0.51 * wear();
    const angle = side * (0.13 + wear() * 0.41);
    const at = (r: number): Triple => [r * Math.sin(angle), h + r * 0.47, side * Math.cos(angle) * r];
    brush.beam(at(0.056), at(0.128), 0.066, '#563722', { r2: 0.043, kind: KIND.BARK }, 9);
    brush.beam(at(0.127), at(0.139), 0.042, '#c78e57', { r2: 0.035, kind: KIND.WOOD, id: THIN }, 9);
    brush.beam(at(0.138), at(0.141), 0.024, '#72452a', { kind: KIND.WOOD, id: THIN }, 9);
    for (const k of [-1, 1]) {
      const offset = 0.112 * Math.sin(angle) + 0.053 * k;
      const near = (x: number, y: number): Triple => [x, y, side * Math.sqrt(Math.max(0, (taper(y) * 0.96) ** 2 - x * x))];
      brush.tube(
        [near(offset * 0.66, h - 0.12), near(offset, h + 0.046), near(offset * 0.78, h + 0.15)],
        0.006,
        k < 0 ? '#ab784b' : '#563324',
        { id: THIN, steps: 6 },
        4,
      );
    }
  }
  function board(a: number, b: number, r: number, depth: number, z: number, colour: string, glow = 0) {
    const shape = new THREE.Shape();
    shape.moveTo(-a + r, -b);
    shape.lineTo(a - r, -b);
    shape.quadraticCurveTo(a, -b, a, -b + r);
    shape.lineTo(a, b - r);
    shape.quadraticCurveTo(a, b, a - r, b);
    shape.lineTo(-a + r, b);
    shape.quadraticCurveTo(-a, b, -a, b - r);
    shape.lineTo(-a, -b + r);
    shape.quadraticCurveTo(-a, -b, -a + r, -b);
    const plate = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 5,
    });
    brush.add(plate, colour, { pos: [0, 1.98, z - depth / 2], glow, kind: glow ? KIND.PLAIN : KIND.WOOD, axis: 0 });
    plate.dispose();
  }
  board(0.676, 0.551, 0.069, 0.12, 0, '#523725');
  for (const side of [-1, 1]) {
    const z = side * 0.082;
    board(0.636, 0.511, 0.05, 0.022, z, '#f5ad1c', 0.29);
    board(0.613, 0.488, 0.041, 0.006, z + side * 0.018, '#51341c', 0.14);
    const yellow = link.id === 'draw-falls' ? '#ffb824' : link.id === 'the-gate' ? '#ffc52c' : '#ffcb36';
    board(0.599, 0.474, 0.033, 0.005, z + side * 0.03, yellow, reverse ? 0.37 : 0.4);
    // A recessed washer and a slotted pin at each corner.
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const x = 0.535 * sx,
          y = 1.98 + 0.403 * sy;
        const at = (d: number): Triple => [x, y, side * d];
        const rim = brush.beam(at(0.116), at(0.13), 0.029, '#815129', { kind: KIND.METAL, id: THIN }, 10);
        brush.beam(at(0.128), at(0.138), 0.022, '#b9a582', { kind: KIND.METAL, id: rim, r2: 0.017 }, 9);
        const turn = wear() * Math.PI;
        const slot = (m: number): Triple => [x + m * Math.cos(turn), y + m * Math.sin(turn), side * 0.139];
        brush.beam(slot(-0.014), slot(0.014), 0.0038, '#493124', { id: THIN }, 4);
      }
    // Sun checks and exposed primer, kept clear of the safety symbol.
    for (let j = 0; j < 26; j++) {
      const across = wear() < 0.63;
      const sign = wear() > 0.5 ? 1 : -1;
      const u = wear() * 2 - 1;
      const x = across ? 0.48 * u : sign * (0.474 + wear() * 0.119);
      const y = 1.98 + (across ? sign * (0.428 + wear() * 0.048) : 0.276 * u);
      const l = 0.007 + wear() ** 3 * 0.084;
      const w = 0.002 + wear() ** 2 * 0.009;
      const tint = j % 3 ? '#c58727' : '#ffe497';
      const end = (wear() - 0.5) * 0.022;
      const chip = new THREE.Shape();
      chip.moveTo(x - l * 0.51, y);
      chip.lineTo(x - l * 0.22, y + w * 0.66);
      chip.lineTo(x, y + w * 0.41 + end * 0.42);
      chip.lineTo(x + l * 0.3, y + w + end * 0.82);
      chip.lineTo(x + l * 0.44, y + end * 0.78);
      chip.lineTo(x + l * 0.08, y - w * 0.8 + end * 0.61);
      chip.lineTo(x - l * 0.21, y - w * 0.54);
      const mark = new THREE.ShapeGeometry(chip);
      brush.add(mark, tint, { pos: [0, 0, side * 0.122], rot: [0, side < 0 ? Math.PI : 0, 0], id: THIN, glow: 0.21 });
      mark.dispose();
    }
    const ink = '#29211a';
    // Paint flush on both faces, with the direction reversed on return.
    const print = (shape: THREE.Shape, colour = ink, layer = 0) => {
      const patch = new THREE.ShapeGeometry(shape, 10);
      patch.translate(0, -1.944, 0).scale(0.913, 0.917, 1).translate(0, 1.98, 0);
      brush.add(patch, colour, {
        pos: [0, 0, side * (0.124 + layer * 0.0015)],
        rot: [0, side < 0 ? Math.PI : 0, 0],
        id: THIN,
        kind: KIND.PLAIN,
        axis: 0,
      });
      patch.dispose();
    };
    const canoe = new THREE.Shape();
    canoe.moveTo(-0.569, 2.195);
    canoe.bezierCurveTo(-0.493, 2.368, -0.298, 2.391, -0.06, 2.39);
    canoe.bezierCurveTo(0.284, 2.395, 0.463, 2.371, 0.56, 2.231);
    canoe.quadraticCurveTo(0.583, 2.18, 0.55, 2.179);
    canoe.bezierCurveTo(0.246, 2.254, -0.236, 2.254, -0.534, 2.167);
    canoe.quadraticCurveTo(-0.579, 2.157, -0.569, 2.195);
    print(canoe);
    // The bare wood line along the gunwale stops short of each end.
    const rim = new THREE.Shape();
    rim.moveTo(-0.504, 2.21);
    rim.bezierCurveTo(-0.271, 2.282, 0.254, 2.281, 0.493, 2.219);
    rim.bezierCurveTo(0.196, 2.261, -0.223, 2.267, -0.504, 2.21);
    print(rim, '#c7892d', 2);
    const outline = (points: number[][]) => {
      const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      print(shape);
    };
    // A walker in profile. Leave air above the cap and between the
    // raised forearms so the pose holds up from the canoe.
    outline([
      [-0.13, 2.24],
      [-0.11, 2.115],
      [-0.049, 2.043],
      [0.033, 2.019],
      [0.168, 2.095],
      [0.204, 2.236],
      [0.264, 2.236],
      [0.241, 2.058],
      [0.102, 1.956],
      [0.061, 1.803],
      [-0.107, 1.791],
      [-0.094, 1.972],
      [-0.175, 2.083],
      [-0.197, 2.24],
    ]);
    const head = new THREE.Shape();
    head.absellipse(0.026, 2.112, 0.083, 0.091, 0, Math.PI * 2, false, 0);
    print(head);
    outline([
      [-0.051, 2.124],
      [0.11, 2.129],
      [0.166, 2.145],
      [0.16, 2.16],
      [0.085, 2.164],
      [-0.04, 2.165],
    ]);
    outline([
      [0.095, 2.13],
      [0.133, 2.087],
      [0.105, 2.081],
      [0.092, 2.044],
      [0.051, 2.043],
      [0.055, 2.118],
    ]);
    outline([
      [0.16, 1.55],
      [0.246, 1.57],
      [0.28, 1.543],
      [0.355, 1.535],
      [0.36, 1.499],
      [0.162, 1.499],
    ]);
    outline([
      [-0.28, 1.606],
      [-0.219, 1.551],
      [-0.216, 1.502],
      [-0.26, 1.5],
      [-0.352, 1.58],
      [-0.32, 1.608],
    ]);
    outline([
      [-0.034, 2.09],
      [0.083, 2.077],
      [0.066, 1.985],
      [-0.056, 1.99],
    ]);
    outline([
      [-0.1, 1.836],
      [0.044, 1.813],
      [-0.12, 1.64],
      [-0.241, 1.529],
      [-0.309, 1.571],
      [-0.18, 1.716],
    ]);
    outline([
      [-0.059, 1.799],
      [0.052, 1.871],
      [0.197, 1.744],
      [0.25, 1.547],
      [0.166, 1.528],
      [0.104, 1.69],
    ]);
  }
  brush.root = null;
}
