/** Near vegetation, in 20 m plots fixed to the lake grid. Reuse the plots
 * across turns and crossings. One instanced drawing includes the low,
 * passable plants and the much taller brush beyond the walking limit. */
import { fallsBlock } from '../../data/falls.ts';
import * as THREE from 'three';
import { COUNTRY } from '../../data/country.ts';
import { onRoad } from '../../data/road.ts';
import { PUT_IN } from '../../data/putin.ts';
import { bushEdge, COUNTRY_CELL, shoreGap } from '../../sim/country.ts';
import { onBoardwalk } from '../../sim/dock.ts';
import { lakeNoise, trailDistance } from '../../sim/lakes.ts';
import { inTroutPond } from '../../sim/marsh.ts';
import type { CampPiece, GameState } from '../../sim/types.ts';
import { BARK, paintSprays, SPRAY } from '../art/sprays.ts';
import type { Spray } from '../art/sprays.ts';
import { GU, undergrowthMaterial } from '../b2/palette.js';
import { ISLAND_BUDGET } from '../budget.ts';
import { nearGroundAt } from '../ground.ts';
import { seededRandom } from '../scatter.ts';
import { acrossWay, alongWay, CLEARINGS, onWay } from './clearings.ts';
import type { Clearing } from './clearings.ts';
import { Pollinators } from './pollinators.ts';

const PLOT = 20;
const MAX_ROOTS = ISLAND_BUDGET.roots;
const EDGE = 84;
const GREEN = 48;
const SECOND_FAN = 2.21, LOW_FAN = 4.27;
const FLOWERS = ['daisy', 'fireweed', 'goldenrod', 'bell'] as const;
const SHORE_COLOUR = new Set<Spray>(['willow', 'sumac', 'goldenrod', 'fireweed', 'coppice']);
// Each entry gives a tree one share of the stand. The next entry is
// also its companion when two neighbouring silhouettes would repeat.
const CROWNS = {
  burn: ['snag', 'jackpine', 'snag', 'spruce', 'jackpine', 'snag', 'coppice', 'spruce', 'snag', 'cedar'],
  marsh: ['jackpine', 'cedar', 'tamarack', 'spruce', 'tamarack', 'cedar', 'spruce', 'tamarack'],
  ridge: ['jackpine', 'spruce', 'jackpine', 'cedar', 'jackpine', 'spruce', 'tamarack', 'cedar'],
  grove: ['coppice', 'spruce', 'cedar', 'jackpine', 'coppice', 'tamarack', 'spruce', 'cedar'],
  mixed: ['jackpine', 'tamarack', 'cedar', 'spruce', 'cedar', 'spruce', 'jackpine', 'spruce'],
} as const;
// Only shrubs have a branching silhouette all the way to the soil.
// Pair two different drawings there. On a pine the same trunk needs
// to meet itself as the player walks around it.
const COMPANIONS: Partial<Record<Spray, readonly Spray[]>> = {
  hazel: ['hobblebush', 'alder', 'sweetfern'],
  alder: ['osier', 'hazel', 'hobblebush'],
  willow: ['osier', 'alder', 'hazel'],
  rowan: ['witchhazel', 'osier', 'thorn'],
  osier: ['willow', 'alder', 'dogwood'],
  witchhazel: ['rowan', 'hobblebush', 'thorn'],
  hobblebush: ['osier', 'alder', 'hazel'],
  sweetfern: ['hobblebush', 'osier', 'alder'],
  thorn: ['osier', 'hobblebush', 'sweetfern'],
};
// lakeNoise is signed. Plant weights and atlas indices use [0, 1].
const patchAt = (x: number, z: number, size: number, seed: number) => .5 + lakeNoise(x, z, size, seed) * .5;
export type Root = {
  x: number; z: number; y: number; height: number; width: number;
  turn: number; tint: number; front: Spray; back: Spray; bush: boolean;
  // The exposed roots have a wide, low footprint. Shear their fans to
  // follow the soil, leaving the trunks above them upright.
  slope?: { x: number; z: number };
};

function root(x: number, z: number, y: number, front: Spray, back: Spray, height: number, width: number, r: () => number, bush = false): Root {
  return { x, z, y, front, back, height, width, turn: r() * Math.PI * 2, tint: r(), bush };
}

// Carry a few large, colourful shrubs on the low banks as far as the
// forest. Most of the small plants are only a pixel across from there.
function longView(p: Root): boolean {
  return p.bush || (p.y < 1.55 && (p.height > 1.7 || p.height > .96 && SHORE_COLOUR.has(p.front)));
}

function lane(path: Clearing, x: number, z: number): number {
  const along = alongWay(path, x, z);
  return Math.hypot(acrossWay(path, x, z), Math.max(0, -along, along - path.length));
}

function nearest(places: Clearing[], x: number, z: number): Clearing | undefined {
  if (places.length < 2) return places[0];
  let best = places[0], distance = lane(best, x, z);
  for (let i = 1; i < places.length; i++) {
    const d = lane(places[i], x, z);
    if (d < distance) {
      best = places[i];
      distance = d;
    }
  }
  return best;
}

function clear(places: Clearing[], x: number, z: number, room = 0): boolean {
  if (inTroutPond(x, z)) return false;
  // The first steps, stones and plants on c-i3 are hand placed.
  if ((x - PUT_IN.edge.x) ** 2 + (z - PUT_IN.edge.z) ** 2 < 13 ** 2) return false;
  if (fallsBlock(x, z, room) || onRoad(x, z, .3 + room) || onBoardwalk(x, z, 1.12 + room)) return false;
  for (const place of places) {
    for (const gap of place.gaps) {
      const radius = gap.radius + .31 + room;
      if ((x - gap.x) ** 2 + (z - gap.z) ** 2 < radius * radius) return false;
    }
    if ((x - place.from.x) ** 2 + (z - place.from.z) ** 2 < (4.4 + room) ** 2 || lane(place, x, z) < 1.84 + room) return false;
  }
  return trailDistance(COUNTRY, x, z) > 2.6 + room;
}

