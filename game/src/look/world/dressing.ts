/**
 * What makes each island its own place, beyond its landmarks: crags on the
 * steep ground and skerries off it, dead snags, the
 * marsh's herons, the lone pine over the camp, and the fog wall.
 *
 * Every rule reads the island's data (its landmarks, height, region and
 * nodes), never its name, and stands things on the rules' own ground.
 * terrain.ts hangs the result on the island's ground mesh: `always` is drawn
 * whenever the island is, `close` only from near by.
 */
import * as THREE from 'three';
import { ISLANDS, REGIONS_BY_ID, START, spotPosition } from '../../data/index.ts';
import type { IslandDefinition, LandmarkDefinition, RegionId } from '../../data/index.ts';
import { COUNTRY_BOX, countryRegion, placeLanding, shoreGap } from '../../sim/country.ts';
import { terrainHeight } from '../../sim/index.ts';
import { dressingAnchors } from '../../sim/solids.ts';
import type { DressingAnchor } from '../../sim/solids.ts';
import { KIND } from '../b2/detail.js';
import { snag, whitePine } from '../b2/flora.js';
import { Builder, nextId } from '../b2/geo.js';
import type { Triple } from '../b2/geo.js';
import { canopyMaterial, cutawayMaterial, mistMaterial, PAL } from '../b2/palette.js';
import { DAY, DUSK, NIGHT } from '../daylight.ts';
import { nearGroundAt } from '../ground.ts';
import type { Direction } from '../daylight.ts';
import { presetIdFor } from '../presets.ts';
import { instancedMesh } from '../props.ts';
import type { InstanceTransform } from '../props.ts';
import { hashText, seededRandom } from '../scatter.ts';
import { splitStone } from './granite.ts';
import { PEN, TONE } from './kit.ts';

export interface Dressing {
  always: THREE.Group;
  close: THREE.Group;
  /** How many of each thing were placed: for the tests and the guide. */
  counts: Record<string, number>;
}

const library = new Map<string, THREE.BufferGeometry>();
function shape(key: string, seed: number, draw: (builder: Builder) => void, finish: (geometry: THREE.BufferGeometry) => THREE.BufferGeometry = (geometry) => geometry): THREE.BufferGeometry {
  let geometry = library.get(key);
  if (!geometry) {
    const builder = new Builder(seed);
    draw(builder);
    geometry = finish(builder.geometry());
    library.set(key, geometry);
  }
  return geometry;
}

export function disposeDressing(): void {
  for (const geometry of library.values()) geometry.dispose();
  library.clear();
}

/** A crag: a few frost-split blocks leaning on each other. `variant` 0 has moss on its head. */
function crag(builder: Builder, variant: number, tones: readonly string[]): void {
  const random = seededRandom(400 + variant);
  // Break the skyline around a high centre, keeping the seeded feet of every block.
  const profiles = [
    ['moss', 'shelf', 'quartz'],
    ['bare', 'quartz', 'shelf', 'bare'],
    ['shelf', 'shelf', 'bare', 'quartz', 'bare'],
  ] as const;
  for (let block = 0; block < 3 + variant; block += 1) {
    const width = 1.7 + random() * 1.6;
    const height = 1.4 + random() * 1.7;
    const depth = 1.4 + random() * 1.3;
    const x = (random() - 0.5) * 2.8;
    const z = (random() - 0.5) * 2.2;
    splitStone(builder, width, height, depth, tones[block % tones.length], {
      pos: [x, height / 2 - 0.5 + (block % 2) * 0.3, z], rot: [(random() - 0.5) * 0.4, random() * 3, (random() - 0.5) * 0.4],
    }, profiles[variant][block]);
  }
}

/** A grey heron, standing: it does not move. */
function heron(builder: Builder): void {
  const grey = '#8fa0aa';
  for (const x of [-0.05, 0.05]) builder.beam([x, -0.5, 0.02], [x, 0.6, 0], 0.013, '#6f6a55', PEN, 4);
  builder.sphere(0.2, grey, { pos: [0, 0.74, 0.05], scale: [0.75, 0.85, 1.75], rot: [0.35, 0, 0], kind: KIND.PLAIN }, 8);
  builder.box(0.05, 0.2, 0.42, PAL.slate, { pos: [0.13, 0.72, 0.16], rot: [0.35, 0, 0], kind: KIND.PLAIN });
  builder.tube([[0, 0.84, -0.2], [0, 1.02, -0.3], [0, 1.18, -0.22], [0, 1.3, -0.26]], 0.034, '#dfe3df', { steps: 8, flat: true, kind: KIND.PLAIN }, 5);
  builder.sphere(0.06, '#e6e8e2', { pos: [0, 1.32, -0.29], scale: [0.8, 0.8, 1.5], flat: true, kind: KIND.PLAIN }, 6);
  builder.cone(0.022, 0.24, PAL.ochre, { pos: [0, 1.31, -0.47], rot: [-Math.PI / 2, 0, 0], flat: true, kind: KIND.PLAIN }, 5);
  builder.beam([0, 1.36, -0.27], [0, 1.3, -0.08], 0.012, PAL.ink, PEN, 4);
}

