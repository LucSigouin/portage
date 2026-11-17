/**
 * The bush plane that answers Dad's fire (LORE.md ending A; jar 24: "Wren's plane crosses on the first"): a high-wing
 * float plane, cream with a red stripe and red tips (Wren's colours: the old yellow one at Plane Bay is a wreck). It
 * comes out of the murk low over the lake, crosses the fire once rocking its wings, and climbs away. Drawn in the same
 * hand as the wreck (`world/wilds.ts`, `loft` and `foil`), at true size: 14.6 m of wing.
 *
 * When it flies is the game's clock (`data/lastact.ts`), the same on every screen: it is over the fire at
 * `planeOverSeconds`, the moment the rules say `plane_passed`. Which way it comes is each screen's own: it flies at the
 * viewer over the fire, from the far side, so whoever lit the fire sees it come (a look choice, `chooseWay`): the
 * viewer is this screen's own player, where they stand the first frame the plane is in the air.
 */
import * as THREE from 'three';
import { NODES_BY_ID, NODE_IDS } from '../data/index.ts';
import { LAST_ACT } from '../data/lastact.ts';
import { terrainHeight } from '../sim/index.ts';
import type { GameState } from '../sim/index.ts';
import { KIND } from './b2/detail.js';
import { Builder, THIN, piece } from './b2/geo.js';
import type { Triple } from './b2/geo.js';
import { PAL } from './b2/palette.js';
import { PEN, TONE } from './world/kit.ts';
import { foil, loft } from './world/wilds.ts';
import type { Section, Station } from './world/wilds.ts';

export const PLANE_COLOURS = { body: '#ece4cf', belly: '#d9d0b9', stripe: '#a8382c', float: '#a2abab' } as const;
const C = PLANE_COLOURS;

