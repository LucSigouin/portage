/**
 * The drawn valley, checked without a graphics card:
 *
 * - every landmark kind and every node type has a real drawing, not a stand-in;
 * - every node type has parts that go when it is used up, and node meshes wear the material that hides them;
 * - one-of-a-kind landmarks are fitted to the rules' own ground (the dam along its crest, the dock down to the water);
 * - the dressing follows the island table: wires where pylons stand, a wreck by every wreck buoy, fog round the Fog;
 * - all 15 islands have their own outline from the water;
 * - far islands are cheap: trees, landmarks and ground each drop to a coarser drawing with distance, and come back;
 * - a cottage's roof stands on its walls, high enough to carry the outline, the attic's cupola clears its ridge,
 *   and what the rules put under it can be seen from outside;
 * - plain wilderness: no kept id drawn again wears what the flooded valley was made of; the Cairn is man-high;
 * - each truss span follows its own ground, and the island's watcher gives each its own drawing.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ISLANDS, ISLANDS_BY_ID, NODES_BY_ISLAND, NODE_TYPES, spotPosition } from '../../src/data/index.ts';
import type { IslandDefinition, LandmarkDefinition, LandmarkKind, NodeTypeId } from '../../src/data/index.ts';
import { countryRegion, shoreGap } from '../../src/sim/country.ts';
import { terrainHeight } from '../../src/sim/index.ts';
import { PAL, inkMaterial } from '../../src/look/b2/palette.js';
import { FITTED_KINDS, LANDMARK_HEIGHT, LANDMARK_KINDS, NEW_KINDS, landmarkFarGeometry, landmarkGeometry, landmarkGeometryAt } from '../../src/look/landmarks.ts';
import { ATTIC_HEIGHT, NODE_TYPE_IDS, nodeGeometry } from '../../src/look/nodes.ts';
import { floraFor } from '../../src/look/presets.ts';
import { buildIslandProps, instancedMesh, treeWatcher } from '../../src/look/props.ts';
import { hashText, scatterIsland, seededRandom } from '../../src/look/scatter.ts';
import { buildIslandTerrain, islandWatcher } from '../../src/look/terrain.ts';
import { CLOSE_DRESSING, FINE_GROUND, FINE_LANDMARKS, FINE_TREES, clearDistance, noteEye } from '../../src/look/world/distance.ts';
import { FOG_HEAPS, dressIsland, fogBanks, fogNormal } from '../../src/look/world/dressing.ts';
import { DAY, NIGHT } from '../../src/look/daylight.ts';
import { LANDMARK_SUNK, TONE, siteOf } from '../../src/look/world/kit.ts';
import { COTTAGE_RIDGE } from '../../src/look/world/shallows.ts';
import { nodeMaterial, withSpentSwitch } from '../../src/look/world/spent.ts';

const triangles = (geometry: THREE.BufferGeometry): number => (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;

/** Every vertex of a landmark where the world view puts it: sunk 0.1 m, turned by its bearing and the island's turn. */
function placed(island: IslandDefinition, landmark: LandmarkDefinition): { local: THREE.Vector3; world: THREE.Vector3 }[] {
  const spot = spotPosition(island, landmark.spot);
  const matrix = new THREE.Matrix4().makeRotationY(-(landmark.bearing + island.rotation)).setPosition(spot.x, Math.max(0, terrainHeight(spot.x, spot.z)) - LANDMARK_SUNK, spot.z);
  const positions = landmarkGeometry(landmark.kind).getAttribute('position');
  return Array.from({ length: positions.count }, (_, index) => {
    const local = new THREE.Vector3().fromBufferAttribute(positions, index);
    return { local, world: local.clone().applyMatrix4(matrix) };
  });
}

