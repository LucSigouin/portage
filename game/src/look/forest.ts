/**
 * The forest: mixed stands over all the dry land, two draw calls a pass however many trees (stage 4, builder 4c).
 *
 * Every tree belongs to one ground tile (`ground.ts`, 200 m). Tiles within `FOREST_NEAR` of the eye draw full trees
 * (28 triangles each, plus nearby branches). Other tiles draw three-sided spires (3 triangles).
 * - Full trees share one instanced mesh. Pack only the tiles seen by the eye, reflected by the water or casting
 *   a local shadow. Branches use spare rows at the end of the near buffer.
 * - The spires share a second mesh. Keep a little extra around the view so small turns can reuse the same buffer.
 *
 * Where the trees stand:
 * - The shore band (`SHORE_FOREST_BAND`, 6 to 58 m from the water) keeps the shore stands' trees, drawn by the same
 *   rule and the same random sequence (`props.ts` `buildShoreForest` before stage 4), so the shore looks as it did.
 * - Past the band, the thick bush: a canopy, trees closer and broader (`CANOPY`), crowns meeting.
 * - None in a place (`placeAt`); the shore band on ground over a metre, the canopy down to the waterline (`CANOPY_LOWEST`).
 * The bush is asked of a function: today `shoreGap - BUSH_BAND`, the stand-in until builder 4a's `bushEdge`
 * (`sim/country.ts` on branch map-s4rules) is merged; then pass `bushEdge` and its trails stay clear by themselves.
 */
import { fallsBlock } from '../data/falls.ts';
import { shoal } from '../data/river.ts';
import * as THREE from 'three';
import { KIND } from './b2/detail.js';
import { Builder } from './b2/geo.js';
import { distantTree } from './art/nature.js';
import { paintBoughs, patch, settleCards } from './art/boughs.ts';
import { paintTreeline } from './art/treeline.ts';
import { PAL, paintedCanopyMaterial, forestMaterial, inkMaterial } from './b2/palette.js';
import { COUNTRY } from '../data/country.ts';
import { onRoad } from '../data/road.ts';
import { bushEdge, COUNTRY_BOX, placeAt, shoreGap, TRAIL_HALF_WIDTH } from '../sim/country.ts';
import { trailDistance } from '../sim/lakes.ts';
import { terrainHeight } from '../sim/index.ts';
import { GROUND_BOX, TILE_COLUMNS, TILE_ROWS, TILE_SIZE, tileDistance } from './ground.ts';
import { seededRandom } from './scatter.ts';
import { crownAtlas, crownKind, CROWN_RANGE, CROWN_ROWS } from './forest-crowns.ts';
import { TREE_SHADOW_REACH } from './shadows.ts';

/** Tiles nearer than this draw full trees, metres from the eye to the tile's square. */
export const FOREST_NEAR = 650;
/** The shore band's trees: as the shore stands had them. */
/**
 * The canopy stands on ground at least this high, metres over the water: dry ground, down to the waterline. At a divide
 * the bush comes to the water, so the trees do too: where a walker is stopped, there is forest to see (map-divide;
 * it was 0.4 m, and half the low bush shore at the divides showed open beach).
 */
export const CANOPY_LOWEST = 0.05;
export const SHORE_FOREST_BAND = { from: 6, to: 58 } as const;
// Keep the low boughs out of the chase camera along the carry, not just the trunks off the painted path.
const TRAIL_CLEAR = TRAIL_HALF_WIDTH;
const SHORE_FOREST_SPACING = 11;
const SHORE_FOREST_CHUNK = 320;
/** The thick bush, as a canopy: one tree in each cell of this many metres, at this scale. */
export const CANOPY = { spacing: 9, scale: { least: 1.3, most: 2.1 } } as const;
/**
 * The bush's waterline: where the thick bush meets the water (a divide, a shore with no band), the first metres are a
 * fringe of young spruce, closer and smaller than the canopy, so the water's edge reads as no landing, not open beach.
 * `reach` metres from the water (`shoreGap`), one tree a cell of `spacing` metres, at this scale.
 */
export const BUSH_FRINGE = { reach: 8, spacing: 4.5, scale: { least: 0.6, most: 1.1 } } as const;
/** The stand-in for builder 4a's thick bush band: ground farther than this from the water is bush. */
export const BUSH_BAND_STAND_IN = 40;
/** Triangles of one tree, near and far: `forestGeometry` builds them, the forest test holds them. */
export const TREE_TRIANGLES = { near: 28, far: 3 } as const;

export interface ForestTree { x: number; y: number; z: number; yaw: number; scale: number; canopy: boolean }

/** Metres into the thick bush at a point, above 0 inside it: builder 4a's `bushEdge`, or the stand-in. */
export type BushAt = (x: number, z: number) => number;
export const bushStandIn: BushAt = (x, z) => shoreGap(x, z) - BUSH_BAND_STAND_IN;

/** Which ground tile a point is on, or -1 outside the tiles. */
export function tileIndexAt(x: number, z: number): number {
  const column = Math.floor((x - GROUND_BOX.westX) / TILE_SIZE);
  const row = Math.floor((z - GROUND_BOX.northZ) / TILE_SIZE);
  return column < 0 || row < 0 || column >= TILE_COLUMNS || row >= TILE_ROWS ? -1 : row * TILE_COLUMNS + column;
}

/**
 * Every tree of the country, by ground tile (`row * TILE_COLUMNS + column`). Pure: the same trees on every machine.
 * `bush` says how deep in the thick bush a point is (above 0: in it).
 */
