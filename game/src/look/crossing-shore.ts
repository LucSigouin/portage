/**
 * What stands along the headland between Pointer Landing and Bell Dock (`data/crossing.ts`; feedback 63: "the world
 * feels empty just the same trees models"): a run of big, different shapes, one after another, so the shore has
 * places to steer by. Most are the country's own landmarks standing somewhere new. The fallen cedar and the split
 * boulders are drawn here. Tom's paddle hangs from the leaning pine until someone takes it.
 */
import * as THREE from 'three';
import { SHORE_SIGHTS, TOMS_PADDLE } from '../data/crossing.ts';
import type { ShoreKind, ShoreSight } from '../data/crossing.ts';
import type { LandmarkKind } from '../data/index.ts';
import { terrainHeight } from '../sim/index.ts';
import type { GameState } from '../sim/index.ts';
import { KIND } from './b2/detail.js';
import { Builder } from './b2/geo.js';
import type { Triple } from './b2/geo.js';
import { PAL } from './b2/palette.js';
import { landmarkGeometry, landmarkInk } from './landmarks.ts';
import { seededRandom } from './scatter.ts';
import { watchDistance, within } from './world/distance.ts';
import { splitStone } from './world/granite.ts';
import { PEN } from './world/kit.ts';

const LANDMARK: Partial<Record<ShoreKind, LandmarkKind>> = {
  boom_logs: 'boom_logs', burn_snags: 'burn_snags', paddle_pine: 'leaning_pine', beaver_lodge: 'beaver_lodge',
};

/** Every stroke inside this, the outline outside it, and nothing at all past the last. Metres from the eye. */
const FINE = [150, 175] as const;
const DRAWN = [560, 600] as const;

/** A cedar the bank let go of: roots in the air, the trunk down over the water, its green still on. */
function fallenCedar(builder: Builder, detail: boolean): void {
  const random = seededRandom(63);
  const spine: Triple[] = [[0, 0.9, 1.1], [0.1, 1.15, -1.5], [0.35, 0.95, -4.8], [0.3, 0.35, -8.4], [0.1, -0.15, -10.6]];
  builder.tube(spine, 0.3, PAL.bark, { kind: KIND.BARK, steps: detail ? 22 : 8 }, detail ? 8 : 5);
  builder.sphere(1.25, '#76624c', { pos: [0, 0.75, 1.5], scale: [1.15, 1.05, 0.4], rot: [0.2, 0, 0], kind: KIND.SOIL }, detail ? 10 : 6);
  for (let root = 0; root < (detail ? 11 : 5); root += 1) {
    const angle = (root / (detail ? 11 : 5)) * Math.PI * 2;
    const out = 1.4 + random() * 0.7;
    builder.beam([Math.cos(angle) * 0.4, 0.85 + Math.sin(angle) * 0.4, 1.5], [Math.cos(angle) * out, 0.85 + Math.sin(angle) * out, 1.75 + random() * 0.6], 0.07, PAL.bark, { r2: 0.02, kind: KIND.BARK }, 5);
  }
  const at = (along: number): Triple => {
    const place = along * (spine.length - 1);
    const from = Math.min(spine.length - 2, Math.floor(place));
    const part = place - from;
    return [0, 1, 2].map((axis) => spine[from][axis] + (spine[from + 1][axis] - spine[from][axis]) * part) as Triple;
  };
  const limbs = detail ? 18 : 8;
  for (let limb = 0; limb < limbs; limb += 1) {
    const foot = at(0.32 + 0.6 * (limb / limbs));
    const side = limb % 2 ? 1 : -1;
    const reach = 1.1 + random() * 1.3;
    const lift = limb % 3 === 0 ? 1.1 + random() * 0.9 : 0.1 + random() * 0.5;
    const tip: Triple = [foot[0] + side * reach * (limb % 3 === 0 ? 0.35 : 1), foot[1] + lift, foot[2] - 0.5 - random() * 0.6];
    builder.beam(foot, tip, 0.05, PAL.bark, { r2: 0.02, kind: KIND.BARK }, 4);
    // Flat sprays, drooping: a cedar's, not a spruce's.
    for (let spray = 0; spray < (detail ? 3 : 1); spray += 1) {
      const share = 0.55 + spray * 0.25;
      builder.sphere(0.55, limb % 4 === 0 ? '#8a8f55' : spray % 2 ? PAL.sage : PAL.sageDeep, {
        pos: [foot[0] + (tip[0] - foot[0]) * share, foot[1] + (tip[1] - foot[1]) * share - 0.08, foot[2] + (tip[2] - foot[2]) * share],
        scale: [1.25, 0.34, 0.85], rot: [random() * 0.5, random() * 3, side * 0.35], kind: KIND.LEAF,
      }, detail ? 7 : 5);
    }
  }
}