/**
 * The one normal every fog heap wears. The wash has three tones, picked by the light on the normal, and a
 * face seen from behind is shaded by the normal turned round. A paddler crosses the wall, so a heap is seen
 * from inside too, and with its own normals the inside would be the shadow tone: dark fog. This normal lies
 * square to the light by day and by night, so both sides take the middle tone, the plain wash. At dusk the
 * outside stays plain and the inside goes to shade.
 */
export function fogNormal(): THREE.Vector3 {
  const shade = (light: Direction): THREE.Vector3 => new THREE.Vector3(light[0] * 0.8, light[1] * 0.8 + 0.2, light[2] * 0.8);
  const normal = new THREE.Vector3().crossVectors(shade(DAY.lightDirection), shade(NIGHT.lightDirection)).normalize();
  return normal.dot(shade(DUSK.lightDirection)) < 0 ? normal.negate() : normal;
}

function flatten(geometry: THREE.BufferGeometry, normal: THREE.Vector3): THREE.BufferGeometry {
  const normals = geometry.getAttribute('normal');
  for (let index = 0; index < normals.count; index += 1) normals.setXYZ(index, normal.x, normal.y, normal.z);
  return geometry;
}

/**
 * The three soft heaps of one bank of fog, before the instance's scale: where each one's middle is, and how far it
 * reaches each way. Fog lies low on the water: a bank is four times as broad as it is tall.
 */
export const FOG_HEAPS: readonly { at: Triple; reach: Triple }[] = [
  { at: [0, 0.1, 0], reach: [1.7, 0.38, 1.1] },
  { at: [1.35, 0.05, 0.25], reach: [1.05, 0.27, 0.75] },
  { at: [-1.3, 0.06, -0.2], reach: [1.2, 0.27, 0.8] },
];

/** A bank of fog: three soft heaps, one wash, no pen line. One unit is a metre before the instance's scale. */
function fogHeap(builder: Builder): void {
  const wash = { id: PEN.id, flat: true, kind: KIND.PLAIN } as const;
  for (const heap of FOG_HEAPS) builder.sphere(1, TONE.fog, { pos: heap.at, scale: heap.reach, ...wash }, 8);
}

/** How far apart the fog's lattice stands, metres: one bank at most to a square of it. */
export const FOG_STEP = 48;

/** How far a bank's heaps reach from its middle across the water, in units of its scale: the side heaps' (2.5). */
export const FOG_BANK_REACH = Math.max(...FOG_HEAPS.map((heap) => Math.hypot(heap.at[0], heap.at[2]) + Math.max(heap.reach[0], heap.reach[2])));

/** Metres round a place's plan and round its landing's shore that no fog may cover: the play camera's room. */
export const FOG_CLEAR_METRES = 25;
/** Metres over the ground (or the water) that no fog may cover there: above the play camera's highest. */
export const FOG_CLEAR_HEIGHT = 14;

/** True when a point lies inside one of a bank's three heaps (each an ellipsoid). */
export function insideFog(bank: { x: number; y: number; z: number; scale: number }, point: { x: number; y: number; z: number }): boolean {
  return FOG_HEAPS.some((heap) => {
    const dx = (point.x - bank.x - heap.at[0] * bank.scale) / (heap.reach[0] * bank.scale);
    const dy = (point.y - bank.y - heap.at[1] * bank.scale) / (heap.reach[1] * bank.scale);
    const dz = (point.z - bank.z - heap.at[2] * bank.scale) / (heap.reach[2] * bank.scale);
    return dx * dx + dy * dy + dz * dz < 1;
  });
}

/**
 * The points of a fogged region that fog must leave clear: for each of its places, the plan's middle, its rim, and
 * rings `FOG_CLEAR_METRES` past the rim and round the landing's shore, every 30 degrees, each at the ground (or the
 * water) and 5 and `FOG_CLEAR_HEIGHT` m over it.
 */