export function forestTrees(bush: BushAt = bushEdge): ForestTree[][] {
  const tiles: ForestTree[][] = Array.from({ length: TILE_COLUMNS * TILE_ROWS }, () => []);
  const plant = (tree: ForestTree): void => {
    const index = tileIndexAt(tree.x, tree.z);
    if (index >= 0) tiles[index].push(tree);
  };
  // The shore band: the shore stands' rule, draw for draw (each cell takes its four draws whether a tree stands or not).
  const random = seededRandom(4242);
  const spacing = SHORE_FOREST_SPACING;
  for (let chunkZ = COUNTRY_BOX.northZ; chunkZ < COUNTRY_BOX.southZ; chunkZ += SHORE_FOREST_CHUNK) {
    for (let chunkX = COUNTRY_BOX.westX; chunkX < COUNTRY_BOX.eastX; chunkX += SHORE_FOREST_CHUNK) {
      for (let gridZ = chunkZ; gridZ < Math.min(COUNTRY_BOX.southZ, chunkZ + SHORE_FOREST_CHUNK); gridZ += spacing) {
        for (let gridX = chunkX; gridX < Math.min(COUNTRY_BOX.eastX, chunkX + SHORE_FOREST_CHUNK); gridX += spacing) {
          const x = gridX + random() * spacing;
          const z = gridZ + random() * spacing;
          const yaw = random() * 6.28;
          const scale = 1 + random() * 0.9;
          if (Math.hypot(x - shoal.x, z - shoal.z) < 16) continue;
          const gap = shoreGap(x, z);
          // The band stands on walkable ground only: past the bush's wall the canopy takes over, so the wall is where the trees close.
          // And never on a portage trail: a tree in the worn path would stand in the carriers' way.
          if (gap < SHORE_FOREST_BAND.from || gap > SHORE_FOREST_BAND.to || bush(x, z) > 0 || placeAt(x, z) !== null || trailDistance(COUNTRY, x, z) < TRAIL_CLEAR) continue;
          const height = terrainHeight(x, z);
          if (height > 1 && !fallsBlock(x, z, 3) && !onRoad(x, z, 1.25)) plant({ x, y: height - 0.3, z, yaw, scale, canopy: false });
        }
      }
    }
  }
  // The thick bush past the band: a canopy, over the whole country and the hills round it. Seeded by tile, so a
  // tile's trees do not hang on any other tile's.
  const cell = CANOPY.spacing;
  const across = TILE_SIZE / cell;
  for (let row = 0; row < TILE_ROWS; row += 1) {
    for (let column = 0; column < TILE_COLUMNS; column += 1) {
      const draw = seededRandom(90_000 + row * TILE_COLUMNS + column);
      const westX = GROUND_BOX.westX + column * TILE_SIZE;
      const northZ = GROUND_BOX.northZ + row * TILE_SIZE;
      for (let cellZ = 0; cellZ < across; cellZ += 1) {
        for (let cellX = 0; cellX < across; cellX += 1) {
          const x = westX + (cellX + draw()) * cell;
          const z = northZ + (cellZ + draw()) * cell;
          const yaw = draw() * 6.28;
          const scale = CANOPY.scale.least + draw() * (CANOPY.scale.most - CANOPY.scale.least);
          // The canopy starts at the bush's wall itself (and comes to the water at a divide): where you cannot walk, you see trees.
          // A tile's own ground only: 200 m is not a whole number of cells, so the last cell runs 7 m into the next
          // tile (and off the ground at the east and south edge). Its draws are taken all the same, so no other tree moves.
          if (x >= westX + TILE_SIZE || z >= northZ + TILE_SIZE) continue;
          if (fallsBlock(x, z, 3) || onRoad(x, z, 1.6) || bush(x, z) <= 0 || placeAt(x, z) !== null) continue;
          const height = terrainHeight(x, z);
          // Low ground too, to the waterline (the bush comes to the water at a divide): no tree in the water.
          if (height > CANOPY_LOWEST) tiles[row * TILE_COLUMNS + column].push({ x, y: height - 0.3, z, yaw, scale, canopy: true });
        }
      }
      // The fringe at the bush's waterline: its own draws, so the canopy's trees stand where they did.
      const fringe = seededRandom(190_000 + row * TILE_COLUMNS + column);
      const step = BUSH_FRINGE.spacing;
      const fringeAcross = Math.ceil(TILE_SIZE / step);
      for (let cellZ = 0; cellZ < fringeAcross; cellZ += 1) {
        for (let cellX = 0; cellX < fringeAcross; cellX += 1) {
          const x = westX + (cellX + fringe()) * step;
          const z = northZ + (cellZ + fringe()) * step;
          const yaw = fringe() * 6.28;
          const scale = BUSH_FRINGE.scale.least + fringe() * (BUSH_FRINGE.scale.most - BUSH_FRINGE.scale.least);
          if (x >= westX + TILE_SIZE || z >= northZ + TILE_SIZE || shoreGap(x, z) > BUSH_FRINGE.reach) continue;
          if (fallsBlock(x, z, 3) || onRoad(x, z, 1.6) || bush(x, z) <= 0 || placeAt(x, z) !== null) continue;
          const height = terrainHeight(x, z);
          if (height > CANOPY_LOWEST) tiles[row * TILE_COLUMNS + column].push({ x, y: height - 0.3, z, yaw, scale, canopy: true });
        }
      }
    }
  }
  return tiles;
}

