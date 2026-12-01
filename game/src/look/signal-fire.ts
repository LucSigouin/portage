/**
 * Dad's signal fire at the Cairn (LORE.md, the Cairn and ending A; jar 24): "a stack of dry spruce laid ready and never
 * lit", rebuilt every year "in case". Two parts:
 *
 * - `signalWood`: the node's own drawing (`nodes.ts`, `beacon_lamp`). Laid ready, it is a crib of split spruce four
 *   courses high inside a cone of long dry poles, birch bark and kindling at its foot, green boughs heaped on top for
 *   the smoke. Once lit (the node is used up) the same stack stands charred, with embers in its heart.
 * - `SignalFire`: the fire itself, drawn from the game's clock alone (`data/lastact.ts`): it catches from the foot over
 *   `catchSeconds`, the green boughs start to smoke white after `smokeSeconds`, and a tall column of smoke leans away
 *   on the wind. Flames and smoke are two instanced meshes, two draw calls, whatever the size of the fire.
 *
 * No motion rule holds any more (Luc, 2026-11-17): the flames lick and the smoke rolls. Everything moves on the game's
 * clock, so a paused game holds the fire still and every crewmate sees the same fire.
 */
import * as THREE from 'three';
import { LAST_ACT } from '../data/lastact.ts';
import type { GameState } from '../sim/index.ts';
import { KIND } from './b2/detail.js';
import { Builder, THIN } from './b2/geo.js';
import type { PieceOptions } from './b2/geo.js';
import { GU, PAL } from './b2/palette.js';
import type { NodeStage } from './nodes.ts';
import { instancedMesh } from './props.ts';
import { seededRandom } from './scatter.ts';

const SPRUCE_DRY = '#a88f6a';
const SPRUCE_GREY = '#9b8f7e';
const BOUGH = '#4f6b55';
const BOUGH_DARK = '#3d5546';
const CHAR = '#3a3330';
const EMBER = '#e2783a';

/** The node: Dad's signal wood, laid ready; once lit, the charred stack with embers. Foot at y = 0, about 1.3 m across. */
export function signalWood(builder: Builder, stage: NodeStage): void {
  const random = seededRandom(1931);
  // A ring of stones round it, as Dad laid it.
  for (let stone = 0; stone < 14; stone += 1) {
    const angle = (stone / 14) * Math.PI * 2 + random() * 0.2;
    builder.sphere(0.12 + random() * 0.07, stone % 4 ? PAL.granite : PAL.graniteDark, { pos: [Math.cos(angle) * 0.95, 0.05, Math.sin(angle) * 0.95], scale: [1.3, 0.62, 1.05], kind: KIND.STONE }, 6);
  }
  /** The crib: four courses of split spruce, each laid across the one below. */
  const crib = (tone: (course: number, log: number) => string, kind: PieceOptions['kind']): void => {
    for (let course = 0; course < 4; course += 1) {
      const y = 0.09 + course * 0.13;
      const across = course % 2 === 0;
      for (const side of [-1, 1]) {
        const offset = side * (0.38 - course * 0.03);
        const from: [number, number, number] = across ? [-0.55, y, offset] : [offset, y, -0.55];
        const to: [number, number, number] = across ? [0.55, y + 0.01, offset] : [offset, y + 0.01, 0.55];
        builder.beam(from, to, 0.07, tone(course, side), { r2: 0.06, kind }, 6);
      }
    }
  };
  stage.fresh(() => {
    crib((course, side) => ((course + side) % 3 === 0 ? SPRUCE_GREY : SPRUCE_DRY), KIND.WOOD);
    // The cone of long dry poles over the crib, tied at the top.
    for (let pole = 0; pole < 11; pole += 1) {
      const angle = (pole / 11) * Math.PI * 2 + random() * 0.15;
      const foot = 0.62 + random() * 0.08;
      builder.beam([Math.cos(angle) * foot, 0.02, Math.sin(angle) * foot], [Math.cos(angle) * 0.07, 1.62 + random() * 0.12, Math.sin(angle) * 0.07], 0.035, pole % 3 ? SPRUCE_DRY : SPRUCE_GREY, { r2: 0.02, kind: KIND.WOOD }, 5);
    }
    builder.torus(0.09, 0.016, '#b9a774', { pos: [0, 1.5, 0], rot: [Math.PI / 2, 0, 0], kind: KIND.ROPE }, 8);
    // Kindling and curls of birch bark at its foot, on the side the wind comes from.
    for (let stick = 0; stick < 9; stick += 1) {
      const angle = -0.8 + stick * 0.18;
      builder.beam([Math.cos(angle) * 0.74, 0.03, Math.sin(angle) * 0.74], [Math.cos(angle) * 0.42, 0.28, Math.sin(angle) * 0.42], 0.014, '#c9b48d', { kind: KIND.WOOD }, 4);
    }
    for (let curl = 0; curl < 4; curl += 1) builder.torus(0.06, 0.02, PAL.birch, { pos: [0.6 + curl * 0.04, 0.06, -0.3 + curl * 0.2], rot: [0.4, curl, 0], kind: KIND.BIRCH }, 8);
    // Green boughs heaped round the top of the cone: the smoke a plane can see.
    for (let bough = 0; bough < 9; bough += 1) {
      const angle = (bough / 9) * Math.PI * 2 + 0.3;
      const y = 1.05 + (bough % 3) * 0.14;
      builder.cone(0.24, 0.62, bough % 2 ? BOUGH : BOUGH_DARK, { pos: [Math.cos(angle) * 0.26, y, Math.sin(angle) * 0.26], rot: [Math.sin(angle) * 1.1, 0, -Math.cos(angle) * 1.1], kind: KIND.NEEDLE }, 7);
    }
  });
  stage.spent(() => {
    // Burned down to the crib, black, with a red heart; ash in a ring inside the stones.
    builder.cyl(0.78, 0.82, 0.04, '#8e8780', { pos: [0, 0.02, 0], flat: true, kind: KIND.PLAIN }, 16);
    crib((course) => (course === 3 ? CHAR : course % 2 ? '#4a403a' : CHAR), KIND.BARK);
    for (let stub = 0; stub < 7; stub += 1) {
      const angle = (stub / 7) * Math.PI * 2;
      builder.beam([Math.cos(angle) * 0.55, 0.05, Math.sin(angle) * 0.55], [Math.cos(angle) * 0.18, 0.62 + (stub % 3) * 0.12, Math.sin(angle) * 0.18], 0.04, CHAR, { kind: KIND.BARK }, 5);
    }
    builder.sphere(0.3, EMBER, { pos: [0, 0.22, 0], scale: [1.3, 0.5, 1.3], flat: true, glow: 0.85, kind: KIND.PLAIN }, 10);
  });
}