/** The plane in level flight, nose toward -z, wheels-up on its floats, the floats' keels at y = 0. */
export function drawPlane(builder: Builder): void {
  const body: Section[] = [
    { z: -4.35, y: 2.05, w: 0.5, h: 0.5 }, { z: -4.1, y: 2.05, w: 0.58, h: 0.58 }, { z: -3.5, y: 2.08, w: 0.62, h: 0.64 },
    { z: -3.0, y: 2.15, w: 0.64, h: 0.72 }, { z: -2.2, y: 2.2, w: 0.64, h: 0.77 }, { z: -1.0, y: 2.2, w: 0.63, h: 0.77 },
    { z: 0.0, y: 2.22, w: 0.58, h: 0.7 }, { z: 1.0, y: 2.28, w: 0.48, h: 0.58 }, { z: 2.2, y: 2.38, w: 0.36, h: 0.45 },
    { z: 3.4, y: 2.48, w: 0.25, h: 0.33 }, { z: 4.5, y: 2.58, w: 0.15, h: 0.24 }, { z: 5.15, y: 2.62, w: 0.07, h: 0.16 }, { z: 5.2, y: 2.62, w: 0.01, h: 0.02 },
  ];
  loft(builder, body, 18, (along, angle) => {
    const z = -4.35 + along * 9.5;
    const up = Math.sin(angle);
    const side = Math.abs(Math.cos(angle));
    if (z > -2.85 && z < -0.75 && Math.abs(z + 1.8) > 0.12 && up > 0.12 && up < 0.82 && side > 0.4) return TONE.glassDark;
    if (z > -3.05 && z < -2.75 && up > 0.6) return TONE.glassDark;
    // The red stripe from the cowl to the tail, and a red cowl.
    if (up > -0.16 && up < 0.06) return C.stripe;
    if (z < -3.5) return C.stripe;
    return up < -0.5 ? C.belly : C.body;
  }, { power: 2.8 });
  builder.torus(0.5, 0.06, PAL.iron, { pos: [0, 2.05, -4.36], kind: KIND.METAL }, 14);
  builder.cone(0.2, 0.32, PAL.tin, { pos: [0, 2.05, -4.5], rot: [-Math.PI / 2, 0, 0], kind: KIND.METAL }, 8);
  // The high wing, red at the tips.
  const half = 7.3;
  const spans = [-1, -0.97, -0.9, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 0.9, 0.97, 1];
  const wing = spans.map((share): Station => {
    const tip = Math.max(0, (Math.abs(share) - 0.85) / 0.15);
    const round = 1 - Math.sqrt(Math.max(0, 1 - tip * tip));
    return { lead: [share * half, 2.98 + Math.abs(share) * half * 0.03 + 0.02, -2.6 + round * 0.55], chord: 2.05 - round * 1.2 - Math.abs(share) * 0.15, thick: 0.13 - Math.abs(share) * 0.04 };
  });
  foil(builder, wing, [0, 0, 1], [0, 1, 0], 12, (along, upper) => (Math.abs(along - 0.5) > 0.4 ? C.stripe : upper ? C.body : C.belly));
  for (const side of [-1, 1]) {
    builder.plank([side * 0.55, 1.62, -1.55], [side * 3.4, 2.98 + 3.4 * 0.03, -1.65], 0.16, 0.05, C.belly, { kind: KIND.PAINT });
    builder.beam([side * 0.7, 3.04, -0.95], [side * 6.6, 3.04 + 6.6 * 0.03, -0.98], 0.012, PAL.iron, PEN, 3);
    builder.sphere(0.07, side < 0 ? '#a33a2e' : '#4f7f5a', { pos: [side * 7.32, 3.2, -1.7], flat: true, glow: 0.6, kind: KIND.PLAIN }, 6);
  }
  // The tail: tailplane, fin and rudder, the rudder red.
  const tail = [-1, -0.5, 0, 0.5, 1].map((share): Station => ({ lead: [share * 2.1, 2.6, 4.15 + Math.abs(share) * 0.45], chord: 1.05 - Math.abs(share) * 0.4, thick: 0.05 }));
  foil(builder, tail, [0, 0, 1], [0, 1, 0], 8, (_along, upper) => (upper ? C.body : C.belly));
  const fin = [0, 0.33, 0.66, 1].map((share): Station => ({ lead: [0, 2.68 + share * 1.55, 3.6 + share * 0.95], chord: 1.6 - share * 0.75, thick: 0.05 }));
  foil(builder, fin, [0, 0, 1], [1, 0, 0], 8, (along) => (along > 0.55 ? C.stripe : C.body));
  builder.beam([-1.9, 2.62, 4.95], [1.9, 2.62, 4.95], 0.012, PAL.iron, PEN, 3);
  // The cabin door and the exhaust stub.
  for (const [a, b] of [[[-0.66, 1.65, -2.2], [-0.66, 2.75, -2.2]], [[-0.66, 1.65, -1.15], [-0.66, 2.75, -1.15]]] as const) builder.beam(a as unknown as Triple, b as unknown as Triple, 0.012, PAL.iron, PEN, 3);
  builder.beam([0.55, 1.62, -3.6], [0.75, 1.5, -3.3], 0.05, PAL.iron, { kind: KIND.METAL }, 6);
  // The floats, level, and their struts.
  const floatSections = (x: number): Section[] => [
    { z: -3.95, x, y: 0.62, w: 0.01, h: 0.01 }, { z: -3.9, x, y: 0.6, w: 0.08, h: 0.05 }, { z: -3.4, x, y: 0.5, w: 0.26, h: 0.22 }, { z: -2.6, x, y: 0.42, w: 0.36, h: 0.34 },
    { z: -1.5, x, y: 0.4, w: 0.38, h: 0.37 }, { z: 0, x, y: 0.39, w: 0.38, h: 0.38 }, { z: 0.06, x, y: 0.45, w: 0.37, h: 0.32 },
    { z: 1.5, x, y: 0.53, w: 0.3, h: 0.22 }, { z: 2.6, x, y: 0.61, w: 0.2, h: 0.11 }, { z: 3.2, x, y: 0.65, w: 0.06, h: 0.03 }, { z: 3.24, x, y: 0.66, w: 0.01, h: 0.01 },
  ];
  for (const side of [-1, 1]) {
    const x = side * 1.35;
    loft(builder, floatSections(x), 12, (along, angle) => (Math.sin(angle) > 0.7 ? '#878f8f' : along > 0.85 && Math.sin(angle) < 0 ? '#737a7a' : C.float), { power: 3.2, kind: KIND.METAL, keel: 0.1 });
    builder.plank([x, 0.64, 3.12], [x, 0.3, 3.32], 0.03, 0.22, PAL.iron, { kind: KIND.METAL });
    for (const z of [-1.8, 0.4]) builder.beam([side * 0.42, 1.52, z], [x, 0.77, z], 0.045, PAL.iron, { kind: KIND.METAL }, 5);
    builder.beam([side * 0.42, 1.52, -1.8], [x, 0.77, 0.4], 0.03, PAL.iron, { kind: KIND.METAL }, 4);
  }
}

