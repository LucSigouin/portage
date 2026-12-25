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
import { Parts, buildModel, hash01, placementMatrix } from './rig.ts';
import type { Model, Placement } from './rig.ts';

/** The loon's nest: a low ring of flattened reeds and mud right at the waterline, empty in late August. */
export function loonNestModel(): Model {
  return buildModel('loonNest', 91, new Parts().add('body', null, [0, 0, 0], (builder) => {
    const id = nextId();
    const bowl = (r: number, a: number, y: number) => {
      const radius = r * (1 + .045 * Math.sin(5 * a + .6));
      return new THREE.Vector3(Math.cos(a) * radius, y + r * .054 * Math.sin(2 * a), Math.sin(a) * radius * .86);
    };
    const profile = [[.4, -.085], [.39, .03], [.34, .129], [.272, .185], [.213, .165], [.158, .097], [0, .086]];
    const rings = profile.map(([r, y]) => Array.from({ length: 13 }, (_, j) => bowl(r, j * Math.PI / 6, y)));
    builder.grid(rings, (i, j) => i === 0 ? WILD.mud : i > 3 ? '#51382d' : ['#b38142', '#906433', '#c49a5d'][(i + j) % 3],
      () => id, { kind: KIND.PLAIN });
    for (let reed = 0; reed < 18; reed++) {
      const a = reed * 2.399, r = .24 + .118 * hash01(reed, 3);
      const rows = [-1, 1].map(side => [0, 1, 2, 3].map(j => {
        const radius = r + .015 * Math.sin(j * 2 + reed) + side * .014 * (1 - j / 4);
        return bowl(radius, a + .34 * j, .196 - .97 * Math.abs(radius - .272) + .012 * Math.cos(j));
      }));
      builder.grid(rows, () => reed % 4 ? '#e0af60' : PAL.mossDeep, () => THIN, { kind: KIND.PLAIN });
    }
    for (const [x, y, dx] of [[-.355, .297, -.089], [-.328, .382, -.041]]) {
      builder.beam([x, -.083, -.15], [x + dx, y, -.16], .006, PAL.mossDeep, { id: THIN }, 3);
      builder.beam([x + .74 * dx, y - .111, -.16], [x + dx, y + .01, -.16], .016, '#843f24', { id }, 3);
    }
  }).specs);
}

/** A beaver's work on the bank: three stumps cut to a pencil point, a peeled stick or two, a scatter of pale chips. */
export function beaverStumpsModel(): Model {
  return buildModel('beaverStumps', 92, new Parts().add('body', null, [0, 0, 0], (builder) => {
    for (const [x, z, h, r, fall] of [[0, 0, .42, .084, 2.3], [.68, -.24, .29, .063, .22], [-.5, .43, .55, .101, 4.58]]) {
      const id = nextId();
      const rings = [1.94, 1.1, .98, .48, 0].map((width, i) => Array.from({ length: 7 }, (_, j) => {
        const a = j * Math.PI / 3;
        const y = [-.037, .21, .58 + .13 * Math.cos(a - fall), .81, .99][i];
        const radius = r * width * (1 + .11 * Math.sin(2 * a + fall));
        return new THREE.Vector3(x + radius * Math.cos(a) + .33 * r * y * Math.cos(fall), h * y,
          z + radius * Math.sin(a) + .33 * r * y * Math.sin(fall));
      }));
      builder.grid(rings, (i, j) => i < 2 ? (j % 2 ? PAL.bark : '#764b36') : j % 3 ? '#efbc78' : '#fadcaa',
        () => id, { kind: i => i < 2 ? KIND.BARK : KIND.WOOD, axis: 1 });
      for (let chip = 0; chip < 9; chip++) {
        const a = chip * 2.399 + fall, dist = r * (1.62 + 2.08 * hash01(chip, 5));
        const turn = a + 4 * hash01(chip, 7);
        const rows = [-1, 1].map(side => [-1, 1].map(end => {
          const w = side * (end > 0 ? .004 : .022);
          return new THREE.Vector3(x + dist * Math.cos(a) + end * .042 * Math.cos(turn) + w * Math.sin(turn), .008 + end * .005,
            z + dist * Math.sin(a) + end * .042 * Math.sin(turn) - w * Math.cos(turn));
        }));
        builder.grid(rows, () => chip % 3 ? '#e7b475' : WILD.logEnd, () => THIN, { kind: KIND.PLAIN });
      }
    }
    builder.beam([-.8, .028, -.48], [.08, .026, -.38], .035, WILD.stickPeeled, { kind: KIND.WOOD, r2: .021 }, 4);
    builder.beam([.12, .02, .26], [.705, .019, .634], .025, '#c38d50', { kind: KIND.WOOD, r2: .018 }, 4);
    builder.beam([-.4, .027, -.44], [-.251, .03, -.58], .018, PAL.bark, { r2: .006 }, 3);
    builder.beam([.357, .029, .423], [.461, .02, .633], .016, PAL.bark, { r2: .006 }, 3);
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
    const across = [-1, -.61, .51, 1];
    const rows = across.map((side, i) => lane.map(([z, x, width], j) => {
      const rim = Math.abs(side) === 1;
      const ragged = (hash01(j, i + 5) - .5) * (rim ? .4 : .16);
      const lift = (rim ? -.004 : .014) * Math.min(1, width / .15);
      return new THREE.Vector3(x + (side + ragged) * width, lift, z + ragged * width);
    }));
    // Keep the tapered bank fit and shell fragments within the 108-triangle limit.
    // Use the actual centre line and width as the brush expands and
    // contracts. Keep one continuous frame across all three bands.
    builder.grid(rows, () => '#87705a', () => THIN, {
      kind: KIND.SLIDE, tex: (i, j) => [across[i], lane[j][2], lane[j][0], .24],
    });
    // Broken shell plates fan out from a raised hinge. The narrow
    // edge disappears into the silt. Eight facets per fragment.
    const shell = new THREE.BufferGeometry();
    shell.setAttribute('position', new THREE.Float32BufferAttribute([
      -.32, .96, .04, -1, -.69, 0, -.77, -.54, .67, -.3, .12, .91,
      .45, -.11, .84, .98, -.64, .44, .78, -.05, -.42,
      .41, -.73, -.98, -.72, -.5, -.57,
    ], 3));
    shell.setIndex(Array.from({ length: 8 }, (_, i) => [0, i + 1, (i + 1) % 8 + 1]).flat());
    shell.computeVertexNormals();
    for (const [i, [x, z]] of [[.16, 1.78], [-.29, 1.31], [.34, 1.08], [.32, .96], [-.21, .53]].entries()) {
      const start = builder.c.length;
      const size = .71 + .37 * hash01(i, 93);
      builder.add(shell, i % 2 ? '#bc663a' : '#b8af94', {
        pos: [x, .0045, z], scale: [.043 * size, .018, .024 * size], rot: [0, hash01(i, 10) * 3, 0], flat: true, kind: KIND.PLAIN,
      });
      // A pale hinge, a thicker lip on one edge and a darker chip
      // across the broken edge. Keep a little mother-of-pearl inside.
      for (let v = start; v < builder.c.length; v += 3) {
        const first = (v - start) % 9 === 0;
        const side = Math.floor((v - start) / 9);
        const glint = first ? .54 : side % 3 === i % 3 ? .18 : 0;
        const rim = first ? 1 : .59 + .37 * hash01(side, i + 14);
        for (let j = 0; j < 3; j++) builder.c[v + j] = builder.c[v + j] * rim * (1 - glint)
          + (j === 2 ? .68 : j === 1 ? .84 : .99) * glint;
      }
    }
    shell.dispose();
  }).specs);
}

