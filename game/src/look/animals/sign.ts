/**
 * The sign the animals leave where they are away (LORE.md, section 6: "sign (tracks, cut stumps, nests, scat,
 * slides) where the animal itself is away"): the loon's nest of reeds at the waterline, the beaver's pencil-point
 * stumps and peeled sticks, the otters' mud slide with its fish heads, the moose's split-heart tracks in the mud,
 * and the gulls' white rock. Each is one still part, drawn lying on the ground (y = 0), facing -z: down the bank.
 */
import * as THREE from 'three';
import { THIN, nextId } from '../b2/geo.js';
import { KIND } from '../b2/detail.js';
import { PAL } from '../b2/palette.js';
import { nearGroundAt } from '../ground.ts';
import { WILD } from '../world/wilds.ts';
import { Parts, buildModel, hash01, oval, placementMatrix } from './rig.ts';
import type { Model, Placement } from './rig.ts';

/** The loon's nest: a low ring of flattened reeds and mud right at the waterline, empty in late August. */
export function loonNestModel(): Model {
  return buildModel('loonNest', 91, new Parts().add('body', null, [0, 0, 0], (builder) => {
    oval(builder, [0, 0.02, 0], [0.38, 0.07, 0.32], WILD.mud, { kind: KIND.SOIL }, 8);
    oval(builder, [0, 0.06, 0], [0.2, 0.03, 0.17], '#5f5244', { kind: KIND.SOIL }, 6);
    const id = nextId();
    for (let reed = 0; reed < 14; reed += 1) {
      const angle = (reed / 14) * Math.PI * 2;
      const r = 0.27 + hash01(reed, 3) * 0.08;
      builder.beam([Math.cos(angle) * r, 0.07, Math.sin(angle) * r], [Math.cos(angle + 0.9) * (r + 0.05), 0.05, Math.sin(angle + 0.9) * (r + 0.05)], 0.012, reed % 3 ? PAL.ochreLight : PAL.mossDeep, { id, kind: KIND.PLAIN }, 3);
    }
  }).specs);
}

/** A beaver's work on the bank: three stumps cut to a pencil point, a peeled stick or two, a scatter of pale chips. */
export function beaverStumpsModel(): Model {
  return buildModel('beaverStumps', 92, new Parts().add('body', null, [0, 0, 0], (builder) => {
    for (const [x, z, height, radius] of [[0, 0, 0.42, 0.07], [0.7, -0.3, 0.3, 0.05], [-0.5, 0.45, 0.55, 0.09]] as const) {
      const id = nextId();
      builder.cyl(radius, radius * 1.1, height * 0.6, PAL.bark, { pos: [x, height * 0.3, z], id, kind: KIND.BARK }, 6);
      // the gnawed point, pale wood under the bark
      builder.cone(radius, height * 0.4, WILD.stickPeeled, { pos: [x, height * 0.8, z], id, kind: KIND.WOOD }, 6);
    }
    builder.beam([-0.9, 0.04, -0.4], [0.3, 0.05, -0.85], 0.025, WILD.stickPeeled, { kind: KIND.WOOD }, 4);
    builder.beam([0.2, 0.03, 0.6], [1.0, 0.04, 0.3], 0.02, WILD.stickPeeled, { kind: KIND.WOOD }, 4);
    const chips = THIN;
    for (let chip = 0; chip < 10; chip += 1) {
      builder.box(0.06, 0.012, 0.03, WILD.logEnd, { pos: [(hash01(chip, 5) - 0.5) * 1.6, 0.01, (hash01(chip, 6) - 0.5) * 1.4], rot: [0, hash01(chip, 7) * 3, 0], id: chips, flat: true, kind: KIND.PLAIN });
    }
  }).specs);
}