export function fogClearPoints(regionId: RegionId): { x: number; y: number; z: number }[] {
  const points: { x: number; y: number; z: number }[] = [];
  const at = (x: number, z: number): void => {
    const ground = Math.max(0, terrainHeight(x, z));
    for (const up of [0, 5, FOG_CLEAR_HEIGHT]) points.push({ x, y: ground + up, z });
  };
  const ring = (x: number, z: number, radius: number): void => {
    for (let index = 0; index < 12; index += 1) at(x + Math.cos((index / 12) * Math.PI * 2) * radius, z + Math.sin((index / 12) * Math.PI * 2) * radius);
  };
  for (const island of ISLANDS.filter((candidate) => candidate.regionId === regionId)) {
    const plan = Math.max(island.radiusX, island.radiusZ);
    at(island.center.x, island.center.z);
    ring(island.center.x, island.center.z, plan);
    ring(island.center.x, island.center.z, plan + FOG_CLEAR_METRES);
    const shore = placeLanding(island.id).shore;
    at(shore.x, shore.z);
    ring(shore.x, shore.z, FOG_CLEAR_METRES);
    at(island.approach.x, island.approach.z);
  }
  return points;
}

/**
 * Where the banks of a fogged region lie, and how big each is, read from the lake country's own map. The wall:
 * small low banks on the fogged lake's water wherever water of another region lies within three squares, so a row
 * or two across every narrows into it. Then it closes in behind: big banks along that lake's shores, 10 to 60 m
 * out from the waterline, on every second square. No bank of either kind with any of its three heaps over a place of
 * the region, its landing, or the play camera there (`FOG_CLEAR_METRES` round them, up to `FOG_CLEAR_HEIGHT`): a
 * camera inside a heap sees nothing but grey, the figure included. Whistle Rock and Fogbound showed only that, from
 * banks 140 m off: this rule once measured a bank by its middle heap alone (1.7 times its size), and its side heaps
 * reach 2.5, and it cleared islets only (lore fix 1). The lid lies on the water between the places. Open water in
 * the middle stays clear, so a paddler through the wall sees the lake. Never turned: a turned heap would turn its
 * normal out of the plain tone.
 */
export function fogBanks(regionId: RegionId, random: () => number): InstanceTransform[] {
  const transforms: InstanceTransform[] = [];
  const heap = (x: number, z: number, size: number, lift: number): void => {
    transforms.push({ x, y: lift, z, yaw: 0, scale: size * (0.85 + random() * 0.3) });
  };
  const fogged = (x: number, z: number): boolean => shoreGap(x, z) < 0 && countryRegion(x, z) === regionId;
  const otherWater = (x: number, z: number): boolean => shoreGap(x, z) < 0 && countryRegion(x, z) !== regionId;
  // Where nobody may stand or look from inside the fog: every place of the region, its landing, and the play camera
  // there. Points on the plan's middle and rim and on rings round the plan and the landing's shore, from the ground
  // (or the water) up to the camera's height.
  const keep = fogClearPoints(regionId);
  /** True when a heap of this bank, at its biggest jitter, would hold one of those points. */
  const overPlace = (x: number, z: number, size: number, lift: number): boolean => {
    // The biggest the jitter makes it (`heap`): a smaller heap inside a bigger one holds fewer points.
    const bank = { x, y: lift, z, scale: size * 1.15 };
    const reach = FOG_BANK_REACH * bank.scale;
    return keep.some((point) => Math.abs(point.x - x) < reach && Math.abs(point.z - z) < reach && insideFog(bank, point));
  };
  let row = 0;
  for (let z = COUNTRY_BOX.northZ + FOG_STEP / 2; z < COUNTRY_BOX.southZ; z += FOG_STEP, row += 1) {
    let column = 0;
    for (let x = COUNTRY_BOX.westX + FOG_STEP / 2; x < COUNTRY_BOX.eastX; x += FOG_STEP, column += 1) {
      if (!fogged(x, z)) continue;
      let atEdge = false;
      for (let ring = 1; ring <= 3 && !atEdge; ring += 1) {
        const reach = ring * FOG_STEP;
        atEdge = otherWater(x + reach, z) || otherWater(x - reach, z) || otherWater(x, z + reach) || otherWater(x, z - reach);
      }
      const gap = shoreGap(x, z);
      if (atEdge) {
        const [bankX, bankZ] = [x + (random() - 0.5) * 18, z + (random() - 0.5) * 14];
        // Near a place a smaller bank, where the full one would cover it: the wall stays a wall.
        const size = [34, 24, 16].find((candidate) => !overPlace(bankX, bankZ, candidate, -1.5));
        if (size !== undefined) heap(bankX, bankZ, size, -1.5);
      }
      else if (gap > -60 && gap < -10 && (row + column) % 2 === 0) {
        const [bankX, bankZ] = [x + (random() - 0.5) * 20, z + (random() - 0.5) * 20];
        // The lid closes in round every place: a smaller bank where the full one would lie over it.
        const size = [60, 45, 32, 22].find((candidate) => !overPlace(bankX, bankZ, candidate, -1));
        if (size !== undefined) heap(bankX, bankZ, size, -1);
      }
    }
  }
  return transforms;
}