/** Fit a still mark once, in the same local frame the animal batch will
 * pose. The bank can bend across several ground triangles in both axes. */
export function fitBankSign(model: Model, at: Placement): Model {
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
  const model = buildModel('whiteRock', 95, new Parts().add('body', null, [0, 0, 0], (builder) => {
    // A splash dries into a broken rim with a few much smaller drops.
    // The perch faces downhill, so scatter behind it on the dry side.
    const speck = new THREE.CircleGeometry(1, 5).rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const x = (hash01(i, 11) - .5) * 3;
      const z = .24 + hash01(i, 12) * 1.55;
      const size = .027 + .046 * hash01(i, 16);
      const lean = hash01(i, 15) * 2 - 1;
      const wash = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
      const edge = wash.getAttribute('position');
      for (let j = 1; j < edge.count; j++) {
        const r = .48 + .64 * hash01(j % 14, 50 + i);
        edge.setXYZ(j, r * edge.getX(j), 0, r * edge.getZ(j));
      }
      builder.add(wash, i % 2 ? '#d5d4c5' : '#cfccc0', {
        pos: [x, .004, z], rot: [0, lean, 0], scale: [size, 1, size * 1.4], id: THIN, kind: KIND.STONE,
      });
      wash.dispose();
      for (const side of [-1, 1]) {
        const angle = lean + side * hash01(i, 17 + side);
        const radius = size * (.11 + .19 * hash01(i, 23 + side));
        builder.add(speck, '#c9c7b7', {
          pos: [x - size * 1.6 * Math.sin(angle), .004, z - size * 1.6 * Math.cos(angle)],
          scale: [radius, 1, radius * 1.2], id: THIN, kind: KIND.PLAIN,
        });
      }
    }
    speck.dispose();
  }).specs);
  // Fade each drop out toward the stone. The local centre of each fan
  // stays chalk white even in the smallest flecks.
  for (let i = 0; i < model.vertices; i++) {
    const d = Math.hypot(model.tex[i * 4], model.tex[i * 4 + 2]);
    const wash = 1 - Math.min(.68, d * 15);
    for (let j = 0; j < 3; j++) model.color[i * 3 + j] *= wash;
  }
  return model;
}

export const SIGN_MODELS = { loonNest: loonNestModel, beaverStumps: beaverStumpsModel, otterSlide: otterSlideModel, mooseTracks: mooseTracksModel, whiteRock: whiteRockModel } as const;