/** The otters' slide: a smooth dark lane of wet mud down the bank into the water, fish heads and crayfish shells beside it. */
export function otterSlideModel(): Model {
  return buildModel('otterSlide', 93, new Parts().add('body', null, [0, 0, 0], (builder) => {
    // The sign's anchor is already at the wet sand. Start uphill, widening
    // into a dark, polished hollow with two ragged rims of lighter silt.
    const lane = [ // along the bank, centre, half-width
      [2.4, -.12, .025], [2.17, -.09, .12], [1.92, -.11, .16], [1.63, -.10, .14],
      [1.34, -.05, .2], [1.02, .035, .23], [.7, .065, .19], [.39, .08, .255],
      [.07, .04, .235], [-.24, -.025, .19], [-.6, -.06, .15], [-.98, -.04, .03],
    ];
    const rows = [-1, -.61, .51, 1].map((side, i) => lane.map(([z, x, width], j) => {
      const rim = Math.abs(side) === 1;
      const ragged = (hash01(j, i + 5) - .5) * (rim ? .4 : .16);
      const lift = (rim ? -.004 : .014) * Math.min(1, width / .15);
      return new THREE.Vector3(x + (side + ragged) * width, lift, z + ragged * width);
    }));
    // Keep the tapered bank fit and shell fragments within the 108-triangle limit.
    const washes = ['#916444', '#67412d', '#54372c', '#956039'];
    builder.grid(rows, (i, j) => import.meta.env?.MODE === 'beta'
      ? washes[i === 1 ? (j < 4 ? 1 : 2) : i === 0 ? 0 : 3]
      : i === 1 ? (j < 4 ? '#77604b' : '#58483a') : j % 3 === i ? '#91745a' : '#a18562',
      () => THIN, { kind: KIND.SOIL });
    const shell = new THREE.OctahedronGeometry(1);
    for (const [i, [x, z]] of [[.16, 1.78], [-.29, 1.31], [.34, 1.08], [.32, .96], [-.21, .53]].entries()) {
      builder.add(shell, i % 2 ? PAL.rustLight : PAL.tin, {
        pos: [x, .006, z], scale: [.038, .018, .022], rot: [0, hash01(i, 10) * 3, 0], flat: true, kind: KIND.PLAIN,
      });
    }
    shell.dispose();
  }).specs);
}

/** Fit a still slide once, in the same local frame the animal batch will
 * pose. The bank can bend across several ground triangles in both axes. */
export function fitOtterSlide(model: Model, at: Placement): Model {
  const flat = placementMatrix({ ...at, pitch: 0, roll: 0 }, new THREE.Matrix4());
  const local = placementMatrix(at, new THREE.Matrix4()).invert();
  const position = model.position.slice();
  const point = new THREE.Vector3();
  let radius = 0;
  for (let i = 0; i < position.length; i += 3) {
    point.fromArray(position, i).applyMatrix4(flat);
    point.y += nearGroundAt(point.x, point.z) - at.y;
    point.applyMatrix4(local).toArray(position, i);
    radius = Math.max(radius, point.length());
  }
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.BufferAttribute(position, 3));
  surface.computeVertexNormals();
  const normal = surface.getAttribute('normal').array as Float32Array;
  surface.dispose();
  return { ...model, position, normal, radius };
}

/** Moose tracks: split hearts sunk in the mud, two by two, walking up out of the water. */
export function mooseTracksModel(): Model {
  return buildModel('mooseTracks', 94, new Parts().add('body', null, [0, 0, 0], (builder) => {
    // Flat on the ground: never outlined, or the pen draws each mark as a dark ring.
    const id = THIN;
    for (let print = 0; print < 10; print += 1) {
      const side = print % 2 ? 1 : -1;
      const x = side * 0.22;
      const z = 1.6 - print * 0.42;
      for (const half of [1, -1]) {
        builder.box(0.045, 0.008, 0.13, '#3f362e', { pos: [x + half * 0.03, 0.006, z], rot: [0, half * 0.12, 0], id, flat: true, kind: KIND.PLAIN });
      }
    }
  }).specs);
}

/** The gulls' white rock: splashes of whitewash over the bare granite where the colony stands. */
export function whiteRockModel(): Model {
  return buildModel('whiteRock', 95, new Parts().add('body', null, [0, 0, 0], (builder) => {
    // Flat on the ground: never outlined, or the pen draws each mark as a dark ring.
    const id = THIN;
    for (let splash = 0; splash < 16; splash += 1) {
      const angle = hash01(splash, 11) * Math.PI * 2;
      const reach = 0.5 + hash01(splash, 12) * 4;
      const size = 0.25 + hash01(splash, 13) * 0.5;
      builder.box(size, 0.01, size * (0.5 + hash01(splash, 14)), splash % 3 ? PAL.paper : PAL.cream, { pos: [Math.cos(angle) * reach, 0.02, Math.sin(angle) * reach], rot: [0, hash01(splash, 15) * 3, 0], id, flat: true, glow: 0.1, kind: KIND.PLAIN });
    }
  }).specs);
}

export const SIGN_MODELS = { loonNest: loonNestModel, beaverStumps: beaverStumpsModel, otterSlide: otterSlideModel, mooseTracks: mooseTracksModel, whiteRock: whiteRockModel } as const;
