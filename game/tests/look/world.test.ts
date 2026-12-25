/**
 * The drawn valley, checked without a graphics card:
 *
 * - every landmark kind and every node type has a real drawing, not a stand-in;
 * - every node type has parts that go when it is used up, and node meshes wear the material that hides them;
 * - one-of-a-kind landmarks are fitted to the rules' own ground (the dock down to the water);
 * - the dressing follows the island table: nothing beside a wreck buoy (its load is sunk), herons by the reeds, fog round the Fog,
 *   but none over a place;
 * - all 15 islands have their own outline from the water;
 * - far islands are cheap: trees, landmarks and ground each drop to a coarser drawing with distance, and come back;
 * - a cottage's roof stands on its walls, the supply lofts have their own roof,
 *   and what the rules put under it can be seen from outside;
 * - plain wilderness: no kept id drawn again wears what the flooded valley was made of; the Cairn is man-high;
 * - each dock is drawn on its own ground (the depot's skids, Bell Dock's plain dock), and the island's watcher gives
 *   each its own drawing.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ISLANDS, ISLANDS_BY_ID, NODES_BY_ISLAND, NODE_TYPES, spotPosition } from '../../src/data/index.ts';
import type { IslandDefinition, LandmarkDefinition, LandmarkKind, NodeTypeId } from '../../src/data/index.ts';
import { countryRegion, placeLanding, shoreGap } from '../../src/sim/country.ts';
import { nodeYaw, terrainHeight } from '../../src/sim/index.ts';
import { inkMaterial } from '../../src/look/b2/palette.js';
import { FITTED_KINDS, LANDMARK_HEIGHT, LANDMARK_KINDS, NEW_KINDS, landmarkFarGeometry, landmarkGeometry, landmarkGeometryAt } from '../../src/look/landmarks.ts';
import { ATTIC_HEIGHT, NODE_MARK_HEIGHT, NODE_TYPE_IDS, nodeGeometry } from '../../src/look/nodes.ts';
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

  it('leave the supply lofts freestanding, with a marker just above their own ridge', () => {
    expect(cottages.filter(({ island, landmark }) => under(island, landmark) === 'attic')).toEqual([]);
    const loft = nodeGeometry('attic');
    loft.computeBoundingBox();
    const roof = loft.boundingBox!.max.y;
    expect(roof).toBeLessThan(COTTAGE_RIDGE);
    expect(roof).toBeCloseTo(ATTIC_HEIGHT, 1);
    expect(NODE_MARK_HEIGHT.attic - roof).toBeGreaterThan(0.2);
    expect(NODE_MARK_HEIGHT.attic - roof).toBeLessThan(0.6);
  });

  it('plant all four loft posts and both ladder feet in the sloping ground at each site', () => {
    const vertices = nodeGeometry('attic').getAttribute('position');
    const sites = Object.values(NODES_BY_ISLAND).flat().filter(node => node.typeId === 'attic');
    expect(sites).toHaveLength(3);
    for (const { id, position: { x, z } } of sites) {
      const matrix = new THREE.Matrix4().makeRotationY(nodeYaw(id)).setPosition(x, terrainHeight(x, z), z);
      const planted = new Set<string>();
      for (let i = 0; i < vertices.count; i++) {
        if (vertices.getY(i) >= 0) continue;
        const local = new THREE.Vector3().fromBufferAttribute(vertices, i);
        const foot = local.z > 0.75 ? 'ladder' : local.z > 0 ? 'front' : 'back';
        const point = local.clone().applyMatrix4(matrix);
        if (point.y <= terrainHeight(point.x, point.z)) planted.add(foot + Math.sign(local.x));
      }
      expect(planted.size, id).toBe(6);
    }
  });

  it('light the supply loft only while it has goods, leaving the frame and ladder in place', () => {
    const loft = nodeGeometry('attic');
    const position = loft.getAttribute('position'), gone = loft.getAttribute('aGone'), ink = loft.getAttribute('aInfo');
    let lamp = 0, empty = 0, ladder = 0;
    for (let i = 0; i < position.count; i++) {
      if (gone.getX(i) === 1) lamp = Math.max(lamp, ink.getY(i));
      else if (ink.getY(i) > 0) throw new Error('A light remains after the loft is searched');
      if (gone.getX(i) === -1) empty++;
      if (!gone.getX(i) && position.getZ(i) > 0.75 && position.getY(i) < 0.7) ladder++;
    }
    expect(lamp).toBeGreaterThan(0.5);
    expect(empty).toBeGreaterThan(0);
    expect(ladder).toBeGreaterThan(0);
  });

  it('puts the iron on the scored chopping block, visible from the front and both sides', () => {
    const { island, landmark } = cottages.find(c => c.island.id === 'cabin_roofs')!;
    const block = NODES_BY_ISLAND[island.id].find(n => n.id === 'cabin_roofs.attic_chest')!;
    const spot = spotPosition(island, landmark.spot);
    const local = new THREE.Vector3(block.position.x - spot.x, 0, block.position.z - spot.z)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), island.rotation + landmark.bearing);
    expect(local.x).toBeCloseTo(3.9);
    expect(local.z).toBeCloseTo(-3.8);
    const cottage = new THREE.Mesh(landmarkGeometry('cabin_roof'), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    cottage.updateMatrixWorld();
    const top = new THREE.Raycaster(local.clone().setY(1), new THREE.Vector3(0, -1, 0), 0, 1);
    expect(top.intersectObject(cottage)[0].point.y - LANDMARK_SUNK).toBeCloseTo(.55, 2);
    for (const pitch of [.26, .34, .42, .46]) {
      for (const [x, z] of [[1, 0], [-1, 0], [0, -1]]) {
        const iron = local.clone().setY(LANDMARK_SUNK + .76);
        const direction = new THREE.Vector3(x * Math.cos(pitch), Math.sin(pitch), z * Math.cos(pitch));
        const ray = new THREE.Raycaster(iron, direction, 0, 8.5);
        expect(ray.intersectObject(cottage), `the blade from ${x},${z} at ${pitch}`).toHaveLength(0);
      }
    }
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

  // The dam's fit to the rules' crest went with the dam (the lore made Dam Crest Drying Rocks, bare granite).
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

  it('lays the depot\'s skids as odd hewn timbers, each turned its own way, with gaps: no two rails (lore 1, fix 8)', () => {
    const island = ISLANDS_BY_ID.the_boathouse;
    const dock = island.landmarks.find((landmark) => landmark.kind === 'dock')!;
    // Ashore (no cribs under them), on the right-hand side, clear of the pointer's rail.
    const points = placed(island, dock).filter(({ local, world }) => local.x > 0.86 && local.x < 1.5 && local.z > -1.4 && terrainHeight(world.x, world.z) > 0.5);
    // The timbers' top edges: a sleeper's top lies 0.15 m and more under them.
    const top = (z: number): number => Math.max(...points.filter(({ local }) => Math.abs(local.z - z) < 0.6).map(({ local }) => local.y));
    const timber = points.filter(({ local }) => local.y > top(local.z) - 0.1);
    // Their inner face, end by end: off the line in many places, where two rails would hold one.
    const ends = new Map<number, number>();
    for (const { local } of timber) ends.set(Math.round(local.z / 0.05), Math.min(ends.get(Math.round(local.z / 0.05)) ?? Infinity, local.x));
    // (Past 1.12 m is a timber's outer face or a sleeper's end, where no inner edge is in reach.)
    const off = [...ends.values()].filter((face) => face < 1.12 && Math.abs(face - 0.965) > 0.05);
    expect(off.length).toBeGreaterThanOrEqual(4);
    // And the run is broken: one timber's end and the next one's start apart (a gap or a lap), not butted as rails are.
    const along = [...ends.keys()].sort((one, other) => one - other).map((key) => key * 0.05);
    const joints = along.slice(1).filter((z, index) => z - along[index] > 0.12 && z - along[index] < 0.8);
    expect(joints.length).toBeGreaterThanOrEqual(3);
  });

  it('tells a one-of-a-kind landmark the ground it will stand on', () => {
    for (const kind of ['dock', 'quarry_cut', 'orchard_rows', 'birch_grove'] as const) {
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
    for (const shader of [material, material.userData.mirror as THREE.ShaderMaterial]) {
      const main = shader.vertexShader.slice(shader.vertexShader.indexOf('void main()'));
      expect(main).toMatch(/gl_Position = projectionMatrix \* viewMatrix \* wp;\s*if \(aGone \* \(aInst\.y - \.5\) > 0\.\)/);
    }
    expect(material.uniforms).toBe(inkMaterial.uniforms);
    expect(material.fragmentShader).toBe(inkMaterial.fragmentShader);
    expect((material.userData.mirror as THREE.ShaderMaterial).defines.MIRROR).toBe(1);
    expect(() => withSpentSwitch('void main(){}')).toThrow();
    const tree = instancedMesh(landmarkGeometry('fire_tower'), [{ x: 0, y: 0, z: 0, yaw: 0, scale: 1 }], 1);
    expect(tree.material).toBe(inkMaterial);
  });
});

describe('dressing', () => {
  const counts = Object.fromEntries(ISLANDS.map((island) => [island.id, dressIsland(island).counts]));

  it('follows the island table', () => {
    expect(counts.home_knoll.signal_pine).toBe(1);
    expect(counts.heron_marsh.heron).toBeGreaterThanOrEqual(3);
    expect(counts.heron_marsh.snag).toBeGreaterThan(6);
    // 34 banks until the shore banks were kept off Whistle Rock, the islet (it sat inside three): 26 measured, and 26
    // since lore fix 1 kept them off every place of the Fog, its landing and its camera. Since lore 1b fix 3 the region's
    // places share them out, each bank drawn by one place: the 26 are the sum.
    const fogPlaces = ISLANDS.filter((island) => island.regionId === 'fog');
    expect(fogPlaces.reduce((sum, island) => sum + (counts[island.id].fog_heap ?? 0), 0)).toBeGreaterThan(LEAST_BANKS);
    for (const island of ISLANDS) {
      // A float marks a load sunk out of sight (BUILD.md 2b, lore fix 1): no tug, launch or houseboat breaks the water
      // beside it any more. This held one wreck to each buoy until then.
      expect(counts[island.id].wreck ?? 0, island.id).toBe(0);
      expect(counts[island.id].crag ?? 0, island.id).toBe(island.peakHeight >= 20 ? counts[island.id].crag : 0);
      // "Over 8" was an island's count: a crag ring's size goes by the length of the plan's rim (one crag to 75 m, three
      // rings), and the tall places' plans are 0.5 to 0.95 ha where their islands were up to 5.2 ha. Measured: the
      // quarry 7, Fire Tower Ridge 5, the Beacon 12. Held at 5 a tall place and 24 over the three: a ring that
      // lost its ground would still be red. More rock on the hills between places is stage 4's.
      if (island.peakHeight >= 20) expect(counts[island.id].crag).toBeGreaterThanOrEqual(5);
      // Nothing an island's data does not call for.
      if (island.regionId !== 'fog') expect(counts[island.id].fog_heap).toBeUndefined();
      if (!island.landmarks.some((landmark) => landmark.kind === 'reed_bed')) expect(counts[island.id].heron).toBeUndefined();
    }
    // 24 with The Beacon's; Dad's Lean-To has its seat and its rise, and 14 crags of its own (measured): 7, 5 and 14.
    expect(counts.quarry_face.crag + counts.fire_tower_ridge.crag + counts.dads_lean_to.crag).toBe(26);
    expect(counts.the_beacon.crag).toBeUndefined();
    expect(counts.dads_lean_to.snag).toBeGreaterThan(10);
    expect(counts.quarry_face.skerry).toBeGreaterThan(3);
    // Drying Rocks is no dam's works now: skerries off it, as off any rock (2 measured).
    expect(counts.dam_crest.skerry).toBeGreaterThan(0);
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

describe('the docks', () => {
  // A dock is the depot's skids where a tool shed stands by it, and a plain dock anywhere else (Bell Dock's): one id,
  // two things, each built on its own ground. The world view hands every landmark its kind's shared drawing; the
  // island's watcher swaps each dock's own in.
  const docks = ISLANDS.flatMap((island) => island.landmarks.filter((landmark) => landmark.kind === 'dock').map((landmark) => ({ island, landmark })));
  const placing = (island: IslandDefinition, landmark: LandmarkDefinition): THREE.Matrix4 => {
    const spot = spotPosition(island, landmark.spot);
    return new THREE.Matrix4().makeRotationY(-(landmark.bearing + island.rotation)).setPosition(spot.x, Math.max(0, terrainHeight(spot.x, spot.z)) - LANDMARK_SUNK, spot.z);
  };

  it('are the skids at the depot and a plain dock at Bell Dock, each its own drawing', () => {
    expect(FITTED_KINDS.has('dock')).toBe(true);
    expect(docks.map(({ island }) => island.id).sort()).toEqual(['steeple_rock', 'the_boathouse']);
    const depot = docks.find(({ island }) => island.id === 'the_boathouse')!;
    const bell = docks.find(({ island }) => island.id === 'steeple_rock')!;
    const skids = landmarkGeometryAt(depot.island, depot.landmark);
    const plain = landmarkGeometryAt(bell.island, bell.landmark);
    expect(skids).not.toBe(plain);
    expect(skids).not.toBe(landmarkGeometry('dock'));
    // The skids keep the winch and pointer boats. The striped T-head
    // has its own skiff, tackle and ropework on the last eleven boards.
    expect(triangles(skids)).toBeGreaterThan(5_000);
    expect(triangles(plain)).toBeGreaterThan(10_000);
    plain.computeBoundingBox();
    const bounds = plain.boundingBox!;
    expect(bounds.min.z).toBeGreaterThan(-2);
    expect(bounds.max.z).toBeGreaterThan(30);
    expect(bounds.max.x).toBeCloseTo(2.9, 1);
    expect(bounds.min.x).toBeCloseTo(-2.9, 1);
  });

  it('get a drawing each from the island\'s watcher, with every stroke near by and as an outline far off', () => {
    for (const { island, landmark } of docks) {
      const group = new THREE.Group();
      const ground = new THREE.Object3D();
      const close = new THREE.Object3D();
      const mesh = new THREE.Mesh(landmarkGeometry('dock'), inkMaterial);
      mesh.position.setFromMatrixPosition(placing(island, landmark));
      group.add(ground, mesh);
      const watch = islandWatcher(island, ground, close);
      watch(new THREE.Vector3(island.center.x + 60, 3, island.center.z));
      expect(mesh.geometry, island.id).toBe(landmarkGeometryAt(island, landmark));
      watch(new THREE.Vector3(island.center.x + 900, 3, island.center.z));
      expect(mesh.geometry, `${island.id} far`).toBe(landmarkGeometryAt(island, landmark).userData.far);
      watch(new THREE.Vector3(island.center.x + 60, 3, island.center.z));
      expect(mesh.geometry, `${island.id} back`).toBe(landmarkGeometryAt(island, landmark));
    }
  });
});

/** The fog banks one place's dressing draws, read back from its instances: none when it draws none. */
function fogDrawn(island: IslandDefinition): { x: number; y: number; z: number; scale: number }[] {
  const dressed = dressIsland(island);
  if (!dressed.counts.fog_heap) return [];
  const mesh = dressed.always.children.find((child) => child.name === 'fog_heap') as THREE.InstancedMesh;
  expect(mesh.count).toBe(dressed.counts.fog_heap);
  return Array.from({ length: mesh.count }, (_, index) => {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(index, matrix);
    const [place, turn, size] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
    matrix.decompose(place, turn, size);
    return { x: place.x, y: place.y, z: place.z, scale: size.x };
  });
}