/** Keep the trunk and the same outline on the lowest graphics rung, where only the shore stands remain. */
export function shoreSpruceGeometry(): THREE.BufferGeometry {
  const near = new Builder(790);
  near.add(new THREE.ConeGeometry(.18, 3.6, 4, 1, true), PAL.bark, { pos: [0, 1.55, 0], kind: KIND.BARK });
  // Six overlapping strokes, four triangles apiece. Turn the long edge
  // from one whorl to the next. The stand is seen from both shores.
  const tiers = [
    [1.72, 1.47, 3.58, '#345049'],
    [1.57, 2.57, 4.67, '#476653'],
    [1.43, 3.56, 5.49, '#3f5d53'],
    [1.17, 4.46, 6.28, '#516f5a'],
    [.88, 5.32, 6.96, '#466754'],
    [.63, 6.14, 7.45, '#53715a'],
  ] as const;
  tiers.forEach(([size, base, top, colour], tier) => {
    const cone = new THREE.ConeGeometry(size, top - base, 4, 1, true);
    const p = cone.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      // The last vertex of each ring repeats the first at the seam.
      const k = (i % 5) % 4;
      const reach = (k % 2 ? 1.32 : .84) * (1 + Math.sin(k * 71.3 + tier * 12) * .13);
      if (p.getY(i) < 0) p.setXYZ(i, p.getX(i) * reach, p.getY(i) + (k % 2 ? -.22 : .18) * size, p.getZ(i) * reach);
      else p.setX(i, -.114);
    }
    cone.computeVertexNormals();
    near.add(cone, colour, { pos: [-.043 * tier, (base + top) * .5, 0], rot: [0, 1.13 * tier, 0], kind: KIND.NEEDLE });
  });
  const drawing = near.geometry();
  const colour = drawing.getAttribute('aColor');
  const position = drawing.getAttribute('position');
  for (let vertex = 12; vertex < position.count; vertex++) {
    const i = Math.floor(vertex / 12) - 1;
    const [, base, top] = tiers[i]!;
    const height = (position.getY(vertex) - base) / (top - base);
    const light = .82 + .48 * height;
    colour.setXYZ(vertex, colour.getX(vertex) * light, colour.getY(vertex) * light, colour.getZ(vertex) * (.56 + .44 * light));
  }
  return drawing;
}

/** The two drawings of a tree: layered boughs near, a three-sided spire inside the same outline far. */
export function forestGeometry(): { near: THREE.BufferGeometry; far: THREE.BufferGeometry } {
  const near = shoreSpruceGeometry();
  // From far off a tree is a few pixels: one dark spire as tall as the tree, open at its foot (nobody sees under it).
  const far = new Builder(791);
  far.add(new THREE.ConeGeometry(1.5, 6.9, 3, 1, true), PAL.pineDark, { pos: [0, 3.95, 0], kind: KIND.NEEDLE });
  return { near, far: far.geometry() };
}

/**
 * How a tree of the thick bush has grown. Old stands rise and thin out over a couple of hundred metres, young ones
 * stay low but close ranks. Within a stand no two neighbours are of an age: one crown in twelve stands clear over the
 * others, one in five is still a young tree with its top below theirs. The ridge line breaks up, and the wall at the
 * edge of the walkable ground never opens: a shorter tree is always a broader one.
 */
function habit(tree: ForestTree): { height: number; breadth: number } {
  if (!tree.canopy) return { height: 1, breadth: 1 };
  const stand = Math.sin(tree.x * 0.021 + tree.z * 0.013) * Math.cos(tree.z * 0.017 - tree.x * 0.008);
  const lot = Math.abs(Math.sin(tree.x * 12.9 + tree.z * 78.2) * 437.5) % 1, age = lot < 1 / 12 ? 1.3 : lot > 0.8 ? 0.7 + 0.5 * (1 - lot) : 0.9 + 0.24 * lot;
  return {
    height: (1 + (stand > 0 ? 0.17 : 0.09) * stand) * age,
    breadth: 1 + 0.06 * Math.abs(stand) + 0.3 * Math.max(0, 1 - age),
  };
}

const LEAN_AXIS = new THREE.Vector3();
const LEAN = new THREE.Quaternion();
/** Trees by the water reach out over it for light, up to about six degrees, each a little its own way. The foot stays put. */
function stance(tree: ForestTree): THREE.Quaternion {
  if (tree.canopy) return LEAN.identity();
  const span = 5;
  const gap = shoreGap(tree.x, tree.z);
  // `shoreGap` grows inland. Fall away from its slope, towards open water.
  let x = shoreGap(tree.x - span, tree.z) - shoreGap(tree.x + span, tree.z);
  let z = shoreGap(tree.x, tree.z - span) - shoreGap(tree.x, tree.z + span);
  const slope = Math.hypot(x, z);
  const reach = 0.075 * (1 - THREE.MathUtils.smoothstep(gap, 8, 30));
  if (slope > 0) { x *= reach / slope; z *= reach / slope; }
  x += 0.022 * Math.sin(tree.yaw * 5);
  z += 0.022 * Math.cos(tree.yaw * 9);
  const lean = Math.hypot(x, z);
  if (lean < 0.0001) return LEAN.identity();
  // Turning about the axis at right angles to the lean carries the crown over (x, z).
  return LEAN.setFromAxisAngle(LEAN_AXIS.set(z / lean, 0, -x / lean), lean);
}

/**
 * The number that tells one tree's ink from the next, 64 of them for each kind. The pen (`leafPrint` and the needle
 * strokes in b2/detail.js) lays its prints out from that number and from the place on the sheet. All sprays of a painted
 * tree share a few places on one sheet, so a print that hits one hits them all: a tree in six had its whole crown darkened,
 * or a dash across every spray. With these numbers next to none of the prints land on the paint.
 */
