/** The same strip of shore that ends First Light. The granite follows the near ground mesh,
 * each species shares its normal field drawing and one batch, and the loons ride the same waves
 * as the canoe. Built on first approach only. */
import * as THREE from 'three';
import { familyWagon } from './art/wagon.ts';
import { gravelTrack, timberBridge } from './landing-road.ts';
import { BRIDGE, onRoad } from '../data/road.ts';
import { PUT_IN, SHORE_PLANTS } from '../data/putin.ts';
import type { ShorePlant } from '../data/putin.ts';
import { Swimmer } from './animals/swimming.ts';
import type { GameState, Vector3 } from '../sim/index.ts';
import { Builder, rng, THIN } from './b2/geo.js';
import { KIND } from './b2/detail.js';
import { paintBoughs } from './art/boughs.ts';
import { paintedCanopyMaterial, cutawayMaterial, GU } from './b2/palette.js';
import { crag, tuft } from './art/shore.js';
import { loon } from './art/wildlife.js';
import { poseLoon } from './animals/birds.ts';
import { illustratedModel } from './animals/illustrated.ts';
import { animalMaterial, boneTexture } from './animals/material.ts';
import { act, placement, Pose, writePose } from './animals/rig.ts';
import { Brush } from './art/brush.ts';
import { closeFlora, closeNode, middleTree } from './close-art.ts';
import { nearGroundAt as floor } from './ground.ts';
import { treeScale } from './art/nature.js';
import { instancedMesh } from './props.ts';
import type { InstanceTransform } from './props.ts';
import { CASTING_SUN_HEIGHT } from './shadows.ts';

const origin = PUT_IN.edge;
type Species = ShorePlant[0];
type Place = InstanceTransform & { phase: number; sway: number };

function drawing(kind: Species): THREE.BufferGeometry {
  switch (kind) {
    case 'cattail_stand':
    case 'mushroom_log':
    case 'berry_bush':
    case 'stone_outcrop':
    case 'driftwood_pile':
      return closeNode(kind, false);
    default:
      return closeFlora(kind);
  }
}

function waterbird(species: typeof loon) {
  const bird = new THREE.Group();
  const parts: Record<string, THREE.Mesh> = {};
  species((name, parent, pos, build) => {
    const brush = new Brush(251);
    build(brush);
    const mesh = brush.mesh();
    const pivot = new THREE.Vector3(...pos);
    mesh.geometry.translate(-pivot.x, -pivot.y, -pivot.z);
    mesh.position.copy(pivot);
    if (parent) mesh.position.sub(parts[parent].userData.pivot);
    mesh.userData.pivot = pivot;
    (parent ? parts[parent] : bird).add(mesh);
    parts[name] = mesh;
  });
  return { bird, parts };
}