describe('the cottages', () => {
  const cottages = ISLANDS.flatMap((island) => island.landmarks.filter((landmark) => landmark.kind === 'cabin_roof').map((landmark) => ({ island, landmark })));
  /** The node the rules put on a cottage's own spot, if any. */
  const under = (island: IslandDefinition, landmark: LandmarkDefinition): NodeTypeId | null => {
    const spot = spotPosition(island, landmark.spot);
    return (NODES_BY_ISLAND[island.id] ?? []).find((node) => Math.hypot(node.position.x - spot.x, node.position.z - spot.z) < 0.5)?.typeId ?? null;
  };

  it('stand on what shows of their walls, the ridge twice as high as a roof lying on the ground', () => {
    // A roof on the ground (as it was) had its ridge 1.7 m up: lost against 7 m spruce from the water.
    expect(COTTAGE_RIDGE).toBeGreaterThan(3.5);
    const positions = landmarkGeometry('cabin_roof').getAttribute('position');
    const ridge = Array.from({ length: positions.count }, (_, index) => new THREE.Vector3().fromBufferAttribute(positions, index))
      .filter((point) => Math.abs(point.x) < 0.6 && Math.abs(point.z) < 2.5 && Math.abs(point.y - LANDMARK_SUNK - COTTAGE_RIDGE) < 0.25);
    expect(ridge.length, 'the drawing has its ridge there').toBeGreaterThan(3);
    // Walls: something drawn under the eaves all the way into the ground, on both long sides.
    for (const side of [-1, 1]) {
      const wall = Array.from({ length: positions.count }, (_, index) => new THREE.Vector3().fromBufferAttribute(positions, index))
        .filter((point) => point.x * side > 2.2 && point.x * side < 3.2 && point.y < -1);
      expect(wall.length, `wall ${side}`).toBeGreaterThan(3);
    }
  });

  it('let the attic\'s cupola stand through the ridge, windows and all', () => {
    expect(cottages.filter(({ island, landmark }) => under(island, landmark) === 'attic').length).toBeGreaterThan(0);
    // The cupola's windows: their sills are 0.96 m under its eaves (nodes.ts).
    expect(ATTIC_HEIGHT - 0.96).toBeGreaterThan(COTTAGE_RIDGE);
    nodeGeometry('attic').computeBoundingBox();
    expect(nodeGeometry('attic').boundingBox!.max.y).toBeGreaterThan(COTTAGE_RIDGE + 1.5);
  });

  it('show the cache the rules put under a roof: from both sides and the south, where the eye follows a walker from', () => {
    const withCache = cottages.filter(({ island, landmark }) => under(island, landmark) === 'cache');
    expect(withCache.length).toBeGreaterThan(0);
    const cottage = new THREE.Mesh(landmarkGeometry('cabin_roof'), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    cottage.updateMatrixWorld();
    // The chest stands on the ground at the landmark's own spot: 0.1 m above its origin. Its lid is 0.7 m up.
    const reach = 8.5;
    const seenFrom = (x: number, z: number, pitch: number, height: number): boolean => {
      const chest = new THREE.Vector3(0, LANDMARK_SUNK + height, 0);
      const eye = chest.clone().add(new THREE.Vector3(x * Math.cos(pitch), Math.sin(pitch), z * Math.cos(pitch)).multiplyScalar(reach));
      const ray = new THREE.Raycaster(eye, chest.clone().sub(eye).normalize(), 0, reach - 0.05);
      return ray.intersectObject(cottage).length === 0;
    };
    // The eye follows a walker from 0.34 radians up by default (client/camera.ts) and 0.42 in the staged island view:
    // the lid shows from a little under the one to a little over the other, the body from 0.42.
    for (const pitch of [0.26, 0.34, 0.42, 0.46]) {
      expect(seenFrom(1, 0, pitch, 0.65), `the lid from the east, ${pitch} up`).toBe(true);
      expect(seenFrom(-1, 0, pitch, 0.65), `the lid from the west, ${pitch} up`).toBe(true);
      expect(seenFrom(0, 1, pitch, 0.65), `the lid from the south, ${pitch} up`).toBe(true);
    }
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1]]) expect(seenFrom(x, z, 0.42, 0.25), `the body from ${x}, ${z}`).toBe(true);
  });
});

describe('plain wilderness', () => {
  /** How many vertices of a drawing wear a colour (a piece keeps its wash on every vertex). */
  const wearing = (geometry: THREE.BufferGeometry, tone: string): number => {
    const colours = geometry.getAttribute('aColor');
    const wanted = new THREE.Color(tone);
    let count = 0;
    for (let index = 0; index < colours.count; index += 1) {
      if (Math.abs(colours.getX(index) - wanted.r) < 0.004 && Math.abs(colours.getY(index) - wanted.g) < 0.004 && Math.abs(colours.getZ(index) - wanted.b) < 0.004) count += 1;
    }
    return count;
  };

  // Luc, 2026-11-15: "plain wilderness drop the flooded world idea". The kept ids are drawn again as what the bush
  // has (look/world/wilds.ts). None of them may wear what the flooded valley was made of: poured concrete, car glass
  // and tyres, crane yellow, a radio mast's red, sawn quarry stone, brick.
  const REDRAWN = ['cabin_roof', 'boathouse', 'dock', 'farmhouse', 'orchard_rows', 'steeple', 'scrap_stack', 'crane_arm', 'quarry_cut', 'radio_tower'] as const;
  const FLOOD_TONES = { concrete: TONE.concrete, concreteDark: TONE.concreteDark, tyre: TONE.tyre, craneYellow: TONE.craneYellow, towerRed: TONE.towerRed, cutStone: TONE.cutStone, brick: TONE.brick } as const;

  it('draws every kept id as its new thing, with nothing of the flooded valley in it', () => {
    for (const kind of REDRAWN) {
      for (const [name, tone] of Object.entries(FLOOD_TONES)) expect(wearing(landmarkGeometry(kind), tone), `${kind} wears ${name}`).toBe(0);
    }
  });

  it('keeps the Cairn man-high and the bell post a post: the light of the signal fire hangs over the wood, not up a mast', () => {
    const cairn = landmarkGeometry('radio_tower');
    cairn.computeBoundingBox();
    expect(cairn.boundingBox!.max.y).toBeGreaterThan(1.6);
    expect(cairn.boundingBox!.max.y).toBeLessThan(2.4);
    expect(LANDMARK_HEIGHT.radio_tower).toBeLessThan(2.4);
    // The signal wood is the node on the Cairn's own spot: no stone of the cairn stands within 1.5 m of it.
    const positions = cairn.getAttribute('position');
    for (let index = 0; index < positions.count; index += 1) {
      const point = new THREE.Vector3().fromBufferAttribute(positions, index);
      if (point.y > 0.3) expect(Math.hypot(point.x, point.z), 'clear of the signal wood').toBeGreaterThan(1.5);
    }
    const bell = landmarkGeometry('steeple');
    bell.computeBoundingBox();
    expect(bell.boundingBox!.max.y).toBeLessThan(5);
  });
});