const QUIET = {
  spruce: [
    0.0888, 0.139, 0.3523, 0.476, 0.5015, 0.627, 0.8139, 0.8779, 1.0223, 1.1436, 1.276, 1.404, 1.5093, 1.7381, 1.7978, 1.8795,
    2.0164, 2.1434, 2.2745, 2.4156, 2.5396, 2.6733, 2.8275, 2.9379, 3.091, 3.1418, 3.2569, 3.4908, 3.5553, 3.6266, 3.7654, 3.8825,
    4.0063, 4.1478, 4.2771, 4.4734, 4.5963, 4.6269, 4.7645, 4.8879, 5.0191, 5.2103, 5.2639, 5.4126, 5.552, 5.6264, 5.7543, 5.8814,
    6.0145, 6.1363, 6.2867, 6.4148, 6.5578, 6.6308, 6.7793, 6.8818, 7.0093, 7.158, 7.2696, 7.48, 7.5466, 7.633, 7.7686, 7.9383,
  ],
  pine: [
    0.0063, 0.1273, 0.2579, 0.3924, 0.5441, 0.6444, 0.808, 0.9318, 1.0141, 1.2121, 1.3298, 1.3893, 1.504, 1.6546, 1.7846, 1.8796,
    2.0556, 2.2066, 2.2606, 2.4778, 2.5008, 2.6728, 2.757, 2.9376, 3.0199, 3.1904, 3.2935, 3.4758, 3.5516, 3.7356, 3.754, 3.8833,
    4.0164, 4.221, 4.2705, 4.4018, 4.543, 4.7236, 4.8154, 4.8761, 5.0065, 5.132, 5.3339, 5.3976, 5.5411, 5.6765, 5.8081, 5.9449,
    6.0148, 6.2118, 6.2693, 6.3894, 6.6169, 6.6681, 6.7944, 6.9329, 7.0441, 7.2145, 7.2538, 7.4616, 7.5456, 7.6371, 7.7776, 7.9314,
  ],
  birch: [
    0.0726, 0.1889, 0.3194, 0.4125, 0.565, 0.7318, 0.806, 0.8786, 1.1199, 1.2041, 1.3223, 1.3903, 1.5396, 1.7131, 1.7535, 1.9378,
    2.0612, 2.2048, 2.3234, 2.4054, 2.524, 2.6509, 2.8089, 2.9384, 3.1159, 3.1415, 3.349, 3.3779, 3.6001, 3.6879, 3.7883, 3.8795,
    4.0043, 4.1478, 4.254, 4.4504, 4.5155, 4.6955, 4.7851, 4.918, 5.047, 5.1863, 5.3215, 5.3844, 5.6055, 5.6656, 5.7908, 5.9685,
    6.0119, 6.2474, 6.2854, 6.4502, 6.5851, 6.651, 6.759, 6.9809, 7.0741, 7.2226, 7.3559, 7.4708, 7.5134, 7.6601, 7.8549, 7.8804,
  ],
};
/** The quiet number next to `seed`, which runs from 0 to 8, for a tree of this kind (`crownKind`). */
function quiet(kind: number, seed: number): number {
  return QUIET[kind < 4 ? 'spruce' : kind === 4 ? 'pine' : 'birch'][Math.floor(seed * 8)]!;
}

/** Metres from the eye at which the shader starts to trade a painted crown for a modelled one. Past it a model has no size. */
const EXCHANGE = Math.min(88, CROWN_RANGE);
/** Share of the row buffer the light crowns may take. The closest trees always keep the rest, for their full ones. */
const LIGHT_SHARE = 0.6;
/** How far a light crown's fans turn to the sky. */
const SKYWARD = 0.75;
/** How much wider the sprays of a thinned pine are drawn, to cover for the ones left out. */
const THIN_GROWTH = 1.3;
/** The brushes a head of needles keeps in a thinned pine, by turns: two or three to the sides and one or two up. */
const KEPT_BRUSHES = [[1, 3, 4, 7], [2, 5, 6, 8]];
const CROWNS = ['spruce', 'spruce', 'spruce', 'spruce', 'pine', 'birch'] as const; // as `crownKind` counts them

/** How high a packed crown stands. How far its foliage hangs from the trunk and its pigment, on average by area. */
function crownSize(rows: Float32Array): { top: number; reach: number; pigment: number[] } {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let top = 0, area = 0, moment = 0;
  const pigment = [0, 0, 0];
  for (let i = 0; i < rows.length; i += 36) {
    a.fromArray(rows, i);
    b.fromArray(rows, i + 12);
    c.fromArray(rows, i + 24);
    top = Math.max(top, a.y, b.y, c.y);
    if (rows[i + 7] !== KIND.NEEDLE && rows[i + 7] !== KIND.LEAF) continue;
    const out = Math.hypot(a.x + b.x + c.x, a.z + b.z + c.z) / 3;
    const size = b.sub(a).cross(c.sub(a)).length();
    area += size;
    moment += size * out;
    for (let k = 0; k < 3; k += 1) pigment[k] += size * (rows[i + 8 + k] + rows[i + 20 + k] + rows[i + 32 + k]) / 3;
  }
  return { top, reach: moment / area, pigment: pigment.map(sum => sum / area) };
}

/**
 * A packed pine without its twigs, and with four of the eight brushes each head has in the full crown. The brushes that
 * stay are grown about their middle to cover for their neighbours. The one that ends at the very top stays as it is, so the
 * tree keeps its height. A pine this near shows the backs of its wide fans, so its light crown is cut from the full one instead.
 */