describe('the fog wall', () => {
  const beacon = ISLANDS_BY_ID.the_beacon;
  const tower = spotPosition(beacon, beacon.landmarks.find((landmark) => landmark.kind === 'radio_tower')!.spot);
  const foot = terrainHeight(tower.x, tower.z);
  const head = foot + LANDMARK_HEIGHT.radio_tower!;
  // The banks as the Fog's places' dressings really lay them, each its share: read back from the instances they made.
  // Each heap is an ellipsoid.
  const banks = ISLANDS.filter((island) => island.regionId === 'fog').flatMap((island) => fogDrawn(island));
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
  // The wall is the banks that lie lowest (1.5 m down); the shore banks lie 1 m down. Told apart by depth since lore
  // fix 1, when a shore bank by a place came to be drawn smaller (it was by size: under 45 was the wall).
  const wall = banks.filter((bank) => bank.y < -1.25);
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
    expect(banks.length).toBeGreaterThan(LEAST_BANKS);
    expect(wall.length).toBeGreaterThanOrEqual(3);
    // Every bank lies on the fogged lake's own water, or within its jitter of it: none ashore, none on another lake.
    for (const bank of banks) {
      expect(shoreGap(bank.x, bank.z), `bank at ${bank.x.toFixed(0)}, ${bank.z.toFixed(0)}`).toBeLessThan(15);
      expect(countryRegion(bank.x, bank.z)).toBe('fog');
    }
    // The wall stands where the other region's water is near; the shore banks stand 10 to 60 m out, give or take the jitter.
    for (const bank of banks.filter((entry) => entry.y >= -1.25)) expect(shoreGap(bank.x, bank.z)).toBeGreaterThan(-75);
    // Banks stand on more than one side of the Beacon: the fog closes in round the lake, it is not one row.
    const sides = new Set(banks.map((bank) => `${Math.sign(Math.round((bank.x - tower.x) / 150))},${Math.sign(Math.round((bank.z - tower.z) / 150))}`));
    expect(sides.size).toBeGreaterThanOrEqual(3);
  });

  it('draws each bank once: the Fog\'s places share the region\'s banks out, none drawn twice and none left out', () => {
    const places = ISLANDS.filter((island) => island.regionId === 'fog');
    const drawn = places.flatMap((island) => fogDrawn(island));
    const all = fogBanks('fog', seededRandom(hashText('fog')));
    expect(drawn).toHaveLength(all.length);
    // Each of the region's banks is drawn by exactly one place (the instances keep 32-bit places: within a centimetre).
    for (const bank of all) {
      const copies = drawn.filter((other) => Math.hypot(other.x - bank.x, other.z - bank.z) < 0.01);
      expect(copies, `bank at ${bank.x.toFixed(1)}, ${bank.z.toFixed(1)}`).toHaveLength(1);
    }
    // Shared out: no one place draws them all.
    for (const island of places) expect(fogDrawn(island).length, island.id).toBeLessThan(all.length);
  });

  it('lies over no place of the Fog, its landing, or the play camera there, in any place\'s drawing of it', () => {
    // Every fogged place draws the region's banks: read each one's back (each once drew its own jitter of them). A heap is an
    // ellipsoid, three to a bank (FOG_HEAPS); the side heaps reach 2.5 times the bank's scale from its middle.
    const places = ISLANDS.filter((island) => island.regionId === 'fog');
    // Leaning Pine, on Rabbit Ears, is a place of the Fog since the side lakes (wave 7).
    expect(places.map((island) => island.id).sort()).toEqual(['dads_lean_to', 'fogbound', 'leaning_pine', 'the_beacon', 'whistle_rock', 'wolf_sand']);
    const drawnBanks = places.flatMap((island) => fogDrawn(island).map((bank) => ({ from: island.id, ...bank })));
    const fogAt = (x: number, y: number, z: number): string | null => {
      for (const bank of drawnBanks) {
        for (const heap of FOG_HEAPS) {
          const reachX = heap.reach[0] * bank.scale;
          const reachY = heap.reach[1] * bank.scale;
          const reachZ = heap.reach[2] * bank.scale;
          const sum = ((x - bank.x - heap.at[0] * bank.scale) / reachX) ** 2 + ((y - bank.y - heap.at[1] * bank.scale) / reachY) ** 2
            + ((z - bank.z - heap.at[2] * bank.scale) / reachZ) ** 2;
          if (sum < 1) return `${bank.from}'s bank at ${bank.x.toFixed(0)}, ${bank.z.toFixed(0)}`;
        }
      }
      return null;
    };
    // The plan's middle and rim, 20 m round it, and 20 m round the landing's shore, every 20 degrees; from the ground
    // (or the water) to 12 m over it, the play camera's room. Whistle Rock and Fogbound were grey from banks 140 m off.
    let looked = 0;
    for (const island of places) {
      const shore = placeLanding(island.id).shore;
      const plan = Math.max(island.radiusX, island.radiusZ);
      const spots = [{ x: island.center.x, z: island.center.z, what: 'middle' }, { x: shore.x, z: shore.z, what: 'landing' }];
      for (let index = 0; index < 18; index += 1) {
        const [cosine, sine] = [Math.cos((index / 18) * Math.PI * 2), Math.sin((index / 18) * Math.PI * 2)];
        for (const out of [plan, plan + 20]) spots.push({ x: island.center.x + cosine * out, z: island.center.z + sine * out, what: `${out.toFixed(0)} m from the middle` });
        spots.push({ x: shore.x + cosine * 20, z: shore.z + sine * 20, what: '20 m from the landing' });
      }
      for (const spot of spots) {
        for (const up of [0.5, 3, 7, 12]) {
          looked += 1;
          expect(fogAt(spot.x, Math.max(0, terrainHeight(spot.x, spot.z)) + up, spot.z), `${island.id}, ${spot.what}, ${up} m up`).toBeNull();
        }
      }
    }
    expect(looked).toBeGreaterThan(1000);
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

describe('the places', () => {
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
/**
 * The fewest banks the Fog may have: 34 until they kept off Whistle Rock, 26 since (measured, and 26 again after lore
 * fix 1 kept every heap off every place of the Fog, a bank by a place drawn smaller); a wall that lost its shore banks
 * is red.
 */
const LEAST_BANKS = 22;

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
    const pine = new THREE.Mesh(landmarkGeometry('struck_pine'), inkMaterial);
    const steepleRock = new THREE.Mesh(landmarkGeometry('steeple'), inkMaterial);
    group.add(ground, pine, steepleRock);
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
    expect(pine.geometry).toBe(landmarkFarGeometry('struck_pine'));
    expect(steepleRock.geometry).toBe(landmarkFarGeometry('steeple'));
    expect(close.visible).toBe(false);
    drawGround(60);
    expect(ground.geometry).toBe(detail.fine);
    expect(pine.geometry).toBe(landmarkGeometry('struck_pine'));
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