function bloom(place: Clearing | undefined, x: number, z: number): Spray {
  const choice = patchAt(x, z, 11, 330);
  if (place?.habitat === 'burn') return choice < .78 ? 'fireweed' : 'goldenrod';
  if (place?.habitat === 'orchard') return choice < .67 ? 'daisy' : 'bell';
  if (place?.habitat === 'birch' && choice > .58 || place?.habitat === 'knoll' && choice > .71) return 'trillium';
  if (place?.habitat === 'birch') return choice < .44 ? 'fireweed' : 'goldenrod';
  if (place?.preset === 'marsh') return choice < .54 ? 'bell' : 'goldenrod';
  if (place?.preset === 'gravel') return choice < .4 ? 'daisy' : 'fireweed';
  if (place?.preset === 'ridge' || place?.preset === 'granite') return choice < .6 ? 'bell' : 'daisy';
  return FLOWERS[Math.min(3, Math.floor(choice * 4))];
}

/** Shrubs have soft stems, like the original scrub. The large trunks, rocks
 * and harvestable trees still come exclusively from the collision map. */
function copses(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west + 190, 1619) ^ Math.imul(north + 741, 6971));
  for (let i = 0; i < 16; i++) {
    const x = west + (i % 4 + r()) * 5, z = north + (Math.floor(i / 4) + r()) * 5;
    if (bushEdge(x, z) > 0 || !clear(places, x, z, 2.4)) continue;
    const habitat = nearest(places, x, z)?.habitat;
    const low = habitat === 'bare', wet = habitat === 'marsh';
    const patch = patchAt(x, z, 9, 739);
    if (patch < (wet ? .46 : low ? .63 : .57) || r() > .55) continue;
    const y = nearGroundAt(x, z);
    if (y < -.16 || (!wet && y < .54)) continue;
    const roll = r();
    let kind: Spray, base: Spray, height: number;
    if (low) {
      kind = 'juniper'; base = 'lichen'; height = .54;
    } else if (wet) {
      kind = y < .4 || roll < .62 ? 'cattail' : 'dogwood';
      base = kind === 'cattail' ? 'rush' : 'sedge';
      height = 1.67 + .78 * r();
    } else if (habitat === 'burn') {
      kind = roll < .71 ? 'snag' : 'sumac'; base = 'fireweed'; height = 2.4 + 1.45 * r();
    } else if (habitat === 'orchard' || habitat === 'birch') {
      kind = roll < .43 ? 'coppice' : 'willow'; base = habitat === 'birch' ? 'bracken' : 'daisy'; height = 1.74 + r();
    } else if (habitat === 'gravel') {
      kind = roll < .42 ? 'sumac' : 'dogwood'; base = 'oats'; height = 1.57 + .65 * r();
    } else {
      const cold = habitat === 'granite' || habitat === 'ridge';
      kind = roll < (cold ? .52 : .24) ? 'cedar' : roll < .65 ? 'alder' : roll < .82 || cold ? 'spruce' : 'coppice';
      base = cold ? 'bracken' : 'fern';
      height = 1.84 + r() * 1.34;
    }
    const count = low ? 3 : 5 + Math.floor(r() * 5);
    const turn = r() * Math.PI;
    for (let k = 0; k < count; k++) {
      const offset = k ? (r() - .5) * 5.3 : 0, drift = k ? (r() - .5) * 2.5 : 0;
      const a = x + Math.sin(turn) * offset + Math.cos(turn) * drift;
      const b = z + Math.cos(turn) * offset - Math.sin(turn) * drift;
      const high = nearGroundAt(a, b);
      if (high < (wet ? -.15 : .24) || bushEdge(a, b) > 0 || !clear(places, a, b, 1.7)) continue;
      const tall = !k || (k < 4 && r() < .62);
      const h = tall ? height * (k ? .56 + r() * .31 : 1) : low ? .21 + r() * .25 : .6 + r() * (wet ? .92 : .57);
      const w = (kind === 'spruce' || kind === 'cedar') && tall ? h * .78 : .9 + h * .6;
      out.push(root(a, b, high, tall ? kind : base, tall && !wet && !low ? 'alder' : base, h, w, r));
    }
  }
}

// Planting runs down one column at a time. Check the last row of
// neighbours for identical, equally tall profiles, but keep the clump.
function repeats(roots: Root[], x: number, z: number, height: number, kind: Spray): boolean {
  for (let i = roots.length - 1; i >= 0; i--) {
    const p = roots[i];
    if (p.x < x - 3) break;
    const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (p.front === kind && (d2 < 5 || (d2 < 9 && Math.abs(p.height - height) < 1))) return true;
  }
  return false;
}

// The bush field is linear along a grid edge. Where a bend slips between
// stems, bring the nearest one partway out to the zero crossing. No extra
// roots, random draws or dependencies on the neighbouring plot.
function closeBends(roots: Root[], movable: number, places: Clearing[], west: number, north: number): void {
  const step = COUNTRY_CELL;
  const offsets = [[-step, 0], [step, 0], [0, -step], [0, step]];
  for (let x = west; x < west + PLOT; x += step) {
    for (let z = north; z < north + PLOT; z += step) {
      const depth = bushEdge(x, z);
      if (depth <= 0 || depth > step) continue;
      for (const [dx, dz] of offsets) {
        const next = bushEdge(x + dx, z + dz);
        if (next > 0) continue;
        const t = depth / (depth - next);
        const a = x + t * dx, b = z + t * dz;
        let best = 3.6 ** 2, stem: Root | undefined;
        for (let i = 0; i < movable; i++) {
          const p = roots[i];
          const d = (p.x - a) ** 2 + (p.z - b) ** 2;
          if (d < best) { best = d; stem = p; }
          if (best < 2.55 ** 2) break;
        }
        if (!stem || best < 2.55 ** 2) continue;
        const u = stem.x + (a - stem.x) * .36, v = stem.z + (b - stem.z) * .36;
        if (u < west || v < north || bushEdge(u, v) <= 0 || !clear(places, u, v)) continue;
        const y = nearGroundAt(u, v);
        if (y > .015) Object.assign(stem, { x: u, z: v, y });
      }
    }
  }
}