describe('landmarks', () => {
  /** Triangles of the simplest real drawing (the bedroll). The old stand-ins for the big kinds had 60 to 300. */
  const LEAST = 150;

  it('draws every landmark kind the island table names, with every stroke and as a far outline', () => {
    const named = new Set<LandmarkKind>(ISLANDS.flatMap((island) => island.landmarks.map((landmark) => landmark.kind)));
    for (const kind of named) expect(LANDMARK_KINDS, `${kind} is drawn`).toContain(kind);
    // The lore build's new kinds are drawn before their places are seated (four wait for stage 6): only those may be
    // drawn and named by no place. Anything else unnamed is a drawing nobody stands on.
    const unnamed = LANDMARK_KINDS.filter((kind) => !named.has(kind));
    for (const kind of unnamed) expect(NEW_KINDS as readonly LandmarkKind[], `${kind} is drawn and on no island`).toContain(kind);
    for (const kind of LANDMARK_KINDS) {
      const full = landmarkGeometry(kind);
      const far = landmarkFarGeometry(kind);
      expect(triangles(full), kind).toBeGreaterThanOrEqual(LEAST);
      expect(triangles(far), `${kind} far`).toBeGreaterThan(20);
      expect(triangles(far), `${kind} far`).toBeLessThanOrEqual(triangles(full));
      // The far outline is the same thing: as tall, within a metre and a half or a tenth (an aerial may go).
      full.computeBoundingBox();
      far.computeBoundingBox();
      const size = full.boundingBox!.getSize(new THREE.Vector3());
      const farSize = far.boundingBox!.getSize(new THREE.Vector3());
      expect(Math.abs(size.y - farSize.y), `${kind} height`).toBeLessThan(Math.max(1.5, size.y * 0.1));
      expect(far.userData.full).toBe(full);
    }
    // The far versions are worth having: under half the triangles over the whole set.
    const sum = (pick: (kind: LandmarkKind) => THREE.BufferGeometry): number => LANDMARK_KINDS.reduce((total, kind) => total + triangles(pick(kind)), 0);
    expect(sum(landmarkFarGeometry)).toBeLessThan(sum(landmarkGeometry) * 0.5);
  });

  it('fits the dam to the rules\' crest from end to end, and nowhere else', () => {
    const island = ISLANDS_BY_ID.dam_crest;
    const dam = island.landmarks.find((landmark) => landmark.kind === 'dam_wall')!;
    const parapet = placed(island, dam).filter(({ local }) => Math.abs(Math.abs(local.x) - 4.6) < 0.4 && Math.abs(local.z) > 40);
    expect(parapet.length).toBeGreaterThan(500);
    for (const { world } of parapet) {
      const above = world.y - terrainHeight(world.x, world.z);
      // -1.2 on the old island, whose crest was one smooth curve. The lake country's ground under the dam bends at
      // its lattice nodes, 4 m apart, and the parapet is drawn straight between its own posts: measured -1.223 at
      // the worst point of 500. Held 5 cm wider, not more: a parapet a step under the ground would still be red.
      expect(above).toBeGreaterThan(-1.25);
      expect(above).toBeLessThan(2.4);
    }
    // It runs the length of the island, not the 60 m of the stand-in.
    const along = parapet.map(({ world }) => world.x);
    expect(Math.max(...along) - Math.min(...along)).toBeGreaterThan(island.radiusX * 1.8);
  });

  it('runs the dock from its place in the yard down the rules\' bank and out over the water', () => {
    const island = ISLANDS_BY_ID.the_boathouse;
    const dock = island.landmarks.find((landmark) => landmark.kind === 'dock')!;
    const deck = placed(island, dock).filter(({ local }) => Math.abs(local.x) > 0.9 && Math.abs(local.x) < 1.02 && local.z > -1.4);
    // The top of the dock's boards (their edges, and the posts beside them) in every 2 m of its length.
    const tops = new Map<number, { y: number; ground: number }>();
    for (const { local, world } of deck) {
      const stretch = Math.floor(local.z / 2);
      if (world.y > (tops.get(stretch)?.y ?? -Infinity)) tops.set(stretch, { y: world.y, ground: terrainHeight(world.x, world.z) });
    }
    const ashore = [...tops.values()].filter((top) => top.ground > 0.3);
    const afloat = [...tops.values()].filter((top) => top.ground < -0.3);
    expect(ashore.length).toBeGreaterThanOrEqual(6);
    expect(afloat.length).toBeGreaterThanOrEqual(4);
    // Ashore it lies on the rules' ground. Over the water it stands clear of it.
    // 0.25 on the old island's smooth bank; on the lake country's ground (it bends at lattice nodes, 4 m apart) the
    // lowest board top measures 0.248 over the ground. Held at 0.24: a board lying in the ground would still be red.
    for (const top of ashore) expect(top.y - top.ground).toBeGreaterThan(0.24), expect(top.y - top.ground).toBeLessThan(0.6);
    for (const top of afloat) expect(top.y).toBeGreaterThan(0.5), expect(top.y).toBeLessThan(1.7);
  });

  it('tells a one-of-a-kind landmark the ground it will stand on', () => {
    for (const kind of ['dock', 'dam_wall', 'quarry_cut', 'orchard_rows', 'birch_grove'] as const) {
      const island = ISLANDS.find((entry) => entry.landmarks.some((landmark) => landmark.kind === kind))!;
      const landmark = island.landmarks.find((entry) => entry.kind === kind)!;
      const site = siteOf(kind);
      expect(site.island).toBe(island);
      expect(site.ground(0, 0)).toBeCloseTo(LANDMARK_SUNK, 6);
      // A point 7 m to its right and 4 m behind it, worked out the world view's way.
      const spot = spotPosition(island, landmark.spot);
      const turn = -(landmark.bearing + island.rotation);
      const world = new THREE.Vector3(7, 0, 4).applyMatrix4(new THREE.Matrix4().makeRotationY(turn)).add(new THREE.Vector3(spot.x, 0, spot.z));
      expect(site.ground(7, 4)).toBeCloseTo(terrainHeight(world.x, world.z) - (Math.max(0, terrainHeight(spot.x, spot.z)) - LANDMARK_SUNK), 6);
    }
  });
});

