/** Portable versions of the valley's stations. Each packs into one ink mesh.
 * Ground is y = 0, and +z faces the person who set the station down. */
import { gear } from './art/residents.js';
import * as THREE from 'three';
import type { CampStation } from '../data/camp.ts';
import { KIND } from './b2/detail.js';
import { Builder, THIN } from './b2/geo.js';
import type { Triple } from './b2/geo.js';
import { PAL } from './b2/palette.js';
import { BRASS, LEATHER, ROPE, SOOT, STEEL } from './canoe/kit.ts';
import { EMBER, PEN, TONE, moved, turnY } from './world/kit.ts';

const WOOD = { kind: KIND.WOOD } as const;
const IRON = { kind: KIND.METAL } as const;
const CLOTH = { kind: KIND.CLOTH } as const;
const STONE = { kind: KIND.STONE } as const;
const COAL = '#ed6c34';

/** Hot cracks show between the black pieces of charcoal. */
function coals(b: Builder, x: number, y: number, z: number, radius: number): void {
  b.cyl(radius, radius, 0.035, COAL, { pos: [x, y, z], ...EMBER }, 12);
  const coal = new THREE.IcosahedronGeometry(1);
  for (let i = 0; i < 21; i++) {
    const a = i * 2.4;
    const r = radius * 0.88 * Math.sqrt(i / 21);
    const size = radius * (0.17 + b.rand() * 0.1);
    b.add(coal, [SOOT, '#ffb346', '#923c2d', COAL, '#4e3733'][i % 5], {
      ...PEN, pos: [x + r * Math.sin(a), y + 0.018, z + r * Math.cos(a)],
      scale: [size, size * 0.69, size * 0.83], rot: [0.12, a, 0.24], glow: i % 2 ? 1 : 0.55,
    });
  }
}

/** Soot-black spruce, pale split ends and a blue enamel billy hung on a crane. */
function fire(b: Builder): void {
  b.cyl(0.55, 0.61, 0.25, '#524340', { pos: [0, -0.07, 0], ...STONE }, 14);
  coals(b, 0, 0.08, 0, 0.44);
  const rock = new THREE.DodecahedronGeometry(1);
  const stone = [PAL.granite, PAL.graniteDark, PAL.granitePink, TONE.cutStoneGrey];
  for (let i = 0; i < 11; i++) {
    const a = i * 2 * Math.PI / 11;
    const r = 0.605 + b.rand() * 0.024;
    b.add(rock, stone[i % 4], {
      ...STONE, pos: [Math.sin(a) * r, 0.055, Math.cos(a) * r],
      scale: [0.215, 0.15 + b.rand() * 0.09, 0.15 + b.rand() * 0.05],
      rot: [b.rand() * 0.4, a, b.rand() * 0.5], order: 'YXZ',
    });
  }
  for (let i = 0; i < 5; i++) {
    moved(b, turnY(i * 1.257 + 0.34), () => {
      b.beam([0, 0.157, 0.472], [0, 0.41, -0.07], 0.088, '#553931', { kind: KIND.BARK, r2: 0.06 }, 7);
      b.beam([0, 0.153, 0.48], [0, 0.162, 0.46], 0.067, PAL.wood, WOOD, 7);
      b.beam([0, 0.326, 0.27], [0, 0.452, -0.04], 0.015, COAL, { ...EMBER, id: THIN }, 4);
    });
  }
  // The crane leans over the back of the fire so the flames show from the front.
  b.beam([-0.58, -0.21, -0.21], [-0.47, 1.27, -0.28], 0.055, PAL.bark, { kind: KIND.BARK, r2: 0.037 }, 6);
  b.beam([-0.65, 1.09, -0.26], [0.4, 1.22, -0.29], 0.039, PAL.woodDark, WOOD, 6);
  b.beam([-0.52, 0.72, -0.24], [-0.18, 1.16, -0.28], 0.028, PAL.bark, WOOD, 5);
  for (const y of [1.085, 1.135]) b.cyl(0.068, 0.068, 0.043, ROPE, { pos: [-0.489, y, -0.27], kind: KIND.ROPE }, 8);
  moved(b, turnY(0.15, 0.135, 0.715, -0.28), () => {
    b.tube([[-0.163, 0.13, 0], [-0.13, 0.29, 0], [0, 0.35, 0], [0.13, 0.29, 0], [0.163, 0.13, 0]], 0.013, PAL.ink, { ...PEN, steps: 10 }, 4);
    b.beam([0, 0.338, 0], [0, 0.48, 0], 0.015, PAL.iron, PEN, 5);
    b.cyl(0.164, 0.14, 0.208, PAL.barrelBlue, { pos: [0, 0.064, 0], ...IRON }, 11);
    b.cyl(0.174, 0.174, 0.029, PAL.cream, { pos: [0, 0.16, 0], ...IRON }, 11);
    b.cyl(0.153, 0.153, 0.014, SOOT, { pos: [0, 0.175, 0], ...PEN }, 11);
  });
}