function thinned(rows: Float32Array, top: number): Float32Array {
  const kept: number[] = [];
  const at = new THREE.Vector3(), middle = new THREE.Vector3();
  for (let i = 0, spray = 0; i < rows.length;) {
    // A head is one whole spray of four triangles and eight brushes of two (`tuft` in art/nature.js). Wood goes one triangle at a time.
    const painted = rows[i + 3] < 0;
    const part = spray % 9;
    const end = i + (painted ? part ? 2 * 36 : 4 * 36 : 36);
    if (painted) {
      const odd = Math.floor(spray / 9) % 2;
      spray += 1;
      let peak = 0;
      middle.set(0, 0, 0);
      for (let v = i; v < end; v += 12) {
        middle.add(at.fromArray(rows, v));
        peak = Math.max(peak, at.y);
      }
      middle.multiplyScalar(12 / (end - i));
      const crest = peak > 0.999 * top;
      if (crest || KEPT_BRUSHES[odd]!.includes(part)) {
        for (let v = i; v < end; v += 12) {
          at.fromArray(rows, v);
          if (!crest) at.lerp(middle, 1 - THIN_GROWTH);
          kept.push(at.x, at.y, at.z, ...rows.subarray(v + 3, v + 12));
        }
      }
    } else {
      const triangle = [0, 12, 24].map(k => new THREE.Vector3().fromArray(rows, i + k));
      const girth = Math.min(...triangle.map((corner, k) => corner.distanceTo(triangle[(k + 1) % 3])));
      if (girth > 0.045) kept.push(...rows.subarray(i, end));
    }
    i = end;
  }
  return Float32Array.from(kept);
}

/**
 * A light drawing of each modelled crown, packed under the full ones: the same tree in the wide folded fans the woods
 * across a lake use, at a quarter to a third of the rows (a thinned pine takes just over half). A thick stand uses up
 * `CROWN_ROWS` some 60 m out with full crowns, and past that each painted tree used to turn into a model in a single
 * step. Light crowns carry every tree out to where the shader begins its slow exchange. Each fan crown is fitted to the
 * height and spread its full crown has in the atlas.
 */
function withLightCrowns({ texture, models }: ReturnType<typeof crownAtlas>) {
  const full = texture.image.data as Float32Array;
  const { width, height } = texture.image;
  const row = width * 4;
  const face = new THREE.Vector3();
  let next = height;
  const packed = CROWNS.map((kind, i) => {
    const first = next;
    const own = full.subarray(models[i].first * row, (models[i].first + models[i].count) * row);
    if (kind === 'pine') {
      const wanted = crownSize(own);
      const pine = thinned(own, wanted.top);
      const found = crownSize(pine);
      for (let v = 0; v < pine.length; v += 12) {
        if (pine[v + 7] !== KIND.NEEDLE) continue;
        for (let k = 0; k < 3; k += 1) pine[v + 8 + k] *= wanted.pigment[k] / found.pigment[k];
      }
      const count = Math.ceil(pine.length / row);
      next += count;
      return { first, count, rows: pine };
    }
    const builder = new Builder(300 + i);
    distantTree(builder, kind, kind === 'spruce' ? i : 0, true);
    const geometry = builder.geometry();
    const { position, normal, aColor, aInfo, aTex } = geometry.attributes;
    const count = Math.ceil(position.count * 12 / row);
    const rows = new Float32Array(count * row);
    for (let v = 0; v < position.count; v++) {
      // The layout of `crownAtlas`: painted tips carry their atlas cell in the two spare channels.
      const painted = aTex.getZ(v) > 99;
      rows.set([position.getX(v), position.getY(v), position.getZ(v), painted ? -1 - aTex.getX(v) : aInfo.getX(v),
        normal.getX(v), normal.getY(v), normal.getZ(v), aInfo.getZ(v),
        aColor.getX(v), aColor.getY(v), aColor.getZ(v), painted ? aTex.getY(v) : aTex.getW(v)], v * 12);
    }
    geometry.dispose();
    const wanted = crownSize(own);
    const found = crownSize(rows);
    const breadth = wanted.reach / found.reach, rise = wanted.top / found.top;
    for (let v = 0; v < rows.length; v += 12) {
      rows[v] *= breadth;
      rows[v + 1] *= rise;
      rows[v + 2] *= breadth;
      if (rows[v + 7] !== KIND.NEEDLE && rows[v + 7] !== KIND.LEAF) continue;
      // A wide fan that stands on edge would go black as one piece. Let the whole crown face the sky together.
      face.set(rows[v + 4], rows[v + 5] + SKYWARD, rows[v + 6]).normalize().toArray(rows, v + 4);
      for (let k = 0; k < 3; k += 1) rows[v + 8 + k] *= wanted.pigment[k] / found.pigment[k];
    }
    next += count;
    return { first, count, rows };
  });
  const data = new Float32Array(next * row);
  data.set(full);
  for (const { first, rows } of packed) data.set(rows, first * row);
  const atlas = new THREE.DataTexture(data, width, next, THREE.RGBAFormat, THREE.FloatType);
  atlas.needsUpdate = true;
  texture.dispose();
  return { texture: atlas, models, light: packed.map(({ first, count }) => ({ first, count })) };
}

const SHARED_ATTRIBUTES = ['position', 'normal', 'aColor', 'aInfo', 'aTex'];
// On a refill, keep up to 80 m outside the view. Limit spare work to
// 19,500 triangles even looking along a densely wooded ridge.
const SPIRE_MARGIN = 80;
const SPARE_SPIRES = 6500;