describe('scavenge nodes', () => {
  it('draws every node type, each with parts that go when it is used up', () => {
    expect([...NODE_TYPE_IDS].sort()).toEqual((Object.keys(NODE_TYPES) as NodeTypeId[]).sort());
    for (const typeId of NODE_TYPE_IDS) {
      const geometry = nodeGeometry(typeId);
      const gone = geometry.getAttribute('aGone');
      expect(gone, typeId).toBeDefined();
      expect(gone.count).toBe(geometry.getAttribute('position').count);
      const count = (value: number): number => Array.from({ length: gone.count }, (_, index) => gone.getX(index)).filter((entry) => entry === value).length;
      // Something is left when it is used up, and something has gone.
      expect(count(0), `${typeId} always`).toBeGreaterThan(30);
      expect(count(1), `${typeId} fresh`).toBeGreaterThanOrEqual(12);
      expect(count(0) + count(1) + count(-1)).toBe(gone.count);
      expect(triangles(geometry), typeId).toBeGreaterThanOrEqual(60);
    }
  });

  it('wears the material that hides the wrong half, and nothing else does', () => {
    const node = instancedMesh(nodeGeometry('crate'), [{ x: 0, y: 0, z: 0, yaw: 0, scale: 1 }], 1);
    expect(node.material).toBe(nodeMaterial());
    expect(node.geometry.getAttribute('aGone')).toBe(nodeGeometry('crate').getAttribute('aGone'));
    const material = nodeMaterial();
    expect(material.vertexShader).toContain('aGone * (aInst.y - .5) > 0.');
    expect(material.uniforms).toBe(inkMaterial.uniforms);
    expect(material.fragmentShader).toBe(inkMaterial.fragmentShader);
    expect((material.userData.mirror as THREE.ShaderMaterial).defines.MIRROR).toBe(1);
    expect(() => withSpentSwitch('void main(){}')).toThrow();
    const tree = instancedMesh(landmarkGeometry('silo'), [{ x: 0, y: 0, z: 0, yaw: 0, scale: 1 }], 1);
    expect(tree.material).toBe(inkMaterial);
  });
});