/** Folding trestles, a plane on a fresh board and a bow saw on two pegs. */
function bench(b: Builder): void {
  for (const side of [-1, 1]) {
    const x = side * 0.53;
    for (const end of [-1, 1]) {
      b.plank([x + side * 0.055, -0.24, end * 0.37], [x, 0.815, end * 0.185], 0.105, 0.12, PAL.woodDark, WOOD);
      b.box(0.127, 0.102, 0.142, ROPE, { pos: [x, 0.718, end * 0.2], kind: KIND.ROPE });
    }
    b.box(0.127, 0.09, 0.7, PAL.wood, { pos: [x, 0.766, 0], ...WOOD });
    b.box(0.08, 0.71, 0.083, PAL.woodDark, { pos: [x, 1.1, -0.315], ...WOOD });
    b.box(1.27, 0.104, 0.065, PAL.wood, { pos: [0, 0.728, side * 0.255], ...WOOD });
    b.bolt(x, 0.733, 0.291, PAL.ink, 0.018, 'z');
  }
  b.box(1.16, 0.062, 0.47, TONE.board, { pos: [0, 0.29, 0], ...WOOD });
  // Red toolbox, latch, bail and spare boards on the shelf.
  b.box(0.48, 0.224, 0.31, PAL.rust, { pos: [-0.215, 0.433, 0.054], kind: KIND.PAINT });
  b.box(0.5, 0.057, 0.326, PAL.rustLight, { pos: [-0.215, 0.558, 0.054], kind: KIND.PAINT });
  b.box(0.064, 0.071, 0.023, BRASS, { pos: [-0.215, 0.525, 0.22], ...IRON });
  b.tube([[-0.3, 0.58, 0.06], [-0.29, 0.64, 0.06], [-0.14, 0.64, 0.06], [-0.13, 0.58, 0.06]], 0.016, SOOT, { ...PEN, steps: 7 }, 4);
  for (let i = 0; i < 3; i++) b.box(0.31, 0.055, 0.44, i % 2 ? PAL.wood : PAL.woodLight, { pos: [0.27, 0.35 + i * 0.057, 0], rot: [0, i * 0.083, 0], ...WOOD });
  for (let i = 0; i < 3; i++) {
    b.box(1.49 + i * 0.016, 0.092, 0.239, i === 1 ? '#bd965f' : PAL.woodLight, { pos: [0, 0.85, i * 0.246 - 0.246], ...WOOD });
    b.box(1.26, 0.14, 0.053, i === 1 ? PAL.wood : '#ae8050', { pos: [0, 1.043 + 0.146 * i, -0.247], ...WOOD });
  }
  // The saw's bright bow and steel teeth read against the grain.
  const bow: Triple[] = [[-0.558, 1.06, -0.177], [-0.435, 1.325, -0.177], [-0.016, 1.325, -0.177], [0.064, 1.06, -0.177]];
  for (let i = 0; i < 3; i++) b.beam(bow[i], bow[i + 1], 0.027, PAL.rustDark, IRON, 6);
  b.box(0.604, 0.066, 0.019, PAL.tin, { pos: [-0.245, 1.087, -0.177], ...IRON });
  for (let i = 0; i < 12; i++) b.cone(0.023, 0.031, PAL.tin, { pos: [-0.51 + i * 0.048, 1.048, -0.177], rot: [0, 0, Math.PI + 0.3], ...PEN }, 4);
  for (const x of [-0.4, -0.08, 0.245]) b.beam([x, 1.295, -0.227], [x, 1.295, -0.13], 0.018, PAL.iron, PEN, 5);
  b.beam([0.253, 1.014, -0.172], [0.23, 1.358, -0.172], 0.026, PAL.woodDark, WOOD);
  b.box(0.195, 0.102, 0.091, TONE.steel, { pos: [0.231, 1.346, -0.17], rot: [0, 0, 0.068], ...IRON });
  for (const x of [0.412, 0.522]) {
    b.beam([x, 1.236, -0.184], [x, 1.373, -0.184], 0.031, PAL.ochre, WOOD);
    b.box(0.039, 0.199, 0.02, PAL.tin, { pos: [x, 1.144, -0.186], ...IRON });
  }
  b.box(0.243, 0.045, 0.055, PAL.woodDark, { pos: [0.466, 1.23, -0.167], ...WOOD });
  // Coil on the back, with a loose tail.
  for (let i = 0; i < 3; i++) b.torus(0.138 - i * 0.029, 0.02, ROPE, { pos: [0.308, 1.17, -0.301 - i * 0.009], kind: KIND.ROPE }, 11);
  b.tube([[0.38, 1.245, -0.345], [0.32, 1.047, -0.353], [0.432, 0.943, -0.385], [0.411, 0.725, -0.398]], 0.015, ROPE, { kind: KIND.ROPE, steps: 9 }, 4);
  moved(b, turnY(0.137, -0.073, 0.921, 0.125), () => {
    b.box(0.982, 0.05, 0.188, '#ebce98', WOOD);
    b.box(0.295, 0.069, 0.132, PAL.iron, { pos: [-0.065, 0.068, 0], ...IRON });
    b.box(0.056, 0.131, 0.07, LEATHER, { pos: [-0.153, 0.124, 0], rot: [0, 0, 0.264], ...WOOD });
    b.sphere(0.047, PAL.woodDark, { pos: [0.027, 0.123, 0], ...WOOD }, 7);
    for (const x of [0.147, 0.236]) b.torus(0.03, 0.009, PAL.cream, { pos: [x, 0.059, -0.03], ...PEN }, 7);
  });
  b.cyl(0.096, 0.091, 0.173, PAL.barrelBlue, { pos: [0.563, 0.983, 0.187], ...IRON }, 9);
  b.cyl(0.085, 0.085, 0.012, SOOT, { pos: [0.563, 1.067, 0.187], ...PEN }, 9);
  for (let i = -1; i <= 1; i++) b.beam([0.56, 1.03, 0.19], [0.56 + 0.076 * i, 1.239 + 0.028 * i, 0.164 + 0.034 * i], 0.016, i ? PAL.ochre : PAL.rust, WOOD, 5);
}