// A single plane won't fit over a sharp crease in the terrain mesh.
// Shorten the roots or leave the rock bare there. The base is widest
// on the first upright fan, reaching .44 widths either side of centre.
function fitsBank(p: Root, slope: Point): boolean {
  for (const angle of [p.turn, p.turn + SECOND_FAN, p.turn + LOW_FAN]) {
    const dx = Math.cos(angle) * p.width, dz = -Math.sin(angle) * p.width;
    for (const t of [-.44, -.22, .22, .44]) {
      const rise = t * (slope.x * dx + slope.z * dz);
      const gap = p.y + rise - nearGroundAt(p.x + dx * t, p.z + dz * t);
      if (gap > .052 || gap < -.16) return false;
    }
  }
  return true;
}

// Follow the actual line where walking stops. Include a cell across
// each seam, then give the root to the plot where it lands. Two sides
// of a tight bend can put their roots in almost the same place.
function forestFloor(out: Root[], places: Clearing[], west: number, north: number): void {
  const step = COUNTRY_CELL;
  // Turn a tree's low fan into the light. A half-turn keeps the two
  // upright planes on the same axes, but brings the fronds out front.
  for (const p of out) {
    if (bushEdge(p.x, p.z) > 4) continue;
    const dx = Math.sin(p.turn + LOW_FAN), dz = Math.cos(p.turn + LOW_FAN);
    if (bushEdge(p.x + dx, p.z + dz) > bushEdge(p.x - dx, p.z - dz)) p.turn += Math.PI;
  }
  const kinds = ['windfall', 'briar', 'buttress', 'rootwood'] as const;
  const growth: Root[] = [];
  const spacing = .75;
  for (let x = west - step; x <= west + PLOT; x += step) {
    for (let z = north - step; z <= north + PLOT; z += step) {
      const a = bushEdge(x, z), b = bushEdge(x + step, z);
      const c = bushEdge(x + step, z + step), d = bushEdge(x, z + step);
      if (Math.min(a, b, c, d) > 0 || Math.max(a, b, c, d) <= 0) continue;
      const ends: Point[] = [];
      if ((a > 0) !== (b > 0)) ends.push({ x: x + step * a / (a - b), z });
      if ((b > 0) !== (c > 0)) ends.push({ x: x + step, z: z + step * b / (b - c) });
      if ((c > 0) !== (d > 0)) ends.push({ x: x + step * d / (d - c), z: z + step });
      if ((d > 0) !== (a > 0)) ends.push({ x, z: z + step * a / (a - d) });
      if (ends.length !== 2) continue;
      const dx = ends[1].x - ends[0].x, dz = ends[1].z - ends[0].z;
      const span = Math.hypot(dx, dz);
      if (span < 1.1) continue;
      const seed = Math.imul(x + 17, 73856093) ^ Math.imul(z + 7, 19349663);
      const count = Math.round(span / 1.65);
      for (let i = 0; i < count; i++) {
        const r = seededRandom(seed ^ Math.imul(i, 83492791));
        const t = (i + .26 + r() * .48) / count;
        const u = ends[0].x + t * dx, v = ends[0].z + t * dz;
        const sign = bushEdge(u + dz / span, v - dx / span) > 0 ? 1 : -1;
        const nx = sign * dz / span, nz = -sign * dx / span;
        // Leave the thin, isolated ends to their single marker.
        if (bushEdge(u + 2 * nx, v + 2 * nz) < 1.1) continue;
        const depth = .62 + .97 * r();
        const px = u + nx * depth, pz = v + nz * depth;
        if (px < west - spacing || px >= west + PLOT + spacing
          || pz < north - spacing || pz >= north + PLOT + spacing) continue;
        if (bushEdge(px, pz) <= 0 || !clear(places, px, pz, 1.4)) continue;
        const y = nearGroundAt(px, pz);
        if (y < .18) continue;
        const k = Math.floor(r() * kinds.length);
        let crowded = false;
        const nearby = new Set<Spray>();
        for (const other of growth) {
          const d2 = (px - other.x) ** 2 + (pz - other.z) ** 2;
          if (d2 < spacing ** 2) crowded = true;
          if (d2 < 3 ** 2) nearby.add(other.front);
        }
        if (crowded) continue;
        let front = kinds[k];
        for (let j = 1; j < kinds.length && nearby.has(front); j++) front = kinds[(k + j) % kinds.length];
        const wet = nearest(places, px, pz)?.habitat === 'marsh';
        const back = r() < .45 ? wet ? 'sedge' : 'fern' : front === 'rootwood' ? 'bracken' : 'sweetfern';
        const p = root(px, pz, y, front, back, 1.08 + r() * .66, 3.05 + r() * 1.16, r, true);
        p.turn = Math.atan2(nx, nz) - .63 + (p.turn - Math.PI) * .29;
        p.slope = {
          x: (nearGroundAt(px + 1, pz) - nearGroundAt(px - 1, pz)) * .5,
          z: (nearGroundAt(px, pz + 1) - nearGroundAt(px, pz - 1)) * .5,
        };
        if (!fitsBank(p, p.slope)) {
          p.width *= .63;
          p.height *= .78;
          if (!fitsBank(p, p.slope)) continue;
        }
        growth.push(p);
        if (px >= west && px < west + PLOT && pz >= north && pz < north + PLOT) out.push(p);
      }
    }
  }
}