// The chick has a continuous skin from breast to crown. Give it the
// lake flock's joint palette so both webs and the bill move in one draw.
function putInChick() {
  const model = illustratedModel('loonChick')!;
  const pose = new Pose(model), stroke = act(), root = placement();
  const joints = model.partNames.map(() => new THREE.Matrix4());
  const bones = boneTexture(joints.length);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(model.position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(model.normal, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(model.color, 3));
  geometry.setAttribute('aInfo', new THREE.BufferAttribute(model.info, 4));
  geometry.setAttribute('aTex', new THREE.BufferAttribute(model.tex, 4));
  geometry.setAttribute('aBone', new THREE.BufferAttribute(model.skin!, 3));
  const mesh = new THREE.Mesh(geometry, animalMaterial(bones));
  // Local forward of the rig is -Z. The put-in family faces +Z.
  mesh.rotation.y = Math.PI;
  mesh.position.y = -.023;
  const bird = new THREE.Group();
  bird.add(mesh);
  stroke.gait = .8;
  return {
    bird,
    swim(t: number, dive: number) {
      stroke.t = t;
      stroke.feed = dive;
      stroke.look = .36 * Math.sin(t * 1.49 + 8.2) * (1 - dive);
      poseLoon(pose, stroke);
      writePose(pose, root, bones.image.data as Float32Array, 0, joints);
      bones.needsUpdate = true;
    },
    dispose() {
      mesh.material.dispose();
      geometry.dispose();
      bones.dispose();
    },
  };
}

// The grove reads across the bay, long before the reeds and shingle.
export const PUT_IN_REACH = 560;
const DETAIL_REACH = 78;
const isTree = (kind: Species) => kind === 'pine' || kind === 'spruce' || kind === 'birch';
// Stagger the smaller batches as they emerge. At 32 m everything is full size.
const reach = {
  stone_outcrop: DETAIL_REACH, cattail_stand: 75, berry_bush: 72, driftwood_pile: 68,
  scrub: 64, stone: 60, sedge: 56, mushroom_log: 52,
};

function beachDrawing(rand: () => number, put: (plant: ShorePlant) => void) {
  const rocks = new Builder(1947);
  const cluster = (dx: number, dz: number, k = 1) => {
    const x = origin.x + dx,
      z = origin.z + dz;
    for (let i = 0; i < 7; i++) {
      const a = rand() * 6.28,
        u = x + Math.sin(a) * rand() * k * 1.8,
        v = z + Math.cos(a) * rand() * k;
      if (onRoad(u, v, .23)) continue;
      const w = (0.12 + 0.23 * rand()) * k;
      crag(
        rocks,
        [u - origin.x, floor(u, v) - 0.041, v - origin.z],
        w,
        w * (0.31 + 0.53 * rand()),
        w * (0.6 + rand()),
        rand() * 3.14,
        ['#717479', '#887464', '#857c78', '#726569', '#677074'][i % 5],
        0.06,
        0,
        i % 3 === 1,
      );
      if (floor(u, v) > 0.19)
        tuft(rocks, [u - origin.x + 0.19, floor(u + 0.19, v) - 0.023, v - origin.z], 0.49 + rand() * 0.91, rand() * 6.28);
    }
  };
  for (const [dx, dz, k] of [
    [-2.65, -0.53, 0.81],
    [-5.04, -2.1, 1.2],
    [1.1, -5.27, 0.96],
    [5.24, -2.8, 1.46],
    [3.58, -2.01, 0.93],
    [5.78, -1.6, 0.86],
    [6.51, 0.28, 1.06],
    [8.16, -0.24, 1.65],
    [12.49, -4.06, 1.26],
    [2.29, 2.71, 0.55],
    [-0.84, 1.55, 0.55],
    [-2.15, -1.52, 0.53],
    [2.34, -2.46, 0.51],
  ])
    cluster(dx, dz, k);
  for (let i = 0; i < 42; i++) {
    const dx = rand() * 22 - 11,
      dz = -rand() * 6 - 2.4 - Math.max(0, Math.abs(dx) - 4) * 0.35;
    if (Math.abs(dz) < 6.7 && dx < 1.2) continue;
    put([rand() < 0.2 ? 'sedge' : rand() < 0.8 ? 'scrub' : 'stone', dx, dz, 0.43 + 0.72 * rand(), rand() * 6.28, -0.07]);
  }
  for (let j = 0; j < 280; j++) {
    const dx = rand() * 22 - 11,
      dz = -rand() * 6.7 - 0.91 - Math.abs(dx) * 0.17;
    if (onRoad(origin.x + dx, origin.z + dz, .12) || (dx > 1 && dz > -2.6 && dx < 4.6)) continue;
    const y = floor(origin.x + dx, origin.z + dz);
    if (y < 0.14 || Math.hypot(dx, dz) < 1.5) continue;
    tuft(rocks, [dx, y - 0.017, dz], (0.46 + rand() * 0.91) * Math.min(1, Math.abs(dz) * 0.56), rand() * 6.28);
  }
  // Windrows of pebbles and a few fallen birch leaves. The path between player and canoe is kept open.
  for (let i = 0; i < 172; i++) {
    const a = rand() * 6.28,
      d = rand() ** 0.47 * 5.3;
    const dx = Math.sin(a) * d,
      dz = Math.cos(a) * d;
    if (onRoad(origin.x + dx, origin.z + dz, .12) || (dx > 1 && dz > -2.6 && dx < 4.6)) continue;
    const y = floor(origin.x + dx, origin.z + dz);
    if (y < -0.085 || d < 0.42) continue;
    const r = 0.012 + 0.083 * rand() ** 2;
    if (y > 0.3 && rand() > 0.72)
      rocks.sphere(
        r,
        ['#b8682a', '#b88831', '#c69a3f', '#d0943e'][i % 4],
        { scale: [1.8, 0.07, 0.63], rot: [0.07, a, 0.02], pos: [dx, y + 0.008, dz], id: THIN, kind: KIND.LEAF },
        5,
      );
    else
      rocks.sphere(
        r,
        ['#6f6a68', '#ae9987', '#b4a898', '#837c75', '#dcc097'][i % 5],
        { scale: [1.5, 0.54, 0.78], rot: [0.07, a, 0.02], pos: [dx, y, dz], id: THIN, kind: KIND.STONE },
        5,
      );
  }
  // Grasses clump on the warmer granite lip. Follow its actual rendered contour.
  for (let j = 0; j < 105; j++) {
    const dx = rand() * 9.5 - 4.45;
    const dz = -0.64 - 0.31 * Math.pow(dx * 0.68 - 0.16, 2) + 0.13 * Math.sin(3.6 * dx) - rand() * 0.53;
    if (Math.abs(dx) > 0.47 && dx < 2.38 && rand() < 0.29) continue;
    if (onRoad(origin.x + dx, origin.z + dz, .12) || (dx > 1 && dz > -2.6 && dx < 4.6)) continue;
    const y = floor(origin.x + dx, origin.z + dz);
    if (y < 0.27 || Math.hypot(dx, dz) < 1.18) continue;
    tuft(rocks, [dx, y - 0.016, dz], 0.27 + rand() * 0.58, rand() * 6.28);
  }
  const beach = rocks.mesh();
  beach.position.set(origin.x, 0, origin.z);
  return beach;
}

export function dressPutIn(initialDistance = 0, ring?: (x: number, z: number) => void) {
  const group = new THREE.Group();
  group.name = 'Kettle Lake · put-in';
  const wagon = familyWagon(), track = gravelTrack(), bridge = timberBridge();
  group.add(wagon, track, bridge);
  const rand = rng(1708);
  const instances = new Map<Species, Place[]>();
  const put = ([kind, dx, dz, scale, yaw, lift = -0.04]: ShorePlant): void => {
    const x = origin.x + dx,
      z = origin.z + dz;
    if (onRoad(x, z, .22)) return;
    const sway = kind === 'cattail_stand' ? 0.037 : kind === 'sedge' || kind === 'scrub' ? 0.024 : 0;
    if (!instances.has(kind)) instances.set(kind, []);
    instances.get(kind)!.push({ x, z, y: floor(x, z) + lift, scale, yaw, phase: sway ? rand() * 6.28 : 0, sway });
  };
  SHORE_PLANTS.forEach(put);
  const stem = new THREE.Object3D();
  const extent = new THREE.Vector3();
  const frustum = new THREE.Frustum();
  const clip = new THREE.Matrix4();
  const shadow = new THREE.Box3();
  // A tree just outside the frame may still cast a shadow onto the granite or the water.
  const inView = (box: THREE.Box3, shadows: boolean): boolean => {
    if (frustum.intersectsBox(box)) return true;
    if (!shadows) return false;
    const sun = GU.uSunDir.value;
    const reach = box.max.y / CASTING_SUN_HEIGHT;
    shadow.copy(box);
    shadow.min.x -= Math.max(0, sun.x) * reach;
    shadow.max.x -= Math.min(0, sun.x) * reach;
    shadow.min.z -= Math.max(0, sun.z) * reach;
    shadow.max.z -= Math.min(0, sun.z) * reach;
    return frustum.intersectsBox(shadow);
  };
  function batch(kind: Species, places: Place[], index: number, distant = false) {
    const tree = isTree(kind);
    // Variant zero has the same seed and branches, but its usual island size.
    const size = distant && tree ? 1 / treeScale(kind, 0)[0] : 1;
    const source = distant && tree ? middleTree(kind, 0) : drawing(kind);
    const mesh = instancedMesh(source, places, 7117 + index);
    if (tree) {
      paintedCanopyMaterial.uniforms.tBoughs.value ??= paintBoughs();
      mesh.material = paintedCanopyMaterial;
    }
    if (kind === 'stone_outcrop') mesh.material = cutawayMaterial;
    mesh.name = kind;
    // These batches wrap around the player. Cull each plant once for all passes, including
    // its mirrored silhouette and the tips of reeds at the end of their sway.
    mesh.frustumCulled = false;
    mesh.geometry.computeBoundingBox();
    const ink = mesh.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute;
    const bounds = places.map(({ sway }, i) => {
      mesh.getMatrixAt(i, stem.matrix);
      stem.matrix.scale(extent.setScalar(size));
      const box = mesh.geometry.boundingBox!.clone().applyMatrix4(stem.matrix);
      box.expandByScalar(0.3 + 1.6 * sway * (box.max.y - box.min.y));
      box.max.y = Math.max(box.max.y, -box.min.y);
      box.min.y = -box.max.y;
      return box;
    });
    if (distant) mesh.count = 0;
    group.add(mesh);
    return { mesh, places, bounds, ink, original: ink.clone(), tree, distant, size, end: tree ? PUT_IN_REACH : reach[kind] };
  }
  const batches: ReturnType<typeof batch>[] = [];
  const family: ReturnType<typeof waterbird | typeof putInChick>[] = [];
  let beach: THREE.Mesh | undefined;
  function addBeach(): void {
    beach = beachDrawing(rand, put);
    group.add(beach);
    let index = 0;
    for (const [kind, places] of instances) {
      if (!isTree(kind)) batches.push(batch(kind, places, index));
      index++;
    }
    for (const member of [waterbird(loon), waterbird(loon), putInChick()]) {
      group.add(member.bird);
      family.push(member);
    }
  }
  let index = 0;
  for (const [kind, places] of instances) {
    if (isTree(kind)) batches.push(batch(kind, places, index), batch(kind, places, index, true));
    index++;
  }
  if (initialDistance < DETAIL_REACH) addBeach();
  const swimmers = [new Swimmer(), new Swimmer(), new Swimmer()];
  const launch = [
    {x: origin.x + 9.49, z: origin.z + 13.23, heading: 1.08},
    {x: origin.x + 7.32, z: origin.z + 12.53, heading: 1.08},
    {x: origin.x + 8.43, z: origin.z + 11.46, heading: 1.08},
  ];
  return {
    group,
    update(state: GameState, camera: THREE.PerspectiveCamera, walker: Vector3, shadows: boolean): void {
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const t = 8 + state.playedSeconds;
      const distance = Math.hypot(walker.x - origin.x, walker.z - origin.z);
      wagon.visible = distance < 235;
      const toBridge = Math.hypot(walker.x - BRIDGE.x, walker.z - (BRIDGE.north + BRIDGE.south) / 2);
      track.visible = distance < 220 || toBridge < 240;
      bridge.visible = toBridge < 300;
      if (distance < DETAIL_REACH && !beach) addBeach();
      if (beach) {
        beach.visible = distance < 54;
        beach.position.y = -1.65 * THREE.MathUtils.smoothstep(distance, 32, 54);
      }
      for (const { mesh, places, bounds, ink, original, tree, distant, size, end } of batches) {
        let count = 0;
        if (distance >= end) {
          mesh.count = 0;
          mesh.visible = false;
          continue;
        }
        const growth = 1 - THREE.MathUtils.smoothstep(distance, tree ? 360 : 32, end);
        // The canopy shader clears the sightline without removing entire trees.
        for (let i = 0; i < places.length; i++) {
          if (!inView(bounds[i], shadows)) continue;
          const { x, y, z, yaw, scale, phase, sway } = places[i];
          if (tree) {
            // Hand off each trunk separately, with identical ink in all passes.
            if ((Math.hypot(walker.x - x, walker.z - z) > 108 + 14 * original.getX(i)) !== distant) continue;
          }
          stem.position.set(x, y, z);
          stem.scale.setScalar(scale * size * growth);
          stem.rotation.set(
            sway * 0.27 * Math.cos(1.72 * t + phase),
            yaw,
            sway *
              (Math.sin(1.72 * t + phase) * 0.44 +
                0.56 * Math.sin(0.87 * t + phase * 0.12) +
                0.26 * Math.sin(1.34 * t + phase)),
          );
          stem.updateMatrix();
          mesh.setMatrixAt(count, stem.matrix);
          ink.copyAt(count, original, i);
          count++;
        }
        mesh.count = count;
        mesh.visible = count > 0;
        if (count) mesh.instanceMatrix.needsUpdate = ink.needsUpdate = true;
      }
      const detail = 1 - THREE.MathUtils.smoothstep(distance, 43, 70);
      family.forEach((member, i) => {
        const { bird } = member;
        bird.visible = detail > 0;
        if (!detail) return;
        bird.scale.setScalar(detail);
        const swimmer = swimmers[i];
        const course = launch[i];
        // The adults drift off the beach, the chick following whichever way the first goes.
        course.heading = i === 0
          ? 1.17 + 1.93 * Math.sin(t * .11 - .93) + .47 * Math.cos(t * .26)
          : swimmers[0].heading + .33 * Math.sin(t * .42 + i);
        swimmer.advance(state, state.time, course, .39 + .09 * Math.sin(t * .62 + i * 2.7), [13, 3.7, 2.6][i], swimmers);
        const dive = swimmer.dive(state, state.time, ring);
        bird.visible = dive < 1;
        bird.position.set(swimmer.x, swimmer.surface + .011 - .7 * dive, swimmer.z);
        // The bill leads the body down; the tail goes under last.
        bird.rotation.set(.034 * Math.sin(t * 3 + i) + .72 * Math.sin(Math.PI * dive),
          Math.PI - swimmer.heading, .032 * Math.sin(t * 2.1 + i), 'YXZ');
        if ('swim' in member) {
          member.swim(t, dive);
          return;
        }
        const { parts } = member;
        parts.neck.rotation.x = 0.129 * Math.sin(t * 1.22 + i * 3.7) + 0.028 * Math.cos(t * 4.11);
        if (parts.head) parts.head.rotation.y = 0.26 * Math.sin(t * 1.49 + i * 4.1);
      });
    },
    dispose(): void {
      for (const { mesh } of batches) mesh.dispose();
      for (const member of family) if ('dispose' in member) member.dispose();
    },
  };
}