describe('dressing', () => {
  const counts = Object.fromEntries(ISLANDS.map((island) => [island.id, dressIsland(island).counts]));

  it('follows the island table', () => {
    expect(counts.pylon_line.wire_span).toBe(2);
    expect(counts.truss_bridge.track).toBe(1);
    expect(counts.home_knoll.signal_pine).toBe(1);
    expect(counts.heron_marsh.heron).toBeGreaterThanOrEqual(3);
    expect(counts.heron_marsh.snag).toBeGreaterThan(6);
    expect(counts.the_beacon.fog_heap).toBeGreaterThan(30);
    for (const island of ISLANDS) {
      const buoys = (NODES_BY_ISLAND[island.id] ?? []).filter((node) => node.typeId === 'wreck_buoy').length;
      expect(counts[island.id].wreck ?? 0, island.id).toBe(buoys);
      expect(counts[island.id].crag ?? 0, island.id).toBe(island.peakHeight >= 20 ? counts[island.id].crag : 0);
      // "Over 8" was an island's count: a crag ring's size goes by the length of the plan's rim (one crag to 75 m, three
      // rings), and the tall places' plans are 0.5 to 0.95 ha where their islands were up to 5.2 ha. Measured: the
      // quarry 7, Fire Tower Ridge 5, the Beacon 12. Held at 5 a tall place and 24 over the three: a ring that
      // lost its ground would still be red. More rock on the hills between places is stage 4's.
      if (island.peakHeight >= 20) expect(counts[island.id].crag).toBeGreaterThanOrEqual(5);
      // Nothing an island's data does not call for.
      if (island.regionId !== 'fog') expect(counts[island.id].fog_heap).toBeUndefined();
      if (!island.landmarks.some((landmark) => landmark.kind === 'pylon')) expect(counts[island.id].wire_span).toBeUndefined();
      if (!island.landmarks.some((landmark) => landmark.kind === 'reed_bed')) expect(counts[island.id].heron).toBeUndefined();
    }
    expect(counts.quarry_face.crag + counts.fire_tower_ridge.crag + counts.the_beacon.crag).toBe(24);
    expect(counts.the_beacon.snag).toBeGreaterThan(10);
    expect(counts.quarry_face.skerry).toBeGreaterThan(3);
    expect(counts.dam_crest.skerry).toBeUndefined();
  });

  it('hangs the wires from the pylons and drops their ends into the water', () => {
    const island = ISLANDS_BY_ID.pylon_line;
    const wires = dressIsland(island).always.children.find((child) => child instanceof THREE.Mesh && !(child instanceof THREE.InstancedMesh)) as THREE.Mesh;
    const box = new THREE.Box3().setFromBufferAttribute(wires.geometry.getAttribute('position') as THREE.BufferAttribute);
    const spots = island.landmarks.map((landmark) => spotPosition(island, landmark.spot));
    const ground = Math.max(...spots.map((spot) => terrainHeight(spot.x, spot.z)));
    expect(box.max.y).toBeGreaterThan(ground + 26);
    expect(box.max.y).toBeLessThan(ground + 29);
    expect(box.min.y).toBeLessThan(0);
    for (const spot of spots) expect(box.containsPoint(new THREE.Vector3(spot.x, 10, spot.z))).toBe(true);
  });

  it('gives the fog one normal that takes the plain tone by day and by night, from outside and from inside', () => {
    const normal = fogNormal();
    for (const light of [DAY.lightDirection, NIGHT.lightDirection]) {
      const lit = (normal.x * light[0] + normal.y * light[1] + normal.z * light[2]) * 0.8 + normal.y * 0.2;
      expect(Math.abs(lit)).toBeLessThan(0.02);
    }
  });
});

/** The skyline of an island seen broadside from the water: the highest thing in each 8 m of its width, metres. */
function skyline(island: IslandDefinition): number[] {
  const bins = new Array<number>(48).fill(0);
  const cosine = Math.cos(island.rotation);
  const sine = Math.sin(island.rotation);
  const long = island.radiusX >= island.radiusZ;
  const note = (x: number, y: number, z: number): void => {
    const dx = x - island.center.x;
    const dz = z - island.center.z;
    const across = long ? dx * cosine + dz * sine : -dx * sine + dz * cosine;
    const bin = Math.floor(across / 8) + 24;
    if (bin >= 0 && bin < 48) bins[bin] = Math.max(bins[bin], y);
  };
  for (let along = -1; along <= 1; along += 0.02) for (let across = -1; across <= 1; across += 0.02) {
    const point = spotPosition(island, { along, across });
    note(point.x, terrainHeight(point.x, point.z), point.z);
  }
  const TREE: Record<string, [number, number]> = { spruce: [5.5, 1.5], pine: [11, 2], birch: [5.6, 0.8] };
  for (const placement of scatterIsland(island, floraFor(island))) {
    const tree = TREE[placement.kind];
    if (tree) note(placement.x, placement.y + (tree[0] + placement.variant * tree[1]) * placement.scale, placement.z);
  }
  for (const landmark of island.landmarks) for (const { world } of placed(island, landmark)) note(world.x, world.y, world.z);
  dressIsland(island).always.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const positions = object.geometry.getAttribute('position');
    const matrix = new THREE.Matrix4();
    const point = new THREE.Vector3();
    for (let instance = 0; instance < (object instanceof THREE.InstancedMesh ? object.count : 1); instance += 1) {
      if (object instanceof THREE.InstancedMesh) object.getMatrixAt(instance, matrix);
      // Fog is not land: the wall belongs to the region, not to the island's own outline.
      if (object instanceof THREE.InstancedMesh && matrix.getMaxScaleOnAxis() > 20) continue;
      for (let index = 0; index < positions.count; index += 7) {
        point.fromBufferAttribute(positions, index).applyMatrix4(matrix);
        note(point.x, point.y, point.z);
      }
    }
  });
  return bins;
}