const group = (): THREE.Group => {
  const made = new THREE.Group();
  made.matrixAutoUpdate = false;
  return made;
};

/** Everything that dresses one island. Same island in, same dressing out. */
/** Which place of a fogged region draws a bank: the one whose middle is nearest it (the first in the table on a tie). */
export function fogKeeper(regionId: RegionId, bank: { x: number; z: number }): string {
  let keeper = '';
  let nearest = Infinity;
  for (const place of ISLANDS) {
    if (place.regionId !== regionId) continue;
    const distance = Math.hypot(place.center.x - bank.x, place.center.z - bank.z);
    if (distance < nearest) {
      nearest = distance;
      keeper = place.id;
    }
  }
  return keeper;
}

/** A hewn fingerboard, with a coat of ochre and red paint on both faces.
 * The broken tip of the post and its white blaze show above the bank. */
function signboard(b: Builder): void {
  const post = nextId(), panel = nextId();
  const oak = { kind: KIND.WOOD, id: post };
  const pigment = { kind: KIND.PAINT, id: panel };
  b.beam([-.078, -.47, 0], [-.133, 1.51, 0], .113, '#784435', { ...oak, r2: .088 }, 7);
  b.beam([-.133, 1.494, 0], [-.157, 1.563, 0], .088, '#dfa663', { ...oak, r2: .061 }, 7);
  for (const y of [.63, .79]) b.cyl(.115, .113, .092, y < .7 ? '#fff1c4' : '#bc3823',
    { pos: [-.109, y, 0], id: post, kind: KIND.PAINT }, 7);
  const board = new THREE.Shape();
  board.moveTo(-.688, -.21);
  board.lineTo(-.696, .181);
  board.lineTo(.422, .258);
  board.lineTo(.812, .019);
  board.lineTo(.478, -.224);
  board.closePath();
  // Two faces sandwich the post. The paint on the far side must read
  // just as clearly from a canoe as from the top of the trail.
  const cut = new THREE.ExtrudeGeometry(board, { depth: .092, bevelEnabled: false });
  for (const z of [-.162, .07]) b.add(cut, '#f3b841', { pos: [0, 1.176, z], ...pigment });
  cut.dispose();
  for (const face of [-1, 1]) {
    const side = (z: number) => (z + .105) * face;
    const ink = { ...PEN, kind: KIND.PAINT };
    b.box(.955, .123, .016, '#ad3421', { pos: [-.018, 1.181, side(.064)], rot: [0, 0, .031], ...ink });
    for (const s of [-1, 1]) {
      b.box(.343, .104, .017, '#ad3421', { pos: [.385, 1.19 + s * .069, side(.065)], rot: [0, 0, -.58 * s], ...ink });
      b.box(.95, .029, .016, '#fff2bb', { pos: [-.141, 1.18 + s * .167, side(.064)], rot: [0, 0, .03 + .028 * s], ...ink });
    }
    for (const y of [1.084, 1.286]) b.cyl(.033, .03, .022, '#54372e', { pos: [-.579, y, side(.062)], rot: [Math.PI / 2, 0, 0], ...PEN }, 6);
  }
  for (const s of [-1, 1]) b.sphere(.17, s > 0 ? '#897c66' : '#8a905f',
    { pos: [-.096 + s * .119, .005, .023], scale: [1, .89, 1.08], kind: KIND.STONE }, 5);
}