/** Brined fish hung by the gills under a pitched tin hood. */
function smoker(b: Builder): void {
  b.box(1.05, 0.398, 0.844, PAL.graniteDark, { pos: [0, 0.012, 0], ...STONE });
  b.box(1.104, 0.093, 0.895, PAL.granite, { pos: [0, 0.246, 0], ...STONE });
  b.box(0.938, 0.257, 0.753, TONE.brick, { pos: [0, 0.402, 0], ...STONE });
  b.box(0.568, 0.18, 0.015, SOOT, { pos: [0, 0.4, 0.38], ...IRON });
  b.box(0.471, 0.085, 0.018, COAL, { pos: [0, 0.383, 0.389], ...EMBER });
  for (let i = -2; i <= 2; i++) b.box(0.026, 0.195, 0.025, PAL.iron, { pos: [i * 0.109, 0.4, 0.404], ...PEN });
  b.box(1.04, 0.06, 0.841, PAL.iron, { pos: [0, 0.55, 0], ...IRON });
  b.box(0.864, 0.749, 0.071, '#623d34', { pos: [0, 0.941, -0.312], ...STONE });
  for (const s of [-1, 1]) {
    b.box(0.101, 0.749, 0.694, '#bd7450', { pos: [s * 0.413, 0.941, 0], ...STONE });
    b.box(0.069, 0.762, 0.759, PAL.woodDark, { pos: [s * 0.477, 0.949, -0.001], ...WOOD });
    b.box(1.02, 0.051, 0.05, TONE.steel, { pos: [0, 1.26, 0.366 * s], ...IRON });
    b.box(1.196, 0.064, 0.596, PAL.slate, { pos: [0, 1.428, 0.254 * s], rot: [s * 0.496, 0, 0], ...IRON });
    for (const x of [-0.5, -0.225, 0.225, 0.5]) b.box(0.023, 0.027, 0.602, PAL.tin, { pos: [x, 1.462, 0.27 * s], rot: [s * 0.496, 0, 0], ...IRON });
  }
  b.box(1.225, 0.062, 0.09, TONE.steel, { pos: [0, 1.562, 0], ...IRON });
  b.cyl(0.094, 0.12, 0.44, PAL.iron, { pos: [0, 1.651, 0], ...IRON }, 9);
  b.cyl(0.115, 0.115, 0.046, STEEL, { pos: [0, 1.868, 0], ...IRON }, 9);
  b.cyl(0.088, 0.088, 0.018, PAL.ink, { pos: [0, 1.888, 0], ...PEN }, 9);
  b.beam([-0.563, 1.198, 0.283], [0.563, 1.198, 0.283], 0.023, PAL.woodLight, WOOD);
  for (let i = -1; i <= 1; i++) {
    moved(b, turnY(0.276 * i, 0.226 * i, 0.955 + 0.026 * i, 0.284), () => {
      b.beam([0, 0.242 - i * 0.026, 0], [0, 0.14, 0], 0.009, ROPE, PEN, 4);
      const fish = b.sphere(0.157, i ? '#e6975e' : PAL.ochreLight, { pos: [0, 0.024, 0], scale: [0.565, 1, 0.35], kind: KIND.PLAIN }, 8);
      b.cone(0.092, 0.139, PAL.rustLight, { pos: [0, -0.167, 0], id: fish, scale: [1, 1, 0.294] }, 6);
      b.sphere(0.016, PAL.ink, { pos: [0.021, 0.117, 0.043], ...PEN }, 5);
      for (let stripe = 0; stripe < 3; stripe++) {
        b.beam([-0.046, 0.072 - stripe * 0.042, 0.048], [0.046, 0.041 - stripe * 0.042, 0.048], 0.008, PAL.rustDark, PEN, 4);
      }
    });
  }
  for (let i = -3; i <= 3; i++) b.beam([i * 0.1, 0.594, -0.255], [i * 0.1, 0.594, 0.317], 0.012, STEEL, PEN, 4);
}