describe('the truss spans', () => {
  const bridge = ISLANDS_BY_ID.truss_bridge;
  const spans = bridge.landmarks.filter((landmark) => landmark.kind === 'truss_span');
  const placing = (landmark: LandmarkDefinition): THREE.Matrix4 => {
    const spot = spotPosition(bridge, landmark.spot);
    return new THREE.Matrix4().makeRotationY(-(landmark.bearing + bridge.rotation)).setPosition(spot.x, Math.max(0, terrainHeight(spot.x, spot.z)) - LANDMARK_SUNK, spot.z);
  };

  it('each follow their own ground: the bottom chord is as high over the deck at every joint, on all three', () => {
    expect(spans.length).toBe(3);
    expect(FITTED_KINDS.has('truss_span')).toBe(true);
    const heights: number[] = [];
    for (const span of spans) {
      const matrix = placing(span);
      const positions = landmarkGeometryAt(bridge, span).getAttribute('position');
      const points = Array.from({ length: positions.count }, (_, index) => new THREE.Vector3().fromBufferAttribute(positions, index));
      // The steel along one side, at each joint between the piers (every 8 m): its underside over the rules' ground there.
      for (let joint = -32; joint <= 32; joint += 8) {
        const here = points.filter((point) => Math.abs(point.x) > 3 && Math.abs(point.x) < 3.528 && Math.abs(point.z - joint) < 0.3);
        expect(here.length, `steel at ${joint}`).toBeGreaterThan(0);
        // (over the deck's middle line, where the track runs: the ground also falls away to each side)
        const lowest = here.reduce((low, point) => (point.y < low.y ? point : low)).clone().setX(0).applyMatrix4(matrix);
        heights.push(lowest.y - terrainHeight(lowest.x, lowest.z));
      }
    }
    // A level span stood 2 m over the deck at one end of an outer span and sat on it at the other.
    console.log(`truss spans: the bottom chord's underside is ${Math.min(...heights).toFixed(2)} to ${Math.max(...heights).toFixed(2)} m over the deck`);
    expect(Math.min(...heights)).toBeGreaterThan(0.75);
    expect(Math.max(...heights)).toBeLessThan(0.9);
  });

  it('get a drawing each from the island\'s watcher, with every stroke near by and as an outline far off', () => {
    const group = new THREE.Group();
    const ground = new THREE.Object3D();
    const close = new THREE.Object3D();
    const meshes = spans.map((span) => {
      // As the world view makes them: every span the kind's shared drawing, at its own spot.
      const mesh = new THREE.Mesh(landmarkGeometry('truss_span'), inkMaterial);
      mesh.position.setFromMatrixPosition(placing(span));
      return mesh;
    });
    group.add(ground, ...meshes);
    const watch = islandWatcher(bridge, ground, close);
    watch(new THREE.Vector3(bridge.center.x + 60, 3, bridge.center.z));
    meshes.forEach((mesh, index) => expect(mesh.geometry, `span ${index}`).toBe(landmarkGeometryAt(bridge, spans[index])));
    expect(new Set(meshes.map((mesh) => mesh.geometry)).size).toBe(3);
    watch(new THREE.Vector3(bridge.center.x + 900, 3, bridge.center.z));
    meshes.forEach((mesh, index) => expect(mesh.geometry, `span ${index} far`).toBe(landmarkGeometryAt(bridge, spans[index]).userData.far));
    watch(new THREE.Vector3(bridge.center.x + 60, 3, bridge.center.z));
    meshes.forEach((mesh, index) => expect(mesh.geometry, `span ${index} back`).toBe(landmarkGeometryAt(bridge, spans[index])));
  });
});