// Let a few small offshoots escape the middle of a crowded tuft.
// On dry knolls they catch in pairs along the contour of an open slope.
// Use the same plot's plants, leaving pollinator hosts and verges in place.
function slopeBeds(roots: Root[], spare: Root[], places: Clearing[], west: number, north: number): void {
  if (!spare.length) return;
  const r = seededRandom(Math.imul(west + 511, 9037) ^ Math.imul(north + 359, 5813));
  for (let i = 0; i < 16 && spare.length; i++) {
    const x = west + (i % 4) * 5 + 1.4 + r() * 2.2;
    const z = north + Math.floor(i / 4) * 5 + 1.4 + r() * 2.2;
    if (bushEdge(x, z) > -1.6 || roots.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < 2.15 ** 2)) continue;
    const place = nearest(places, x, z);
    if (place?.habitat !== 'knoll' || lane(place, x, z) > 70 || !clear(places, x, z, 1.65)) continue;
    const y = nearGroundAt(x, z);
    if (y < 1.08) continue;
    const dx = nearGroundAt(x + 1, z) - nearGroundAt(x - 1, z);
    const dz = nearGroundAt(x, z + 1) - nearGroundAt(x, z - 1);
    const grade = Math.hypot(dx, dz) * .5;
    if (grade < .032 || grade > .22) continue;
    const kind = r() < .32 ? 'bracken' : r() < .58 ? 'sweetfern' : 'oats';
    const plant = spare.pop()!;
    Object.assign(plant, { x, z, y, front: kind, height: .56 + r() * .32, width: 1.41 + r() * .48 });
    const t = (.74 + r() * .56) / (2 * grade);
    const a = x + dz * t, b = z - dx * t;
    if (!spare.length || bushEdge(a, b) > 0 || !clear(places, a, b, .88)) continue;
    const high = nearGroundAt(a, b);
    if (Math.abs(high - y) > .14) continue;
    Object.assign(spare.pop()!, { x: a, z: b, y: high, height: .32 + r() * .23, width: 1.13 });
  }
}

// Beside the woods, patches of grass run into mats and taller sprays.
// Keep their roots, the insect hosts and the open verges of the track.
function woodlandFringe(roots: Root[], places: Clearing[]): void {
  for (const p of roots) {
    if (p.bush || p.tint < .36 || p.y < .37 || p.height > .72) continue;
    if (p.front !== 'grass' && p.front !== 'oats' && p.front !== 'fern') continue;
    if (bushEdge(p.x, p.z) < -12 || nearest(places, p.x, p.z)?.habitat !== 'knoll') continue;
    if (!clear(places, p.x, p.z, 1.3)) continue;
    const bank = p.y < .67;
    const warm = patchAt(p.x, p.z, 6, 715) > .5;
    p.front = bank ? p.tint > .77 ? 'iris' : 'sedge'
      : p.tint > .81 ? 'goldenrod' : warm ? 'bracken' : 'sweetfern';
    p.back = bank ? 'oats' : warm ? 'sweetfern' : 'fern';
    p.height = .46 + .7 * p.height + .29 * p.tint;
    p.width = 1.12 + p.width * .67;
  }
}

