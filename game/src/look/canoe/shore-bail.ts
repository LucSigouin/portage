/** A right-handed scoop over the gunwale. The player faces +z. The right knee goes down, the left hand
 * braces against the rail and the right hand takes the can by its wire bail. Timing belongs to the simulation. */
import * as THREE from 'three';
import type { ShoreView } from '../../sim/index.ts';
import { KIND } from '../b2/detail.js';
import { Builder, THIN } from '../b2/geo.js';
import { inkMaterial } from '../b2/palette.js';
import { CREW_LAYER } from '../b2/post.js';

interface ShorePose {
  hipY: number;
  lean: number;
  twist: number;
  tilt: number;
  handL: THREE.Vector3;
  handR: THREE.Vector3;
  kneeL: THREE.Vector3;
  kneeR: THREE.Vector3;
  footL: THREE.Vector3;
  footR: THREE.Vector3;
  sole?: THREE.Vector3;
}

const { lerp, smoothstep } = THREE.MathUtils;
const dip = (stroke: number) => smoothstep(stroke, 0.01, 0.24) * (1 - smoothstep(stroke, 0.28, 0.63));
const pour = (stroke: number) => smoothstep(stroke, 0.26, 0.67) * (1 - smoothstep(stroke, 0.78, 1));
const target = new THREE.Vector3();
/** Reach into the kit on the way down and replace the tin on the way back up. */
export const PICKUP = 0.82;
const pickup = (weight: number) => smoothstep(weight, 0.46, PICKUP) * (1 - smoothstep(weight, PICKUP, 1));

function grip(down: number, tip: number, reach: number): THREE.Vector3 {
  return target.set(
    -0.215 + 0.2 * reach - 0.38 * tip,
    0.35 - 0.255 * down + 0.143 * tip - 0.234 * reach,
    0.397 + 0.23 * down - 0.35 * tip + 0.135 * reach,
  );
}

/** Blend with the same walking legs and hands used on approach. The crew's arm solver still limits the reach. */
export function kneelAtHull(pose: ShorePose, { kneel: weight, stroke }: ShoreView): void {
  const kneel = smoothstep(weight, 0, PICKUP);
  const reach = pickup(weight);
  const down = Math.max(reach, dip(stroke));
  const tip = pour(stroke);
  pose.hipY = lerp(pose.hipY, 0.368 - 0.028 * down + 0.047 * tip, kneel);
  pose.lean = lerp(pose.lean, 0.57 + 0.55 * down - 0.21 * tip, kneel);
  pose.twist = lerp(pose.twist, 0.07 + 0.18 * down - 0.78 * tip, kneel);
  pose.tilt = lerp(pose.tilt, 0.025 + 0.06 * down, kneel);
  pose.kneeL.lerp(target.set(0.163, 0.351, 0.343), kneel);
  pose.footL.lerp(target.set(0.165, 0.06, 0.091), kneel);
  // The walking rig raises a knee by half its boot's rise. The folded leg contacts the slope at the knee itself.
  const n = pose.sole;
  const bootRise = n ? (0.05 + 0.167 * n.x + 0.168 * n.z) / n.y - 0.05 : 0;
  const kneeRise = n ? (0.166 * n.x - 0.185 * n.z) / n.y : 0;
  pose.kneeR.lerp(target.set(-0.166, 0.075 + kneeRise - bootRise * 0.5, 0.185), kneel);
  pose.footR.lerp(target.set(-0.167, 0.125, -0.213), kneel);
  pose.handL.lerp(target.set(0.224, 0.17, 0.297), kneel);
  pose.handR.lerp(grip(dip(stroke), tip, reach), kneel);
}

/** The can's opening is along +z, offset from the fist by the wire handle. */
export function tipTin(rotation: THREE.Euler, stroke: number, kneel = 1): void {
  const tip = pour(stroke);
  rotation.set(0.55 - 0.554 * Math.max(dip(stroke), pickup(kneel)) - 2.1 * tip, 0, 3.07 - 0.99 * tip, 'ZXY');
}

/** Each drop starts on the rim at its release, even when a frame is skipped or the game pauses mid-pour.
 * During this short part of the stroke the grip is within reach of every member of the cast. */
const drops = Array.from({ length: 13 }, (_, i) => {
  const release = 0.614 + i * 0.008;
  const angle = new THREE.Euler();
  tipTin(angle, release);
  const rim = new THREE.Vector3(0, 0.1, 0.12).applyEuler(angle).add(grip(dip(release), pour(release), 0));
  return {
    release, rim, radius: 0.012 + ((i * 7) % 5) * 0.0031,
    across: -0.62 - 0.13 * Math.sin(i * 4.36), along: -0.39 + 0.09 * Math.sin(3.32 * i),
  };
});

/** A single draw for the whole spray. Only a player who has bailed from the shore needs one. */
export class ShorePour extends THREE.InstancedMesh {
  private readonly drop = new THREE.Object3D();
  private readonly extent = new THREE.Box3();

  constructor() {
    const b = new Builder(180);
    b.sphere(1, '#c1dcdf', { id: THIN, kind: KIND.PLAIN, scale: [0.75, 1.91, 0.81] }, 6);
    super(b.geometry(), inkMaterial, drops.length);
    this.name = 'Bail water';
    this.layers.enable(CREW_LAYER);
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.visible = false;
    // The hero pass reads the geometry's bounds. Follow the moving droplets so it includes the whole arc.
    this.geometry.boundingBox = this.extent;
    this.boundingSphere = new THREE.Sphere();
  }

  at(stroke: number): void {
    const drop = this.drop;
    this.extent.makeEmpty();
    this.count = 0;
    for (const { release, rim, radius, across, along } of drops) {
      const age = (stroke - release) / 0.319;
      if (age <= 0 || age >= 1) continue;
      // One flight is 0.303 s. Gravity pulls a drop down 45 cm in that time.
      const arch = Math.sin(age * Math.PI);
      drop.position.set(rim.x + age * across, rim.y + 0.032 * arch - 0.45 * age * age, rim.z + age * along);
      if (drop.position.y < 0) continue;
      drop.rotation.z = -1.22 + 1.02 * age;
      drop.scale.setScalar(radius * arch ** 0.54);
      drop.updateMatrix();
      this.setMatrixAt(this.count++, drop.matrix);
      this.extent.expandByPoint(drop.position);
    }
    this.visible = this.count > 0;
    if (this.visible) {
      this.extent.expandByScalar(0.05).getBoundingSphere(this.boundingSphere!);
      this.instanceMatrix.needsUpdate = true;
    }
  }
}