export interface Forest {
  group: THREE.Group;
  /** Draw full trees on nearby tiles in view, spires beyond. Without a camera, include all nearby tiles. */
  update(eye: { x: number; z: number }, camera?: THREE.Camera, subject?: { x: number; z: number }): void;
  /** The meshes, for the mirror's and the fog's thinning (`world-view.ts`). */
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
  /** Trees by distance, and submitted triangles after view culling. */
  count(): { trees: number; near: number; far: number; triangles: number; nearTiles: number };
  dispose(): void;
}

/** The forest's meshes, from `forestTrees`. `seed` keeps each tree's ink id (the pen tells two trees apart by it). */
export function buildForest(tiles: ForestTree[][] = forestTrees()): Forest {
  const { near: nearSource, far: farSource } = forestGeometry();
  const total = tiles.reduce((sum, trees) => sum + trees.length, 0);
  // Immutable sources in tile order, shared by both drawings.
  const starts = new Int32Array(tiles.length + 1);
  const matrices = new Float32Array(total * 16);
  const inks = new Float32Array(total * 4);
  nearSource.computeBoundingBox();
  farSource.computeBoundingBox();
  const outline = nearSource.boundingBox!.clone().union(farSource.boundingBox!);
  const treeBox = new THREE.Box3();
  const bounds = tiles.map(() => new THREE.Box3());
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let at = 0;
  tiles.forEach((trees, index) => {
    starts[index] = at;
    const random = seededRandom(7000 + index);
    for (const tree of trees) {
      position.set(tree.x, tree.y, tree.z);
      quaternion.setFromAxisAngle(up, tree.yaw).premultiply(stance(tree));
      const grown = habit(tree);
      const breadth = tree.scale * (0.99 + 0.28 * Math.sin(tree.yaw * 11)) * grown.breadth;
      // No crown is round. The long axis turns with the tree.
      const oval = 0.11 * Math.sin(tree.yaw * 7);
      // Even a veteran stays under 22 m, so the towers and the great pines keep the skyline.
      const height = Math.min(tree.scale * (0.99 + 0.2 * Math.sin(tree.yaw * 4)) * grown.height, 2.9);
      scale.set(breadth * (1 + oval), height, breadth * (1 - oval));
      matrix.compose(position, quaternion, scale).toArray(matrices, at * 16);
      bounds[index].union(treeBox.copy(outline).applyMatrix4(matrix));
      inks[at * 4] = 0.02 + random() * 0.96;
      inks[at * 4 + 2] = quiet(crownKind(tree.x, tree.z), random() * 8);
      inks[at * 4 + 3] = crownKind(tree.x, tree.z) + 1;
      at += 1;
    }
    // The reflection pass flips the world across y=0. Include both copies
    // and a small margin at the edge of the frame as the camera rocks.
    const box = bounds[index];
    if (!box.isEmpty()) {
      box.max.y = Math.max(box.max.y, -box.min.y);
      box.min.y = -box.max.y;
      box.expandByScalar(3);
    }
  });
  starts[tiles.length] = at;

  const mesh = (source: THREE.BufferGeometry, capacity: number): THREE.InstancedMesh => {
    const geometry = new THREE.BufferGeometry();
    for (const name of SHARED_ATTRIBUTES) geometry.setAttribute(name, source.getAttribute(name));
    const made = new THREE.InstancedMesh(geometry, inkMaterial, Math.max(1, capacity));
    const ink = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, capacity) * 4), 4);
    geometry.setAttribute('aInst', ink.setUsage(THREE.DynamicDrawUsage));
    made.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    made.matrixAutoUpdate = false;
    // The forest covers the country: no one sphere to cull it by. The tiles do the culling.
    made.frustumCulled = false;
    return made;
  };
  // Near: the most trees the near tiles can hold, wherever the eye stands (worked out from the tiles themselves).
  let mostNear = 0;
  for (let row = 0; row < TILE_ROWS; row += 1) {
    for (let column = 0; column < TILE_COLUMNS; column += 1) {
      const middleX = GROUND_BOX.westX + (column + 0.5) * TILE_SIZE;
      const middleZ = GROUND_BOX.northZ + (row + 0.5) * TILE_SIZE;
      let sum = 0;
      for (let index = 0; index < tiles.length; index += 1) {
        // (a tile within FOREST_NEAR of any eye in this tile is within FOREST_NEAR + a tile's diagonal of its middle)
        if (tileDistance(index % TILE_COLUMNS, Math.floor(index / TILE_COLUMNS), middleX, middleZ) <= FOREST_NEAR + TILE_SIZE * Math.SQRT1_2) sum += starts[index + 1] - starts[index];
      }
      mostNear = Math.max(mostNear, sum);
    }
  }
  const atlas = withLightCrowns(crownAtlas(TREE_TRIANGLES.near));
  const near = mesh(nearSource, mostNear + CROWN_ROWS);
  // A full orbit at a bush edge can put the eye inside the first row.
  const painted = paintTreeline();
  if (painted) paintedCanopyMaterial.uniforms.tBoughs.value ??= paintBoughs();
  const crowns = forestMaterial(atlas.texture, painted);
  // `palette.js` writes the shader of the crowns.
  settleCards(crowns);
  for (const pass of [crowns, crowns.userData.mirror as THREE.ShaderMaterial]) {
    // The rim of a painted card can cover part of a pixel whose middle lies past it. On the first column of the sheet its
    // place there comes out just below zero, which the shader takes for a tree without a card: it drew a pale upright line
    // beside one distant spruce in four.
    pass.fragmentShader = patch(pass.fragmentShader, [['vBranch.x >= 0.', 'vBranch.x > -.5'],
      ['texture(tTreeline, vBranch)', 'texture(tTreeline, vBranch, -.6)']]);
    pass.vertexShader = patch(pass.vertexShader, [
      // The light on a far crown lies on the side of the sun, not on every limb of its upper half.
      ['high * (.57 + rimLight*.55)', 'high * (.3 + rimLight*.95)'],
      // Leaves carry no pen line of their own, here as on the birches close by. A line round every bunch turned a gold
      // crown into black lace.
      ['pen.x = .117;', 'pen.x = n.w == 4. ? .99609375 : .117;'],
      ['pen = vec4(.117,0.,0.,0.);', 'pen = vec4(species == 6. && sheet < .5 ? .99609375 : .117,0.,0.,0.);'],
      // A broad pine takes the oldest of its three painted crowns and a slender one the youngest, so none is pulled wide.
      ['float form = floor(3. * fract(5.37 * aInst.z + .17));', `float form = floor(3. * fract(5.37 * aInst.z + .17));
      float broad = length(M[0].xyz) / length(M[1].xyz);
      if (species == 5.) form = broad > 1.12 ? 2. : broad < .88 ? 1. : 0.;`],
      // The frame of the paper bark, out of the one number that `packGrain` (art/nature.js) put it in.
      ['grain = vec4(stem, c.w);', `grain = vec4(stem, c.w);
    if (n.w == ${KIND.BIRCH}. && c.w > 1.) {
      float broad = mod(c.w, 64.);
      grain = vec4(broad < 48. ? 10. + broad / 128. : 20. + (broad - 48.) / 128., floor(c.w / 16384.) / 64., mod(floor(c.w / 64.), 256.) / 128., .37);
    } else if (n.w == ${KIND.BARK}. && c.w > 1.) grain = vec4(0., floor(c.w / 16384.) / 64., floor(mod(c.w, 16384.) / 64.) / 128., .37);`],
      ['girth *= (species == 5. ? 1.24 : 1.08)', 'girth *= (species == 5. ? min(1.24, 1.74 * length(M[1].xyz) / length(M[0].xyz)) : 1.08)'],
    ]);
  }
  near.material = crowns;
  near.count = 0;
  near.name = 'forest near';
  const far = mesh(farSource, total);
  far.name = 'forest far';
  far.instanceMatrix.array.set(matrices);
  (far.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute).array.set(inks);
  far.count = total;
  far.instanceMatrix.needsUpdate = true;
  far.geometry.getAttribute('aInst').needsUpdate = true;
  const group = new THREE.Group();
  group.name = 'forest';
  group.matrixAutoUpdate = false;
  group.add(near, far);

  // Copy contiguous runs. The same order and ink shifts keep neighbouring
  // crowns distinct and coplanar samples stable across switches.
  const pack = (target: THREE.InstancedMesh, selected: Uint8Array): void => {
    const ink = target.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute;
    let filled = 0;
    for (let index = 0; index < selected.length; index++) {
      if (!selected[index]) continue;
      const from = starts[index];
      while (index + 1 < selected.length && selected[index + 1]) index++;
      const end = starts[index + 1];
      target.instanceMatrix.array.set(matrices.subarray(from * 16, end * 16), filled * 16);
      ink.array.set(inks.subarray(from * 4, end * 4), filled * 4);
      filled += end - from;
    }
    target.count = filled;
    for (const attribute of [target.instanceMatrix, ink]) {
      attribute.clearUpdateRanges();
      // The shadow cache watches the matrix version, even on the change
      // to zero casters. Keep that notification to a single slot.
      attribute.addUpdateRange(0, Math.max(1, filled) * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  };

  // The first entry per tree stays available to the shadow pass. The
  // remaining rows only add visible branches in the colour and ink passes.
  let baseCount = 0, focusX = Infinity, focusZ = Infinity;
  const selected: number[] = [];
  const distances = new Float32Array(mostNear);
  const accents = near.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute;
  // Cull the fine branches against the two side planes only. Both the
  // upright and mirrored crowns fit in the same vertical column. Pad for
  // travel (3 m), a small turn and the width of a leaning tree.
  const frustum = new THREE.Frustum();
  const cameraPoint = new THREE.Vector3();
  const sides = [new THREE.Plane(), new THREE.Plane()];
  const detail = (x: number, z: number, repacked: boolean): void => {
    // Three metres of travel at a time, so only a few trees trade their light crown for a full one in any one step.
    if (!repacked && Math.hypot(x - focusX, z - focusZ) < 3 &&
        sides.every((side, i) => side.normal.dot(frustum.planes[i].normal) > .997 &&
          Math.abs(side.distanceToPoint(cameraPoint) - frustum.planes[i].distanceToPoint(cameraPoint)) < 7)) return;
    sides.forEach((side, i) => side.copy(frustum.planes[i]));
    focusX = x;
    focusZ = z;
    if (repacked) {
      baseCount = near.count;
      near.userData.treeCount = baseCount;
    } else {
      for (const i of selected) accents.setW(i, accents.getW(i) % 8);
    }
    selected.length = 0;
    const transforms = near.instanceMatrix.array;
    for (let i = 0; i < baseCount; i++) {
      const dx = transforms[i * 16 + 12] - x, dz = transforms[i * 16 + 14] - z;
      const d = dx * dx + dz * dz;
      if (d >= EXCHANGE ** 2) continue;
      const height = Math.abs(transforms[i * 16 + 13]) + 20;
      if (sides.some(({ normal, constant }) => normal.x * transforms[i * 16 + 12] +
        normal.z * transforms[i * 16 + 14] + constant + height * Math.abs(normal.y) < -22)) continue;
      selected.push(i);
      distances[i] = d;
    }
    // Every tree in reach gets its light crown. The closest trade it for the full one while the fixed buffer lasts.
    selected.sort((a, b) => distances[a] - distances[b]);
    let used = 0;
    for (const i of selected) used += atlas.light[accents.getW(i) - 1].count;
    while (used > CROWN_ROWS * LIGHT_SHARE) used -= atlas.light[accents.getW(selected.pop()!) - 1].count;
    let count = baseCount, whole = true;
    for (const i of selected) {
      const kind = accents.getW(i) - 1;
      let model = atlas.light[kind];
      const more = atlas.models[kind].count - model.count;
      whole &&= used + more <= CROWN_ROWS;
      if (whole) {
        used += more;
        model = atlas.models[kind];
      }
      accents.setW(i, kind + 9);
      for (let row = 0; row < model.count; row++, count++) {
        transforms.copyWithin(count * 16, i * 16, i * 16 + 16);
        accents.setXYZW(count, accents.getX(i), 0, accents.getZ(i), -1 - model.first - row);
      }
    }
    near.count = count;
    if (repacked || count > baseCount) {
      near.instanceMatrix.clearUpdateRanges();
      near.instanceMatrix.addUpdateRange(repacked ? 0 : baseCount * 16, (repacked ? count : count - baseCount) * 16);
      near.instanceMatrix.needsUpdate = true;
    }
    accents.clearUpdateRanges();
    if (count) accents.addUpdateRange(0, count * 4);
    accents.needsUpdate = true;
  };

  const isNear = new Uint8Array(tiles.length);
  const full = new Uint8Array(tiles.length);
  const spires = new Uint8Array(tiles.length).fill(1);
  const required = new Uint8Array(tiles.length);
  const margin = new THREE.Frustum();
  const clip = new THREE.Matrix4();
  const lastClip = new THREE.Matrix4();
  let lastX = NaN, lastZ = NaN;
  let lastSystem: THREE.Camera['coordinateSystem'] | undefined, lastReversed: boolean | undefined;
  let shadowX: number | undefined, shadowZ: number | undefined;
  let nearTiles = 0;
  let nearby = 0;
  const update: Forest['update'] = (eye, camera, subject) => {
    // A zoom or turn changes the clip matrix even with the eye stationary.
    if (camera) clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (lastX === eye.x && lastZ === eye.z && shadowX === subject?.x && shadowZ === subject?.z &&
      lastSystem === camera?.coordinateSystem && lastReversed === camera?.reversedDepth &&
      (!camera || lastClip.equals(clip))) return;
    lastX = eye.x;
    lastZ = eye.z;
    shadowX = subject?.x;
    shadowZ = subject?.z;
    lastSystem = camera?.coordinateSystem;
    lastReversed = camera?.reversedDepth;
    if (camera) frustum.setFromProjectionMatrix(lastClip.copy(clip), camera.coordinateSystem, camera.reversedDepth);

    let changeFull = false, changeSpires = false, needed = 0;
    nearby = nearTiles = 0;
    for (let index = 0; index < tiles.length; index += 1) {
      const count = starts[index + 1] - starts[index];
      if (count === 0) continue;
      const col = index % TILE_COLUMNS;
      const row = Math.floor(index / TILE_COLUMNS);
      const wants = tileDistance(col, row, eye.x, eye.z) < FOREST_NEAR ? 1 : 0;
      const seen = !camera || frustum.intersectsBox(bounds[index]);
      const shown = wants && (seen ||
        (subject && tileDistance(col, row, subject.x, subject.z) <= TREE_SHADOW_REACH)) ? 1 : 0;
      if (shown !== full[index]) changeFull = true;
      full[index] = shown;
      isNear[index] = wants;
      required[index] = !wants && seen ? 1 : 0;
      if (wants) {
        nearby += count;
        nearTiles++;
        if (spires[index]) changeSpires = true;
      } else if (seen) {
        needed += count;
        if (!spires[index]) changeSpires = true;
      }
    }
    if (changeFull) pack(near, full);
    if (camera) {
      cameraPoint.setFromMatrixPosition(camera.matrixWorld);
      detail(eye.x, eye.z, changeFull);
    } else {
      // Geometry-only callers count the basic silhouettes.
      if (!changeFull && selected.length) pack(near, full);
      baseCount = near.count;
      near.userData.treeCount = baseCount;
      selected.length = 0;
      focusX = focusZ = Infinity;
    }

    // Always cover the current frustum immediately, including on teleports.
    // Only offscreen spires may linger. A near tile must never keep its spires.
    let spare = Math.min(needed, SPARE_SPIRES);
    if (!changeSpires && far.count - needed <= spare) return;
    spires.set(required);
    if (camera && spare) {
      margin.copy(frustum);
      for (const plane of margin.planes) plane.constant += SPIRE_MARGIN;
      for (let index = 0; index < tiles.length; index++) {
        if (isNear[index] || required[index]) continue;
        const count = starts[index + 1] - starts[index];
        if (count && count <= spare && margin.intersectsBox(bounds[index])) {
          spires[index] = 1;
          spare -= count;
        }
      }
    }
    pack(far, spires);
  };

  const trianglesOf = (source: THREE.BufferGeometry): number => source.getAttribute('position').count / 3;
  return {
    group,
    update,
    near,
    far,
    count: () => {
      return { trees: total, near: nearby, far: total - nearby, nearTiles,
        triangles: near.count * trianglesOf(nearSource) + far.count * trianglesOf(farSource) };
    },
    dispose: () => {
      painted?.dispose();
      crowns.dispose();
      atlas.texture.dispose();
      near.dispose();
      far.dispose();
      near.geometry.dispose();
      far.geometry.dispose();
      nearSource.dispose();
      farSource.dispose();
      group.clear();
    },
  };
}