export function dressIsland(island: IslandDefinition): Dressing {
  const always = group();
  const close = group();
  const counts: Record<string, number> = {};
  const seed = hashText(island.id);
  const has = (kind: LandmarkDefinition['kind']): boolean => island.landmarks.some((landmark) => landmark.kind === kind);
  const region = REGIONS_BY_ID[island.regionId];
  const preset = presetIdFor(island);
  // Where the crags, skerries, snags and herons stand is the rules' own answer (`dressingAnchors` in `sim/solids.ts`):
  // one list, so what is drawn is what is solid, at the real waterline.
  const anchors = dressingAnchors(island);
  const standing = (kind: DressingAnchor['kind'], variant: number, lift: (height: number) => number): InstanceTransform[] => anchors
    .filter((anchor) => anchor.kind === kind && anchor.variant === variant)
    .map((anchor) => ({ x: anchor.x, y: lift(terrainHeight(anchor.x, anchor.z)), z: anchor.z, yaw: anchor.yaw, scale: anchor.scale }));
  const add = (target: THREE.Group, name: string, geometry: THREE.BufferGeometry, transforms: InstanceTransform[], salt: number): void => {
    counts[name] = (counts[name] ?? 0) + transforms.length;
    if (transforms.length === 0) return;
    const mesh = instancedMesh(geometry, transforms, seed + salt);
    if (name === 'crag' || name === 'trail_sign') mesh.material = cutawayMaterial;
    if (name === 'signal_pine') mesh.material = canopyMaterial;
    if (name === 'fog_heap') mesh.material = mistMaterial;
    mesh.name = name;
    target.add(mesh);
  };

  const signs = anchors.filter(a => a.kind === 'trail_sign')
    .map(({ x, z, yaw, scale }) => ({ x, z, y: nearGroundAt(x, z), yaw, scale }));
  if (signs.length) add(close, 'trail_sign', shape('trail_sign', 2480, signboard), signs, 80);
  // Steep ground is rocky: crags on the slopes of any high island.
  if (island.peakHeight >= 20) {
    const tones = preset === 'ridge' ? ['#a7a6a6', '#b4a9a6', '#8f9092'] : ['#b3aba3', '#c3a79c', '#a59f9b'];
    for (let variant = 0; variant < 3; variant += 1) {
      const transforms = standing('crag', variant, (height) => height - 0.3);
      add(always, 'crag', shape(`crag.${preset}.${variant}`, 2420 + variant, (builder) => crag(builder, variant, tones)), transforms, 11 + variant);
    }
  }
  // Rough water breaks on rock: skerries stand off every island of rock where the roughness is 3.
  if (region.roughness >= 3 && preset !== 'works') {
    const tones = preset === 'ridge' ? ['#a7a6a6', '#8f9092'] : ['#b3aba3', '#a59f9b'];
    const transforms = standing('skerry', 1, (height) => Math.max(height, -1.1) - 0.2);
    add(always, 'skerry', shape(`crag.${preset}.skerry`, 2424, (builder) => crag(builder, 1, tones)), transforms, 21);
  }
  // Drowned trees stand dead in the shallows round wet ground and in the Fog.
  if (preset === 'marsh' || region.fogWall) {
    for (let variant = 0; variant < 2; variant += 1) {
      const transforms = standing('snag', variant, () => 0);
      add(always, 'snag', shape(`snag.${variant}`, 2430 + variant, (builder) => snag(builder, 0, 0, 5 + variant * 2.2, seededRandom(88 + variant))), transforms, 31 + variant);
    }
  }
  // Herons stand in the shallows off a reed bed, and do not move.
  if (has('reed_bed')) {
    const transforms = standing('heron', 0, () => 0);
    add(close, 'heron', shape('heron', 2440, heron), transforms, 41);
  }
  // The island a game starts on is marked by one great pine over the camp.
  if (island.id === START.islandId) {
    const top = spotPosition(island, { along: 0.02, across: 0.05 });
    add(always, 'signal_pine', shape('signal_pine', 2450, (builder) => whitePine(builder, 0, 0, 0, 15, seededRandom(5))),
      [{ x: top.x, y: terrainHeight(top.x, top.z), z: top.z, yaw: 0.4, scale: 1.7 }], 51);
  }
  // Nothing breaks the water beside a float: it marks a load sunk out of sight (a chest, an outboard, a crate, Tom's
  // pack: `BUILD.md`, section 2b). The boats that once broke the water here were the flooded valley's.
  // The fog wall along the edge of a fogged region, and the banks that close in behind it: the region's one set of
  // banks, seeded by the region (each place once drew its own jitter of them, lore fix 1), and each bank drawn once, by
  // the place of the region nearest it (each place drew all of them, five copies laid over each other: lore 1b, fix 3).
  // A place is drawn to 1.7 km (world-view's ISLAND_DRAWN), further than any bank of its lake from it.
  if (region.fogWall) {
    const banks = fogBanks(region.id, seededRandom(hashText(region.id))).filter((bank) => fogKeeper(island.regionId, bank) === island.id);
    add(always, 'fog_heap', shape('fog_heap', 2470, fogHeap, (geometry) => flatten(geometry, fogNormal())), banks, 71);
  }
  return { always, close, counts };
}