/** Small portable hearth. The pale face and projecting horn pick out the anvil
 * against its stump. A hand bellows stands on the other side of the coals. */
function forge(b: Builder): void {
  const hearth = -0.216;
  moved(b, turnY(0, hearth, 0, -0.112), () => {
    b.cyl(0.432, 0.508, 0.872, PAL.graniteDark, { pos: [0, 0.229, 0], ...STONE }, 10);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 8; j++) {
        moved(b, turnY(j * Math.PI / 4 + i * Math.PI / 8), () => {
          b.box(0.344, 0.209, 0.124, [PAL.graniteDark, PAL.granite, TONE.cutStoneGrey, '#9f8880'][(j + 3 * i) % 4], { pos: [0, 0.105 + i * 0.211, 0.417 - 0.012 * i], ...STONE });
        });
      }
    }
    b.cyl(0.519, 0.443, 0.125, PAL.iron, { pos: [0, 0.683, 0], ...IRON }, 10);
    b.cyl(0.521, 0.523, 0.039, STEEL, { pos: [0, 0.745, 0], ...IRON }, 10);
    coals(b, 0, 0.77, 0, 0.405);
    for (const side of [-1, 1]) b.beam([-0.059 + side * 0.04, 0.856, 0.051], [0.228 - side * 0.052, 0.781, 0.611], 0.017, SOOT, IRON, 5);
    // Bellows, the leather between the wooden cheeks.
    b.box(0.37, 0.185, 0.307, '#734339', { pos: [0.105, 0.947, -0.391], ...CLOTH });
    for (const side of [-1, 1]) {
      b.box(0.432, 0.042, 0.376, PAL.wood, { pos: [0.114, 0.949 + 0.102 * side, -0.396], rot: [side * 0.232, 0, 0], ...WOOD });
      b.box(0.084, 0.04, 0.168, PAL.woodDark, { pos: [0.116, 0.949 + 0.154 * side, -0.627], rot: [side * 0.232, 0, 0], ...WOOD });
    }
    b.beam([0.11, 0.952, -0.216], [0.073, 0.866, -0.033], 0.06, STEEL, { ...IRON, r2: 0.025 });
  });
  moved(b, turnY(-0.25, 0.432, 0, 0.194), () => {
    b.cyl(0.246, 0.268, 0.869, PAL.bark, { pos: [0, 0.234, 0], kind: KIND.BARK }, 9);
    for (const y of [0.183, 0.57]) b.cyl(0.266, 0.27, 0.055, PAL.iron, { pos: [0, y, 0], ...IRON }, 9);
    b.cyl(0.24, 0.24, 0.027, PAL.woodLight, { pos: [0, 0.677, 0], ...WOOD }, 9);
    b.box(0.346, 0.061, 0.277, TONE.steel, { pos: [0, 0.717, 0], ...IRON });
    b.box(0.201, 0.156, 0.19, PAL.iron, { pos: [0, 0.8, 0], ...IRON });
    b.box(0.433, 0.119, 0.22, TONE.steel, { pos: [-0.028, 0.919, 0], ...IRON });
    b.box(0.451, 0.034, 0.233, PAL.tin, { pos: [-0.032, 0.993, 0], ...IRON });
    b.beam([0.17, 0.925, 0], [0.431, 0.967, 0], 0.102, STEEL, { ...IRON, r2: 0.016 }, 9);
    b.box(0.178, 0.089, 0.092, PAL.iron, { pos: [-0.068, 1.056, -0.045], rot: [0, 0.14, 0], ...IRON });
    b.beam([-0.066, 1.06, -0.048], [0.022, 0.935, 0.356], 0.024, PAL.wood, WOOD);
  });
}