/** Boulders the ice split and left at the waterline, the biggest as tall as a paddler. */
function boulders(builder: Builder, detail: boolean): void {
  const blocks: [number, number, number, number, number, number, 'moss' | 'shelf' | 'quartz' | 'bare'][] = [
    [0, 0, 2.6, 2.3, 2.1, 0.4, 'moss'], [2.3, 0.5, 1.9, 1.5, 1.7, 1.2, 'quartz'], [-2, -0.6, 1.6, 1.1, 1.5, 2.2, 'shelf'],
    [0.9, -2.2, 1.3, 0.9, 1.2, 0.9, 'bare'], [-3.6, 0.6, 1, 0.7, 1, 0.2, 'bare'],
  ];
  const tones = ['#b3aba3', '#c3a79c', '#a59f9b'];
  blocks.slice(0, detail ? 5 : 3).forEach(([x, z, width, height, depth, turn, profile], index) => {
    splitStone(builder, width, height, depth, tones[index % 3], { pos: [x, height / 2 - 0.35, z], rot: [0.08 * (index - 2), turn, 0.06 * index] }, profile);
  });
}

const DRAWN_HERE: Partial<Record<ShoreKind, (builder: Builder, detail: boolean) => void>> = { sweeper: fallenCedar, boulders };

const library = new Map<ShoreKind, { fine: THREE.BufferGeometry; far: THREE.BufferGeometry }>();
function shapesOf(kind: ShoreKind): { fine: THREE.BufferGeometry; far: THREE.BufferGeometry } {
  const landmark = LANDMARK[kind];
  if (landmark) {
    const fine = landmarkGeometry(landmark);
    return { fine, far: fine.userData.far as THREE.BufferGeometry };
  }
  let made = library.get(kind);
  if (!made) {
    const draw = (detail: boolean): THREE.BufferGeometry => {
      const builder = new Builder(6300 + kind.length);
      DRAWN_HERE[kind]!(builder, detail);
      return builder.geometry();
    };
    made = { fine: draw(true), far: draw(false) };
    library.set(kind, made);
  }
  return made;
}

/** Tom's paddle on its cord, blade down, red to the shoulder. The origin is where the cord is tied. */
function hungPaddle(): THREE.Mesh {
  const builder = new Builder(6363);
  builder.beam([0, 0, 0], [0, -1.6, 0], 0.012, '#d9c79b', PEN, 4);
  builder.beam([0, -1.5, 0], [0, -2.95, 0], 0.032, PAL.woodLight, { kind: KIND.WOOD }, 7);
  builder.beam([-0.09, -1.52, 0], [0.09, -1.52, 0], 0.035, PAL.woodDark, { kind: KIND.WOOD }, 6);
  builder.box(0.2, 0.62, 0.035, '#bc3823', { pos: [0, -3.2, 0], kind: KIND.PAINT });
  builder.box(0.13, 0.12, 0.034, '#bc3823', { pos: [0, -2.86, 0], kind: KIND.PAINT });
  builder.box(0.17, 0.05, 0.04, '#fff2bb', { pos: [0, -3.0, 0], kind: KIND.PAINT });
  const mesh = builder.mesh();
  mesh.name = 'toms_paddle';
  return mesh;
}