/** No dependence on visits, the camera, the clock, or the simulation's RNG. */
export function plantPlot(col: number, row: number): Root[] {
  const west = PLOT * col, north = PLOT * row;
  const r = seededRandom(Math.imul(col + 1331, 73856093) ^ Math.imul(row + 1689, 19349663));
  const out: Root[] = [];
  const places = CLEARINGS.filter((p) => west > p.west - 108 && west < p.east + 88 && north > p.north - 108 && north < p.south + 88);
  // A close staggered belt right where walking stops. As the older trees
  // take over, break it up into occasional understorey and dead limbs.
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 10; j++) {
      const x = west + (i + .17 + r() * .66) * 2, z = north + (j + .17 + r() * .66) * 2;
      const depth = bushEdge(x, z);
      if (depth <= 0 || depth > 23 || (depth > 9 && r() < .7)) continue;
      const y = nearGroundAt(x, z);
      if (y < .015 || !clear(places, x, z)) continue;
      // Keep stems all along the walking limit. In the hollows the high
      // crowns start several metres farther back, behind low regrowth.
      const stand = patchAt(x, z, 13, 1051);
      const hollow = lakeNoise(x, z, 6, 719);
      const habitat = nearest(places, x, z)?.habitat;
      const cold = habitat === 'ridge' || habitat === 'granite';
      const wet = habitat === 'marsh', burnt = habitat === 'burn';
      const deciduous = habitat === 'birch' || habitat === 'orchard';
      const size = r(), top = r(), kind = r(), breadth = r();
      const shelter = Math.min(1, Math.max(0, .18 * depth + .33 - .65 * hollow));
      // The low third fan is the floor beneath the tree. Group its colour
      // locally and let a few heads of sedge or bracken come through.
      const frond: Spray = wet ? 'sedge' : burnt || cold ? 'bracken' : 'fern';
      const floor: Spray = breadth < .28 ? frond : stand < .38 ? wet ? 'osier' : 'juniper'
        : breadth > .82 ? 'sweetfern' : stand < .62 ? 'hobblebush' : top < .53 ? 'alder' : 'hazel';
      if (size + .38 * (stand - .5) + .44 * (shelter - .75) > .46) {
        const trees = burnt ? CROWNS.burn : wet ? CROWNS.marsh : cold ? CROWNS.ridge
          : deciduous ? CROWNS.grove : CROWNS.mixed;
        const i = Math.floor(kind * trees.length);
        const height = (3.35 + size * 1.65 + top * top * 3.68) * (.59 + shelter * .41);
        const width = Math.min(height * .95, 2.66 + breadth * 2.64);
        let crown: Spray = trees[i];
        for (let k = 1; k < trees.length && repeats(out, x, z, height, crown); k++) {
          crown = trees[(i + k) % trees.length];
        }
        out.push(root(x, z, y, crown, floor, height, width, r, true));
      } else {
        const accent = deciduous ? 'coppice' : wet ? 'dogwood' : 'rowan';
        const shrub: Spray = kind < .13 ? 'thorn' : kind < .27 && depth < 6 ? accent
          : kind < .39 ? cold ? 'juniper' : 'alder' : kind < .53 ? wet ? 'osier' : 'hobblebush'
            : kind < .65 ? 'sweetfern' : kind < .74 ? wet ? 'willow' : 'witchhazel' : 'hazel';
        const height = 1.86 + top * top * (1.54 + shelter);
        const companion = shrub === 'hazel' ? wet ? 'osier' : 'hobblebush' : 'hazel';
        const front = repeats(out, x, z, height, shrub) ? companion : shrub;
        // Keep a low, different plant beneath each tall shrub. Three
        // identical leaf patterns at one root look like a trimmed hedge.
        const width = Math.min(2.9 + breadth * 1.95, 1.27 * height + .85);
        out.push(root(x, z, y, front, front === floor ? frond : floor, height, width, r, true));
      }
    }
  }
  const belt = out.length;
  // Isolated points and thin ends can slip between the staggered rows.
  // Keep this pass on its own seed so the surrounding plants stay put.
  const step = COUNTRY_CELL;
  for (let x = west; x < west + PLOT; x += step) {
    for (let z = north; z < north + PLOT; z += step) {
      const depth = bushEdge(x, z);
      if (depth <= 0 || depth >= 1) continue;
      const left = bushEdge(x - step, z) > 0, up = bushEdge(x, z - step) > 0;
      // Don't double up on a belt coming across a seam from another plot.
      if ((x === west && left) || (z === north && up)) continue;
      const neighbours = [left, up, bushEdge(x + step, z) > 0, bushEdge(x, z + step) > 0];
      if (neighbours.filter(Boolean).length > 1) continue;
      if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 3)) continue;
      const y = nearGroundAt(x, z);
      if (y < .015 || !clear(places, x, z)) continue;
      const seed = seededRandom(Math.imul(x, 1619) ^ Math.imul(z, 6971));
      out.push(root(x, z, y, 'hazel', 'thorn', 3.25, 2.5, seed, true));
    }
  }
  if (belt) closeBends(out, belt, places, west, north);
  if (belt) forestFloor(out, places, west, north);
  // Tufts grow from a shared parent in loose drifts. Fine grass and
  // flowers can reach the path edges. Leave the sand bare at a landing.
  const spare: Root[] = [];
  for (let i = 0; i < 49; i++) {
    const x = west + (i % 7 + r()) * PLOT / 7;
    const z = north + (Math.floor(i / 7) + r()) * PLOT / 7;
    const y = nearGroundAt(x, z);
    if (y < -.21 || bushEdge(x, z) > 0) continue;
    const place = nearest(places, x, z);
    const bare = place?.habitat === 'bare';
    const gap = shoreGap(x, z);
    const wet = !bare && (y < .35 || (place?.preset === 'marsh' && gap < 11));
    const beach = gap < 7 || y < .56;
    const pocket = patchAt(x, z, 8, 575);
    if (bare && pocket < .55) continue;
    const beside = place && lane(place, x, z) < 6;
    if (!beside && pocket < .48 && r() > .23) continue;
    const type = r();
    let front: Spray, back: Spray, h: number, w: number;
    if (bare) {
      front = type < .23 ? 'bell' : type < .35 ? 'daisy' : type < .56 ? 'oats' : type < .78 ? 'lichen' : 'juniper';
      back = type < .45 ? 'grass' : 'lichen';
      h = (front === 'lichen' ? .13 : .27) + r() * .28;
      w = .98 + r() * .83;
    } else if (wet) {
      if (pocket < .43) continue;
      front = type > .83 ? 'cattail' : type > .56 ? 'rush' : type > .21 || y < -.08 ? 'sedge' : 'iris';
      back = 'sedge';
      h = .85 + r() * .69;
      w = 1.09 + r() * .92;
    } else if (beach || type < .34) {
      front = beach || pocket > .62 ? 'oats' : 'grass';
      back = 'grass';
      h = .29 + r() * .35;
      w = 1.04 + r() * .81;
    } else if (type < .59 || (beside && type < .8)) {
      front = bloom(place, x, z);
      back = pocket < .6 ? 'grass' : 'fern';
      h = (.55 + r() * .53) * (front === 'trillium' ? .66 : 1);
      w = .82 + r() * .61;
    } else if (type < .81 || beside) {
      const ridge = place && (place.habitat === 'granite' || place.habitat === 'ridge');
      front = ridge && type > .67 ? 'juniper' : pocket > .65 ? 'bracken' : 'fern';
      back = front === 'juniper' ? 'lichen' : 'fern';
      h = .55 + r() * .39;
      w = 1.22 + r() * .88;
    } else {
      front = type > .96 ? 'sumac' : pocket > .45 ? 'willow' : 'alder';
      back = type > .97 ? 'bracken' : 'alder';
      h = .9 + r() * .64;
      w = 1.63 + r() * 1.22;
    }
    const count = 1 + Math.floor(r() * (pocket > .5 || beside ? 5 : 3));
    let parent = false;
    for (let k = 0; k < count; k++) {
      const a = x + (k ? (r() - .5) * 3 : 0), b = z + (k ? (r() - .5) * 3 : 0);
      const high = k ? nearGroundAt(a, b) : y;
      if (high < (wet ? -.21 : .1) || bushEdge(a, b) > 0 || !clear(places, a, b)) continue;
      const scale = k ? r() * .5 + .43 : 1;
      const p = root(a, b, high, k > 1 ? back : front, back, h * scale, w * scale, r);
      out.push(p);
      // A grass or fern below .19 tint can host fireflies (pollinators.ts).
      if (parent && !beside && place?.habitat === 'knoll' && (p.front === 'fern' || p.front === 'grass' || p.front === 'oats') &&
        p.tint >= .19 && p.height < .65 && (a - x) ** 2 + (b - z) ** 2 < 1.32 ** 2) spare.push(p);
      if (!k) parent = true;
    }
  }
  copses(out, places, west, north);
  // A broken verge of little grasses beside the earth track. Assign
  // ownership by the root so a strip never doubles at a plot seam.
  for (const p of places) {
    if (!p.tended || p.habitat === 'bare' || p.east < west - 5 || p.north > north + 25 || p.south < north - 5 || p.west > west + 25) continue;
    const verge = seededRandom(Math.floor(p.length * 417));
    for (let i = 6; i < p.trackLength - 4; i += .67) {
      for (const sign of [-1, 1]) {
        const d = (1.86 + verge() * 1.18) * sign;
        const { x, z } = onWay(p, i, d);
        if (x < west || x >= west + PLOT || z < north || z >= north + PLOT) continue;
        if (patchAt(x, z, 4, 201) < .42 || !clear(places, x, z)) continue;
        const y = nearGroundAt(x, z);
        if (y < .1 || bushEdge(x, z) > 0) continue;
        const tall = Math.abs(d) > 2.4 && r() < .49;
        const kind = tall ? bloom(p, x, z) : r() > .6 ? 'oats' : 'grass';
        out.push(root(x, z, y, kind, 'grass', (tall ? .64 : .23) + r() * .22, .81 + r() * .5, r));
      }
    }
  }
  slopeBeds(out, spare, places, west, north);
  woodlandFringe(out, places);
  return out;
}