describe('the fog wall', () => {
  const beacon = ISLANDS_BY_ID.the_beacon;
  const tower = spotPosition(beacon, beacon.landmarks.find((landmark) => landmark.kind === 'radio_tower')!.spot);
  const foot = terrainHeight(tower.x, tower.z);
  const head = foot + LANDMARK_HEIGHT.radio_tower!;
  // The banks as the Beacon's dressing really lays them: read back from the instances it made. Each heap is an ellipsoid.
  const dressing = dressIsland(beacon);
  const drawn = dressing.always.children.find((child) => (child as THREE.InstancedMesh).isInstancedMesh && (child as THREE.InstancedMesh).count === dressing.counts.fog_heap) as THREE.InstancedMesh;
  const banks = Array.from({ length: drawn.count }, (_, index) => {
    const matrix = new THREE.Matrix4();
    drawn.getMatrixAt(index, matrix);
    const [place, turn, size] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
    matrix.decompose(place, turn, size);
    return { x: place.x, y: place.y, z: place.z, scale: size.x };
  });
  /** True when nothing of the fog lies on the line from `eye` to `mark`. */
  const clear = (eye: THREE.Vector3, mark: THREE.Vector3): boolean => {
    for (const bank of banks) {
      for (const heap of FOG_HEAPS) {
        // In the heap's own space it is the unit sphere: does the line from the eye to the mark cross it?
        const into = (point: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(
          (point.x - bank.x - heap.at[0] * bank.scale) / (heap.reach[0] * bank.scale),
          (point.y - bank.y - heap.at[1] * bank.scale) / (heap.reach[1] * bank.scale),
          (point.z - bank.z - heap.at[2] * bank.scale) / (heap.reach[2] * bank.scale),
        );
        const [from, to] = [into(eye), into(mark)];
        const along = to.clone().sub(from);
        const nearest = Math.max(0, Math.min(1, -from.dot(along) / along.lengthSq()));
        if (from.clone().addScaledVector(along, nearest).lengthSq() < 1) return false;
      }
    }
    return true;
  };
  // The wall is the small banks; the big ones close in along the fogged lake's shores.
  const wall = banks.filter((bank) => bank.scale < 45);
  const middle = { x: wall.reduce((sum, bank) => sum + bank.x, 0) / wall.length, z: wall.reduce((sum, bank) => sum + bank.z, 0) / wall.length };
  // Where a paddler's eye is on the way in: on water of another region, 150 to 400 m short of the wall, 1.2 m up.
  const eyes: THREE.Vector3[] = [];
  for (let z = middle.z - 400; z <= middle.z + 400; z += 40) {
    for (let x = middle.x - 400; x <= middle.x + 400; x += 40) {
      const off = Math.hypot(x - middle.x, z - middle.z);
      if (off >= 150 && off <= 400 && shoreGap(x, z) < -8 && countryRegion(x, z) !== 'fog') eyes.push(new THREE.Vector3(x, 1.2, z));
    }
  }

  it('is laid by one rule from the lake map: a wall across the narrows into the fogged lake, bigger banks along its shores', () => {
    const ruled = fogBanks('fog', seededRandom(hashText('fog')));
    expect(banks.length).toBe(ruled.length);
    expect(banks.length).toBeGreaterThan(30);
    expect(wall.length).toBeGreaterThanOrEqual(3);
    // Every bank lies on the fogged lake's own water, or within its jitter of it: none ashore, none on another lake.
    for (const bank of banks) {
      expect(shoreGap(bank.x, bank.z), `bank at ${bank.x.toFixed(0)}, ${bank.z.toFixed(0)}`).toBeLessThan(15);
      expect(countryRegion(bank.x, bank.z)).toBe('fog');
    }
    // The wall stands where the other region's water is near; the shore banks stand 10 to 60 m out, give or take the jitter.
    for (const bank of banks.filter((entry) => entry.scale >= 45)) expect(shoreGap(bank.x, bank.z)).toBeGreaterThan(-75);
    // Banks stand on more than one side of the Beacon: the fog closes in round the lake, it is not one row.
    const sides = new Set(banks.map((bank) => `${Math.sign(Math.round((bank.x - tower.x) / 150))},${Math.sign(Math.round((bank.z - tower.z) / 150))}`));
    expect(sides.size).toBeGreaterThanOrEqual(3);
  });

  it('is a wall to a paddler coming in: it hides the Beacon\'s shore from the water short of it', () => {
    const shore = spotPosition(beacon, beacon.landing);
    expect(eyes.length).toBeGreaterThan(5);
    const hidden = eyes.filter((eye) => !clear(eye, new THREE.Vector3(shore.x, 1, shore.z))).length;
    const lamp = eyes.filter((eye) => clear(eye, new THREE.Vector3(tower.x, head + 1.2, tower.z))).length;
    console.log(`fog wall: ${banks.length} banks, ${wall.length} in the wall; of ${eyes.length} paddler's eyes short of it, the landing is hidden from ${hidden}, the lamp stands clear from ${lamp}`);
    expect(hidden / eyes.length).toBeGreaterThan(0.8);
    // The lamp was the way in while it hung on the radio mast (22 of 34 eyes on b0d1dd8). In the lore the mast is the
    // Cairn, man-high, and its light is the signal fire, lit at the very end: the way in is the bearing from the fire
    // tower and the radio's clicks (LORE.md main 11 and 12). So the fog hides it like the shore, from most eyes.
    expect(lamp / eyes.length).toBeLessThan(0.5);
  });
});

describe('the 15 islands', () => {
  it('each has its own outline from the water', () => {
    const lines = ISLANDS.map((island) => skyline(island));
    const gaps: { gap: number; pair: string }[] = [];
    for (let first = 0; first < ISLANDS.length; first += 1) {
      for (let second = first + 1; second < ISLANDS.length; second += 1) {
        // Metres between the two skylines, averaged over the width where either island stands.
        const land = lines[first].map((height, bin) => height > 0 || lines[second][bin] > 0);
        const gap = lines[first].reduce((total, height, bin) => total + Math.abs(height - lines[second][bin]), 0) / land.filter(Boolean).length;
        gaps.push({ gap, pair: `${ISLANDS[first].id} and ${ISLANDS[second].id}` });
      }
    }
    gaps.sort((first, second) => first.gap - second.gap);
    console.log(`closest outlines: ${gaps.slice(0, 4).map((entry) => `${entry.pair} ${entry.gap.toFixed(1)} m`).join('; ')}`);
    expect(gaps[0].gap).toBeGreaterThan(OUTLINE_GAP);
  });
});
/** The least two islands' skylines may differ, metres, averaged across their width. */
const OUTLINE_GAP = 2;

describe('detail by distance', () => {
  it('draws the same trees with about half the triangles past the middle distance, and brings them back', () => {
    clearDistance();
    const island = ISLANDS_BY_ID.home_knoll;
    const props = buildIslandProps(scatterIsland(island, floraFor(island)), 1);
    const trees = props.near.children as THREE.InstancedMesh[];
    const drawn = (): number => trees.reduce((total, tree) => total + triangles(tree.geometry) * tree.count, 0);
    const watch = treeWatcher(trees, island.center, Math.max(island.radiusX, island.radiusZ));
    const at = (metres: number): void => watch(new THREE.Vector3(island.center.x + Math.max(island.radiusX, island.radiusZ) + metres, 3, island.center.z));
    at(50);
    const fine = drawn();
    at(FINE_TREES[1] + 5);
    const coarse = drawn();
    expect(coarse).toBeLessThan(fine * 0.62);
    expect(coarse).toBeGreaterThan(fine * 0.3);
    // Between the two edges nothing changes, whichever way the eye is going: no flicker at the line.
    at(FINE_TREES[0] + 5);
    expect(drawn()).toBe(coarse);
    at(FINE_TREES[0] - 5);
    expect(drawn()).toBe(fine);
    at(FINE_TREES[1] - 5);
    expect(drawn()).toBe(fine);
    for (const tree of trees) {
      const detail = tree.userData.detail as { fine: THREE.BufferGeometry; coarse: THREE.BufferGeometry };
      // The same tree: one set of instances, the same height and spread.
      expect(detail.coarse.getAttribute('aInst')).toBe(detail.fine.getAttribute('aInst'));
      const size = (geometry: THREE.BufferGeometry): THREE.Vector3 => new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute).getSize(new THREE.Vector3());
      expect(size(detail.coarse).y).toBeCloseTo(size(detail.fine).y, 0);
      expect(Math.abs(size(detail.coarse).x - size(detail.fine).x)).toBeLessThan(0.6);
    }
  });

  it('gives a far island coarse ground, outline landmarks and no small dressing, through the eye the ground reports', () => {
    clearDistance();
    const island = ISLANDS_BY_ID.pylon_line;
    const group = new THREE.Group();
    const ground = buildIslandTerrain(island);
    const pylon = new THREE.Mesh(landmarkGeometry('pylon'), inkMaterial);
    const steepleRock = new THREE.Mesh(landmarkGeometry('steeple'), inkMaterial);
    group.add(ground, pylon, steepleRock);
    const close = ground.children[1];
    const detail = ground.userData.detail as { fine: THREE.BufferGeometry; coarse: THREE.BufferGeometry };
    expect(triangles(detail.coarse)).toBeLessThan(triangles(detail.fine) * 0.3);
    const reach = Math.max(island.radiusX, island.radiusZ);
    const eyeAt = (metres: number): THREE.Vector3 => new THREE.Vector3(island.center.x, 3, island.center.z + reach + metres);
    // The world view never tells us where the eye is: the ground mesh does, as it is drawn.
    const camera = new THREE.PerspectiveCamera();
    const drawGround = (metres: number): void => {
      camera.position.copy(eyeAt(metres));
      ground.onBeforeRender(null as never, null as never, camera, ground.geometry, ground.material as THREE.Material, null as never);
    };
    drawGround(900);
    expect(ground.geometry).toBe(detail.coarse);
    expect(pylon.geometry).toBe(landmarkFarGeometry('pylon'));
    expect(steepleRock.geometry).toBe(landmarkFarGeometry('steeple'));
    expect(close.visible).toBe(false);
    drawGround(60);
    expect(ground.geometry).toBe(detail.fine);
    expect(pylon.geometry).toBe(landmarkGeometry('pylon'));
    expect(close.visible).toBe(true);
    // Each range has a gap between on and off.
    for (const range of [FINE_GROUND, FINE_LANDMARKS, CLOSE_DRESSING, FINE_TREES]) expect(range[1] - range[0]).toBeGreaterThanOrEqual(25);
    // A still eye changes nothing: the watchers do not even run.
    let runs = 0;
    const watch = islandWatcher(island, ground, close);
    const counted = (eye: THREE.Vector3): void => {
      runs += 1;
      watch(eye);
    };
    clearDistance();
    const moving = new THREE.Vector3(0, 0, 0);
    noteEye(moving);
    counted(moving);
    expect(runs).toBe(1);
    noteEye(moving.clone().add(new THREE.Vector3(0.3, 0, 0)));
    expect(runs).toBe(1);
    clearDistance();
  });
});