/** How many flame tongues and smoke puffs the fire has at its height. */
const FLAMES = 16;
const PUFFS = 44;
/** A puff's life from the stack to gone, seconds. */
const PUFF_LIFE = 17;
/** The fire burns at its full height this long, then settles to a steady camp-sized blaze for the night. */
const FULL_SECONDS = 600;
const SETTLE_SECONDS = 300;
const SETTLED = 0.45;

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const share = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return share * share * (3 - 2 * share);
};

/** How fierce Dad's fire is, 0 to 1, this many seconds after it was lit: catching, roaring, then settled. */
export function fireStrength(since: number): number {
  if (since < 0) return 0;
  const caught = smoothstep(0, LAST_ACT.catchSeconds, since) * 0.85 + Math.min(1, since / LAST_ACT.catchSeconds) * 0.15;
  const settle = 1 - (1 - SETTLED) * smoothstep(FULL_SECONDS, FULL_SECONDS + SETTLE_SECONDS, since);
  return caught * settle;
}

/** One flame tongue: an orange cone round a yellow one, a dab of deep red at its root. Foot at y = 0, 1 m tall. */
function flameGeometry(): THREE.BufferGeometry {
  const builder = new Builder(7171);
  const flame = { glow: 1, flat: true, kind: KIND.PLAIN } as const;
  builder.cone(0.17, 1, '#ee8a3c', { ...flame, pos: [0, 0.5, 0] }, 9);
  builder.cone(0.1, 0.7, '#ffd98a', { ...flame, pos: [0, 0.35, -0.07], id: THIN }, 8);
  builder.sphere(0.2, '#c8502f', { ...flame, pos: [0, 0.04, 0], scale: [1.2, 0.5, 1.2], id: THIN }, 8);
  return builder.geometry();
}

/** One puff: three overlapping washes, no pen line (B2's smoke). About 1 m across. */
function puffGeometry(): THREE.BufferGeometry {
  const builder = new Builder(7272);
  // Some flat colour shows through the shade (`glow`): white bough smoke, not a grey stone in the sky.
  const smoke = { flat: true, kind: KIND.PLAIN, id: THIN, glow: 0.5 } as const;
  builder.sphere(0.5, '#ebe8de', { ...smoke, pos: [0, 0, 0] }, 9);
  builder.sphere(0.36, '#dcdad0', { ...smoke, pos: [0.36, -0.08, 0.1] }, 8);
  builder.sphere(0.32, '#f2efe6', { ...smoke, pos: [-0.3, 0.1, -0.12] }, 8);
  return builder.geometry();
}

const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const scale = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** Dad's fire burning at the cairn: flames over the stack and a column of smoke. Place `group` at the stack's foot. */
export class SignalFire {
  readonly group = new THREE.Group();
  readonly flames: THREE.InstancedMesh;
  readonly smoke: THREE.InstancedMesh;
  /** True while there is a fire to draw. */
  burning = false;
  /** 0 to 1: how fierce it is this frame (the lamp's glow follows it). */
  strength = 0;
  private readonly flameSeeds: { angle: number; reach: number; lift: number; height: number; speed: number; phase: number }[] = [];