// The same twelve vertices also carry a second layout for the dense
// evergreens. Three half-crowns meet along the trunk. Each outer edge
// has its own reach and droop, but all three sample exactly the same
// ink at the join. The last coordinate is the offset from atlas centre.
function sprays(): THREE.BufferGeometry {
  const vertices: number[] = [], uv: number[] = [], faces: number[] = [];
  const boughs: number[] = [];
  function fan(angle: number, width: number, height: number, lean: number, side: 0 | -1 | 1): void {
    const from = vertices.length / 3;
    const radius = side < 0 ? .58 : side > 0 ? .51 : .55;
    const lift = side < 0 ? .023 : side > 0 ? .065 : 0;
    for (const v of [0, 1]) for (const u of [0, 1]) {
      const offset = (u - .5) * width;
      vertices.push(Math.cos(angle) * offset + Math.sin(angle) * lean * v, (v - .114) * height,
        -Math.sin(angle) * offset + Math.cos(angle) * lean * v);
      uv.push(u, v, side);
      boughs.push(Math.cos(angle) * radius * u, v - .114 + lift * u,
        -Math.sin(angle) * radius * u, (side < 0 ? -.5 : .5) * u);
    }
    faces.push(from, from + 1, from + 2, from + 2, from + 1, from + 3);
  }
  fan(0, 1, 1, .1, 0);
  fan(SECOND_FAN, .95, .87, .26, -1);
  fan(LOW_FAN, 1.12, .75, .34, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('aTex', new THREE.Float32BufferAttribute(uv, 3));
  g.setAttribute('aBough', new THREE.Float32BufferAttribute(boughs, 4));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

type Point = { x: number; z: number };

// The three quads of a spray can also wrap a length of wood. Keep a
// common cross-section through the bends, then bury both ends in the
// actual bank. The short fourth limb grows from inside the thicker one.
type Joint = Point & { y: number; radius: number };
type Limb = { from: Joint; to: Joint; turn: number; root: Root };
function windfall(root: Root, wood: Limb[]): void {
  const { tint, turn, width } = root;
  const c = Math.cos(turn), s = Math.sin(turn);
  const flip = tint < .5 ? 1 : -1;
  const thick = (root.front === 'briar' ? .061 : .092) + .039 * tint;
  const high = root.front === 'buttress' ? .25 : .07 + .11 * tint;
  function joint(u: number, v: number, lift: number, radius: number): Joint {
    let x = root.x + width * (u * c + v * s);
    let z = root.z + width * (v * c - u * s);
    // Draw back into the bank where the contour turns under an elbow.
    for (let i = 0; i < 3 && bushEdge(x, z) < .18; i++) {
      x = (x + root.x) * .5;
      z = (z + root.z) * .5;
    }
    return { x, z, y: nearGroundAt(x, z) + lift, radius: radius * thick };
  }
  const foot = joint(-.21 - .08 * tint, .035 * flip, -.085, .39);
  const bend = joint(-.09, -.04 - .05 * tint, high, 1);
  const knee = joint(.05 + .065 * tint, -.05 * flip, .17 - .11 * tint, .68);
  const toe = joint(.28 - .07 * tint, -.07 * flip, -.085, .29);
  wood.push({ from: foot, to: bend, turn, root }, { from: bend, to: knee, turn, root }, { from: knee, to: toe, turn, root });
  const fork = flip > 0 ? bend : knee;
  const tip = joint(.09 * flip, .11, root.front === 'windfall' ? .4 : .18 + .14 * tint, 0);
  wood.push({ from: { ...fork, radius: thick * .34 }, to: tip, turn: Math.atan2(fork.z - tip.z, tip.x - fork.x), root });
}

// A root wash lies on the real terrain, including steep banks. Only
// re-ink it when the set of nearby plants changes, in quarter-metre steps.
const RES = 512;
const METRE = 4;
class Litter {
  private readonly pixels = new Uint8Array(RES * RES);
  readonly map = new THREE.DataTexture(this.pixels, RES, RES, THREE.RedFormat);

  constructor() {
    this.map.minFilter = this.map.magFilter = THREE.LinearFilter;
  }

  // A few tapering strokes continue the roots over the ground. They
  // stay put when a tall plant parts to let the camera through.
  private runner(x: number, z: number, angle: number, length: number, curl: number): void {
    let a = x, b = z;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const turn = angle + curl * Math.sin(t * 6);
      a += Math.sin(turn);
      b += Math.cos(turn);
      const width = 3.2 - 1.9 * t;
      for (let j = Math.max(0, Math.ceil(b - width)); j <= Math.min(RES - 1, b + width); j++) {
        for (let k = Math.max(0, Math.ceil(a - width)); k <= Math.min(RES - 1, a + width); k++) {
          const shade = 1 - ((k - a) ** 2 + (j - b) ** 2) / (width * width);
          if (shade <= 0) continue;
          const at = j * RES + k;
          this.pixels[at] = Math.max(this.pixels[at], shade * (249 - 96 * t));
        }
      }
    }
  }

  update(x: number, z: number, roots: readonly Root[]): void {
    this.pixels.fill(0);
    const cx = Math.round(x), cz = Math.round(z);
    for (const p of roots) {
      const a = (p.x - cx) * METRE + RES / 2 - .5, b = (p.z - cz) * METRE + RES / 2 - .5;
      const radius = (p.width * .67 + .21) * METRE;
      if (a + radius < 0 || b + radius < 0 || a - radius > RES || b - radius > RES) continue;
      const intensity = p.bush ? 255 : Math.min(230, 115 + 91 * p.height);
      const r2 = radius ** 2;
      for (let j = Math.max(0, Math.ceil(b - radius)); j <= Math.min(RES - 1, b + radius); j++) {
        for (let i = Math.max(0, Math.ceil(a - radius)); i <= Math.min(RES - 1, a + radius); i++) {
          const f = 1 - ((i - a) ** 2 + (j - b) ** 2) / r2;
          if (f <= 0) continue;
          const at = j * RES + i;
          const wash = p.bush ? f * f : f ** 3;
          this.pixels[at] = Math.max(this.pixels[at], wash * intensity);
        }
      }
      if (p.slope) {
        const run = p.width * METRE;
        this.runner(a, b, p.turn + LOW_FAN, run * .61, .64 - p.tint);
        this.runner(a, b, p.turn + 1.57, run * (.4 + .2 * p.tint), -.48);
        this.runner(a, b, p.turn + 3.23, run * (.64 - .25 * p.tint), .63);
      }
    }
    this.map.needsUpdate = true;
    GU.tLitter.value = this.map;
    GU.uLitter.value.set(cx, cz, METRE / RES);
  }

  dispose(): void {
    if (GU.tLitter.value === this.map) {
      GU.tLitter.value = null;
      GU.uLitter.value.z = 0;
    }
    this.map.dispose();
  }
}

export class Understory {
  private readonly reach = new THREE.Vector4(Infinity, Infinity, GREEN, EDGE);
  private readonly atlas = paintSprays();
  private readonly litter = new Litter();
  private readonly material = undergrowthMaterial(this.atlas, this.reach);
  readonly mesh = new THREE.InstancedMesh(sprays(), this.material, MAX_ROOTS);
  private readonly accents = new THREE.InstancedBufferAttribute(new Float32Array(MAX_ROOTS * 4), 4);
  private readonly companion = new THREE.InstancedBufferAttribute(new Uint8Array(MAX_ROOTS), 1);
  private readonly plots = new Map<number, Root[]>();
  private readonly transform = new THREE.Matrix4();
  private previous = { x: Infinity, z: Infinity };
  private occupied: Point[] = [];
  private readonly active: Root[] = [];
  private readonly wood: Limb[] = [];
  private readonly wings?: Pollinators;

  constructor(withWildlife = true) {
    for (const pass of [this.material, this.material.userData.mirror]) {
      pass.defines.JACKPINE_CELL = SPRAY.jackpine;
      pass.defines.SPRUCE_CELL = SPRAY.spruce;
      pass.defines.CEDAR_CELL = SPRAY.cedar;
      pass.defines.TAMARACK_CELL = SPRAY.tamarack;
      pass.defines.BARK_CELL = BARK;
      pass.defines.FIRST_ROOT = SPRAY.buttress;
      pass.defines.LAST_ROOT = SPRAY.rootwood;
    }
    this.mesh.name = 'Fern beds, shore plants and the bush edge';
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.geometry.setAttribute('aInst', this.accents);
    this.mesh.geometry.setAttribute('aCompanion', this.companion);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.accents.setUsage(THREE.DynamicDrawUsage);
    this.companion.setUsage(THREE.DynamicDrawUsage);
    if (withWildlife) {
      this.wings = new Pollinators();
      this.mesh.add(this.wings.mesh);
    }
  }

  private sameCamp(camp: readonly CampPiece[]): boolean {
    let i = 0;
    for (const { position } of camp) {
      if (!position) continue;
      const point = this.occupied[i++];
      if (point?.x !== position.x || point.z !== position.z) return false;
    }
    return this.occupied.length === i;
  }

  update(centre: Point, camp: readonly CampPiece[], light: boolean, state?: GameState): void {
    this.plant(centre, camp, light);
    this.wings?.update(centre, GU.uTime.value, GU.uDark.value, GU.uRain.value, light, state);
  }

  private plant({ x, z }: Point, camp: readonly CampPiece[], light: boolean): void {
    const green = light ? 34 : GREEN, edge = light ? 51 : EDGE;
    const same = this.reach.z === green && this.sameCamp(camp);
    this.reach.set(x, z, green, edge);
    if (same && (x - this.previous.x) ** 2 + (z - this.previous.z) ** 2 < 9) return;
    this.previous.x = x;
    this.previous.z = z;
    if (!same) this.occupied = camp.flatMap(({ position: p }) => p ? [{ x: p.x, z: p.z }] : []);
    const needed = new Set<number>();
    this.active.length = 0;
    this.wood.length = 0;
    // Keep three metres of travel in reserve past the last visible
    // sprig (range - 2). Reuse the outside of the old ring for wood.
    const span = edge + 1;
    for (let col = Math.floor((x - span) / PLOT); col <= Math.floor((x + span) / PLOT); col++) {
      for (let row = Math.floor((z - span) / PLOT); row <= Math.floor((z + span) / PLOT); row++) {
        const dx = Math.max(0, Math.abs(x - (col + .5) * PLOT) - PLOT / 2);
        const dz = Math.max(0, Math.abs(z - (row + .5) * PLOT) - PLOT / 2);
        if (dx * dx + dz * dz > span * span) continue;
        const key = col * 65536 + row;
        needed.add(key);
        let plot = this.plots.get(key);
        if (!plot) {
          plot = plantPlot(col, row);
          this.plots.set(key, plot);
        }
        for (const plant of plot) {
          const range = longView(plant) ? edge : green;
          const d2 = (x - plant.x) ** 2 + (z - plant.z) ** 2;
          if (d2 > (range + 1) ** 2) continue;
          if (!plant.bush && this.occupied.some((p) => (plant.x - p.x) ** 2 + (plant.z - p.z) ** 2 < 2.35 ** 2)) continue;
          if (plant.slope && d2 <= 13 ** 2) windfall(plant, this.wood);
          this.active.push(plant);
        }
      }
    }
    for (const key of this.plots.keys()) if (!needed.has(key)) this.plots.delete(key);
    // Each fork also gets one little clump of ground cover at its bend.
    const slots = MAX_ROOTS - this.wood.length - this.wood.length / 4;
    if (this.active.length > slots) {
      const distance = (p: Root) => ((p.x - x) ** 2 + (p.z - z) ** 2) / (longView(p) ? edge ** 2 : green ** 2);
      this.active.sort((a, b) => distance(a) - distance(b));
      this.active.length = slots;
    }
    this.mesh.count = this.active.length;
    this.wings?.settle(this.active, this.previous);
    this.litter.update(x, z, this.active);
    this.mesh.visible = this.mesh.count > 0;
    for (let i = 0; i < this.mesh.count; i++) {
      const p = this.active[i];
      const c = Math.cos(p.turn) * p.width, s = Math.sin(p.turn) * p.width;
      const slope = p.slope;
      const riseX = slope ? slope.x * c - slope.z * s : 0;
      const riseZ = slope ? slope.x * s + slope.z * c : 0;
      this.transform.set(c, 0, s, p.x, riseX, p.height, riseZ, p.y, -s, 0, c, p.z, 0, 0, 0, 1);
      this.mesh.setMatrixAt(i, this.transform);
      this.accents.setXYZW(i, SPRAY[p.front], SPRAY[p.back], p.tint, +p.bush);
      const choices = p.bush && !p.slope ? COMPANIONS[p.front] : undefined;
      const index = choices ? Math.floor(p.tint * choices.length) : 0;
      const other = choices && choices[index] === p.back ? choices[(index + 1) % choices.length] : choices?.[index];
      // Soft plants always repeat their front, leaving this byte free
      // to carry the draw distance without adding a vertex attribute.
      this.companion.setX(i, p.bush ? SPRAY[other ?? p.front] : longView(p) ? edge : green);
    }
    for (const { from, to, turn, root } of this.wood) {
      // Local x runs along the limb. The end radius is relative to
      // the first ring. All four pieces taper away at the same range.
      const i = this.mesh.count++, r = from.radius;
      this.transform.set(to.x - from.x, 0, Math.sin(turn) * r, from.x,
        to.y - from.y, r, 0, from.y, to.z - from.z, 0, Math.cos(turn) * r, from.z, 0, 0, 0, 1);
      this.mesh.setMatrixAt(i, this.transform);
      // Negative atlas IDs carry the taper, including -1 for a point.
      this.accents.setXYZW(i, -1 - to.radius / r, root.x, root.z, 0);
      this.companion.setX(i, 0);
      if (to.radius === 0) {
        // A mat under the joint, across the grain. Its 9 m fade ends
        // inside the wood's 10 m reach, including a half-metre offset.
        const j = this.mesh.count++;
        const slope = root.slope!;
        const width = Math.min(1.85, root.width * .51);
        const c = Math.cos(turn) * width, s = Math.sin(turn) * width;
        this.transform.set(c, 0, s, from.x, slope.x * c - slope.z * s,
          .63 + .36 * root.tint, slope.x * s + slope.z * c, nearGroundAt(from.x, from.z) - .025,
          -s, 0, c, from.z, 0, 0, 0, 1);
        this.mesh.setMatrixAt(j, this.transform);
        this.accents.setXYZW(j, BARK + 1 + Math.floor((1 - root.tint) * 2.99), SPRAY.juniper, root.tint, 0);
        this.companion.setX(j, 11);
      }
    }
    for (const attribute of [this.mesh.instanceMatrix, this.accents, this.companion]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.mesh.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  dispose(): void {
    this.wings?.dispose();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
    this.atlas.dispose();
    this.material.dispose();
    this.litter.dispose();
    this.plots.clear();
  }
}