// The crossing tree stands on Cold Creek's painted bedrock. Its trunk
// reaches the pickup just above the falling sheet.
const PINE_LEDGE = 4.37;
const HANG_HEIGHT = PINE_LEDGE + 6.05;

// The near and far pine have different branch tips. Give both the same
// bare crook and wind the cord twice around it, clear of the lower sprays.
function paddleBough() {
  const b = new Builder(5733);
  const bark = { kind: KIND.BARK };
  b.beam([2.12, .19, -.25], [1.16, .04, 0], .155, '#614231', { ...bark, r2: .116 });
  b.beam([1.24, .04, 0], [.51, .112, 0], .12, '#704737', { ...bark, r2: .094 });
  b.beam([.53, .112, 0], [-.18, .112, 0], .097, '#603d2d', { ...bark, r2: .083 });
  b.beam([-.14, .112, 0], [-.49, .29, -.08], .085, '#734b33', { ...bark, r2: .04 });
  b.beam([-.33, .21, -.04], [-.46, .47, .02], .05, '#694233', { ...bark, r2: .017 });
  for (const x of [-.021, .021])
    b.torus(.094, .022, '#dbb678', { ...PEN, pos: [x, .112, 0], rot: [0, Math.PI / 2, 0] }, 14, 5);
  b.sphere(.039, '#c39658', { ...PEN, pos: [0, 0, 0] }, 7);
  return b.mesh();
}

export class CrossingShore {
  readonly group = new THREE.Group();
  readonly paddle: THREE.Mesh;
  private readonly branch = paddleBough();

  constructor() {
    this.group.name = 'crossing shore';
    for (const sight of SHORE_SIGHTS) this.group.add(this.stand(sight));
    this.paddle = hungPaddle();
    this.paddle.position.set(TOMS_PADDLE.x - 1.4, HANG_HEIGHT, TOMS_PADDLE.z + .42);
    this.branch.position.copy(this.paddle.position);
    const pine = this.group.getObjectByName('shore:paddle_pine')!;
    pine.attach(this.branch);
    this.paddle.scale.setScalar(1.3);
    this.group.add(this.paddle);
  }

  private stand(sight: ShoreSight): THREE.Mesh {
    const { fine, far } = shapesOf(sight.kind);
    const mesh = new THREE.Mesh(far, landmarkInk(LANDMARK[sight.kind]));
    mesh.name = `shore:${sight.kind}`;
    mesh.position.set(sight.x, Math.max(-0.15, terrainHeight(sight.x, sight.z)) - 0.1, sight.z);
    if (sight.kind === 'paddle_pine') mesh.position.y = PINE_LEDGE;
    mesh.rotation.y = -sight.bearing;
    mesh.scale.setScalar(sight.scale);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    let near = false;
    watchDistance((eye) => {
      const distance = Math.hypot(eye.x - sight.x, eye.z - sight.z);
      mesh.visible = within(mesh.visible, distance, DRAWN);
      near = within(near, distance, FINE);
      mesh.geometry = near ? fine : far;
    });
    return mesh;
  }

  /** The paddle turns a little on its cord, and is gone once it is aboard. */
  sync(state: GameState, time: number): void {
    const { x, z } = state.canoe.position;
    this.paddle.visible = !state.flags.toms_paddle && Math.hypot(TOMS_PADDLE.x - x, TOMS_PADDLE.z - z) < 260;
    if (!this.paddle.visible) return;
    this.paddle.rotation.y = 0.5 * Math.sin(time * 0.6);
    this.paddle.rotation.z = 0.035 * Math.sin(time * 1.1);
  }

  dispose(): void {
    for (const { fine, far } of library.values()) {
      fine.dispose();
      far.dispose();
    }
    library.clear();
    this.branch.geometry.dispose();
    this.paddle.geometry.dispose();
  }
}