  constructor() {
    const random = seededRandom(4242);
    const none = Array.from({ length: FLAMES }, () => ({ x: 0, y: 0, z: 0, yaw: 0, scale: 0 }));
    this.flames = instancedMesh(flameGeometry(), none, 77);
    this.smoke = instancedMesh(puffGeometry(), Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, yaw: 0, scale: 0 })), 78);
    for (const mesh of [this.flames, this.smoke]) mesh.frustumCulled = false;
    for (let index = 0; index < FLAMES; index += 1) {
      // The middle ones tall, the outer ones short and low: a fire's shape, not a row of candles.
      const reach = index < 4 ? random() * 0.15 : 0.2 + random() * 0.42;
      this.flameSeeds.push({
        angle: random() * Math.PI * 2, reach, lift: 0.15 + random() * 0.4,
        height: (index < 4 ? 3.6 : 1.7) * (0.8 + random() * 0.45), speed: 5 + random() * 5, phase: random() * 10,
      });
    }
    this.group.add(this.flames, this.smoke);
    this.group.visible = false;
  }

  /** Draw the fire as it is at `state.time`. */
  sync(state: GameState): void {
    const lit = state.flags.beacon_lit === true;
    // A fire lit in a save from before the plane has no lighting time: it has long since caught.
    const since = !lit ? -1 : state.beaconLitAt === undefined ? FULL_SECONDS + SETTLE_SECONDS : state.time - state.beaconLitAt;
    this.strength = fireStrength(since);
    this.burning = lit && this.strength > 0;
    this.group.visible = this.burning;
    if (!this.burning) return;
    this.syncFlames(state.time, since);
    this.syncSmoke(state.time, since);
  }

  private syncFlames(time: number, since: number): void {
    const strength = this.strength;
    const caught = Math.min(1, since / LAST_ACT.catchSeconds);
    // The wind leans the flames over a little.
    const windX = GU.uWind.value.x;
    const windZ = GU.uWind.value.y;
    const lean = Math.min(0.35, GU.uWind.value.z * 0.05);
    this.flameSeeds.forEach((seed, index) => {
      // It catches from the windward foot and climbs: the outer, low flames first.
      const order = index < 4 ? 0.55 + index * 0.1 : (index - 4) / (FLAMES - 4) * 0.5;
      const on = smoothstep(order, order + 0.25, caught);
      if (on <= 0) {
        this.flames.setMatrixAt(index, ZERO);
        return;
      }
      const lick = 0.78 + 0.16 * Math.sin(time * seed.speed + seed.phase) + 0.08 * Math.sin(time * seed.speed * 2.3 + seed.phase * 1.7);
      const tall = seed.height * strength * on * lick;
      const wide = (0.8 + 0.5 * strength) * (0.85 + 0.15 * Math.sin(time * seed.speed * 0.7 + seed.phase));
      position.set(Math.cos(seed.angle) * seed.reach, seed.lift * (0.6 + 0.4 * strength), Math.sin(seed.angle) * seed.reach);
      euler.set(lean * windZ + 0.06 * Math.sin(time * 3 + seed.phase), seed.angle, -lean * windX, 'YXZ');
      quaternion.setFromEuler(euler);
      scale.set(wide, tall, wide);
      this.flames.setMatrixAt(index, matrix.compose(position, quaternion, scale));
    });
    this.flames.instanceMatrix.needsUpdate = true;
  }

  private syncSmoke(time: number, since: number): void {
    const windX = GU.uWind.value.x;
    const windZ = GU.uWind.value.y;
    const drift = 0.6 + Math.min(6, GU.uWind.value.z) * 0.45;
    for (let index = 0; index < PUFFS; index += 1) {
      const age = (((time + (index * PUFF_LIFE) / PUFFS) % PUFF_LIFE) + PUFF_LIFE) % PUFF_LIFE;
      // A puff that left the stack before the boughs took has never been.
      const born = since - age;
      if (born < LAST_ACT.smokeSeconds) {
        this.smoke.setMatrixAt(index, ZERO);
        continue;
      }
      const share = age / PUFF_LIFE;
      // Rolling up off the boughs at a walking pace, then climbing on as it cools and spreads; a fiercer fire sends it higher.
      const rise = (2.2 + 1.6 * age + 0.13 * age * age) * (0.55 + 0.45 * this.strength);
      const sway = Math.sin(age * 0.6 + index * 2.1) * 0.35 * age;
      const away = drift * age * (0.4 + share * 0.9);
      position.set(windX * away - windZ * sway, rise, windZ * away + windX * sway);
      const grow = (1.1 + 0.36 * age) * (0.6 + 0.4 * this.strength);
      // Born small out of the boughs, and thinned to nothing at the top.
      const fade = Math.min(1, age / 1.2) * Math.min(1, (1 - share) / 0.3) ** 0.7;
      const size = grow * fade;
      euler.set(0, index * 1.7 + age * 0.1, 0);
      quaternion.setFromEuler(euler);
      scale.set(size * 1.15, size * 0.85, size);
      this.smoke.setMatrixAt(index, matrix.compose(position, quaternion, scale));
    }
    this.smoke.instanceMatrix.needsUpdate = true;
  }
}