/** A low folding cot with crossed driftwood legs, a striped wool blanket
 * and a bag of spare clothes at the head for a pillow. */
function bed(b: Builder): void {
  for (const side of [-1, 1]) {
    const x = side * .56;
    for (const foot of [-1, 1]) {
      b.beam([x, -.16, -.44 * foot], [x, .38, .31 * foot], .04, PAL.wood, WOOD, 7);
    }
    b.bolt(x + side * .04, .155, 0, BRASS, .027, 'x');
    const z = side * .32;
    b.beam([-.765, .36, z], [.765, .36, z], .048, PAL.woodLight, WOOD, 8);
    for (const end of [-1, 1]) {
      b.box(.085, .12, .11, ROPE, { pos: [end * .56, .36, z], kind: KIND.ROPE });
    }
  }
  b.box(1.47, .115, .63, PAL.cream, { pos: [0, .39, 0], ...CLOTH });
  b.box(1.05, .11, .684, PAL.rust, { pos: [.21, .498, 0], ...CLOTH });
  b.box(.16, .142, .69, PAL.rustLight, { pos: [-.29, .51, 0], ...CLOTH });
  for (const x of [.38, .52, .61]) {
    b.box(x === .38 ? .085 : .036, .12, .695, PAL.cream, { pos: [x, .498, 0], ...CLOTH });
  }
  b.box(.315, .138, .54, '#f2d7a2', { pos: [-.554, .519, .013], rot: [.035, -.065, -.115], ...CLOTH });
}

export const CAMP_ART: Record<CampStation, (b: Builder) => void> = { fire, bench, smoker, forge, bed };

/** The canoe's sage canvas and cream blanket carried on the shoulders. The
 * torso's origin is the hip, its back is -z. */
export function campPack(): THREE.Mesh {
  const pack = gear.bag();
  pack.geometry.translate(0, -.022, 0);
  pack.name = 'camp pack';
  return pack;
}