/** The turning prop: two blades, and the pale disc they make. Centre at the origin, turning about z. */
function propGeometry(): { blades: THREE.Mesh; disc: THREE.Mesh } {
  const builder = new Builder(9191);
  builder.plank([0, 0, 0], [0, 1.15, 0], 0.18, 0.04, PAL.iron, { kind: KIND.METAL, twist: 0.4 });
  builder.plank([0, 0, 0], [0, -1.15, 0], 0.18, 0.04, PAL.iron, { kind: KIND.METAL, twist: -0.4 });
  builder.sphere(0.03, PAL.ochre, { pos: [0, 1.1, -0.03], flat: true, kind: KIND.PLAIN }, 5);
  builder.sphere(0.03, PAL.ochre, { pos: [0, -1.1, -0.03], flat: true, kind: KIND.PLAIN }, 5);
  const blades = builder.mesh();
  const disc = piece(new THREE.CylinderGeometry(1.15, 1.15, 0.01, 24).rotateX(Math.PI / 2), '#d8d6cc', 0, THIN);
  return { blades, disc };
}

/** Where the plane is and how it sits, `seconds` from the moment it is over the fire, flying along `way` (unit, x and z). */
export function planePose(seconds: number, fire: { x: number; y: number; z: number }, way: { x: number; z: number }): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number } {
  const travelled = LAST_ACT.planeSpeed * seconds;
  // Down out of the murk to its pass, then climbing away.
  const above = seconds < 0 ? LAST_ACT.planeHeight + 0.012 * seconds * seconds : LAST_ACT.planeHeight + 1.3 * seconds + 0.04 * seconds * seconds;
  const pitch = seconds < 0 ? -0.04 : Math.min(0.16, 0.03 + seconds * 0.02);
  // It answers: two rocks of the wings as it crosses, from a second and a half before to three after.
  const window = (seconds + 1.5) / 5;
  const roll = window > 0 && window < 1 ? 0.38 * Math.sin(window * Math.PI) * Math.sin((seconds + 1.5) * ((2 * Math.PI) / 1.7)) : 0;
  return {
    // Its line runs beside the column, not through it: it banks round the smoke it came to see.
    x: fire.x + way.x * travelled - way.z * LAST_ACT.planeAside,
    y: Math.max(fire.y, 0) + above,
    z: fire.z + way.z * travelled + way.x * LAST_ACT.planeAside,
    yaw: Math.atan2(-way.x, -way.z),
    pitch,
    roll,
  };
}

/** The plane, shown only while it is in the air over the lake: `planeFrom` to `planeTo` seconds about its pass. */
export class BushPlane {
  readonly group = new THREE.Group();
  private readonly airframe: THREE.Mesh;
  private readonly prop = new THREE.Group();
  private readonly blades: THREE.Mesh;
  /** The way it flies this pass, chosen the first frame it is in the air. Null between passes. */
  private way: { x: number; z: number } | null = null;
  private readonly fire: { x: number; y: number; z: number };

  constructor() {
    const builder = new Builder(9090);
    drawPlane(builder);
    this.airframe = builder.mesh();
    const { blades, disc } = propGeometry();
    this.blades = blades;
    this.prop.add(blades, disc);
    this.prop.position.set(0, 2.05, -4.56);
    this.group.add(this.airframe, this.prop);
    this.group.rotation.order = 'YXZ';
    this.group.visible = false;
    for (const mesh of [this.airframe, blades, disc]) mesh.frustumCulled = false;
    const node = NODES_BY_ID[NODE_IDS.beaconLamp];
    this.fire = { x: node.position.x, y: terrainHeight(node.position.x, node.position.z), z: node.position.z };
  }

  /** Seconds from the pass at `state.time`, or null when there is no plane in the air. */
  static secondsFromPass(state: GameState): number | null {
    if (state.beaconLitAt === undefined || state.flags.beacon_lit !== true) return null;
    const seconds = state.time - state.beaconLitAt - LAST_ACT.planeOverSeconds;
    return seconds >= LAST_ACT.planeFrom && seconds <= LAST_ACT.planeTo ? seconds : null;
  }

  /** The way it comes: at the viewer, over the fire from its far side; the lore's bearing when the viewer is on the fire. */
  chooseWay(eye: { x: number; z: number }): { x: number; z: number } {
    const dx = eye.x - this.fire.x;
    const dz = eye.z - this.fire.z;
    const length = Math.hypot(dx, dz);
    if (length < 1) return { x: Math.sin(LAST_ACT.planeBearing), z: -Math.cos(LAST_ACT.planeBearing) };
    return { x: dx / length, z: dz / length };
  }

  sync(state: GameState, eye: { x: number; z: number }): void {
    const seconds = BushPlane.secondsFromPass(state);
    if (seconds === null) {
      this.group.visible = false;
      this.way = null;
      return;
    }
    this.way ??= this.chooseWay(eye);
    const pose = planePose(seconds, this.fire, this.way);
    this.group.position.set(pose.x, pose.y, pose.z);
    this.group.rotation.set(pose.pitch, pose.yaw, pose.roll);
    this.blades.rotation.z = (state.time * 37) % (Math.PI * 2);
    this.group.visible = true;
  }
}
