/** Near vegetation, in 20 m plots fixed to the lake grid. Reuse the plots
 * across turns and crossings. One instanced drawing includes the low,
 * passable plants and the much taller brush beyond the walking limit. */
import { fallsBlock } from '../../data/falls.ts';
import * as THREE from 'three';
import { COUNTRY } from '../../data/country.ts';
import { GULL_LEDGES, landingInk } from './landings.ts';
import { stampRockFeet } from './cliff-foot.ts';
import { cragPlots } from './crag-detail.ts';
import { onRoad } from '../../data/road.ts';
import { PUT_IN } from '../../data/putin.ts';
import { TUNING } from '../../data/tuning.ts';
import { ISLANDS_BY_ID, spotPosition } from '../../data/world.ts';
import { bushEdge, COUNTRY_CELL, shoreGap } from '../../sim/country.ts';
import { onBoardwalk } from '../../sim/dock.ts';
import { isMarsh, lakeNoise, trailDistance } from '../../sim/lakes.ts';
import { inTroutPond, TROUT_POND } from '../../sim/marsh.ts';
import { bodyBlocked } from '../../sim/solids.ts';
import type { CampPiece, GameState } from '../../sim/types.ts';
import { BARK, paintSprays, ROWS, SPRAY, SPRAY_INK } from '../art/sprays.ts';
import type { Spray } from '../art/sprays.ts';
import { GU, undergrowthMaterial } from '../b2/palette.js';
import { ISLAND_BUDGET } from '../budget.ts';
import { nearGroundAt } from '../ground.ts';
import { groundCover } from '../terrain.ts';
import { seededRandom } from '../scatter.ts';
import { acrossWay, alongWay, CLEARINGS, onWay } from './clearings.ts';
import type { Clearing } from './clearings.ts';
import { carryVerge } from './carry-verges.ts';
import { Pollinators, visitor } from './pollinators.ts';

const PLOT = 20;
const rockBeds = cragPlots(PLOT);
const MAX_ROOTS = ISLAND_BUDGET.roots;
const EDGE = 84;
const GREEN = 48;
const SECOND_FAN = 2.21, LOW_FAN = 4.27;
// Three sheets at even angles always leave one or two askew. The two tall ones of
// a leafy plant stand square to one another and the low one half-way between, so
// from any side at least one of the tall ones faces the eye. The shader turns them.
const SQUARE = Math.PI / 2, BETWEEN = 1.25 * Math.PI;
const OWN_WAY = new Set<Spray>(['fern', 'bracken', 'lichen', 'juniper', 'spruce', 'cedar', 'tamarack', 'buttress', 'windfall', 'briar', 'rootwood']);
const bearings = (p: Root): [number, number] =>
  [p.bush || p.sapling || OWN_WAY.has(p.front) ? SECOND_FAN : SQUARE, p.bush || p.sapling || OWN_WAY.has(p.back) ? LOW_FAN : BETWEEN];
// A sheet turns by this much about the stem on its way up. A flat one shrinks to
// a spike when it is seen along its edge. On a twisted one the leaves still face
// that way at the top and at the foot, and the stem stays straight. Spruce, cedar
// and tamarack stay flat: the shader spreads their boughs along aBough instead.
const TWIST = .4;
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
  sapling?: boolean;
  // Slope under a mountain plant. These fans grow uphill without
  // sprouting the exposed roots used beyond the walking limit.
  bank?: Point;
  matSlope?: Point;
  // A few metres of detail at the feet use a shorter shader fade.
  range?: number;
  // Lies flat on a pond, its foot on the bank and `turn` pointing out over the water.
  afloat?: boolean;
  // And carries clear water with it, where the pond has come up over the bank.
  pool?: 'inlet' | 'margin';
  // One of a stand broad enough to be told from across a marsh.
  far?: boolean;
  // A whole bed of low growth on one root, for the far side of a meadow. It gives way
  // to the plants themselves as the walker comes near.
  swale?: boolean;
  // Rooted in open rock, which holds no shade but what falls right at the stem.
  rock?: boolean;
};

// How many times wider than high the low heath of the rock may be, and which
// shrubs are painted in broad boughs.
const HEATH: Partial<Record<Spray, number>> = { juniper: 1.9, blueberry: 1.7, bearberry: 2.2 };
const LEAFY = new Set<Spray>(['hazel', 'alder', 'willow', 'rowan', 'sumac', 'osier', 'witchhazel', 'hobblebush', 'sweetfern', 'dogwood', 'coppice', 'thorn']);
// The rest of the plants drawn broad enough to matter which way they stand.
const BROAD = new Set<Spray>(['spruce', 'cedar', 'tamarack', 'jackpine', 'trillium', 'iris', 'daisy', 'bell', 'goldenrod', 'fireweed', 'blueberry', 'bearberry']);

// Autumn colour comes in drifts. Along a trail it keeps to one side for a while
// and then crosses over. What stands across from it stays low and quiet, so no
// two bright shrubs face one another like gateposts. Further out it lies in
// islands, with a view between them.
const BRIGHT = new Set<Spray>(['sumac', 'dogwood', 'rowan', 'witchhazel']);
const QUIET: Partial<Record<Clearing['habitat'], readonly Spray[]>> = {
  burn: ['fireweed', 'bracken', 'oats'], orchard: ['daisy', 'oats', 'fern'], gravel: ['oats', 'sweetfern', 'juniper'], marsh: ['sedge', 'rush', 'fern'],
};
const quiet = (path: Clearing | undefined, roll: number): Spray => {
  const low = path && QUIET[path.habitat] || ['fern', 'bracken', 'oats'];
  return low[Math.min(low.length - 1, Math.floor(roll * low.length))];
};
function drift(p: Root, places: Clearing[]): void {
  if (!BRIGHT.has(p.front)) return;
  const path = nearest(places, p.x, p.z);
  if (!path || path.habitat === 'bare') return;
  const across = acrossWay(path, p.x, p.z), beat = .2 * alongWay(path, p.x, p.z) + path.length;
  const beside = Math.max(0, Math.min(1, (24 - Math.abs(across)) / 10));
  const colour = beside * Math.sign(across) * (Math.sin(beat) + .6 * Math.sin(.43 * beat + 1.3)) + (2.8 - 1.5 * beside) * (patchAt(p.x, p.z, 7, 2741) - .5);
  // Sumac has the run of the burn, and gives way there only where the far side is thick with it.
  if (colour < (path.habitat === 'burn' ? -.9 : -.3)) {
    if (p.bush || p.sapling) {
      // Brush on the walking limit keeps its height, whatever it is.
      p.front = p.tint < .5 ? 'hazel' : p.tint < .8 ? 'alder' : 'thorn';
      if (p.sapling) p.back = p.front;
      else if (p.back === p.front) p.front = 'hobblebush';
      return;
    }
    p.front = quiet(path, p.tint);
    p.back = p.front === 'oats' || p.front === 'sweetfern' ? 'grass' : p.front;
    p.height *= .34 + .2 * p.tint;
    p.width = Math.min(p.width, 1.6 * p.height);
    return;
  }
  if (p.bush) return;
  // In the drift itself one shrub stands well over the next, and the whole of it
  // rises to a crest and runs out low at the ends.
  const high = p.front === 'sumac' ? p.tint > .69 ? 1.38 : p.tint > .34 ? .68 : 1.04 : .72 + .6 * (7.3 * p.tint % 1);
  p.height = Math.min(p.front === 'sumac' ? 2.7 : 2.3, p.height * high * (.72 + .28 * Math.min(1.5, Math.max(0, colour + .5))));
  p.width = Math.min(p.width, (p.front === 'sumac' && p.tint > .69 ? 1.02 : 1.36) * p.height);
}

// Sweet fern spreads underground and comes up in colonies. Its round bushes
// strewn evenly over a clearing look set out by hand: between two colonies
// there is grass, and now and then something else that is low.
function colony(p: Root, places: Clearing[]): void {
  if (p.bush || p.front !== 'sweetfern') return;
  const thick = patchAt(p.x, p.z, 4.4, 2903);
  if (thick < .36 && p.height < .66) {
    p.front = p.back = 7.3 * p.tint % 1 > .3 ? 'grass' : nearest(places, p.x, p.z)?.habitat === 'burn' ? 'bracken' : 'fern';
    p.height *= p.front === 'grass' ? .55 : .8;
    p.width = Math.min(p.width, 1.4 * p.height);
    return;
  }
  // The oldest shoots stand in the middle.
  const tall = Math.max(.5 + .95 * Math.max(0, Math.min(1, (thick - .36) / .3)), Math.min(1, .68 / p.height));
  if (tall < 1 || p.height < .66) {
    p.height *= tall;
    p.width *= Math.min(1, .55 + .5 * tall);
  }
}

// Boughs squashed flat look like stacked plates, and heath like a plank.
function stature(p: Root, places: Clearing[]): void {
  if (p.slope || p.bank) return;
  drift(p, places);
  colony(p, places);
  // Some are up to the ankle and some to the shin.
  if (p.front === 'trillium') { const grown = .58 + .72 * fract(5.7 * p.tint); p.height *= grown; p.width *= .3 + .75 * grown; }
  const spread = p.bush ? undefined : HEATH[p.front];
  if (spread && p.width > spread * p.height) {
    // As much growth as before, standing up instead of drawn out flat.
    p.height = Math.sqrt(p.width * p.height / spread);
    p.width = spread * p.height;
  }
  if (LEAFY.has(p.front)) {
    // Drawn out sideways its leaves turn into dashes, and upwards into streaks.
    if (p.sapling) p.height = Math.min(p.height, 1.28 * p.width);
    const broad = p.bush ? 1.3 : 1.2;
    if (!p.bush && p.width > broad * p.height) p.height *= Math.min(1.1, Math.sqrt(p.width / (broad * p.height)));
    p.width = Math.min(p.width, broad * p.height);
  }
  else if (!BROAD.has(p.front)) return;
  openToTrail(p, places);
}

// Three sheets cross at the stem. Seen end-on the leaves of one draw together,
// and close by they fade into specks. Turn the plant by 30 degrees at most so
// that this does not show from the trail, and so that its tallest sheet faces
// the people walking there. On a slope the fan has to lie along the contour,
// never more than 20 degrees off it.
const LEADERS = new Set<Spray>(['spruce', 'cedar', 'tamarack']);
const sliver = (broad: number) => Math.max(0, .5 - broad) ** 2, slanted = (broad: number) => broad < .45 ? 0 : (1 - broad) ** 2;
const STRIDES = [-28, -22, -17, -13, -10, -7, -4, 4, 7, 10, 13, 17, 22, 28];
const eyes = new Float64Array(3 * STRIDES.length);
function openToTrail(p: Root, places: Clearing[], slope?: Point): void {
  const path = nearest(places, p.x, p.z);
  if (!path) return;
  const along = alongWay(path, p.x, p.z);
  let seen = 0;
  for (const step of STRIDES) {
    const at = onWay(path, Math.max(0, Math.min(path.length, along + step)), 0);
    const dx = p.x - at.x, dz = p.z - at.z, far = Math.sqrt(dx * dx + dz * dz);
    if (far <= 4 || far >= 36) continue;
    eyes[seen++] = dx / far; eyes[seen++] = dz / far; eyes[seen++] = 1 / (8 + far);
  }
  const askew = LEADERS.has(p.front) ? sliver : slanted, [second, low] = bearings(p), cos2 = Math.cos(second), sin2 = Math.sin(second), cos3 = Math.cos(low), sin3 = Math.sin(low);
  let least = Infinity, best = p.turn;
  const middle = slope ? Math.atan2(slope.x, slope.z) : p.turn, most = slope ? 4 : 6;
  for (let k = -most; k <= most; k++) {
    const turn = middle + k * Math.PI / 36, c = Math.cos(turn), s = Math.sin(turn);
    const c2 = c * cos2 - s * sin2, s2 = s * cos2 + c * sin2, c3 = c * cos3 - s * sin3, s3 = s * cos3 + c * sin3;
    let cost = .001 * Math.abs(k);
    for (let i = 0; i < seen && cost < least; i += 3) {
      const x = eyes[i], z = eyes[i + 1], broad = Math.abs(c * z + s * x);
      cost += eyes[i + 2] * (.05 * (1 - broad) + askew(broad) + askew(Math.abs(c2 * z + s2 * x)) + askew(Math.abs(c3 * z + s3 * x)));
    }
    if (cost < least) { least = cost; best = turn; }
  }
  p.turn = best;
}

const SNAGS: Spray[] = ['snag', 'silverSpur', 'bentSpur', 'blackSpur', 'forkedSpur'];

function root(x: number, z: number, y: number, front: Spray, back: Spray, height: number, width: number, r: () => number, bush = false): Root {
  // Keep one silhouette across both faces of a standing snag. Use
  // its azimuth so the choice is independent of the warmer bark tint.
  const angle = r();
  if (front === 'snag') front = SNAGS[Math.floor(angle * SNAGS.length)];
  return { x, z, y, front, back, height, width, turn: angle * Math.PI * 2, tint: r(), bush };
}

// Leave the low tints that host butterflies in full bloom.
export function frontDrawing(p: Root): number {
  if (p.swale) return p.front === 'oats' ? SPRAY_INK.swaleStraw : p.front === 'sedge' ? SPRAY_INK.swaleSedge : p.front === 'goldenrod' ? SPRAY_INK.swaleBloom : SPRAY_INK.swaleHeath;
  if (!p.bush && p.front === 'fireweed') {
    if (p.tint > .77) return SPRAY_INK.fireweedSeed;
    if (p.tint > .42 && p.tint < .68) return SPRAY_INK.fireweedBud;
  }
  if (!p.bush && p.tint > .69) {
    if (p.front === 'fern') return SPRAY_INK.fernCurl;
    if (p.front === 'bracken') return SPRAY_INK.brackenCurl;
  }
  if (p.front === 'blueberry') {
    // A colony turns together, one wine dark and the next still green. In grass, out
    // of the frost, most of it is green yet.
    const turn = patchAt(p.x, p.z, 5.5, 3307) + .5 * (p.tint - .5) - (p.rock ? 0 : .13);
    return turn < .42 ? SPRAY_INK.blueberryTurn : turn < .53 ? SPRAY_INK.blueberryWine : turn < .64 ? SPRAY.blueberry : SPRAY_INK.blueberryRust;
  }
  if (p.front === 'trillium') return p.tint < .3 ? SPRAY.trillium : p.tint < .64 ? SPRAY_INK.trilliumPair : SPRAY_INK.trilliumLone;
  // The mats of the open rock are of three kinds, in companies of their own.
  if (p.front === 'bearberry' && p.rock) {
    const kind = patchAt(p.x, p.z, 4.5, 7723) + .7 * (p.tint - .5);
    return kind < .42 ? SPRAY_INK.crowberry : kind < .58 ? SPRAY.bearberry : SPRAY_INK.cinquefoil;
  }
  // No two bright shrubs are built alike, nor as far into autumn.
  if (p.front === 'sumac' && p.tint > .34) return p.tint > .69 ? SPRAY_INK.sumacHigh : SPRAY_INK.sumacLow;
  if (p.front === 'dogwood' && p.tint > .47) return SPRAY_INK.dogwoodTurn;
  if (p.front === 'rowan' && !p.bush && p.tint > .52) return SPRAY_INK.rowanBare;
  return SPRAY[p.front];
}

// Carry a few large, colourful shrubs on the low banks as far as the
// forest. Most of the small plants are only a pixel across from there.
function longView(p: Root): boolean {
  return p.bush || p.far || (p.y < 1.55 && (p.height > 1.7 || p.height > .96 && SHORE_COLOUR.has(p.front)));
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
  return offSite(places, x, z, room) && trailDistance(COUNTRY, x, z) > 2.6 + room;
}

function offSite(places: Clearing[], x: number, z: number, room: number): boolean {
  if (inTroutPond(x, z, room)) return false;
  // The first steps, stones and plants on c-i3 are hand placed.
  if ((x - PUT_IN.edge.x) ** 2 + (z - PUT_IN.edge.z) ** 2 < (13 + room) ** 2) return false;
  if (fallsBlock(x, z, room) || onRoad(x, z, .3 + room) || onBoardwalk(x, z, 1.12 + room)) return false;
  for (const place of places) {
    for (const gap of place.gaps) {
      const radius = gap.radius + .31 + room;
      if ((x - gap.x) ** 2 + (z - gap.z) ** 2 < radius * radius) return false;
    }
    if ((x - place.from.x) ** 2 + (z - place.from.z) ** 2 < (4.4 + room) ** 2 || lane(place, x, z) < 1.84 + room) return false;
  }
  return true;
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
      kind = roll < .53 ? 'snag' : roll < .75 ? 'sumac' : 'coppice';
      base = 'fireweed';
      height = kind === 'snag' ? 2.15 + 2.32 * r() : 1.74 + 1.05 * r();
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
      const shoot = kind === 'snag' && k > 0 ? (k % 2 ? 'sumac' : 'dogwood') : kind;
      const p = root(a, b, high, tall ? shoot : base, tall && !wet && !low ? 'alder' : base, h, w, r);
      // One high crown per stand. On the uphill side use younger
      // plants, opening a view through the narrow gaps between them.
      if (k && tall && !low && !wet && kind !== 'snag') {
        const open = patchAt(a, b, 5, 1319);
        if (open < .44 || offset * offset + drift * drift < .86) {
          p.front = p.back = base;
          p.height = .31 + p.tint * .46;
          p.width = Math.min(1.34, p.width);
        } else {
          p.height *= .58 + .39 * open;
          p.width *= .64 + .27 * p.tint;
          if (k === 2 && kind !== 'alder') p.front = 'alder';
        }
      }
      openVerge(p, base);
      out.push(p);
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
function fitsBank(p: Root, slope: Point, air = .052): boolean {
  for (const angle of [0, ...bearings(p)].map(way => p.turn + way)) {
    const dx = Math.cos(angle) * p.width, dz = -Math.sin(angle) * p.width;
    for (const t of [-.44, -.22, .22, .44]) {
      const rise = t * (slope.x * dx + slope.z * dz);
      const gap = p.y + rise - nearGroundAt(p.x + dx * t, p.z + dz * t);
      if (gap > air || gap < -.16) return false;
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
    const low = p.turn + bearings(p)[1], dx = Math.sin(low), dz = Math.cos(low);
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
        const habitat = nearest(places, px, pz)?.habitat;
        const wet = habitat === 'marsh' || y < .47 || !habitat && isMarsh(COUNTRY, px, pz);
        const back = r() < .45 ? wet ? 'sedge' : 'fern' : front === 'rootwood' ? 'bracken' : 'sweetfern';
        const p = root(px, pz, y, front, back, 1.08 + r() * .66, 3.05 + r() * 1.16, r, true);
        // Expose the broad side of a blowdown across the walking line.
        // Upright buttresses show a more irregular silhouette between them.
        const fallen = front === 'windfall' || front === 'briar';
        p.turn = Math.atan2(nx, nz) + (p.turn - Math.PI) * (fallen ? .13 : .33);
        p.height = Math.min(1.74, p.height * (fallen ? 1.18 + .24 * p.tint : 1 + .21 * p.tint));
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

// Above Trout Dam, reeds and the darners that visit them stay on the
// low meadow and the pond shelf. Red stems and bracken run up the bank
// into the tamaracks. Keep the existing roots, openings and seed stream.
function troutBank(roots: Root[], places: Clearing[]): void {
  if (!places.some(p => p.id === 'heron_marsh')) return;
  for (const p of roots) {
    if (p.y < 2.23 || nearest(places, p.x, p.z)?.id !== 'heron_marsh') continue;
    if (p.y < 2.74 && inTroutPond(p.x, p.z, 5)) continue;
    const rusty = patchAt(p.x, p.z, 4.3, 521) + .32 * p.tint > .74;
    if (p.back === 'rush' || p.back === 'iris' || p.back === 'sedge') p.back = rusty ? 'sweetfern' : 'fern';
    if (p.front === 'cattail' || p.front === 'rush' || p.front === 'iris' || p.front === 'sedge') {
      p.front = p.bush || p.height > 1.24 ? rusty ? 'osier' : 'dogwood'
        : p.front === 'iris' ? 'bell' : p.tint < .095 ? 'fireweed' : rusty ? 'bracken'
        : p.tint > .28 ? 'sweetfern' : 'fern';
      if (!p.bush && p.height < 1.24) p.height *= .72 + .38 * p.tint;
      p.width = Math.min(p.width, p.height * 1.68);
    }
  }
}

// Bracken and wood fern travel by buried runners. They come up in beds
// with an open floor between, tallest in the middle and all leaning one
// way, never one to a stride. Each bed belongs to a square of the lake
// grid, so every plot that touches it draws its share of the same one.
const FERN_BED = 9.5;
const FERNY = new Set(['marsh', 'knoll', 'birch', 'orchard', 'burn']);
// Boots follow the edge of the trees. Part the beds along that line, and
// at Home Knoll keep them off the whole width of the walk.
const besideWoods = (place: Clearing, shade: number) => place.id === 'home_knoll'
  ? shade > 1.1 && shade < 6.4 : shade > 2.5 && shade < 4.6;
const strayFern = (p: Root) => !p.bush && !p.bank && !p.slope && (p.front === 'bracken' || p.front === 'fern');
const onFernSoil = (place: Clearing | undefined, x: number, z: number, y: number) =>
  y > (place?.habitat === 'marsh' ? 2.05 : .7) && !inTroutPond(x, z, 3);

// Lift the single fronds out of the open. Some leave a low tuft behind,
// more of them on the peat, and a stem that fireflies climb always does.
// The short grass between is painted: shortSedge() in b2/ground-marks.js.
// One in four keeps its place on dry ground. Those tucked in against the
// trees already have company.
function strayFerns(roots: Root[], places: Clearing[]): void {
  let keep = 0;
  for (const p of roots) {
    const place = strayFern(p) ? nearest(places, p.x, p.z) : undefined;
    const peat = place?.habitat === 'marsh', loose = p.tint * 7.31 % 1;
    if (place && FERNY.has(place.habitat) && (peat || loose < .76 && bushEdge(p.x, p.z) < -9)) {
      const perch = visitor(p) !== null;
      if (!perch && loose < .62) continue;
      p.front = !perch && peat && loose > .68 ? 'blueberry' : 'grass';
      p.back = p.front === 'grass' ? 'grass' : 'bearberry';
      p.height = perch ? THREE.MathUtils.clamp(p.height, .36, .5) : Math.min(p.height, .1 + .26 * loose);
      p.width = Math.min(p.width, .4 + .4 * p.tint);
    }
    roots[keep++] = p;
  }
  roots.length = keep;
}

function fernBeds(out: Root[], places: Clearing[], west: number, north: number): void {
  const reach = 5.4;
  for (let i = Math.floor((west - reach) / FERN_BED); i * FERN_BED < west + PLOT + reach; i++) {
    for (let j = Math.floor((north - reach) / FERN_BED); j * FERN_BED < north + PLOT + reach; j++) {
      const r = seededRandom(Math.imul(i + 4099, 73856093) ^ Math.imul(j - 811, 19349663));
      const a = (i + .16 + .68 * r()) * FERN_BED, b = (j + .16 + .68 * r()) * FERN_BED;
      const turn = r() * Math.PI, wide = 1.2 + 1.1 * r(), long = wide * (1.35 + .95 * r());
      const chance = r(), gold = r() < .6;
      const place = nearest(places, a, b);
      if (!place || !FERNY.has(place.habitat) || lane(place, a, b) > 86) continue;
      // Half shade suits them. Only the odd bed strays out into the sun.
      const shade = -bushEdge(a, b);
      const open = place.habitat === 'marsh' || place.habitat === 'burn' ? .62 : .4;
      if (shade < 1.3 || chance > (shade < 9 ? .92 : open) || !onFernSoil(place, a, b, nearGroundAt(a, b))) continue;
      const c = Math.cos(turn), s = Math.sin(turn);
      const count = Math.round(2.4 * wide * long + 2);
      for (let k = 0; k < count; k++) {
        const edge = Math.sqrt((k + .3 + .5 * r()) / count), angle = k * 2.39996 + .5 * r();
        const u = Math.cos(angle) * edge * long, v = Math.sin(angle) * edge * wide;
        const x = a + u * c + v * s, z = b - u * s + v * c;
        const tint = r(), size = r(), kind = r();
        if (x < west || x >= west + PLOT || z < north || z >= north + PLOT) continue;
        const height = (.98 - .52 * edge) * (.76 + .42 * size), width = .38 + 1.12 * height;
        // Hold the fronds back from the path and from all there is to gather.
        const under = -bushEdge(x, z);
        if (under < .1 || besideWoods(place, under) || !clear(places, x, z, .6 * width)) continue;
        const y = nearGroundAt(x, z);
        if (!onFernSoil(place, x, z, y)) continue;
        const green = gold ? edge < .5 && kind < .45 : edge < .7 || kind < .6;
        out.push({ x, z, y, tint, height, width, bush: false, turn: turn + 1.5 * (tint - .5),
          front: green ? 'fern' : 'bracken', back: kind > .5 ? 'bracken' : 'fern' });
      }
    }
  }
}

// The small plants of open ground huddle too. Draw each one part of the
// way to its own tussock and let the middle ones stand up. Flowers keep to
// the rim, where they show. The verge of a kept trail and the wet meadow
// at Trout Dam have their own patterns.
const TUSSOCK = 5.6;
const HUDDLED = new Set(['marsh', 'orchard', 'birch', 'burn', 'gravel']);
function tussocks(roots: Root[], places: Clearing[], draw: number): void {
  const knots = new Map<number, [number, number]>();
  const knot = (i: number, j: number) => {
    let at = knots.get(i * 4096 + j);
    if (!at) {
      const r = seededRandom(Math.imul(i + 1733, 73856093) ^ Math.imul(j + 577, 19349663));
      knots.set(i * 4096 + j, at = [(i + .1 + .8 * r()) * TUSSOCK, (j + .1 + .8 * r()) * TUSSOCK]);
    }
    return at;
  };
  for (const p of roots) {
    if (p.bush || p.bank || p.slope || p.sapling || p.height > 1.3) continue;
    const place = nearest(places, p.x, p.z);
    if (!place || !HUDDLED.has(place.habitat) || place.tended && lane(place, p.x, p.z) < 6.5) continue;
    // Reeds keep their own beds on the low meadow, and so do the stems the
    // darners rest on. The heath between them gathers like the rest.
    const reedy = p.front === 'sedge' || p.front === 'rush' || p.front === 'cattail' || p.front === 'iris' || visitor(p) !== null;
    const low = place.habitat !== 'marsh' ? .62 : reedy ? 2.05 : .7;
    if (p.y < low) continue;
    const col = Math.floor(p.x / TUSSOCK), row = Math.floor(p.z / TUSSOCK);
    let near = Infinity, a = p.x, b = p.z;
    for (let i = col - 1; i <= col + 1; i++) for (let j = row - 1; j <= row + 1; j++) {
      const [u, v] = knot(i, j);
      const d = (u - p.x) ** 2 + (v - p.z) ** 2;
      if (d < near) { near = d; a = u; b = v; }
    }
    const pull = (draw + .26 * p.tint) * (FLOWERS.some(f => f === p.front) ? .5 : 1);
    const x = p.x + (a - p.x) * pull, z = p.z + (b - p.z) * pull;
    const y = nearGroundAt(x, z);
    if (bushEdge(x, z) > -.2 || y < low || inTroutPond(x, z, 1) || !clear(places, x, z, .7 * p.width)) continue;
    if (roots.some(q => q !== p && (q.x - x) ** 2 + (q.z - z) ** 2 < .3 ** 2)) continue;
    const out = Math.min(1, Math.sqrt(near) * (1 - pull) / 1.5);
    const height = Math.max(p.height * (1.16 - .46 * out), Math.min(p.height, .36));
    Object.assign(p, { x, z, y, height, width: p.width * (1.05 - .24 * out) });
  }
}

// Moss cushions are painted on the ground, not planted: mossCushions() in
// b2/ground-marks.js draws a clump in the middle of a cell. This says which
// cells have one. They crowd in where something keeps the wind off, and leave
// the paths, the landings and all there is to gather alone.
export const MOSS_CELL = 2.5;
const MOSSY: Record<string, number> = { bare: 0, granite: .45, ridge: .5, gravel: .5, burn: .6, orchard: .8 };
export type MossClump = Point & { big: boolean };
const mossHeart = (i: number, j: number) => {
  const a = (i + .5) * MOSS_CELL / 13, b = (j + .5) * MOSS_CELL / 13;
  return { x: 5 * a + 12 * b, z: 5 * b - 12 * a };
};
// Every cell with its middle inside a square.
function mossCells(west: number, north: number, size: number, visit: (i: number, j: number, x: number, z: number) => void): void {
  const x = west + size / 2, z = north + size / 2, reach = Math.ceil(.66 * size / MOSS_CELL) + 1;
  const col = Math.floor((5 * x - 12 * z) / 13 / MOSS_CELL), row = Math.floor((12 * x + 5 * z) / 13 / MOSS_CELL);
  for (let i = col - reach; i <= col + reach; i++) for (let j = row - reach; j <= row + reach; j++) {
    const p = mossHeart(i, j);
    if (p.x >= west && p.x < west + size && p.z >= north && p.z < north + size) visit(i, j, p.x, p.z);
  }
}
export function mossClumps(col: number, row: number, roots: readonly Root[], stones: readonly Stone[]): MossClump[] {
  const west = PLOT * col, north = PLOT * row, places = nearbyClearings(west, north), out: MossClump[] = [];
  mossCells(west, north, PLOT, (i, j, x, z) => {
    const r = seededRandom(Math.imul(i + 2203, 73856093) ^ Math.imul(j + 907, 19349663));
    const place = nearest(places, x, z), wood = bushEdge(x, z), y = nearGroundAt(x, z);
    // The bank of the trout pond belongs to the sedges.
    if (wood > 1.5 || y < (place?.habitat === 'marsh' ? .5 : .95) || !clear(places, x, z, 1) || inTroutPond(x, z, 7)) return;
    if (Math.hypot(nearGroundAt(x + 1, z) - nearGroundAt(x - 1, z), nearGroundAt(x, z + 1) - nearGroundAt(x, z - 1)) > .7) return;
    // Nor does moss stand on a beach.
    if (y < 1.5 && groundCover.sandAt(x, z) > .3) return;
    // Best just outside the leaves of a shrub, against a stone or along the
    // shoulder of the way. Under a shrub nobody would see it.
    let company = place ? .8 - Math.abs(lane(place, x, z) - 4.4) / 4 : 0, hidden = false;
    for (const p of roots) if (p.height > .5) {
      const gap = Math.hypot(p.x - x, p.z - z) - .5 * p.width;
      if (gap < 0) hidden = true;
      company = Math.max(company, 1.2 - Math.abs(gap - .7) / 1.8);
    }
    for (const p of stones) company = Math.max(company, 1.4 - Math.hypot(p.x - x, p.z - z) / 1.7);
    // Colonies in the damp hollows, fewer between them.
    const damp = THREE.MathUtils.smoothstep(patchAt(x, z, 9, 1709), .34, .66);
    const chance = (MOSSY[place?.habitat ?? ''] ?? 1) * (hidden ? .1 : .3 + .5 * damp) * (.5 + .8 * THREE.MathUtils.clamp(company, 0, 1));
    if (r() < chance) out.push({ x, z, big: r() < .12 + .36 * damp });
  });
  return out;
}

// Which way each trail runs, for the light along its cut edge and the stones
// in its tread. trailTurn() in b2/ground-marks.js reads the code off four
// texels round the middle of a cell, two bits each: 1 to 127 for the turn of
// the metres across it, and 128 more past the halfway mark, where the metres
// along it count down. Taken off the near ground as it is drawn.
type TrailMark = Point & { code: number };
let turns: TrailMark[] | undefined;
export function trailTurns(): TrailMark[] {
  if (turns) return turns;
  turns = [];
  for (const p of CLEARINGS) if (p.tended) {
    const across = (x: number, z: number) => nearGroundAt(x, z, (a, b) => acrossWay(p, a, b));
    mossCells(p.west - 6, p.north - 6, Math.max(p.east - p.west, p.south - p.north) + 12, (_, __, x, z) => {
      const y = alongWay(p, x, z);
      if (Math.abs(across(x, z)) > 4.8 || y < -5 || y > p.length + 5) return;
      const turn = Math.atan2(across(x, z + .05) - across(x, z - .05), across(x + .05, z) - across(x - .05, z)) / (2 * Math.PI);
      turns!.push({ x, z, code: 1 + Math.floor(127 * (turn - Math.floor(turn))) % 127 + (y > p.length / 2 ? 128 : 0) });
    });
  }
  return turns;
}

// Irregular tongues of sedge run back from the dam. Only low shoots
// skirt the collectable stands on the beach. Keep both approaches open.
function troutReeds(out: Root[], path: Clearing, places: Clearing[], west: number, north: number): void {
  const r = seededRandom(24936);
  const lake = !inTroutPond(west + PLOT / 2, north + PLOT / 2, 20);
  const beds = lake ? [[2, -11], [2, -7], [0, 7], [-1, 10], [-3, 15]] : [
    [29, 40], [38, 41], [42, 47], [49, 45], [56, 44], [60, 47], [61, 53], [61, 56], [65, 58],
    [69, 57], [70, 52], [73, 58], [75, 53],
  ];
  for (const [along, across] of beds) {
    for (let i = 0; i < 29; i++) {
      const u = r() - .5, v = r() - .5;
      const { x, z } = onWay(path, along + 6 * u, across + 3.8 * v + 1.6 * u);
      const tint = r(), turn = r() * 6.28, size = r();
      if (x < west || x >= west + PLOT || z < north || z >= north + PLOT) continue;
      if (!clear(places, x, z, .38) || bushEdge(x, z) > 0) continue;
      if (out.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < .14)) continue;
      const y = nearGroundAt(x, z);
      if (lake && (y < -.12 || y > .41)) continue;
      if (!lake && !inTroutPond(x, z, 5)) {
        if (along < 65 || size < .35 || Math.abs(v) > .36) continue;
        const front = tint < .19 ? 'dogwood' : tint > .8 ? 'bracken' : 'sweetfern';
        const height = (.49 + .57 * size) * (1 - 1.5 * Math.abs(u));
        out.push({ x, z, y, front, back: 'fern', turn, tint, bush: false, height, width: height * 1.47 });
        continue;
      }
      const reed = !lake && inTroutPond(x, z, 1.9) && size > .44;
      const front = reed ? tint < .52 ? 'cattail' : 'rush' : tint > .79 && y > .07 ? 'iris' : 'sedge';
      const height = (reed ? 1.17 : lake ? .42 : .52) * (1.13 + .63 * size - .89 * Math.abs(u));
      out.push({ x, z, y, front, back: 'sedge', turn, tint, bush: false, height, width: .58 + height * .49 });
    }
  }
}

// The brink of the trout pond, in metres on the lake grid. The dam's drawing
// lays a pale lip of silt round the water, `lip` metres wide and scalloped the
// same way, and stops dead at the end of it. `out` points away from the water.
type Brink = Point & { out: Point; lip: number };
let brink: Brink[] | undefined;
function damFrame(): { centre: Point; c: number; s: number } {
  const marsh = ISLANDS_BY_ID.heron_marsh, dam = marsh.landmarks.find(l => l.kind === 'beaver_dam')!, turn = -(marsh.rotation + dam.bearing);
  return { centre: spotPosition(marsh, dam.spot), c: Math.cos(turn), s: Math.sin(turn) };
}
function pondBrink(): Brink[] {
  if (brink) return brink;
  const { centre, c, s } = damFrame(), points: Brink[] = [];
  for (const side of [1, -1]) {
    // Every quarter metre along one bank.
    for (let i = 1; i < TROUT_POND.length; i++) {
      const a = TROUT_POND[i - 1], b = TROUT_POND[i], from = side > 0 ? a.front : a.back, to = side > 0 ? b.front : b.back;
      const long = Math.hypot(b.x - a.x, to - from), n = Math.max(1, Math.round(long / .25));
      for (let k = 0; k < n; k++) {
        const t = (k + .5) / n, u = a.x + (b.x - a.x) * t, v = from + (to - from) * t;
        const p = -side * (to - from) / long, q = side * (b.x - a.x) / long;
        points.push({ x: centre.x + u * c + v * s, z: centre.z - u * s + v * c, out: { x: p * c + q * s, z: q * c - p * s },
          lip: .45 + .18 * Math.sin(2.5 * u) + .09 * Math.cos(1.3 * (i - 1 + t)) });
      }
    }
  }
  // The far end comes to a point.
  const end = TROUT_POND[0], v = (end.back + end.front) / 2;
  points.push({ x: centre.x + end.x * c + v * s, z: centre.z - end.x * s + v * c, out: { x: -c, z: s }, lip: .5 });
  return brink = points;
}

// Sedge, rush and flag stand on that lip in thick clumps with open water
// between them, and lower tufts run back from it into the lawn.
function pondMargin(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(60913);
  for (const [i, p] of pondBrink().entries()) {
    const back = i % 4 === 3, reach = r(), size = r(), kind = r(), turn = r() * 6.28, tint = .3 + .7 * r(), slip = r() - .5;
    if (i % 4 === 1) continue;
    // The dam's foot is kept clear, so there the growth stands a step back from the lip.
    // Where the water has come up over the bank the reeds stand in it.
    const deep = back ? inletAt(p.x + p.out.x * p.lip, p.z + p.out.z * p.lip) : 0;
    let far = back ? p.lip + (deep > MOUTH ? .1 + .8 * deep * reach : .3 + 1.5 * reach * reach) : .1 + (p.lip + .05) * reach, x = 0, z = 0;
    const side = .3 * slip, aim = () => { x = p.x + p.out.x * far - p.out.z * side; z = p.z + p.out.z * far + p.out.x * side; };
    for (aim(); far < 2.6 && !clear(places, x, z); aim()) far += .2 + .2 * size;
    if (x < west || x >= west + PLOT || z < north || z >= north + PLOT) continue;
    // Thick here and open there: a clump is some three metres along the bank.
    const thick = patchAt(x, z, 3.1, 877) + .16 * (kind - .5), middle = THREE.MathUtils.smoothstep(thick, .34, .66);
    if (thick < (deep > MOUTH ? .2 : back ? .33 : .29) || inTroutPond(x, z, .04) || bushEdge(x, z) > 0 || !clear(places, x, z)) continue;
    if (out.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < .045)) continue;
    const y = nearGroundAt(x, z), flag = patchAt(x, z, 5.2, 214);
    const wades = deep > MOUTH && far < p.lip + deep;
    const front: Spray = wades ? kind < .3 ? 'cattail' : kind < .62 ? 'rush' : 'sedge' : back ? kind < .5 ? 'grass' : kind < .84 ? 'sedge' : 'oats'
      : middle > .86 && kind > .84 ? 'cattail' : flag > .62 && kind < .5 ? 'iris' : kind < .72 ? 'sedge' : 'rush';
    const height = back && !wades ? .2 + .2 * size : front === 'cattail' ? 1 + .45 * size : (.34 + .3 * size) * (.72 + .55 * middle) * (front === 'rush' ? 1.35 : 1);
    out.push({ x, z, y, front, back: back && !wades ? 'grass' : 'sedge', turn, tint, bush: false, height,
      width: front === 'cattail' ? .75 : height * .7 + .38 });
  }
  shallows(out, places, west, north);
}

// How many metres past its lip the pond reaches up its bank at this spot. The
// same sums as inlet() in b2/ground-marks.js, which paints the water there.
export function inletAt(x: number, z: number): number {
  return 1.7 * THREE.MathUtils.smoothstep(Math.sin(1.17 * x + .52 * z + 1.6 * Math.sin(.71 * z - .43 * x)) + .7 * Math.sin(1.9 * z - 1.3 * x + 1), -.1, 1.4);
}

// The water pales over silt along the brink, in shoals of a few metres that
// run into one another. Each is rooted on the lip and lies out on the water.
const WATER = .075;
function shallows(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(31847), brink = pondBrink();
  const dry = (x: number, z: number) => !inTroutPond(x, z, .04) && clear(places, x, z);
  const here = (x: number, z: number) => x >= west && x < west + PLOT && z >= north && z < north + PLOT;
  const corner = brink.map((p, i) => {
    const q = brink[Math.max(0, i - 1)];
    return Math.hypot(p.x - q.x, p.z - q.z) < 1 && p.out.x * q.out.x + p.out.z * q.out.z < .8;
  });
  const apart = brink.map((p, i) => i > 0 && Math.hypot(p.x - brink[i - 1].x, p.z - brink[i - 1].z) > 1);
  const mouth = brink.map(p => inletAt(p.x + p.out.x * p.lip, p.z + p.out.z * p.lip));
  const lay = (x: number, z: number, far: number, turn: number, width: number, height: number, tint: number, pool?: Root['pool']) => {
    // Past the lip, `far` from its foot, all of it is on the water. In a bend it
    // must not run up on the other bank.
    const c = Math.cos(turn), s = Math.sin(turn), afloat = () => [[0, .84], [.24, .62], [-.24, .62], [.3, .5], [-.3, .5]].every(([u, v]) =>
      v < .8 && v * height < far + .15 || inTroutPond(x + c * u * width + s * v * height, z - s * u * width + c * v * height));
    for (; !afloat() && height > .7; width *= .9) height *= .92;
    if (!afloat()) return 0;
    out.push({ x, z, y: nearGroundAt(x, z), front: 'sedge', back: 'sedge', bush: bushEdge(x, z) > 0, afloat: true, pool, tint, turn, height, width });
    return width;
  };
  let gap = 0, from = 0;
  for (const [i, p] of brink.entries()) {
    const long = r(), wide = r(), tint = .15 + .85 * r(), slip = r() - .5, before = brink[Math.max(0, i - 1)];
    if (corner[i] && (p.out.x - before.out.x) * (p.x - before.x) + (p.out.z - before.out.z) * (p.z - before.z) > 0) {
      // Where the water turns out into the bank its lip runs to a spur. Sedge has filled it.
      const a = p.out.x + before.out.x, b = p.out.z + before.out.z, size = Math.hypot(a, b) || 1;
      for (let k = 0; k < 4; k++) {
        const far = .3 + .3 * k + .15 * r(), side = (r() - .5) * .9, turn = 6.28 * r(), height = .38 + .3 * r();
        const x = p.x + (a * far - b * side) / size, z = p.z + (b * far + a * side) / size;
        if (here(x, z) && dry(x, z) && bushEdge(x, z) <= 0) out.push({ x, z, y: nearGroundAt(x, z), front: k % 2 ? 'sedge' : 'rush', back: 'sedge', bush: false,
          turn, tint, height, width: .4 + .75 * height });
      }
    }
    // Start afresh round the corner, and where one bank stops and the next begins.
    if (corner[i] || apart[i]) gap = 0;
    // Water lies right across the lip at the mouth of an inlet, as wide as it is.
    if (mouth[i] > MOUTH && (corner[i] || apart[i] || !i || mouth[i - 1] <= MOUTH || i - from > 13)) from = i;
    if (mouth[i] > MOUTH && (i - from === 13 || i + 1 === brink.length || corner[i + 1] || apart[i + 1] || mouth[i + 1] <= MOUTH)) {
      const at = brink[(from + i) >> 1], far = at.lip + .1 + .12 * mouth[(from + i) >> 1], x = at.x + at.out.x * far, z = at.z + at.out.z * far;
      if (here(x, z) && dry(x, z)) lay(x, z, far, Math.atan2(-at.out.x, -at.out.z) + .14 * slip, .9 + .25 * (i - from), far + .75 + .4 * long, tint, 'inlet');
    }
    gap -= .25;
    if (gap > 0 || mouth[i] > MOUTH && i - from > 1) continue;
    const far = .2 + .55 * p.lip, x = p.x + p.out.x * far, z = p.z + p.out.z * far;
    if (!here(x, z) || !dry(x, z)) continue;
    // Along the wood the bottom drops away sooner.
    const wood = bushEdge(x, z) > 0;
    gap = .58 * lay(x, z, far, Math.atan2(-p.out.x, -p.out.z) + .24 * slip, 2.3 + 1.1 * wide, (wood ? .95 : 1.15) + .75 * long, tint);
  }
  // Nothing may be rooted by the dam. The shallows run on along the bank there
  // from either side, on a sheet that lies the long way.
  const lip = brink.map(p => ({ x: p.x + p.out.x * (.12 + .5 * p.lip), z: p.z + p.out.z * (.12 + .5 * p.lip) }));
  const shut = lip.map(p => !clear(places, p.x, p.z));
  for (const way of [1, -1]) for (let i = way > 0 ? 0 : brink.length - 1; brink[i + way]; i += way) {
    if (shut[i] || !shut[i + way]) continue;
    let j = i;
    while (Math.abs(j - i) < 12 && brink[j + way] && !apart[Math.max(j, j + way)]) j += way;
    const a = lip[i], b = lip[j], long = Math.hypot(b.x - a.x, b.z - a.z), turn = Math.atan2(b.x - a.x, b.z - a.z);
    if (long < .8 || !here(a.x, a.z) || !dry(a.x, a.z)) continue;
    // The drawing has its bank on the left. A low tint turns it over.
    const left = brink[i].out.x * Math.cos(turn) - brink[i].out.z * Math.sin(turn) < 0;
    out.push({ ...a, y: nearGroundAt(a.x, a.z), front: 'sedge', back: 'sedge', bush: bushEdge(a.x, a.z) > 0, afloat: true, pool: 'margin', tint: left ? .8 : .3, turn, height: long + .3, width: 1.75 });
  }
}
// A bank is under water where inletAt() comes to more than this.
const MOUTH = .35;

// In the open ground between the high canopy and the beach, use loose
// families of young trees with a lower, spreading margin. A separate seed
// and cache keep the existing forest floor and its wildlife hosts stable.
export type Stone = Point & { y: number; radius: number; depth: number; rise: number; turn: number; tint: number; grade: Point };
type Bank = { plants: Root[]; stones: Stone[] };

// Keep the last walkable metres low. Use a taper to avoid a cut strip.
// short ground plants stay untouched and the rest thin in uneven patches.
function openVerge(p: Root, low: Spray): void {
  if (p.height < .9 || p.y < .23) return;
  const gap = -bushEdge(p.x, p.z);
  if (gap > 15 || gap < 0) return;
  const open = THREE.MathUtils.smoothstep(gap, 4, 10 + 5 * patchAt(p.x, p.z, 9, 829));
  if (open === 1) return;
  if (open < .56 && (p.sapling || p.height > 1.8)) {
    p.front = p.back = low;
    p.sapling = false;
    p.height = .49 + p.tint * .39;
  }
  p.height = Math.min(p.height, .49 + p.tint * .39 + open ** 2 * 8);
  p.width = Math.min(p.width, 1 + p.height * .66);
}

// Wind-scoured pockets at the two ends of Whistle Rock's quartz band.
// Keep clear of the gull on the low shelf and the three jars above it.
function whistleRim(path: Clearing, places: Clearing[], west: number, north: number, plants: Root[], stones: Stone[]): void {
  const r = seededRandom(38722);
  const pockets = [
    [2.5, -6.3, .87], [4.1, -7.67, .69], [5.2, 6.4, 1.17], [8.3, 9.4, .76],
    [13.6, 11.7, 1.53], [14.5, 12.9, 1.21], [17.9, -9.8, 1.12],
  ];
  // Hollows further in, where a little soil has blown together.
  for (const [along, across, half, height, front] of [[7.9, 5.9, 1.5, .5, 'juniper'], [9.4, -5.2, .9, .42, 'blueberry'], [11.9, 3.8, .7, .5, 'sweetfern'], [12.8, -4, 1.3, .36, 'blueberry'],
    [15.9, 5.2, 1.9, .74, 'juniper'], [16.6, -6.2, 1.6, .62, 'juniper'], [19.6, 2.4, 1.1, .5, 'sweetfern'], [6.6, -8.6, 1.2, .44, 'juniper']] as [number, number, number, number, Spray][]) {
    const { x, z } = onWay(path, along, across), own = seededRandom(Math.round(97 * along + 31 * across) + 5511);
    heathBed(plants, places, west, north, x, z, bearing(x, z) + 1.57 + .8 * (own() - .5), half, .3 + .42 * half, height, front, own, () => true);
  }
  for (const [along, across, scale] of pockets) {
    for (let k = 0; k < 12; k++) {
      const d = 2 * r() - 1, jitter = (r() - .5) * .93;
      const { x, z } = onWay(path, along + .82 * d + jitter, across + d * 1.06 - jitter);
      const tint = r(), turn = r(), size = r();
      if (x < west || x >= west + PLOT || z < north || z >= north + PLOT) continue;
      const y = nearGroundAt(x, z);
      if (y < .095 || !clear(places, x, z, .67)) continue;
      const radius = .09 + .14 * size;
      const grade = {
        x: (nearGroundAt(x + radius,z) - nearGroundAt(x - radius,z)) / (2 * radius),
        z: (nearGroundAt(x,z + radius) - nearGroundAt(x,z - radius)) / (2 * radius),
      };
      if (k % 3 === 0) {
        const flake = { x, z, y, tint, radius, grade, depth: radius * .58, turn: 2.05 + .63 * turn, rise: .024 };
        if (seated(flake, false)) stones.push(flake);
      } else {
        const height = scale * (.67 + .42 * size) * (1 - .67 * Math.abs(d));
        // Wind clips the seaward flowers low. Only a few taller heads
        // of fireweed and goldenrod survive up on the two shoulders.
        const front = along > 10 && k % 3 === 1 ? across > 0 ? 'fireweed' : 'goldenrod'
          : k % 3 === 1 ? 'oats' : y < .32 ? 'sedge' : 'bell';
        const plant: Root = { x, z, y, tint, height, width: .34 + .58 * height, turn: turn * 6.28,
          front, back: 'grass', bush: false, matSlope: grade };
        if (fitsBank(plant, grade, .029)) plants.push(plant);
      }
    }
  }
}

export function bankPlot(col: number, row: number): Bank {
  const west = col * PLOT, north = row * PLOT;
  const places = nearbyClearings(west, north);
  const r = seededRandom(Math.imul(col + 571, 92837111) ^ Math.imul(row - 83, 689287499));
  const plants: Root[] = [], stones: Stone[] = [];
  for (let i = 0; i < 16; i++) {
    const x = west + (i % 4 + r()) * 5, z = north + (Math.floor(i / 4) + r()) * 5;
    const gap = shoreGap(x, z);
    // A few banks have no walkable strip. Dress the waterline there
    // too, without doubling the taller thicket already on the slope.
    if (gap < -1.4 || (gap >= 5 && bushEdge(x, z) > 0)) continue;
    const y = nearGroundAt(x, z);
    if (y < -.17 || !clear(places, x, z, 1.35)) continue;
    const place = nearest(places, x, z);
    const habitat = place?.habitat;
    const rock = habitat === 'bare', cold = habitat === 'granite' || habitat === 'ridge';
    const shingle = habitat === 'gravel';
    const wet = habitat === 'marsh' || (!place && isMarsh(COUNTRY, x, z)), burn = habitat === 'burn';
    const beach = gap < 5 || y < .36;
    // Broad washes cross plot seams. Keep bays, meadow openings and a
    // few long stretches of exposed sand between the groups.
    const growth = patchAt(x, z, 14, 493);
    const roll = r();
    if (growth < .36 && roll < .82) continue;
    const angle = beach
      ? Math.atan2(gap - shoreGap(x + 1, z), shoreGap(x, z + 1) - gap) + (r() - .5) * .46
      : r() * Math.PI;
    const c = Math.cos(angle), s = Math.sin(angle);
    const ledge = !wet && roll < (rock ? .63 : cold ? .48 : shingle ? .33 : beach ? .27 : .09);
    if (ledge && y >= -.08) {
      const radius = (rock || cold ? 1.8 : 1.23) * (.54 + r() * .64);
      // Walkers use the ground mesh for their footing. Keep scattered
      // chips sole-high and put the taller rock faces beyond the verge.
      const tint = r();
      for (let j = 0; j < 3; j++) {
        const d = j ? (j === 1 ? -1 : 1) * radius * (.77 + r() * .72) : 0;
        const a = x + c * d, b = z + s * d;
        const size = Math.min(.24, radius * .15) * (j ? .36 + r() * .46 : 1);
        const high = nearGroundAt(a, b);
        if (high < -.08 || !clear(places, a, b, size)) continue;
        const grade = {
          x: (nearGroundAt(a + size, b) - nearGroundAt(a - size, b)) / (size * 2),
          z: (nearGroundAt(a, b + size) - nearGroundAt(a, b - size)) / (size * 2),
        };
        const chip = { grade, x: a, z: b, y: high, radius: size, depth: size * (.42 + .43 * r()),
          rise: Math.min(.026, size * (.16 + .13 * r())),
          turn: angle + (r() - .5) * .57, tint: .74 * tint + .26 * r() };
        if (seated(chip, false)) stones.push(chip);
      }
    }
    const tall = !rock && !beach && !ledge && growth > (shingle ? .54 : .43) && roll > .25;
    const wetFeet = !rock && (wet || y < .29);
    const grove = habitat === 'birch' || habitat === 'orchard';
    const kind = r();
    // Up on a wet meadow no two companies are alike: willow in one, alder or osier in the
    // next, some no higher than a chest, and every fourth is a bed of rush and sedge.
    // Nearer the lake the willows close up into one belt.
    const meadow = habitat === 'marsh' && y > .45 && gap > 24, reedy = meadow && kind > .74, grown = meadow ? .5 + .62 * fract(7.3 * kind) : 1;
    const leader: Spray = burn && kind < .68 ? 'snag'
      : meadow ? kind < .24 ? 'willow' : kind < .42 ? 'alder' : kind < .6 ? 'osier' : 'dogwood' : wet ? kind < .51 ? 'willow' : 'dogwood'
      : !cold && kind < (grove ? .72 : .23) ? 'coppice'
      : kind > .69 ? 'cedar' : 'spruce';
    const shrub: Spray = rock ? 'juniper' : wetFeet ? y > .45 ? !meadow || kind < .24 ? 'willow' : kind < .42 ? 'sweetfern' : kind < .6 ? 'osier' : reedy ? 'rush' : 'sweetfern' : kind < .55 ? 'cattail' : 'rush'
      : burn || shingle ? 'sumac' : cold ? 'juniper' : kind < .45 ? 'dogwood' : 'alder';
    const low: Spray = rock ? 'lichen' : wetFeet ? 'sedge' : beach ? 'oats' : cold ? 'bracken' : 'fern';
    const accent = rock ? 'bell' : wetFeet ? kind < .24 ? 'iris' : meadow && kind < .44 ? 'goldenrod' : meadow && kind < .56 ? 'fireweed' : kind < .4 ? 'rush' : 'sedge' : burn ? 'fireweed' : bloom(place, x, z);
    const size = (wet ? 3.6 : shingle ? 4.5 : 6.7) * (.69 + r() * .54);
    const count = tall ? 7 : ledge ? 4 : 5;
    for (let k = 0; k < count; k++) {
      const offset = k || ledge ? (ledge ? 1.15 : .34) + r() * (tall ? 3.9 : 2.3) : 0;
      const d = k % 2 ? offset : -offset;
      const across = k ? (r() - .5) * (tall ? 4 : 2) : 0;
      const a = x + d * c - across * s, b = z + d * s + across * c;
      const high = nearGroundAt(a, b);
      if (high < (wetFeet ? -.18 : .03) || (bushEdge(a, b) > 0 && shoreGap(a, b) >= 5)) continue;
      const young = tall && !reedy && k < 3 && high > .28 && bushEdge(a, b) <= 0;
      const passedBy = habitat === 'marsh' && y > .45 && (place && lane(place, a, b) < 9 || bushEdge(a, b) > -12);
      // One flag to a clump is enough. The rest of it is leaves.
      const front = young ? (k && r() < .35 ? shrub : passedBy && leader === 'alder' ? 'dogwood' : leader)
        : k < 2 ? shrub : k % 2 ? low : accent === 'iris' && k > 2 ? 'rush' : accent === 'fireweed' && k > 4 ? 'sedge' : accent;
      // Where people pass and along the edge of the woods nothing stands over them.
      const h = young ? Math.min(passedBy ? front === 'alder' || front === 'dogwood' ? 1.1 : 1.5 + .7 * fract(5.1 * kind) : meadow ? front === 'alder' ? 2 : 3 : 99, grown * size) * (k ? .43 + r() * .37 : 1)
        : k < 2 ? (rock ? .49 : reedy ? 1.05 : meadow ? 1.3 * grown + .2 : wetFeet ? 1.92 : 1.72) * (.76 + r() * .56)
        : front === 'iris' ? .4 + .62 * kind / .24 * r() : meadow && (front === 'goldenrod' || front === 'fireweed') ? .5 + .4 * r() : (rock ? .29 : .71) + .46 * r();
      const w = young ? Math.min(4.7, h * (.57 + .25 * r())) : (front === 'iris' ? .34 : meadow && (front === 'goldenrod' || front === 'fireweed') ? .3 : .83) + h * (.74 + r() * .55);
      if (!clear(places, a, b, young ? 2.3 + w * .62 : .68 * w)) continue;
      const plant = root(a, b, high, front, young ? front : low, h, w, r);
      plant.sapling = young;
      openVerge(plant, low);
      // The wider bank pass shares the same exposed rock as the
      // near plant plots. Narrow its fan at a steep face too.
      if ((cold || rock) && !ridgeGrowth(plant)) continue;
      plants.push(plant);
    }
  }
  troutBank(plants, places);
  strayFerns(plants, places);
  tussocks(plants, places, .24);
  carrs(plants, places, west, north);
  strawBeds(plants, places, west, north);
  const drying = places.find(p => p.id === 'dam_crest');
  if (drying) {
    bareSlabs(plants, drying);
    // Frost-split rubble lies along a joint, never across open rock.
    stones.splice(0, stones.length, ...stones.filter(q => {
      const at = q.y > .4 && bushEdge(q.x, q.z) < -2.4 ? onSlab(drying, q.x, q.z) : undefined;
      return !at || Math.min(Math.abs(at.gap), at.spur) < .8 || Math.abs(at.bed) < .5;
    }));
  }
  const whistle = places.find(p => p.id === 'whistle_rock');
  if (whistle && lane(whistle, west + PLOT / 2, north + PLOT / 2) < 30)
    whistleRim(whistle, places, west, north, plants, stones);
  const summit = places.find(p => p.id === 'the_beacon');
  if (summit) gatherUp(plants, summit, places, west, north);
  if (places.some(p => p.id === 'heron_marsh')) mingled(plants);
  for (const p of plants) stature(p, places);
  swales(plants, places, west, north);
  return { plants: plants.filter(offRoost), stones };
}

// Round a pond the brush is mixed. Two shrubs of a kind side by side are the same green
// mound twice, so the second one is something else, of another height, and where they
// stand foot to foot one gives way to sedge and lets the ground show.
const WETLAND: readonly Spray[] = ['alder', 'dogwood', 'willow', 'osier', 'sweetfern'];
function mingled(roots: Root[]): void {
  const seen: Root[] = [];
  for (const p of roots) {
    if (p.bush || p.slope || p.bank || p.swale || p.height < .55 || p.height > 2.4 || !WETLAND.includes(p.front) || !inTroutPond(p.x, p.z, 18)) continue;
    let same = 99, close = 99, taken = 0;
    for (const q of seen) {
      const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d > 9) continue;
      close = Math.min(close, d);
      if (q.front === p.front) same = Math.min(same, d);
      taken |= 1 << WETLAND.indexOf(q.front);
    }
    if (close < 9) {
      const roll = fract(13.7 * p.tint + .37 * p.turn);
      if (close < 2.4 && roll < .62) {
        p.front = roll < .3 ? 'sedge' : roll < .42 ? 'rush' : roll < .52 ? 'goldenrod' : 'fireweed';
        p.back = 'sedge';
        p.height = Math.min(p.height, .42 + .5 * roll);
        p.width = Math.min(p.width, .4 + .8 * p.height);
        p.sapling = false;
        continue;
      }
      // One that nobody near it is yet.
      if (same < 9) for (let k = 0; k < WETLAND.length; k++) {
        const i = (Math.floor(roll * WETLAND.length) + k) % WETLAND.length;
        if (taken & 1 << i) continue;
        p.front = WETLAND[i];
        break;
      }
      const lift = .58 + .52 * fract(5.3 * roll);
      p.height *= lift;
      p.width *= .72 + .28 * fract(8.9 * roll);
      if (p.sapling) p.back = p.front;
    }
    seen.push(p);
  }
}

// Past thirty metres a tuft is a speck, and an open meadow turns into bare stripes. Beds
// of sedge, straw, gale and bloom lie over it out there, each of them one root. They
// keep to the same open ground, clear of the ways, and to companies with bare turf between.
const SWALE_NEAR = 22;
const SWALES: Partial<Record<Clearing['habitat'], readonly [Spray, Spray, Spray, Spray]>> = {
  marsh: ['sedge', 'oats', 'sweetfern', 'goldenrod'], orchard: ['oats', 'goldenrod', 'sweetfern', 'goldenrod'], birch: ['goldenrod', 'sedge', 'sweetfern', 'oats'],
  knoll: ['oats', 'sweetfern', 'goldenrod', 'oats'], burn: ['oats', 'sweetfern', 'goldenrod', 'oats'], gravel: ['oats', 'sweetfern', 'oats', 'goldenrod'],
};
function swales(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west + 2927, 15731) ^ Math.imul(north - 1499, 27644437));
  for (let i = 0; i < 64; i++) {
    const x = west + (i % 8 + r()) * PLOT / 8, z = north + (Math.floor(i / 8) + r()) * PLOT / 8, size = r(), kind = r(), tint = r(), turn = 6.2832 * r();
    const place = nearest(places, x, z), sorts = place && SWALES[place.habitat], y = nearGroundAt(x, z);
    if (!sorts || y < .4 || shoreGap(x, z) < 9 || shoreGap(x, z) > 150) continue;
    // They crowd in on both sides of a way, or it lies there like a mown strip.
    const aside = lane(place, x, z), thick = .55 * patchAt(x, z, 15, 6211) + .45 * patchAt(x, z, 5.5, 1277) + .26 * Math.max(0, 1 - Math.abs(aside - 3.6) / 4.4) + .07 * Math.min(1, Math.max(0, (shoreGap(x, z) - 34) / 20));
    if (thick < .42 + .1 * size) continue;
    // A bed by a way is only as wide as the room there.
    const width = Math.min(1.7 + (aside < 6 ? 1.7 : 3.2) * size * Math.min(1, 2.4 * (thick - .25)), (aside - 1.86) / .66, (trailDistance(COUNTRY, x, z) - 2.62) / .66), front = sorts[Math.floor(4 * Math.min(.999, Math.max(0, 1.7 * (patchAt(x, z, 12, 3469) - .5) + .5 + .3 * (kind - .5))))];
    if (bushEdge(x, z) > -.5 * width || width < 1.1 || !clear(places, x, z, .66 * width) || bodyBlocked(x, z, .3 * width)) continue;
    if (out.some(p => p.swale && (p.x - x) ** 2 + (p.z - z) ** 2 < 2.2 + .3 * width * width)) continue;
    const grade = { x: (nearGroundAt(x + 1.3, z) - nearGroundAt(x - 1.3, z)) / 2.6, z: (nearGroundAt(x, z + 1.3) - nearGroundAt(x, z - 1.3)) / 2.6 };
    if (Math.hypot(grade.x, grade.z) > .62) continue;
    out.push({ x, z, y, front, back: front === 'sweetfern' ? 'sedge' : front === 'oats' ? 'grass' : front, turn, tint, bush: false, height: 1.45 + 1.45 * fract(7.7 * kind + 3.1 * size) * (.6 + .5 * size), width, sapling: true, swale: true, matSlope: grade });
  }
}

// Up the long slope behind a marsh the turf is broken by brush. Willow, alder and gale
// stand there in ragged companies, high at the heart, with a few strays below them and
// long bare stretches between. From the lake they are what one sees of that slope.
function carrs(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west + 1787, 10007) ^ Math.imul(north - 613, 24007));
  for (let i = 0; i < 16; i++) {
    const x = west + (i % 4 + r()) * PLOT / 4, z = north + (Math.floor(i / 4) + r()) * PLOT / 4, size = r(), kind = r(), way = 6.2832 * r();
    const gap = shoreGap(x, z);
    const place = nearest(places, x, z), aside = place ? lane(place, x, z) : 99;
    // Beside the way and along the edge of the woods it keeps to the knee, and there is more of it.
    const low = bushEdge(x, z) > -10 || aside < 5.5;
    if (gap < 46 || gap > 125 || patchAt(x, z, 13, 5519) < (low ? .34 : .42) || patchAt(x, z, 5, 881) < (low ? .31 : .4) || place?.habitat !== 'marsh') continue;
    // Here and there red dogwood or osier has got its head up all the same.
    const head = low && kind > .7 && aside > 4;
    const count = Math.round((2 + Math.floor(8 * size * size + 2 * r())) * (low ? 1.9 : 1)), reach = .8 + 2.9 * size;
    for (let k = 0; k < count; k++) {
      const far = k ? reach * Math.sqrt(r()) * (r() < .16 ? 1.8 : 1) : 0, turn = 6.2832 * r(), u = 1.5 * far * Math.cos(turn), v = .8 * far * Math.sin(turn), leaf = r(), tint = r();
      const a = x + u * Math.cos(way) - v * Math.sin(way), b = z + u * Math.sin(way) + v * Math.cos(way), y = nearGroundAt(a, b), heart = Math.max(0, 1 - far / reach);
      const height = (.7 + 1.15 * size * heart + .5 * leaf) * (.8 + .35 * tint) * (low ? head ? .8 : .5 : aside < 14 ? .64 : 1), width = height * (.95 + .5 * leaf) + .2;
      if (a < west || a >= west + PLOT || b < north || b >= north + PLOT || y < 1.4 || bushEdge(a, b) > -1 || !clear(places, a, b, .7 * width) || bodyBlocked(a, b, .4)) continue;
      if (out.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < (low && !head ? .22 : .5))) continue;
      // Each clump is of one kind, with a stranger or two in it.
      const own: Spray = head ? kind < .87 ? 'dogwood' : 'willow' : low ? kind < .5 ? 'sweetfern' : kind < .75 ? 'blueberry' : 'osier' : kind < .3 ? 'willow' : kind < .56 ? 'alder' : kind < .76 ? 'osier' : kind < .9 ? 'sweetfern' : 'dogwood';
      const front: Spray = leaf < (low ? .56 : .76) ? own : low ? leaf < .69 ? 'fern' : leaf < .8 ? size < .4 ? 'goldenrod' : size < .7 ? 'bell' : 'fireweed' : leaf < .93 ? 'sedge' : 'grass' : leaf < .84 ? 'willow' : leaf < .93 ? 'alder' : 'osier';
      const lift = front === 'fern' ? .62 : 1;
      out.push({ x: a, z: b, y, front, back: low ? 'sedge' : front, turn: 6.2832 * tint, tint, bush: false, height: lift * height, width: lift * width, sapling: !low });
    }
  }
}

function offRoost(p: Root): boolean {
  if (p.bush || !GULL_LEDGES.length || Math.abs(GULL_LEDGES[0].x - p.x) > 25) return true;
  const clearance = .87 + .61 * p.width;
  return !GULL_LEDGES.some(q => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < clearance ** 2);
}

function nearbyClearings(west: number, north: number): Clearing[] {
  return CLEARINGS.filter((p) => west > p.west - 108 && west < p.east + 88 && north > p.north - 108 && north < p.south + 88);
}

// On the steep switchbacks, broken bands of juniper and bracken
// anchor the path against the hill. An independent seed for each clump
// keeps both sides of a plot seam in agreement.
function trailBanks(out: Root[], places: Clearing[], west: number, north: number): void {
  for (const p of places) {
    if (!p.tended || p.east < west - 6 || p.north > north + PLOT + 6 || p.south < north - 6 || p.west > west + PLOT + 6) continue;
    for (let i = 8; i < p.trackLength - 4; i += 2) for (const sign of [-1, 1]) {
      const r = seededRandom((p.length * 7919 | 0) ^ Math.imul(i * sign, 16363));
      const offset = 2.02 + r() * 1.23;
      const centre = onWay(p, i, offset * sign);
      if (centre.x < west - 2 || centre.x > west + PLOT + 2 || centre.z < north - 2 || centre.z > north + PLOT + 2) continue;
      const moist = patchAt(centre.x, centre.z, 7, 1001);
      if (moist < .28) continue;
      for (let j = 0; j < 6; j++) {
        const x = centre.x + (r() - .5) * 2.5, z = centre.z + (r() - .5) * 2.5;
        const seed = r() * 65535 | 0;
        if (x < west || x >= west + PLOT || z < north || z >= north + PLOT || bushEdge(x, z) > 0 || !clear(places, x, z)) continue;
        const y = nearGroundAt(x, z);
        if (y < 1.05) continue;
        const dx = nearGroundAt(x + .5, z) - nearGroundAt(x - .5, z);
        const dz = nearGroundAt(x, z + .5) - nearGroundAt(x, z - .5);
        if (dx * dx + dz * dz < .118 || out.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < .13)) continue;
        const draw = seededRandom(seed);
        const shade = draw();
        const back = moist < .47 ? 'lichen' : shade < .41 ? 'sweetfern' : 'grass';
        const front = shade < .15 ? 'juniper' : shade < .33 ? 'sweetfern' : shade < .48 ? 'bell'
          : shade < .6 ? 'trillium' : shade < .7 ? 'fireweed' : shade < .82 ? 'bracken' : 'dogwood';
        const reach = front === 'dogwood' ? 1.38 : front === 'trillium' ? .49 : .86;
        const plant = root(x, z, y, front, back, reach * (.47 + .76 * moist), .47 + .67 * draw(), draw);
        plant.bank = { x: dx, z: dz };
        out.push(plant);
      }
    }
  }
}

// A ledge has thin soil. Leave pale seams bare between damp pockets
// of bracken. In the dry patches a smaller plant follows the rock.
function ridgeGrowth(p: Root): boolean {
  const x = p.x, z = p.z;
  if (p.y < 1.4 || p.slope) return true;
  if (p.bush) {
    // Keep the barrier around the walkable stone. Beyond it, leave
    // steep stretches open between sheltered clusters of shrubs.
    // The last tall stem within three metres marks the walking limit.
    if (bushEdge(x, z) <= 3.2) return true;
    const dx = nearGroundAt(x + .5, z) - nearGroundAt(x - .5, z);
    const dz = nearGroundAt(x, z + .5) - nearGroundAt(x, z - .5);
    const grade = Math.hypot(dx, dz);
    if (grade <= .71) return true;
    const pocket = patchAt(x, z, 5.2, 127);
    if (grade > .93 + .56 * pocket || pocket < .38) return false;
    p.width *= .84;
    p.height *= .77;
    return true;
  }
  if (p.bank) {
    const grade = Math.hypot(p.bank.x, p.bank.z);
    // A whole flower head seen along a steep slope projects like a
    // shelf. Leave low patches of lichen clinging to the rock instead.
    if (grade > .83) {
      p.front = p.back = 'lichen';
      p.width *= .85;
      p.height = .09 + .08 * p.tint;
    }
    return true;
  }
  const dx = nearGroundAt(x + .5, z) - nearGroundAt(x - .5, z);
  const dz = nearGroundAt(x, z + .5) - nearGroundAt(x, z - .5);
  const grade = Math.hypot(dx, dz);
  // A sprout can take hold on a ledge, but a run of upright trees
  // halfway up bare granite hides the shape of the cliff.
  if (p.sapling) {
    if (grade < .57) return true;
    if (grade > 1.14) return false;
    p.front = p.tint < .45 ? 'sweetfern' : 'juniper';
    p.back = 'lichen';
    p.height = .33 + .22 * p.tint;
    p.width = .71 + .33 * p.tint;
    p.sapling = false;
  }
  if (grade < .22) return true;
  const damp = patchAt(x, z, 4.8, 721) + .15 * (p.tint - .5) - .14 * grade;
  if (damp < .18) return false;
  if (grade > .87) {
    // The shaded cuts are too steep for a flat rosette of flowers.
    // Let lichen spread across the face, aligned with its slope.
    p.front = p.back = 'lichen';
    p.matSlope = { x: dx, z: dz };
    p.width = .39 + .36 * damp;
    p.height = .12 + .09 * p.tint;
  } else if (damp < .39) {
    p.front = p.tint < .33 ? 'lichen' : p.tint < .62 ? 'oats' : p.tint < .83 ? 'trillium' : 'bell';
    p.back = p.front === 'lichen' ? 'lichen' : 'grass';
    p.height = Math.min(p.height, p.front === 'lichen' ? .14 : .28 + .16 * p.tint);
    p.width = Math.min(p.width, .42 + .36 * damp);
  } else if (p.front === 'fern' || p.front === 'bracken' || p.front === 'juniper') {
    p.front = p.tint < .32 ? 'sweetfern' : p.tint < .6 ? 'juniper' : 'bracken';
    p.back = damp > .52 ? 'fern' : 'grass';
    p.height *= .61 + .48 * damp;
    p.width = Math.min(1.25, p.width * (.57 + .31 * p.tint));
    if (p.tint > .63) p.front = damp > .48 ? 'fireweed' : 'dogwood';
  }
  return true;
}

// Check the six bottom corners and six intermediate points on the
// enclosing ellipse. The shader sinks each base by twice the rise.
function seated(p: Stone, shelf: boolean, lift = p.rise): boolean {
  const c = Math.cos(p.turn), s = Math.sin(p.turn);
  for (let i = 0; i < 12; i++) {
    const a = p.radius * Math.cos(i * Math.PI / 6), b = p.depth * Math.sin(i * Math.PI / 6);
    const dx = c * a - s * b, dz = s * a + c * b;
    const above = p.y + p.grade.x * dx + p.grade.z * dz - nearGroundAt(p.x + dx, p.z + dz);
    if (above > lift || (shelf && bushEdge(p.x + dx, p.z + dz) < .35)) return false;
  }
  return true;
}

// Portage planting uses the drawn path instead of the coarser, wider
// margin of the wild forest. Keep all the other exclusions and soil tests.
export function carryPlot(col: number, row: number, plants: Root[], stones: Stone[]): void {
  carryVerge(col * PLOT, row * PLOT, PLOT, plants, stones, { nearbyClearings, offSite, fitsBank, seated });
}

// Chips weather out of the cliff wherever the trail is steep. Keep
// their exposed face below sole height, as with the beach shingle.
export function trailChips(col: number, row: number, plants: Root[]): Stone[] {
  const places = nearbyClearings(col * PLOT, row * PLOT);
  const stones: Stone[] = [];
  for (const p of plants) {
    if (!p.bank || p.tint < .41) continue;
    const r = seededRandom((p.tint * 1e6) | 0);
    const turn = Math.atan2(-p.bank.x, p.bank.z);
    const c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0; i < 3; i++) {
      const along = (i - 1) * .39, down = .21 + r() * .26;
      const x = p.x + along * c + s * down, z = p.z + along * s - c * down;
      const radius = i === 1 ? .234 : .147 + .029 * r();
      if (!clear(places, x, z, radius) || bushEdge(x, z) > 0) continue;
      const depth = radius * (.47 + .31 * r());
      // Keep the rock flush with its own triangle. A neighbouring root
      // may lie over a fold, even when only a few cm away.
      const grade = {
        x: (nearGroundAt(x + radius, z) - nearGroundAt(x - radius, z)) / (2 * radius),
        z: (nearGroundAt(x, z + radius) - nearGroundAt(x, z - radius)) / (2 * radius),
      };
      const chip = { x, z, y: nearGroundAt(x, z), radius, depth, rise: .021,
        turn: turn + (r() - .5) * .31, tint: .11 + .57 * r(), grade };
      if (seated(chip, false, .003)) stones.push(chip);
    }
  }
  return stones;
}

// The outer roots follow the real ends of the walking band, including
// portage bends. Embed fractured shelves under them, leaving the exposed
// ends free for brush and dead limbs. The long axis follows the contour.
export function forestShelves(col: number, row: number, plants: Root[]): Stone[] {
  const places = nearbyClearings(col * PLOT, row * PLOT);
  const stones: Stone[] = [];
  const plot = seededRandom(Math.imul(col + 357, 92837111) ^ Math.imul(row - 607, 689287499));
  for (const p of plants) {
    if (!p.slope || p.y < .42) continue;
    const habitat = nearest(places, p.x, p.z)?.habitat;
    const cliff = habitat === 'ridge' || habitat === 'granite' || habitat === 'bare';
    const marsh = habitat === 'marsh' || !habitat && isMarsh(COUNTRY, p.x, p.z);
    const bluff = patchAt(p.x, p.z, 8, 941);
    const broken = cliff ? .23 : habitat === 'burn' ? .62 : marsh ? .72 : .4;
    if (bluff + .29 * (plot() - .5) < broken) continue;
    const r = plot;
    const nx = bushEdge(p.x + .5, p.z) - bushEdge(p.x - .5, p.z);
    const nz = bushEdge(p.x, p.z + .5) - bushEdge(p.x, p.z - .5);
    if (nx * nx + nz * nz < .03) continue;
    const turn = Math.atan2(-nx, nz) + (r() - .5) * .55;
    const c = Math.cos(turn), s = Math.sin(turn);
    const tint = (cliff ? .07 : .22) + .56 * r();
    // On the exposed headlands a high shoulder stands over the shelf,
    // with smaller fractured stones interleaved along the same strike.
    const head = cliff && bluff + .37 * p.tint > .71;
    const radius = (.85 + .71 * r()) * (head ? 1.31 : 1);
    const embedded = .27 + r() * .5;
    const depth = radius * (.39 + r() * .16);
    // Stone emerges in broken seams, leaving stretches of low rubble
    // between the high shoulders. Vary the profile without moving a root.
    const bed = .47 + .27*Math.sin(.28*p.x - .39*p.z) + .23*Math.sin(.37*p.x + .14*p.z);
    const exposure = Math.min(1, Math.max(0, (bed + .17*p.tint - .31) * 2.27));
    const rise = Math.min(radius * 1.18, (head ? 1.78 : cliff ? 1.21 : .94) * (.47 + .67 * r()))
      * (.32 + .68 * exposure);
    // A second shard juts out below the darker overhang. Check against
    // bushEdge again after each displacement, especially on concave bends.
    for (let j = 0; j < (head ? 3 : 2); j++) {
      // A low splinter on the downhill cheek catches the light below
      // the highest shoulders. Draw it from the same seed as the slab.
      const toe = j === 2;
      const along = toe ? (p.tint - .5) * radius : j ? (r() - .5) * 1.94 * radius : 0;
      const across = toe ? embedded - depth * .77 : j ? embedded - depth * .9 : embedded;
      const x = p.x + along * c - across * s, z = p.z + along * s + across * c;
      const size = toe ? radius * .53 : j ? radius * (.34 + .47 * r()) : radius;
      const width = toe ? depth * .51 : j ? depth * .55 : depth;
      if (bushEdge(x, z) < .32 || !clear(places, x, z, size)) continue;
      const y = nearGroundAt(x, z);
      if (y < .23) continue;
      const grade = {
        x: (nearGroundAt(x + size, z) - nearGroundAt(x - size, z)) / (2 * size),
        z: (nearGroundAt(x, z + size) - nearGroundAt(x, z - size)) / (2 * size),
      };
      const height = toe ? rise * .46 : j ? rise * (.3 + .33 * r()) : rise;
      const slab = { x, y, z, grade, turn: turn + (toe ? .37 : j && cliff ? .67 * (p.tint - .5) : 0),
        radius: size, depth: width, rise: height, tint: tint + .12 * j };
      // Leave the main blowdowns and their forks exposed. Keep the
      // draws above in sequence so neighbouring outcrops stay put.
      if (p.front === 'windfall' && (!head || j > 0)) continue;
      if (seated(slab, true)) stones.push(slab);
    }
  }
  // Where two fans of scree overlap, the larger stone wins. Close
  // twins otherwise leave only a triangular sliver of the smaller face.
  return stones.filter(p => !stones.some(q => q.radius > p.radius &&
    (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < (.48 * (p.depth + q.depth)) ** 2));
}

// Fresh growth catches between the elbows of old wood. Let one patch
// run across several logs, broken by low fronds at the edges.
function thickets(out: Root[], places: Clearing[], west: number, north: number): void {
  for (const p of out) {
    if (!p.slope) continue;
    const patch = patchAt(p.x, p.z, 5.7, 1617);
    if (patch + .24 * p.tint < .37) continue;
    const r = seededRandom(Math.floor(p.tint * 413121));
    const along = (r() > .5 ? 1 : -1) * (.36 + .33 * r());
    const x = p.x + along * Math.cos(p.turn) - .21 * Math.sin(p.turn);
    const z = p.z - along * Math.sin(p.turn) - .21 * Math.cos(p.turn);
    if (x < west || x >= west + PLOT || z < north || z >= north + PLOT) continue;
    const depth = bushEdge(x, z);
    if (depth < .43 || !clear(places, x, z, 1.55)) continue;
    const y = nearGroundAt(x, z);
    if (y < .14) continue;
    const kind = r();
    const habitat = nearest(places, x, z)?.habitat;
    const wet = habitat === 'marsh' || y < .47 || !habitat && isMarsh(COUNTRY, x, z);
    if (wet) {
      // Rushes follow the water. A few taller osiers rise out of the swale
      // and let darker stems show through the narrow heads of the reeds.
      const reed = y < .48 || kind < .72;
      const front = reed ? patch > .57 ? 'rush' : 'cattail' : kind < .83 ? 'willow' : 'osier';
      const height = 1.58 + r() * .68 + .91 * patch;
      const plant = root(x, z, y, front, kind < .53 ? 'sedge' : 'iris',
        height, reed ? 1.54 + .69 * r() : 2.25, r, true);
      plant.turn = p.turn + .88 * (r() - .5);
      out.push(plant);
      continue;
    }
    const grove = habitat === 'birch' || habitat === 'orchard';
    let front: Spray;
    if (habitat === 'knoll' && p.tint > .66) front = kind < .62 ? 'sumac' : 'rowan';
    else if (habitat === 'burn' && kind < .78) front = kind < .34 ? 'fireweed' : 'sumac';
    else if (grove && kind < .64) front = habitat === 'birch' ? 'dogwood' : 'sumac';
    else if (patch > .59) front = kind < .47 ? 'rowan' : 'witchhazel';
    else front = kind < .33 ? 'sweetfern' : kind < .69 ? 'hobblebush' : 'thorn';
    const back = kind < .52 ? 'bracken' : 'fern';
    const cliff = habitat === 'ridge' || habitat === 'granite' || habitat === 'bare';
    const height = 1.14 + .86 * patch + .71 * r();
    const width = Math.min(2.23, 1.52 + .71 * r(), 1 + 1.24 * depth);
    const shrub = root(x, z, y, front, back, cliff ? height * .61 : height, width, r, true);
    shrub.turn = p.turn + .87 * (r() - .5);
    // A young shoot can reach either side of a fallen trunk. Where a
    // second stem already covers one end, move the shoot into the gap.
    // Keep it on this plot, inside the actual contour and off the path.
    // On thin soils there may only be room behind the log where
    // deeper humus lets a taller shrub grow up between the conifers.
    for (const side of cliff ? [-1, 1, 0] : [-1, 1]) {
      const inward = side ? -.21 : 1.25;
      const u = p.x + side * 1.28 * Math.cos(p.turn) + inward * Math.sin(p.turn);
      const v = p.z - side * 1.28 * Math.sin(p.turn) + inward * Math.cos(p.turn);
      if (u < west || u >= west + PLOT || v < north || v >= north + PLOT) continue;
      const room = bushEdge(u, v);
      if (side ? room < .57 || room > 1.38 : room < 1.5 || room > 2.75) continue;
      if (out.some(q => q.bush && (q.x - u) ** 2 + (q.z - v) ** 2 < 1.09 ** 2)) continue;
      const soil = nearGroundAt(u, v);
      if (soil < .47 || !clear(places, u, v, 1.55)) continue;
      Object.assign(shrub, { x: u, z: v, y: soil, width: Math.min(1 + 1.24 * room, 2.23) });
      if (!side) shrub.height = height;
      break;
    }
    out.push(shrub);
  }
}

// The joints rockJoints() draws in b2/ground-marks.js, in the same metres
// across and along the way. Change both together: plants root in these
// cracks and the beds that open out of them, and out on the slab nowhere
// else. Soil fills the crack up to 1 and spreads out of it up to 2. bed is
// the shader's peatEdge(): metres out from the edge of the peat.
const kink = (t: number) => Math.abs(t - Math.floor(t) - .5) * 4 - 1;
export function jointAt(u: number, v: number): { gap: number; spur: number; soil: number; bed: number } {
  const t = .62 * u + .785 * v;
  const a = .785 * u - .62 * v + .85 * kink(.061 * t + .2) + .32 * kink(.17 * t + .37);
  const m = a / 8.2 + .17 * Math.sin(.39 * a + .7);
  const k = Math.floor(m + .5), slab = Math.floor(m);
  const part = (n: number) => n - Math.floor(n);
  const { clamp, smoothstep } = THREE.MathUtils;
  const b = .36 * u + .93 * v + 5.3 * part(.618 * slab + .13) + .42 * kink(.19 * a + .3);
  const n = b / 9.7 + .15 * Math.sin(.33 * b + 2);
  const j = Math.floor(n + .5);
  const damp = .5 + .42 * Math.sin(.37 * t + 2.4 * k) + .3 * Math.sin(.91 * t - 1.3 * k);
  const gap = (m - k) / (.122 + .0663 * Math.cos(.39 * a + .7));
  const crack = clamp(damp, 0, 1) * (.34 + .66 * smoothstep(Math.abs(u), .8, 2.8));
  const isle = (.5 + .5 * Math.sin(.19 * u + .07 * v + 1.1 + 1.4 * Math.sin(.12 * v - .08 * u + 2)))
    * smoothstep(Math.abs(u), 2.6, 5) * smoothstep(Math.hypot(u - 7.5, v - 34.3), 2.8, 5);
  const pan = Math.min(Math.hypot((u + 3.9) * .84, v - 14.6) - .95, Math.hypot(u + 8.1, (v - 8.6) * .8) - .8)
    + .17 * Math.sin(2.3 * u + 1.1 * v) + .1 * Math.sin(3.1 * v - 2.7 * u);
  const soil = Math.max(1.5 - 1.5 * smoothstep(pan, .3, 1.2),
    crack + smoothstep(damp, .58 - .4 * isle, 1 - .24 * isle) * (.1 + 1.2 * isle));
  const deep = Math.max(0, soil - 1), fill = Math.min(soil, 1);
  return {
    gap, soil,
    spur: Math.abs(n - j) / (.103 + .0495 * Math.cos(.33 * b + 2))
      + (part(.414 * slab + .732 * j) <= .36 ? 9 : 0) + 2.6 * smoothstep(m - slab, .38, .86),
    bed: Math.min(pan, Math.abs(gap - .6 * deep * Math.sin(2.7 * k + 1)) - .05 - .62 * fill * fill
      - deep * (1.7 + .46 * Math.sin(1.13 * u - .62 * v + k) + .2 * Math.sin(.71 * u + 1.87 * v))),
  };
}

// The joint under a point of the apron or of the bare stone that runs on
// toward the trees, or nothing off the rock.
function onSlab(path: Clearing, x: number, z: number): ReturnType<typeof jointAt> | undefined {
  const a = x - path.from.x, b = z - path.from.z;
  const u = a * path.dz - b * path.dx, v = a * path.dx + b * path.dz;
  return Math.hypot((u + 1) * 1.4, v - THREE.MathUtils.clamp(v, 12, 78)) < 40 ? jointAt(u, v) : undefined;
}

// Open granite has no soil. Clear the even scatter off the slabs. The
// reeds at the waterline stay, and so does all that marks the woods and
// their foot.
function bareSlabs(roots: Root[], path: Clearing): void {
  let keep = 0;
  for (const p of roots) {
    if (p.bush || p.slope || p.bank || p.y < .27 || bushEdge(p.x, p.z) > -2.4 || !onSlab(path, p.x, p.z)) roots[keep++] = p;
  }
  roots.length = keep;
}

// Peat collects in the joints and spreads where one opens. An island of
// heath stands knee high at its heart, old juniper and sweet gale over
// blueberry, and thins through bearberry to reindeer moss on the stone. The
// narrow stretches between hold a few tufts, and long runs hold nothing.
// Metres along and across, then height. A few taller shrubs stand up in the
// hearts of the widest beds, well off the walk. Trees stay in the woods.
const HEATH_SHRUBS: [number, number, number, Spray][] = [
  [26.6, 11.4, 1.5, 'sumac'], [25.7, 10.5, 1.1, 'dogwood'], [40.2, -18.2, 1.7, 'alder'], [38.6, -20.1, 1.25, 'sumac'],
  [32.4, -17.6, 1.3, 'dogwood'], [37, 21.2, 1.6, 'alder'], [42.4, 23.8, 1.35, 'sumac'], [47.4, 8, 1.4, 'sumac'],
  [45.6, 7, .95, 'dogwood'], [52.8, -9.4, 1.25, 'dogwood'], [6.4, -24.2, 1.5, 'alder'], [22.4, -5.7, 1.05, 'dogwood'],
  [79.2, 12.6, 1.3, 'sumac'], [90.6, 8.4, 1.25, 'dogwood'], [68.2, 4.9, 1.1, 'sumac'], [66.8, -12.2, 1.2, 'alder'],
  [14.8, -4.2, .78, 'juniper'], [8.5, -8.2, .84, 'juniper'],
];

// Heath keeps company: where the spray and the wind are kept off it stands shoulder
// to shoulder, and then for some strides there is less of it.
const fract = (v: number) => v - Math.floor(v);
const company = (x: number, z: number) => patchAt(x, z, 8.5, 3391);
function crevices(out: Root[], path: Clearing, places: Clearing[], west: number, north: number): void {
  bareSlabs(out, path);
  const r = seededRandom(Math.imul(west + 733, 7919) ^ Math.imul(north - 211, 15731));
  const grown = out.length;
  for (const [along, across, height, front] of HEATH_SHRUBS) {
    const { x, z } = onWay(path, along, across), width = .35 + .8 * height;
    if (x < west || x >= west + PLOT || z < north || z >= north + PLOT || bushEdge(x, z) > -1
      || jointAt(across, along).bed > -.4 || !clear(places, x, z, width)) continue;
    out.push({ x, z, y: nearGroundAt(x, z), front, back: 'sweetfern', height, width, turn: 2.4 * along, tint: along * .618 % 1, bush: false, rock: true });
  }
  const put = (x: number, z: number, front: Spray, back: Spray, height: number, width: number, near: number, room: number) => {
    const tint = r(), turn = r() * Math.PI * 2;
    near *= 1.12 - .36 * Math.min(1, Math.max(0, 3.2 * (company(x, z) - .36)));
    if (bushEdge(x, z) > 0 || !clear(places, x, z, room)) return;
    for (let i = grown; i < out.length; i++) {
      const p = out[i];
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < (near * (p.width + width)) ** 2) return;
    }
    const y = nearGroundAt(x, z);
    // Not every one of them has the same green mat for a foot.
    if (front === 'blueberry' && back === 'bearberry') back = fract(7.31 * tint) < .3 ? 'bearberry' : fract(7.31 * tint) < .55 ? 'lichen' : fract(7.31 * tint) < .8 ? 'grass' : 'sweetfern';
    if (y > .2) out.push({ x, z, y, front, back, height, width, turn, tint, bush: false, rock: true });
  };
  // What is gathered out on the slab stands in the lee of something, and so does the
  // heath: two or three mats at its foot, on the side the wind does not reach.
  for (const gap of path.gaps) {
    if (gap.radius > 1.5 || !onSlab(path, gap.x, gap.z)) continue;
    const own = seededRandom(Math.imul(Math.round(10 * gap.x) + 7, 7477) ^ Math.imul(Math.round(10 * gap.z) - 19, 3571)), lee = 6.2832 * own();
    for (let k = 0; k < 3; k++) {
      const way = lee + (k - 1) * (.9 + .5 * own()), far = gap.radius + .95 + .5 * own();
      leeward(out, places, west, north, gap.x + far * Math.cos(way), gap.z + far * Math.sin(way), .26 + .26 * own() - .06 * Math.abs(k - 1), k === 1 ? 'juniper' : 'blueberry', own);
    }
  }
  for (let i = 0; i < 400; i++) {
    const x = west + (i % 20 + r()), z = north + (Math.floor(i / 20) + r());
    const size = r(), roll = r();
    const at = onSlab(path, x, z);
    // A skirt of the same heath runs out from the foot of the woods in
    // tongues, so the trees never stop along a ruled line.
    const foot = -bushEdge(x, z), tongue = 5.6 * patchAt(x, z, 6, 2207) - 1.2 - foot;
    if (!at || at.bed > -.12 && tongue < 0) continue;
    const deep = Math.max(0, at.soil - 1, Math.min(.5, .3 * tongue)), heart = Math.max(-at.bed, tongue);
    if (!deep && at.soil < .5) continue;
    const s = Math.min(1, .5 * at.soil + .5 * deep) * (.66 + .5 * size);
    const heath = patchAt(x, z, 5.5, 1447) + .3 * (roll - .5);
    if (deep > .25 && heart > .85) {
      if (heath < .43) put(x, z, 'juniper', 'juniper', .6 + .36 * size, 1.2 + .7 * size, .37, 1.4);
      else if (heath < .66) put(x, z, 'blueberry', 'bearberry', .5 + .26 * size, 1.05 + .5 * size, .31, .7);
      else put(x, z, 'sweetfern', 'blueberry', .62 + .36 * size, 1.05 + .5 * size, .36, .9);
    } else if (heath < .4) {
      // One old juniper sprawls over a narrow bed. What creeps about its
      // foot is lower, and no two alike.
      if (!out.some((p, k) => k >= grown && p.front === 'juniper' && Math.hypot(p.x - x, p.z - z) < 3.6))
        // One in four has got its head up and stands as a column.
        put(x, z, 'juniper', 'lichen', (.36 + .4 * s * size) * (roll > .26 ? 1 : 1.75), (1.15 + 1.05 * s) * (roll > .26 ? .7 + .5 * roll : .66), .33, .62 * s);
      else if (roll < .5) put(x, z, 'bearberry', 'lichen', .14 + .16 * size, .75 + .8 * size, .3, .3);
      else put(x, z, roll < .8 ? 'blueberry' : 'sweetfern', 'bearberry', .2 + .3 * size * s, .6 + .7 * size, .3, .4 * s);
    }
    else if (heath < .74) put(x, z, 'blueberry', 'bearberry', (.3 + .26 * s) * (.6 + .95 * size * size), (.85 + .66 * s) * (.62 + .6 * roll), .29, .4 * s);
    else put(x, z, 'bearberry', 'lichen', .2 + .12 * s, .9 + .5 * s, .29, .3);
  }
  for (let i = 0; i < 1024; i++) {
    const x = west + (i % 32 + r()) * .625, z = north + (Math.floor(i / 32) + r()) * .625;
    const size = r(), roll = r();
    const at = onSlab(path, x, z);
    if (!at) continue;
    const deep = Math.max(0, at.soil - 1);
    if (at.bed < (deep ? .5 : 0) && (deep || at.soil > .4)) {
      // Moss and lichen take the outer rim, flowers and grass the seam
      // between it and the shrubs.
      const rim = at.bed > -.3, scree = at.bed > .1;
      if (scree && roll > .3) continue;
      const front: Spray = scree ? roll < .4 ? 'lichen' : 'grass'
        : rim ? roll < .36 ? 'lichen' : roll < .56 ? 'bearberry' : roll < .7 ? 'bell' : roll < .84 ? 'oats' : 'grass'
        : roll < .3 ? 'blueberry' : roll < .54 ? 'bearberry' : roll < .66 ? 'bell' : roll < .8 ? 'oats' : 'sweetfern';
      const low = front === 'lichen' ? .1 : front === 'bearberry' ? .15 : front === 'grass' ? .15 : .24;
      // Straw-coloured grass stands up through the heart of the widest beds.
      const plume = !rim && deep > .4 && front === 'oats' ? .26 : 0;
      put(x, z, front, front === 'oats' || front === 'bell' ? 'grass' : 'lichen', low + plume + .17 * size * (rim ? .7 : 1.2),
        (front === 'lichen' ? .7 : .46) + .42 * size + plume, .32, 0);
    } else if (at.spur < .17 && roll < .26) {
      put(x, z, roll < .1 ? 'lichen' : roll < .17 ? 'bell' : 'grass', 'grass', .11 + .15 * size, .34 + .27 * size, .5, 0);
    }
  }
}

// What the spray and the wind have left on a shore of bare rock. Where grit
// lies in a hollow a leader has taken hold, clipped low on the side of the lake,
// with mats and a little straw in its lee. Long reaches between hold nothing.
// Each: how far out from the stem, how high for its leader, how wide.
const LEE: [Spray, number, number, number][] = [
  ['blueberry', .62, .55, 1], ['bearberry', .8, .3, 1.05], ['oats', .52, .8, .45], ['bearberry', 1.15, .24, .85], ['oats', .95, .62, .4], ['lichen', 1.3, .16, .75], ['juniper', .75, .5, .9], ['bell', .9, .5, .5], ['grass', .7, .3, .42], ['lichen', .9, .14, .6],
];
function leeward(out: Root[], places: Clearing[], west: number, north: number, x: number, z: number, height: number, front: Spray, r: () => number): void {
  const back = bearing(x, z), clump: Root[] = [];
  const set = (a: number, b: number, kind: Spray, h: number, w: number) => {
    const tint = r(), turn = 6.2832 * r(), y = nearGroundAt(a, b);
    if (a < west || a >= west + PLOT || b < north || b >= north + PLOT || y < .16 || bushEdge(a, b) > -1 || !clear(places, a, b, .5 * w)) return;
    if (clump.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < (.24 * (p.width + w)) ** 2) || out.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < (.3 * (p.width + w)) ** 2)) return;
    clump.push({ x: a, z: b, y, front: kind, back: kind === 'oats' || kind === 'bell' || kind === 'grass' ? 'grass' : 'lichen', height: h, width: w, turn, tint, bush: false, rock: true });
  };
  set(x, z, front, height, front === 'juniper' ? .5 + (.8 + .8 * r()) * height : front === 'bearberry' ? .75 + .6 * height : .4 + .8 * height);
  if (!clump.length) return;
  const count = 3 + Math.floor(4 * r()), first = Math.floor(LEE.length * r());
  for (let k = 0; k < count; k++) {
    const [kind, far, high, wide] = LEE[(first + 3 * k) % LEE.length];
    const way = back + 2.6 * (r() - .5), d = far * (.75 + .5 * r()) * (.6 + .6 * height), h = Math.max(.1, high * height * (.75 + .5 * r()));
    set(x + d * Math.cos(way), z + d * Math.sin(way), kind, h, wide * (.72 + .5 * r()) * (.62 + .5 * height));
  }
  out.push(...clump);
}
// The way inland, off the lake.
const bearing = (x: number, z: number) => Math.atan2(shoreGap(x, z + .5) - shoreGap(x, z - .5), shoreGap(x + .5, z) - shoreGap(x - .5, z));
function rockShore(out: Root[], places: Clearing[], west: number, north: number, on: (x: number, z: number) => boolean, bare: (x: number, z: number) => boolean, seam: (x: number, z: number) => boolean): void {
  // One here and one there reads as planted by hand. Most of the lone ones go, and
  // the stone between two colonies stays bare.
  for (let i = out.length; i--;) {
    const p = out[i];
    if (p.bush || p.bank || p.sapling || p.height > 1.3 || fract(9.7 * p.tint) > .8 || shoreGap(p.x, p.z) > 15 || !bare(p.x, p.z)) continue;
    if (!out.some((q, k) => k !== i && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 1.2)) out.splice(i, 1);
  }
  heathBeds(out, places, west, north, 4409, on, (x, z) => {
    const gap = shoreGap(x, z);
    return gap < .9 || gap > 13 ? 0 : 4 * (patchAt(x, z, 13, 9157) - .2 - .007 * gap);
  }, (x, z) => bearing(x, z) + 1.57);
  alone(out, west, north, bare);
  // And in the cracks themselves: a finger of soil, a small blueberry or a mat, some grass.
  const r = seededRandom(Math.imul(west + 401, 5381) ^ Math.imul(north + 97, 26017));
  for (let i = 0; i < 100; i++) {
    const x = west + (i % 10 + r()) * PLOT / 10, z = north + (Math.floor(i / 10) + r()) * PLOT / 10, size = r(), kind = r();
    if (seam(x, z) && patchAt(x, z, 6, 4877) > .4 && !bodyBlocked(x, z, .3)) leeward(out, places, west, north, x, z, .22 + .24 * size * size, kind < .5 ? 'blueberry' : kind < .8 ? 'bearberry' : 'juniper', r);
  }
}

// On bare rock whatever takes hold takes hold together. Blown soil fills a hollow and it
// grows shut from the middle: old juniper or tall blueberry at the heart, lower heath
// against it, mats and straw out at the rim. No two beds are as long, and the stone
// between them is bare. The cells are the valley's own, so a bed that runs over the edge
// of a plot carries on in the next one. sown: how rich a bed lies here, nothing under 0.
const BED = 4.3;
// No two of the bare rocks grow the same heath. Juniper, gale and gone-over grass lie long
// and narrow in the joints of Drying Rocks, wine-red blueberry and mats of berry close up
// round on the Cairn, and gale, grass and cinquefoil hold the hollows of Whistle Rock.
type Heath = { main: readonly Spray[]; heart: readonly Spray[]; mid: readonly Spray[]; rim: readonly Spray[]; head: Spray; slim: number };
const HEATHS: Record<string, Heath> = {
  dam_crest: { main: ['juniper', 'juniper', 'sweetfern', 'juniper', 'blueberry'], heart: ['juniper', 'sweetfern', 'oats', 'juniper', 'blueberry'], mid: ['sweetfern', 'oats', 'juniper', 'bearberry', 'grass', 'oats'], rim: ['oats', 'lichen', 'grass', 'oats', 'bearberry', 'lichen'], head: 'sumac', slim: .74 },
  the_beacon: { main: ['blueberry', 'blueberry', 'sweetfern', 'blueberry', 'juniper'], heart: ['blueberry', 'bearberry', 'blueberry', 'juniper'], mid: ['bearberry', 'blueberry', 'bell', 'bearberry', 'lichen'], rim: ['lichen', 'bearberry', 'bell', 'lichen', 'grass'], head: 'dogwood', slim: 1.25 },
  whistle_rock: { main: ['sweetfern', 'juniper', 'sweetfern', 'sweetfern'], heart: ['sweetfern', 'grass', 'bearberry', 'juniper'], mid: ['bearberry', 'grass', 'sweetfern', 'oats', 'goldenrod'], rim: ['grass', 'bearberry', 'lichen', 'bell', 'grass'], head: 'dogwood', slim: 1 },
};
const among = (kinds: readonly Spray[], roll: number) => kinds[Math.min(kinds.length - 1, Math.floor(roll * kinds.length))];

function heathBeds(out: Root[], places: Clearing[], west: number, north: number, seed: number, on: (x: number, z: number) => boolean, sown: (x: number, z: number) => number, lie: (x: number, z: number) => number): void {
  for (let i = Math.floor((west - 4) / BED); i * BED < west + PLOT + 4; i++) for (let j = Math.floor((north - 4) / BED); j * BED < north + PLOT + 4; j++) {
    const r = seededRandom(Math.imul(i + 977, 7873) ^ Math.imul(j - 431, 27103) ^ seed), x = (i + .1 + .8 * r()) * BED, z = (j + .1 + .8 * r()) * BED, size = r(), kind = r(), way = r();
    const rich = Math.min(1, sown(x, z));
    if (rich <= 0 || !on(x, z)) continue;
    const half = .72 + (.5 + 2.1 * size * size) * (.5 + .5 * rich);
    heathBed(out, places, west, north, x, z, lie(x, z) + (way > .82 ? 1.3 : 0) + 1.1 * (kind - .5), half, .42 + half * (.3 + .22 * way), .36 + .56 * size * way + .16 * kind, kind < .42 ? 'juniper' : kind < .78 ? 'blueberry' : 'sweetfern', r, on, half > 1.15 && way > .36 ? kind < .55 ? 'sumac' : 'dogwood' : undefined);
  }
}
// half, wide: metres from the heart to the two ends and to the sides. head: what stands
// up out of the middle of a big one, where nobody passes.
function heathBed(out: Root[], places: Clearing[], west: number, north: number, x: number, z: number, seam: number, half: number, wide: number, high: number, main: Spray, r: () => number, on: (x: number, z: number) => boolean, head?: Spray): void {
  const c = Math.cos(seam), s = Math.sin(seam), count = Math.round(3 + 3.1 * half * wide / .27), bow = .5 * (r() - .5), path = nearest(places, x, z), first = out.length, heath = path && HEATHS[path.id];
  if (heath) { wide *= heath.slim; main = among(heath.main, fract(7.3 * bow + 3.1 * half)); if (head) head = heath.head; }
  for (let k = 0; k < count; k++) {
    // Laid like the seeds of a sunflower, so the ground closes, then pushed about.
    const rad = Math.sqrt((k + .3) / count), way = 2.4 * k + 6 * bow, u = half * rad * Math.cos(way) + .34 * (r() - .5), v = wide * rad * Math.sin(way) + .34 * (r() - .5) + bow * u * u / half;
    const pick = r(), grown = r(), tint = r(), turn = 6.2832 * r(), leaf = r(), a = x + c * u - s * v, b = z + s * u + c * v;
    if (a < west || a >= west + PLOT || b < north || b >= north + PLOT || rad > .74 && leaf > .86 - .5 * (rad - .74) || !on(a, b)) continue;
    // Beside the way it creeps, a hand high. Further off it gets its head up.
    const open = Math.min(1, Math.max(0, ((path ? lane(path, a, b) : 99) - 2.2) / 4.5));
    const tall = !!head && k < 2 && open > .5;
    const front: Spray = tall ? head! : k === 0 && open > .3 || rad < .52 && pick < .5 ? main
      : heath ? rad < .52 ? among(heath.heart, 2 * pick - 1) : among(rad < .8 ? heath.mid : heath.rim, pick)
      : rad < .52 ? pick < .72 ? 'blueberry' : pick < .88 ? 'juniper' : 'sweetfern'
      : rad < .8 ? pick < .3 ? 'blueberry' : pick < .56 ? 'bearberry' : pick < .7 ? 'sweetfern' : pick < .8 ? 'juniper' : pick < .92 ? 'oats' : 'grass'
      : pick < .36 ? 'bearberry' : pick < .52 ? 'lichen' : pick < .68 ? 'oats' : pick < .84 ? 'grass' : 'bell';
    const woody = front === 'juniper' || front === 'blueberry' || front === 'sweetfern';
    const height = tall ? (.62 + .5 * grown) * (k ? .7 : 1) : woody ? Math.max(.2, high * (.7 + .3 * open) * (k ? 1.1 - .75 * rad : 1.3) * (.66 + .68 * grown)) : front === 'bearberry' ? .13 + .12 * grown : front === 'lichen' ? .08 + .06 * grown : .16 + .2 * grown;
    const width = tall ? .3 + .8 * height : front === 'juniper' ? .48 + (1.05 + .7 * leaf) * height : woody ? .4 + (.95 + .45 * leaf) * height : front === 'bearberry' ? .55 + .55 * leaf : front === 'lichen' ? .4 + .45 * leaf : .3 + .7 * height;
    const y = nearGroundAt(a, b);
    if (y < .16 || shoreGap(a, b) < .5 || bushEdge(a, b) > -.7 || !clear(places, a, b, .5 * width) || bodyBlocked(a, b, .3)) continue;
    if (out.some((p, n) => (p.x - a) ** 2 + (p.z - b) ** 2 < ((n < first ? .3 : .2) * (p.width + width)) ** 2)) continue;
    out.push({ x: a, z: b, y, front, back: front === 'oats' || front === 'bell' || front === 'grass' ? 'grass' : front === 'sweetfern' ? 'bearberry' : tall ? 'blueberry' : 'lichen', height, width, turn, tint, bush: false, rock: true });
  }
}
// One by itself on the open stone was set there by hand. It goes.
function alone(out: Root[], west: number, north: number, on: (x: number, z: number) => boolean): void {
  for (let i = out.length; i--;) {
    const p = out[i];
    if (p.bush || p.bank || p.sapling || p.slope || p.height > 1.3 || p.y < .3 || Math.min(p.x - west, west + PLOT - p.x, p.z - north, north + PLOT - p.z) < 1 || !on(p.x, p.z)) continue;
    let near = 0;
    for (const q of out) if (q !== p && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 1.1) near++;
    if (near < (p.height > .3 ? 3 : 2)) out.splice(i, 1);
  }
}

// A bald summit holds soil in a few seams only. What grows there grows together, low
// and leaning on its neighbour, and the stone between is bare.
function summitSeams(out: Root[], cairn: Clearing, places: Clearing[], west: number, north: number): void {
  // One by itself in the open was set there by hand. Most of those go.
  for (let i = out.length; i--;) {
    const p = out[i];
    if (p.bush || p.bank || p.slope || p.sapling || p.height > .95 || p.y < .5 || bushEdge(p.x, p.z) > -.5 || lane(cairn, p.x, p.z) > 60 || fract(9.7 * p.tint) > .72) continue;
    if (!out.some((q, k) => k !== i && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < .95)) out.splice(i, 1);
  }
  heathBeds(out, places, west, north, 9973, (x, z) => nearGroundAt(x, z) > .6 && lane(cairn, x, z) < 60, (x, z) => bushEdge(x, z) > -.8 ? 0 : 5 * (patchAt(x, z, 9, 6121) - .5), () => .5);
}

// Back from the water of a bald summit no shrub stands in the open by itself. Two in
// three go, and round the third a few low ones have crept in over the same pocket of soil.
function gatherUp(out: Root[], summit: Clearing, places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west + 233, 9029) ^ Math.imul(north - 119, 30011));
  for (let i = out.length; i--;) {
    const p = out[i];
    if (p.bush || p.sapling || p.slope || p.height > 1.2 || p.y < .6 || shoreGap(p.x, p.z) < 5 || lane(summit, p.x, p.z) > 60) continue;
    if (out.some((q, k) => k !== i && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < .95)) continue;
    if (fract(9.7 * p.tint) > .36) { out.splice(i, 1); continue; }
    const side = 6.2832 * r(), count = 2 + Math.floor(3 * r());
    for (let k = 0; k < count; k++) {
      const way = side + .75 * k + .4 * r(), far = .42 + .4 * r(), x = p.x + far * Math.cos(way), z = p.z + far * Math.sin(way), height = Math.max(.18, p.height * (.4 + .3 * r()));
      if (!bodyBlocked(x, z, .3)) leeward(out, places, west, north, x, z, height, r() < .55 ? 'blueberry' : 'sweetfern', r);
    }
  }
}

// Out on the wet meadow behind a marsh shore sweet gale and willow stand in long low
// drifts, laid more or less across the wind, with rush and sedge about their feet and running out
// from both ends. Between two of them the meadow is open.
function fenDrifts(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west + 1213, 6151) ^ Math.imul(north - 379, 31337));
  for (let i = 0; i < 9; i++) {
    const x = west + (i % 3 + r()) * PLOT / 3, z = north + (Math.floor(i / 3) + r()) * PLOT / 3, size = r(), kind = r(), count = 6 + Math.floor(8 * size);
    // By the woods, out of the wind, there are more of them.
    if (patchAt(x, z, 10, 4111) < (bushEdge(x, z) > -14 ? .42 : .56) || nearest(places, x, z)?.habitat !== 'marsh') continue;
    // Three sorts of drift: a bed of tall sedge gone to straw, gale and leatherleaf no
    // higher than a knee, and a clump of willow or alder with one head above the rest.
    const wind = .5 + 2 * (patchAt(x, z, 30, 87) - .5) + 2.2 * (fract(9.7 * size + 3.1 * kind) - .5), c = Math.cos(wind), s = Math.sin(wind), sort = r(), bed = sort < .46, low = !bed && sort < .7, reach = (bed ? 1.4 : low ? 1.2 : .9) + (bed ? 2.4 : low ? 2 : 1.5) * size, high = low ? .34 + .2 * size : .78 + .5 * size + .35 * r();
    const main: Spray = low ? kind < .6 ? 'sweetfern' : 'blueberry' : kind < .34 ? 'willow' : kind < .6 ? 'alder' : kind < .84 ? 'osier' : 'dogwood', most = Math.round(count * (bed ? 1.5 : low ? 1 : .72));
    for (let k = 0; k < most; k++) {
      const t = (r() + r() - 1) * (k % 5 ? 1 : 1.5), u = t * reach, v = (r() - .5) * (bed ? 2.1 : 1.5) * Math.max(.25, 1.1 - Math.abs(t)), leaf = r(), tint = r(), turn = 6.2832 * r();
      const a = x + c * u - s * v, b = z + s * u + c * v, y = nearGroundAt(a, b), heart = Math.max(0, 1 - Math.abs(t));
      if (a < west || a >= west + PLOT || b < north || b >= north + PLOT || y < .3 || y > 7 || bushEdge(a, b) > -1.5 || !clear(places, a, b, bed || low ? .5 : 1.1) || bodyBlocked(a, b, .15)) continue;
      const woody = !bed && heart > .35 && leaf < (low ? .8 : .7), front: Spray = woody ? main : bed ? leaf < .6 ? 'sedge' : leaf < .84 ? 'rush' : 'grass' : leaf < .8 ? 'sedge' : leaf < .9 ? 'grass' : kind < .4 ? 'goldenrod' : kind < .7 ? 'fireweed' : 'bell';
      const height = woody ? high * (k ? .45 + .5 * heart * (.4 + .6 * tint) : 1.25) : (bed ? .4 + .36 * leaf + .18 * size : .28 + .2 * leaf) * (.62 + .5 * heart), width = woody ? (low ? 1.5 : 1.1) * height + .2 : .34 + .72 * height;
      if (out.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < (woody ? .3 : .09))) continue;
      out.push({ x: a, z: b, y, front, back: woody ? 'sedge' : front === 'grass' ? 'grass' : 'sedge', turn, tint, bush: false, height, width, far: woody && !low || bed && height > .5 });
    }
  }
  // Tussocks fill the open ground between, no higher than a knee, thick here and
  // nothing there.
  for (let i = 0; i < 49; i++) {
    const x = west + (i % 7 + r()) * PLOT / 7, z = north + (Math.floor(i / 7) + r()) * PLOT / 7, size = r(), leaf = r(), tint = r(), turn = 6.2832 * r(), y = nearGroundAt(x, z);
    if (patchAt(x, z, 5.5, 5003) < .54 + .14 * leaf || y < .34 || y > 9 || shoreGap(x, z) < 22 || shoreGap(x, z) > 80 || nearest(places, x, z)?.habitat !== 'marsh' || bushEdge(x, z) > -.6 || !clear(places, x, z, .2)) continue;
    if (out.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < .3)) continue;
    const front: Spray = leaf < .62 ? 'sedge' : leaf < .85 ? 'grass' : 'rush', height = (.3 + .34 * size) * (front === 'rush' ? 1.3 : 1);
    out.push({ x, z, y, front, back: front === 'grass' ? 'grass' : 'sedge', turn, tint, bush: false, height, width: .3 + 1.1 * height });
  }
}

// The open way through a wet meadow is no mown strip. Tussocks step out into it from
// both sides, a crowd here, two or three there, one a good way off, and then nothing for
// a while. In the heart of a big one gale stands to the hip and hides the turf behind it.
// The middle, where people walk, stays open.
function wetMeadow(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west - 887, 12983) ^ Math.imul(north + 1451, 7013));
  for (let i = 0; i < 64; i++) {
    const x = west + (i % 8 + r()) * PLOT / 8, z = north + (Math.floor(i / 8) + r()) * PLOT / 8, size = r(), kind = r(), wind = 6.2832 * r(), long = 1 + 1.1 * r();
    const place = nearest(places, x, z), off = place ? lane(place, x, z) : 99;
    if (place?.habitat !== 'marsh' || off < 2 || off > 4.8 || patchAt(x, z, 6, 2903) < .45 || shoreGap(x, z) < 7) continue;
    const broad = .3 + 1.25 * size * size, count = 1 + Math.floor(8 * size * size + 2.4 * r());
    for (let k = 0; k < count; k++) {
      const way = 6.2832 * r(), far = broad * (k ? Math.sqrt(r()) : 0) * (r() < .14 ? 2.1 : 1), leaf = r(), tint = r(), turn = 6.2832 * r(), u = long * far * Math.cos(way), v = far * Math.sin(way);
      const a = x + u * Math.cos(wind) - v * Math.sin(wind), b = z + u * Math.sin(wind) + v * Math.cos(wind), y = nearGroundAt(a, b), heart = Math.max(0, 1 - far / broad);
      if (a < west || a >= west + PLOT || b < north || b >= north + PLOT || y < .3 || y > 12 || bushEdge(a, b) > -.8 || !clear(places, a, b, .1) || bodyBlocked(a, b, .3)) continue;
      if (out.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < .1)) continue;
      const woody = size > .5 && heart > .3 && leaf < .4, front: Spray = woody ? kind < .4 ? 'sweetfern' : kind < .7 ? 'willow' : 'osier' : leaf < .74 ? 'sedge' : leaf < .9 ? 'grass' : 'rush';
      const height = (woody ? .56 + .7 * leaf : .27 + .36 * leaf) * (.6 + .5 * heart + .3 * size);
      out.push({ x: a, z: b, y, front, back: front === 'grass' ? 'grass' : 'sedge', turn, tint, bush: false, height, width: woody ? 1.15 * height : .34 + 1.05 * height, far: !k || woody });
    }
  }
}

// A shrub that stands by itself on a smooth lawn looks set out by hand. Low growth
// creeps from its foot toward the next one, with a gap here and there.
const CREEPERS_OF: Partial<Record<Clearing['habitat'], readonly Spray[]>> = {
  orchard: ['grass', 'blueberry', 'fern', 'sweetfern'], birch: ['fern', 'grass', 'blueberry', 'grass'], knoll: ['grass', 'fern', 'blueberry', 'grass'],
  burn: ['bracken', 'grass', 'blueberry', 'grass'], marsh: ['sedge', 'sweetfern', 'grass', 'sedge'],
};
function creepers(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west - 97, 40503) ^ Math.imul(north + 613, 9349)), grown = out.length;
  // A marsh is thick with plants already.
  const most = nearest(places, west + PLOT / 2, north + PLOT / 2)?.habitat === 'marsh' ? 9 : 38;
  let laid = 0;
  for (let i = 0; i < grown && laid < most; i++) {
    const p = out[i];
    if (p.bush || p.bank || p.slope || p.sapling || p.rock || p.afloat || p.height < .42 || p.height > 1.9 || p.y < .5) continue;
    const kinds = CREEPERS_OF[nearest(places, p.x, p.z)?.habitat ?? 'bare'];
    if (!kinds || r() < .3) continue;
    let q: Root | undefined, near = 3.8 ** 2;
    for (let j = 0; j < grown; j++) {
      const d = (out[j].x - p.x) ** 2 + (out[j].z - p.z) ** 2;
      if (j !== i && d > .9 && d < near && !out[j].bank && !out[j].slope) { q = out[j]; near = d; }
    }
    const way = q ? Math.atan2(q.z - p.z, q.x - p.x) : 6.2832 * r(), room = Math.sqrt(near), count = 3 + Math.floor(3 * r()), first = Math.floor(kinds.length * r());
    for (let k = 0; k < count; k++) {
      const far = .3 * p.width + (.28 + .3 * k) * (.8 + .4 * r()), bend = way + (k ? .9 : 1.7) * (r() - .5), tint = r(), size = r(), turn = 6.2832 * r();
      const x = p.x + far * Math.cos(bend), z = p.z + far * Math.sin(bend);
      if (far > .8 * room || x < west || x >= west + PLOT || z < north || z >= north + PLOT || bushEdge(x, z) > -.3 || !clear(places, x, z, .2)) continue;
      if (out.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < .09)) continue;
      const y = nearGroundAt(x, z), front = kinds[(first + (k >> 1)) % kinds.length], height = (.17 + .2 * size) * (1 - .12 * k) * (front === 'fern' || front === 'bracken' ? 1.35 : 1);
      if (y < .4 || Math.abs(y - p.y) > .5 * far || bodyBlocked(x, z, .1)) continue;
      out.push({ x, z, y, front, back: front === 'sedge' ? 'sedge' : front === 'fern' || front === 'bracken' ? 'fern' : 'grass', turn, tint, bush: false, height, width: (front === 'blueberry' || front === 'bearberry' || front === 'sweetfern' ? .42 + 1.7 * height : .3 + 1.25 * height) });
      laid++;
    }
  }
}

// Along the open shore of a marsh reeds stand in islands with bare silt between
// them: a few tall heads at the heart, rush and flag round those, and sedge that
// runs out low at both ends, further along the bank than up it.
function reedShore(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west + 877, 15013) ^ Math.imul(north + 59, 7177));
  for (let i = 0; i < 49; i++) {
    const x = west + (i % 7 + r()) * PLOT / 7, z = north + (Math.floor(i / 7) + r()) * PLOT / 7, size = r(), tall = r(), kind = r(), count = 6 + Math.floor(8 * size);
    const gap = shoreGap(x, z);
    if (gap < -.9 || gap > 1.6 || patchAt(x, z, 6, 911) < .3 || nearest(places, x, z)?.habitat !== 'marsh') continue;
    const inland = bearing(x, z), c = Math.cos(inland), s = Math.sin(inland), reach = .5 + 1.5 * size;
    for (let k = 0; k < count; k++) {
      const t = 2 * r() - 1, u = t * reach, v = (r() - .4) * (.5 + .5 * size) * (1.2 - Math.abs(t)), leaf = r(), tint = r(), turn = 6.2832 * r();
      const a = x - s * u + c * v, b = z + c * u + s * v, y = nearGroundAt(a, b);
      if (a < west || a >= west + PLOT || b < north || b >= north + PLOT || y < -.17 || y > .5 || bushEdge(a, b) > -.5 || !clear(places, a, b, .35)) continue;
      const heart = 1 - Math.abs(t), front: Spray = heart > .55 && leaf < .45 ? kind < .6 ? 'cattail' : 'rush' : heart > .3 && leaf < .7 ? kind > .55 && y > -.05 ? 'iris' : 'rush' : 'sedge';
      const height = (front === 'cattail' ? 1.05 + .6 * tall : front === 'rush' ? .55 + .55 * tall : front === 'iris' ? .55 : .26 + .3 * leaf) * (.62 + .42 * heart + .2 * tint);
      // Nothing tall in front of someone who is fishing there.
      if (height > .6 && !clear(places, a, b, 1.7) || out.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < .06)) continue;
      out.push({ x: a, z: b, y, front, back: 'sedge', turn, tint, bush: false, height, width: .3 + .55 * height });
    }
  }
}

// Seen from the water a marsh is sedge before it is anything else. It runs along behind the
// beach in long colonies with a ragged edge, one of them all sedge, the next gone to straw,
// rush standing in the wet ones, thick for twenty strides and then down to the silt. The
// way up from the canoe stays open.
function sedgeBelt(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west + 1409, 12281) ^ Math.imul(north - 877, 25673));
  for (let i = 0; i < 484; i++) {
    const x = west + (i % 22 + r()) * PLOT / 22, z = north + (Math.floor(i / 22) + r()) * PLOT / 22, size = r(), leaf = r(), tint = r(), turn = 6.2832 * r(), gap = shoreGap(x, z);
    // It stands closest where its feet are wet.
    if (gap < .3 || gap > 19 || gap > 9 && size > .55) continue;
    const place = nearest(places, x, z), y = nearGroundAt(x, z);
    if (place?.habitat !== 'marsh' || y < .02 || y > 4 || lane(place, x, z) < 3.4 || bushEdge(x, z) > -.8) continue;
    const beach = Math.max(0, 1 - gap / 6), thick = 2.1 * (patchAt(x, z, 10, 2711) - .42) + .9 * (patchAt(x, z, 2.7, 5527) - .5) + .35 - .03 * Math.max(0, gap - 7) + .55 * beach;
    if (thick < .1 + .42 * size || !clear(places, x, z, .4) || bodyBlocked(x, z, .15)) continue;
    const sort = patchAt(x, z, 6.5, 9311), front: Spray = sort < .4 ? leaf < .86 ? 'sedge' : 'rush' : sort < .62 ? leaf < .24 ? 'grass' : leaf < .8 ? 'oats' : 'sedge' : leaf < .48 ? 'rush' : 'sedge';
    const height = (.36 + .42 * leaf + .3 * Math.min(1, thick) + .16 * beach) * (front === 'rush' ? 1.25 : 1) * (.74 + .4 * tint), width = .36 + .85 * height;
    // Nothing tall in front of someone who is fishing or gathering there.
    if (!clear(places, x, z, height > .5 ? 1.7 : .5 * width + .3)) continue;
    if (out.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (.24 * (Math.min(1.4, p.width) + width)) ** 2)) continue;
    out.push({ x, z, y, front, back: front === 'grass' || front === 'oats' ? 'grass' : 'sedge', turn, tint, bush: false, height, width, far: height > .5 });
  }
}

// A shrub with a bare foot floats over its own shadow. Grass and fern close in on
// it, thick on one side, so its lowest leaves come down into something.
function skirts(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west + 77, 23209) ^ Math.imul(north - 541, 12007)), grown = out.length;
  const most = nearest(places, west + PLOT / 2, north + PLOT / 2)?.habitat === 'marsh' ? 15 : 26;
  let laid = 0;
  for (let i = 0; i < grown && laid < most; i++) {
    const p = out[i];
    if (p.bank || p.slope || p.rock || p.afloat || p.height < .75 || p.width < .8 || p.y < .5 || !LEAFY.has(p.front) || bushEdge(p.x, p.z) > (p.bush ? 1.5 : -.8)) continue;
    const habitat = nearest(places, p.x, p.z)?.habitat;
    if (!habitat || habitat === 'bare' || habitat === 'gravel' || habitat === 'granite' || habitat === 'ridge') continue;
    const side = 6.2832 * r(), count = 3 + Math.floor(3 * r());
    for (let k = 0; k < count; k++) {
      const way = side + (k - .5 * count) * (.5 + .4 * r()), far = Math.min(1.25, .3 * p.width) + .22 * r(), leaf = r(), tint = r(), turn = 6.2832 * r(), size = r();
      const x = p.x + far * Math.cos(way), z = p.z + far * Math.sin(way);
      if (x < west || x >= west + PLOT || z < north || z >= north + PLOT || bushEdge(x, z) > -.3 || !clear(places, x, z, .2) || bodyBlocked(x, z, .4)) continue;
      if (out.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < .05)) continue;
      const y = nearGroundAt(x, z), front: Spray = habitat === 'marsh' ? leaf < .7 ? 'sedge' : 'grass' : leaf < .6 ? 'grass' : 'fern', height = (.2 + .26 * size) * (.8 + .2 * Math.min(2, p.height));
      if (y < .35 || Math.abs(y - p.y) > .5 * far) continue;
      out.push({ x, z, y, front, back: front, turn, tint, bush: false, height, width: .34 + 1.15 * height });
      laid++;
    }
  }
}

// Where a grassy slope breaks off, the far side is hidden and the near one ends along
// a ruled line. Longer grass and a few flowers stand along the brow and soften it.
function brows(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west - 311, 15731) ^ Math.imul(north + 157, 28411));
  let laid = 0;
  for (let i = 0; i < 160 && laid < 40; i++) {
    const x = west + PLOT * r(), z = north + PLOT * r(), kind = r(), length = 3 + Math.floor(4 * r()), y = nearGroundAt(x, z);
    if (y < 1.6 || patchAt(x, z, 7, 6121) < .36) continue;
    const place = nearest(places, x, z);
    if (!place || place.habitat === 'bare' || place.id === 'the_beacon') continue;
    const a = (nearGroundAt(x + .5, z) - nearGroundAt(x - .5, z)), b = (nearGroundAt(x, z + .5) - nearGroundAt(x, z - .5)), grade = Math.hypot(a, b);
    if (grade < .12 || grade > .85) continue;
    const down = { x: -a / grade, z: -b / grade };
    if (2 * y - nearGroundAt(x + 1.8 * down.x, z + 1.8 * down.z) - nearGroundAt(x - 1.8 * down.x, z - 1.8 * down.z) < .27) continue;
    for (let k = 0; k < length; k++) {
      const along = (k - .5 * length) * (.42 + .2 * r()), off = .7 * (r() - .5), leaf = r(), tint = r(), turn = 6.2832 * r(), size = r();
      const u = x - along * down.z + off * down.x, v = z + along * down.x + off * down.z, h = nearGroundAt(u, v);
      if (u < west || u >= west + PLOT || v < north || v >= north + PLOT || bushEdge(u, v) > -.3 || !clear(places, u, v, .2) || bodyBlocked(u, v, .4)) continue;
      if (out.some(o => (o.x - u) ** 2 + (o.z - v) ** 2 < .06)) continue;
      const front: Spray = leaf < .56 ? 'grass' : leaf < .82 ? 'oats' : kind < .5 ? 'sweetfern' : 'fern', height = .26 + .3 * size;
      out.push({ x: u, z: v, y: h, front, back: front, turn, tint, bush: false, height, width: .3 + .95 * height });
      laid++;
    }
  }
}

// Where the marsh runs up to the woods it is neither: knee-high heath and fern lie along the
// foot of the trees in drifts, each mostly of one kind, with flowers and sedge let in.
function woodsFoot(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west + 2203, 11927) ^ Math.imul(north + 1301, 17033));
  for (let i = 0; i < 25; i++) {
    const x = west + (i % 5 + r()) * PLOT / 5, z = north + (Math.floor(i / 5) + r()) * PLOT / 5, size = r(), kind = r(), edge = bushEdge(x, z);
    if (edge > -2 || edge < -10 || patchAt(x, z, 7.5, 8219) < .3 || nearest(places, x, z)?.habitat !== 'marsh') continue;
    const inland = Math.atan2(bushEdge(x, z + .5) - bushEdge(x, z - .5), bushEdge(x + .5, z) - bushEdge(x - .5, z)), lie = inland + 1.57 + 1.2 * (r() - .5), c = Math.cos(lie), s = Math.sin(lie), reach = .8 + 1.7 * size;
    const main: Spray = kind < .24 ? 'sweetfern' : kind < .46 ? 'osier' : kind < .64 ? 'blueberry' : kind < .82 ? 'fern' : 'dogwood', guest: Spray = kind < .24 ? 'fireweed' : kind < .46 ? 'sedge' : kind < .64 ? 'bell' : kind < .82 ? 'goldenrod' : 'sedge', count = 5 + Math.round(4.4 * reach);
    for (let k = 0; k < count; k++) {
      const t = r() + r() - 1, u = t * reach, v = (r() - .5) * 1.5 * Math.max(.35, 1.1 - Math.abs(t)), leaf = r(), tint = r(), turn = 6.2832 * r(), a = x + c * u - s * v, b = z + s * u + c * v, y = nearGroundAt(a, b), heart = 1 - Math.abs(t);
      if (a < west || a >= west + PLOT || b < north || b >= north + PLOT || y < .4 || bushEdge(a, b) > -1 || !clear(places, a, b, .6) || bodyBlocked(a, b, .3)) continue;
      const front: Spray = leaf < .5 + .2 * heart ? main : leaf < .78 ? guest : leaf < .9 ? 'sedge' : 'grass', shrub = front === 'sweetfern' || front === 'osier' || front === 'blueberry' || front === 'dogwood';
      const height = (shrub ? .38 + .6 * heart * (.4 + size) : .32 + .26 * heart) * (.7 + .6 * tint), width = (shrub ? 1.2 : 1) * height + .2;
      if (out.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < (shrub ? .2 : .1))) continue;
      out.push({ x: a, z: b, y, front, back: front === 'fern' || front === 'sedge' || front === 'grass' ? front : 'fern', turn, tint, bush: false, height, width });
    }
  }
}

// Further back the open meadow is no lawn. Beds of tall sedge gone to straw and rush lie
// across it with green between, and they show from out on the lake.
function strawBeds(out: Root[], places: Clearing[], west: number, north: number): void {
  const r = seededRandom(Math.imul(west - 1901, 14653) ^ Math.imul(north + 709, 20143));
  for (let i = 0; i < 4; i++) {
    const x = west + (i % 2 + r()) * PLOT / 2, z = north + (Math.floor(i / 2) + r()) * PLOT / 2, size = r(), kind = r(), gap = shoreGap(x, z), place = nearest(places, x, z);
    if (gap < 24 || gap > 112 || place?.habitat !== 'marsh' || lane(place, x, z) < 5 || patchAt(x, z, 17, 6833) < .43) continue;
    const lie = bearing(x, z) + 1.57 + 1.3 * (kind - .5), c = Math.cos(lie), s = Math.sin(lie), reach = 1.8 + 3.4 * size * size, count = Math.round(7 + 5 * reach);
    for (let k = 0; k < count; k++) {
      const t = r() + r() - 1, u = t * reach, v = (r() - .5) * 2.3 * Math.max(.3, 1 - Math.abs(t)) + .16 * u * u / reach, leaf = r(), tint = r(), turn = 6.2832 * r(), a = x + c * u - s * v, b = z + s * u + c * v, y = nearGroundAt(a, b);
      if (a < west || a >= west + PLOT || b < north || b >= north + PLOT || y < .4 || lane(place, a, b) < 4.4 || bushEdge(a, b) > -3 || !clear(places, a, b, .7) || bodyBlocked(a, b, .15)) continue;
      if (out.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < .2)) continue;
      const front: Spray = kind < .26 ? leaf < .7 ? 'rush' : 'sedge' : kind < .74 ? leaf < .82 ? 'oats' : 'grass' : leaf < .6 ? 'sedge' : 'oats';
      const height = (.56 + .34 * leaf) * (1.12 - .5 * Math.abs(t));
      out.push({ x: a, z: b, y, front, back: front === 'rush' || front === 'sedge' ? 'sedge' : 'grass', turn, tint, bush: false, height, width: .5 + .8 * height, far: true });
    }
  }
}

// Whoever gathers on that shore keeps a small ring clear, and a stand of reeds in
// the middle of one would look potted. Sedge, rush and flag close in on it from two
// sides, thick here and a few blades there, and leave the way from the lake open.
function reedSkirts(out: Root[], places: Clearing[], west: number, north: number): void {
  for (const place of places) {
    if (place.habitat !== 'marsh') continue;
    for (const gap of place.gaps) {
      if (gap.radius > 1.6 || Math.abs(gap.x - west - PLOT / 2) > PLOT / 2 + 4 || Math.abs(gap.z - north - PLOT / 2) > PLOT / 2 + 4) continue;
      const level = nearGroundAt(gap.x, gap.z);
      if (level < -.05 || level > .6 || shoreGap(gap.x, gap.z) > 7) continue;
      // Every spot draws the same plants whichever plot asks, and each plot keeps its own.
      const r = seededRandom(Math.imul(Math.round(gap.x * 10) + 33, 9173) ^ Math.imul(Math.round(gap.z * 10) - 71, 20201));
      const inland = bearing(gap.x, gap.z), sides = [inland + 1 + .7 * r(), inland - 1 - .7 * r()], full = [.5 + .5 * r(), .25 + .75 * r()], kind = r();
      for (let k = 0; k < 34; k++) {
        const side = k % 2, spread = r() + r() - 1, way = sides[side] + 1.1 * spread, far = gap.radius + .5 + (1.5 + full[side]) * r() * r() + .3 * Math.abs(spread), leaf = r(), tint = r(), turn = 6.2832 * r(), size = r();
        const a = gap.x + far * Math.cos(way), b = gap.z + far * Math.sin(way), y = nearGroundAt(a, b);
        if (leaf > full[side] || a < west || a >= west + PLOT || b < north || b >= north + PLOT || y < -.1 || y > .7 || bushEdge(a, b) > -.5 || !clear(places, a, b, .12)) continue;
        const heart = 1 - Math.abs(spread), front: Spray = heart > .6 && leaf < .3 ? kind < .5 ? 'iris' : 'rush' : leaf < .22 ? 'rush' : 'sedge';
        const height = (front === 'sedge' ? .2 + .28 * size : .38 + .2 * size) * (.72 + .3 * heart);
        if (out.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < .05)) continue;
        out.push({ x: a, z: b, y, front, back: 'sedge', turn, tint, bush: false, height, width: .26 + .6 * height });
      }
      // Beside some of them stand reeds of their own, a broad bed here and three stems
      // there, tallest near the spot and stepping down along the shore.
      const stems = kind < .25 ? 9 : kind < .6 ? 17 : 30, run = kind < .25 ? 1.4 : kind < .6 ? 2.6 : 5.2, tall = .95 + 1.05 * r(), hand = r() < .5 ? 1 : -1, heap = .1 + .7 * r();
      for (let k = 0; k < stems; k++) {
        // Most of a stand is on one side of the spot. A few stems strayed to the other.
        const t = r(), aside = inland + (k % 6 ? hand : -hand) * 1.45, way = aside + .55 * (r() - .5), far = gap.radius + .5 + run * (k % 6 ? t : .5 * t * t), leaf = r(), tint = r(), turn = 6.2832 * r();
        const a = gap.x + far * Math.cos(way), b = gap.z + far * Math.sin(way), y = nearGroundAt(a, b);
        if (a < west || a >= west + PLOT || b < north || b >= north + PLOT || y < -.17 || y > .7 || bushEdge(a, b) > -.5 || !clear(places, a, b, .12)) continue;
        const height = tall * (.42 + .75 * Math.max(0, 1 - 1.7 * Math.abs(t - heap))) * (.62 + .7 * leaf) * (leaf < .2 ? .6 : 1);
        if (out.some(p => (p.x - a) ** 2 + (p.z - b) ** 2 < .04)) continue;
        out.push({ x: a, z: b, y, front: height < .5 ? 'sedge' : leaf > .62 ? 'cattail' : 'rush', back: 'sedge', turn, tint, bush: false, height, width: .28 + .5 * height, far: true });
      }
    }
  }
}

// Thin soil gathers in the long cracks either side of the last walk.
// Keep the middle open all the way from the beach to the signal wood.
function cairnBeds(out: Root[], path: Clearing, places: Clearing[], west: number, north: number): void {
  const beds = [
    [6, -6, 4], [11, 4, 8], [17, -4, 7], [20, 9, 6], [23, 5, 6],
    [24, -8, 8], [29, -4, 5], [31, 12, 7], [35, 7, 5], [39, -10, 6],
  ];
  beds.forEach(([along, across, reach], i) => {
    const r = seededRandom(34243 + 541 * i);
    for (let k = 0; k < reach * 6; k++) {
      const d = r() - .5;
      const site = onWay(path, along + reach * d, across + .22 * d * reach + (r() - .5) * (1.38 + .98 * Math.cos(d * 8.4)));
      const { x, z } = site;
      const leaf = r(), tint = r(), turn = r();
      if (x < west || x >= west + PLOT || z < north || z >= north + PLOT || !clear(places, x, z, .79)) continue;
      const y = nearGroundAt(x,z);
      if (y < .24 || bushEdge(x,z) > 0 || out.some(p => (x-p.x)**2 + (z-p.z)**2 < .151)) continue;
      const scale = 1.29 - 1.37 * Math.abs(d);
      const front = leaf < .28 ? 'sweetfern' : leaf < .61 ? 'juniper' : leaf < .74 ? 'bell' : leaf < .87 ? 'oats' : 'sumac';
      const height = scale * (front === 'sumac' ? 1.34 : front === 'juniper' ? .58 : .84) * (.68 + .62 * tint);
      out.push({ x, z, y, front, back: 'lichen', tint, bush:false, rock: true, turn:turn * 6.28,
        height, width: Math.min(1.42, scale + .56 * height) });
    }
  });
}

/** No dependence on visits, the camera, the clock, or the simulation's RNG. */
export function plantPlot(col: number, row: number): Root[] {
  const west = PLOT * col, north = PLOT * row;
  const r = seededRandom(Math.imul(col + 1331, 73856093) ^ Math.imul(row + 1689, 19349663));
  const out: Root[] = [];
  const places = nearbyClearings(west, north);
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
      // Near a rock rib or blowdown, raise the canopy on narrower stems.
      // This opens glimpses of the shaded wood behind the walking limit.
      // The same patches carry across adjacent plots and clearing ends.
      const ledge = patchAt(x, z, 8, 2331);
      const opening = Math.max(0, Math.min(1, (ledge - .32) * 3.3));
      const fringe = Math.max(0, 1 - depth / 5);
      const lift = opening * (.52 + .48 * fringe);
      const shelter = Math.min(1, Math.max(0, .18 * depth + .33 - .65 * hollow));
      // The low third fan is the floor beneath the tree. Group its colour
      // locally and let a few heads of sedge or bracken come through.
      const frond: Spray = wet ? 'sedge' : burnt || cold ? 'bracken' : 'fern';
      const floor: Spray = breadth < .28 ? frond : stand < .38 ? wet ? 'osier' : 'juniper'
        : breadth > .82 ? 'sweetfern' : stand < .62 ? 'hobblebush' : top < .53 ? 'alder' : 'hazel';
      if (size + .38 * (stand - .5) + .44 * (shelter - .75) + .27 * lift > .46) {
        const trees = burnt ? CROWNS.burn : wet ? CROWNS.marsh : cold ? CROWNS.ridge
          : deciduous ? CROWNS.grove : CROWNS.mixed;
        const i = Math.floor(kind * trees.length);
        const height = (3.35 + size * 1.65 + top * top * 3.68) * (.59 + shelter * .41) + 1.3 * lift;
        const width = Math.min(height * .95, 2.66 + breadth * 2.64) * (1 - lift * .32)
          * (.81 + .17 * stand - .13 * fringe);
        let crown: Spray = lift > .43 && kind < .46
          ? (burnt || top < .24 ? 'snag' : wet ? 'tamarack' : 'jackpine') : trees[i];
        for (let k = 1; k < trees.length && repeats(out, x, z, height, crown); k++) {
          crown = trees[(i + k) % trees.length];
        }
        // Light reaches a broken band of young white trunks on the lip
        // of the grove, with only scattered spruce down to ground level.
        if (habitat === 'knoll' && depth < 1.86 && top < .65 && stand < .72) {
          // In front of the dark spruce, keep an irregular lower line
          // of sunlit birch tips and rowan berries over the dead wood.
          const sapling = kind < .37 ? 'coppice' : 'rowan';
          const colour = repeats(out, x, z, height, sapling) ? 'dogwood' : sapling;
          out.push(root(x, z, y, colour, 'sweetfern', 2.72 + top * 2.37, Math.min(2.73, width), r, true));
        } else if (deciduous && depth < 2.9 && ledge + .3 * breadth > .43 && crown !== 'coppice') {
          const young = habitat === 'birch' && kind < .68 ? 'coppice' : 'rowan';
          const colour = repeats(out, x, z, height, young) ? 'witchhazel' : young;
          const stature = colour === 'coppice' ? .82 * height : 2.1 + 1.37 * top;
          out.push(root(x, z, y, colour, 'bracken', stature, Math.min(2.8, width), r, true));
        } else if (burnt && depth < 4 && stand + .23 * kind < .72 && !SNAGS.includes(crown)) {
          // Black spurs stand over short, rust-coloured regrowth. Leave
          // islands of unburnt pine where the open patches run out.
          const snag = kind < .68 ? 'blackSpur' : 'silverSpur';
          const spur = repeats(out, x, z, height, snag) ? 'bentSpur' : snag;
          out.push(root(x, z, y, spur, 'sumac', height, width, r, true));
        } else {
          out.push(root(x, z, y, crown, floor, height, width, r, true));
        }
      } else {
        const accent = deciduous ? 'coppice' : wet ? 'dogwood' : 'rowan';
        const shrub: Spray = kind < .13 ? 'thorn' : kind < .27 && depth < 6 ? accent
          : kind < .39 ? cold ? 'juniper' : 'alder' : kind < .53 ? wet ? 'osier' : 'hobblebush'
            : kind < .65 ? 'sweetfern' : kind < .74 ? wet ? 'willow' : 'witchhazel' : 'hazel';
        const height = 1.82 + top * top * (1.54 + shelter) * (1 - .88 * lift) * (.62 + .34 * stand);
        const companion = shrub === 'hazel' ? wet ? 'osier' : 'hobblebush' : 'hazel';
        const front = repeats(out, x, z, height, shrub) ? companion : shrub;
        // Keep a low, different plant beneath each tall shrub. Three
        // identical leaf patterns at one root look like a trimmed hedge.
        const width = Math.min(2.9 + breadth * 1.95, 1.27 * height + .85) * (.83 - .26 * lift - .12 * fringe + .13 * top);
        out.push(root(x, z, y, front, front === floor ? frond : floor, height, width, r, true));
      }
    }
  }
  const belt = out.length;
  // Break up the first rank after choosing species. This preserves the
  // neighbours each plant was matched against and leaves tall veterans
  // standing in the lighter pockets of saplings along the walking limit.
  for (const p of out) {
    if (!p.bush) continue;
    const depth = bushEdge(p.x, p.z);
    if (depth > 6 || depth < 0) continue;
    const hollow = Math.max(0, Math.min(1, .48 + .39 * Math.sin(.14*p.x + .31*p.z)
      + .33 * Math.cos(.45*p.x - .13*p.z)));
    const setback = .76 + 4.2 * hollow + 1.87 * patchAt(p.x, p.z, 7, 603);
    const low = Math.max(0, 1 - depth / setback);
    if (p.height >= 5.5) {
      // In the open seams keep some high veteran trees, with an
      // airy crown and more of the trunk showing through the shrubs.
      p.width *= 1 - .32 * low * hollow;
      continue;
    }
    // Even a short thicket needs to read as impassable ground.
    const floor = Math.min(p.height, 1.82);
    p.height -= (p.height - floor) * .83 * low * low;
    p.width = Math.min(p.width, p.height * 1.41) * (1 - .24 * low * hollow);
  }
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
      // A pocket of flowers can cross one bank and miss the other.
      // Keep the inner shoulder of the footway mostly green.
      if (beside && type > .47 && patchAt(x, z, 6, 523) < .59) {
        front = type > .61 ? 'sweetfern' : 'oats';
      }
      h = (.5 + r() * .49) * (front === 'trillium' ? .66 : 1);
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
      // A long, low landing can sit just above lake level for its
      // entire length. Follow the actual waterline on those flats.
      // The bogs keep their inland stands of reeds.
      if (wet && high > .12 && place?.preset !== 'marsh' && (high > .185 || shoreGap(a, b) > 2.3)) {
        const dry = patchAt(a, b, 4.5, 730) + .29 * (p.tint - .5);
        p.front = dry < .3 ? 'sweetfern' : dry < .5 ? 'grass'
          : dry < .68 ? 'oats' : p.tint > .44 ? bloom(place, a, b) : 'bracken';
        p.back = p.front === 'bracken' ? 'fern' : 'grass';
        p.height *= .33 + .43 * dry;
        p.width *= .63 + .26 * dry;
      }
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
        const wide = verge(), s = i + (verge() - .5) * .61;
        // Gather them along the way, thick here and open there, with the
        // tall ones in the middle. Evenly strung they look sown.
        const bay = Math.floor(s / 5.3), hub = 5.3 * (bay + .5 + .31 * Math.sin(2.4 * bay + sign));
        const d = (1.87 + 2.23 * (.62 * wide + .38 * (.5 + .5 * Math.sin(1.7 * bay + 2 * sign)))) * sign;
        const { x, z } = onWay(p, s + .5 * (hub - s), d);
        if (x < west || x >= west + PLOT || z < north || z >= north + PLOT) continue;
        if (patchAt(x, z, 4, 201) < .42 || !clear(places, x, z)) continue;
        const y = nearGroundAt(x, z);
        if (y < .1 || bushEdge(x, z) > 0) continue;
        const tall = Math.abs(d) > 2.84 && r() < .39 && patchAt(x, z, 5, 375) > .48;
        const kind = tall ? bloom(p, x, z) : r() > .6 ? 'oats' : 'grass';
        const plant = root(x, z, y, kind, 'grass', (tall ? .64 : .23) + r() * .22, .81 + r() * .5, r);
        // Run the grain across the verge in little colonies. Use the
        // existing seed so other plots keep their established positions.
        const colony = patchAt(x, z, 3.3, 673);
        const high = p.habitat === 'granite' || p.habitat === 'ridge';
        if (!tall) {
          const tuft = colony + .23 * (plant.tint - .5);
          if (tuft < .38) continue;
          plant.front = tuft > .69 ? 'oats' : high && tuft < .46 ? 'lichen'
            : tuft < .52 ? 'sweetfern' : 'grass';
          plant.back = plant.front === 'lichen' ? 'lichen' : 'grass';
          plant.height *= plant.front === 'lichen' ? .37 : .43 + .73 * colony;
          plant.width *= .51 + .42 * plant.tint;
        }
        plant.height *= 1.2 - .13 * Math.abs(hub - s);
        out.push(plant);
      }
    }
  }
  // Broken ribbons of shorter shoots follow the tallest tufts. Let
  // the same lean run through a group, with space between neighbours.
  const parentCount = out.length;
  let runners = 0;
  for (let i=0; i<parentCount && runners < 28; i++) {
    const tuft = out[i];
    if (tuft.bush || tuft.bank || tuft.y < .21 || (tuft.front !== 'grass' && tuft.front !== 'oats')) continue;
    const path = nearest(places,tuft.x,tuft.z);
    if (!path?.tended || lane(path,tuft.x,tuft.z) > 6 || patchAt(tuft.x,tuft.z,4,438) < .28) continue;
    const draw = seededRandom(Math.floor(147911*tuft.tint));
    const count = 3 + Math.floor(4 * draw());
    for (let k=0; k<count && runners < 28; k++) {
      const t = tuft.turn + 2.4*k, d = .23+draw()*.65;
      const x = tuft.x + Math.cos(t)*d, z = tuft.z + Math.sin(t)*d;
      if (x<west || x>=west+PLOT || z<north || z>=north+PLOT || !clear(places,x,z,.12) || bushEdge(x,z)>0) continue;
      if (out.some(q => (q.x-x)**2+(q.z-z)**2 < .043)) continue;
      const y = nearGroundAt(x,z);
      if (y < .12 || Math.abs(y-tuft.y) > d*.48) continue;
      const h = (.19 + .22 * draw()) * (1.18 - .49 * d);
      const shoot = root(x,z,y,k===2 ? 'sweetfern' : 'grass','grass',h,h*1.82,draw);
      shoot.turn = tuft.turn + .66*(draw()-.5);
      out.push(shoot);
      runners++;
    }
  }
  slopeBeds(out, spare, places, west, north);
  woodlandFringe(out, places);
  trailBanks(out, places, west, north);
  if (belt) thickets(out, places, west, north);
  troutBank(out, places);
  const marsh = places.find(p => p.id === 'heron_marsh');
  if (marsh) {
    const x = west + PLOT / 2, z = north + PLOT / 2;
    if (Math.hypot(x - marsh.from.x, z - marsh.from.z) < 34 || inTroutPond(x, z, 20))
      troutReeds(out, marsh, places, west, north);
  }
  strayFerns(out, places);
  tussocks(out, places, .46);
  fernBeds(out, places, west, north);
  if (marsh && inTroutPond(west + PLOT / 2, north + PLOT / 2, 18)) pondMargin(out, places, west, north);
  const upland = places.some(p => p.habitat === 'granite' || p.habitat === 'ridge');
  const cairn = places.find(p => p.id === 'the_beacon');
  if (cairn && lane(cairn, west + 10, north + 10) < 36) cairnBeds(out, cairn, places, west, north);
  const drying = places.find(p => p.id === 'dam_crest');
  if (drying) crevices(out, drying, places, west, north);
  reedShore(out, places, west, north);
  reedSkirts(out, places, west, north);
  fenDrifts(out, places, west, north);
  sedgeBelt(out, places, west, north);
  woodsFoot(out, places, west, north);
  wetMeadow(out, places, west, north);
  if (marsh) mingled(out);
  skirts(out, places, west, north);
  brows(out, places, west, north);
  creepers(out, places, west, north);
  // Where peat fills a joint the ground is painted for a plant, so one may stand there.
  if (drying) rockShore(out, places, west, north, (x, z) => !!onSlab(drying, x, z), (x, z) => { const at = onSlab(drying, x, z); return !!at && at.soil < .35 && at.bed > .3 && Math.abs(at.gap) > .8 && at.spur > .8; },
    (x, z) => { const at = onSlab(drying, x, z); return !!at && (Math.abs(at.gap) < .3 || at.spur < .3); });
  if (cairn && lane(cairn, west + PLOT / 2, north + PLOT / 2) < 70) summitSeams(out, cairn, places, west, north);
  // Cull after the final seeded draw. Neighbouring stems keep their places.
  const rocks = rockBeds.get(`${col},${row}`);
  return out.filter(p => {
    if (!offRoost(p)) return false;
    if (p.afloat) return true;
    if (cairn && !p.bush && lane(cairn, p.x, p.z) < 42 && p.y > .21 && p.back !== 'lichen') {
      const line = acrossWay(cairn, p.x, p.z) - .34 * alongWay(cairn,p.x,p.z);
      const joint = .45 * Math.sin(.74 * line + p.z * .09) + .55 * lakeNoise(p.x,p.z,4.8,236);
      if (joint < -.23 && p.tint < .67) return false;
      const spread = Math.max(0, joint + .19);
      p.height *= .54 + 1.18 * spread;
      p.width *= .76 + .43 * spread;
      if (p.front === 'juniper' && spread > .62 && p.tint > .48) {
        p.front = p.tint > .82 ? 'sumac' : 'sweetfern';
        p.back = 'juniper';
      }
    }
    if (rocks?.some(r => (r.x - p.x) ** 2 + (r.z - p.z) ** 2 < (r.radius + p.width * .5) ** 2)) return false;
    if (upland) {
      const habitat = nearest(places, p.x, p.z)?.habitat;
      if ((habitat === 'granite' || habitat === 'ridge') && !ridgeGrowth(p)) return false;
    }
    // The young birches have short, spreading crowns. Preserve
    // their planted footprint when the surrounding trees grow tall.
    if (p.front === 'coppice' && p.bush) {
      p.height = Math.min(p.height, Math.max(1.82, p.width * (1.1 + .45 * p.tint)));
    }
    if (p.front === 'fireweed') p.width *= .7 + .23 * p.tint;
    stature(p, places);
    if (!p.bush && !p.bank && !p.slope && (p.front === 'grass' || p.front === 'oats')) {
      // Keep the basal leaves together on each side of the stalk.
      p.width = Math.min(p.width, p.height*(1.27 + .8*p.tint));
      p.turn += 1.35*patchAt(p.x, p.z, 4.8, 336);
    }
    if (p.front === 'lichen' && p.bank) {
      // Carry the small crusts along the contour. These plants have
      // no upright stem to turn out from the stone.
      p.width *= .82;
      p.height *= .62;
    }
    // A low mat should follow the actual ground, especially near the
    // edge of a triangle where a broad, flat patch can hang in mid-air.
    const fern = p.front === 'bracken' || p.front === 'sweetfern' || p.front === 'fern';
    if (!p.bush && !p.bank && !p.slope && (fern || p.front === 'lichen' || p.front === 'juniper' || p.front === 'blueberry' || p.front === 'bearberry')) {
      const r = (p.front === 'lichen' ? .18 : .37) * p.width;
      const x = (nearGroundAt(p.x+r, p.z) - nearGroundAt(p.x-r, p.z))/(2*r);
      const z = (nearGroundAt(p.x, p.z+r) - nearGroundAt(p.x, p.z-r))/(2*r);
      if (!fern || x*x + z*z > .04) p.matSlope = {x, z};
      if (p.front === 'lichen') p.width *= .52 + .26*p.tint;
      if (p.back === 'lichen' && p.height > .28) p.back = 'sweetfern';
    }
    // Spread the main frond along the contour. Aligning it uphill
    // would bury one side of the fan and leave the other in midair.
    const ground = p.bank ?? p.matSlope;
    if (fern && ground) {
      p.turn = Math.atan2(ground.x, ground.z) + .71 * (p.tint - .5);
      p.width = Math.min(p.width, 1.59 * p.height);
      if (!p.bank && p.front === 'sweetfern') openToTrail(p, places, ground);
    }
    return true;
  });
}

// The same twelve vertices also carry a second layout for the dense
// evergreens. Three half-crowns meet along the trunk. Each outer edge
// has its own reach and droop, but all three sample exactly the same
// ink at the join. The last coordinate is the offset from atlas centre.
function sprays(): THREE.BufferGeometry {
  const vertices: number[] = [], uv: number[] = [], faces: number[] = [];
  const boughs: number[] = [], normals: number[] = [];
  function fan(angle: number, width: number, height: number, lean: number, side: 0 | -1 | 1): void {
    const from = vertices.length / 3;
    const radius = side < 0 ? .58 : side > 0 ? .51 : .55;
    const lift = side < 0 ? .023 : side > 0 ? .065 : 0;
    for (const v of [0, 1]) for (const u of [0, 1]) {
      const offset = (u - .5) * width, turn = angle + (v - .5) * TWIST;
      vertices.push(Math.cos(turn) * offset + Math.sin(angle) * lean * v, (v - .114) * height,
        -Math.sin(turn) * offset + Math.cos(angle) * lean * v);
      uv.push(u, v, side);
      // The shader fades and folds a sheet by the way it faces as a whole.
      const long = Math.hypot(height, lean);
      normals.push(height * Math.sin(angle) / long, -lean / long, height * Math.cos(angle) / long);
      // Keep the three inner edges rooted together but lift the low
      // tips clear of the soil so the bottom branches expose the bole.
      const tip = lift * v + (1 - v) * (side < 0 ? .105 : side > 0 ? .172 : .079);
      boughs.push(Math.cos(angle) * radius * u, v - .114 + tip * u,
        -Math.sin(angle) * radius * u, (side < 0 ? -.5 : .5) * u);
    }
    faces.push(from, from + 1, from + 2, from + 2, from + 1, from + 3);
  }
  fan(0, 1, 1, .1, 0);
  fan(SECOND_FAN, .95, .87, .26, -1);
  fan(LOW_FAN, 1.12, .75, .34, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('aTex', new THREE.Float32BufferAttribute(uv, 3));
  g.setAttribute('aBough', new THREE.Float32BufferAttribute(boughs, 4));
  g.setIndex(faces);
  return g;
}

type Point = { x: number; z: number };

// Project the ledge onto the two axes of the fallen tree. All four
// limbs fit within .29 widths along the trunk and .11 across, plus
// the radius of the widest ring. Check across plot seams as well.
function overRock(p: Root, q: Stone): boolean {
  const dx = p.x - q.x, dz = p.z - q.z;
  if (q.rise <= .03 || dx * dx + dz * dz > 16) return false;
  const c = Math.cos(p.turn), s = Math.sin(p.turn);
  const radius = p.front === 'windfall' ? .28 : .14;
  const along = Math.abs(dx * c - dz * s) - .29 * p.width - radius;
  const across = Math.abs(dx * s + dz * c) - .11 * p.width - radius;
  if (along > q.radius || across > q.radius) return false;
  const u = Math.cos(p.turn + q.turn), v = Math.sin(p.turn + q.turn);
  return along <= Math.hypot(q.radius * u, q.depth * v) &&
    across <= Math.hypot(q.radius * v, q.depth * u);
}

// The three quads of a spray can also wrap a length of wood. Keep a
// common cross-section through the bends, then bury both ends in the
// actual bank. The short fourth limb grows from inside the thicker one.
type Joint = Point & { y: number; radius: number };
type Limb = { from: Joint; to: Joint; turn: number; root: Root };
export function windfall(root: Root, wood: Limb[]): void {
  const { tint, turn, width } = root;
  // On the very narrowest bends keep just the painted branches. The
  // solid rings need room for the walker on the other side of the line.
  // A chord between the rings can cut inside a curved contour.
  const room = TUNING.foot.bodyRadius + .16;
  const depth = bushEdge(root.x, root.z);
  if (depth < room + .13) return;
  const c = Math.cos(turn), s = Math.sin(turn);
  const flip = tint < .5 ? 1 : -1;
  // Fallen trunks can cant across the slope. Leave the narrow margins
  // and tips to small wood so the thicker rings never cross the edge.
  const trunk = root.front === 'windfall' && depth > room + .28;
  const thick = trunk ? .177 + .094 * tint : (root.front === 'briar' ? .061 : .092) + .039 * tint;
  const high = trunk ? .31 + .34 * tint : root.front === 'buttress' ? .25 : .07 + .11 * tint;
  function joint(u: number, v: number, lift: number, radius: number): Joint {
    let x = root.x + width * (u * c + v * s);
    let z = root.z + width * (v * c - u * s);
    // Draw back into the bank where the contour turns under an elbow.
    // The signed field is steeper than one metre per metre near some
    // joins. Check the actual sides of the ring before accepting it.
    const size = radius * thick;
    const dx = .9 * size * s, dz = .9 * size * c;
    for (let i = 0; i < 4; i++) {
      if (bushEdge(x, z) >= room + size && bushEdge(x + dx, z + dz) >= room
        && bushEdge(x - dx, z - dz) >= room) break;
      x = (x + root.x) * .5;
      z = (z + root.z) * .5;
    }
    // Bury both corners of the triangular end ring on the downhill side.
    let y = nearGroundAt(x, z) + lift;
    if (lift < 0) {
      const low = Math.min(nearGroundAt(x + dx, z + dz), nearGroundAt(x - dx, z - dz));
      y = Math.min(y, low - .53 * size - .012);
    }
    return { x, z, y, radius: size };
  }
  const foot = joint(-.21 - .08 * tint, .035 * flip, -.085, .39);
  const bend = joint(-.09, -.04 - .05 * tint, high, 1);
  const knee = joint(.05 + .065 * tint, -.05 * flip, trunk ? .42 - .17 * tint : .17 - .11 * tint, .68);
  const toe = joint(.28 - .07 * tint, -.07 * flip, -.085, .29);
  wood.push({ from: foot, to: bend, turn, root }, { from: bend, to: knee, turn, root }, { from: knee, to: toe, turn, root });
  const fork = flip > 0 ? bend : knee;
  const tip = joint(.09 * flip, .11, trunk ? .72 + .56 * tint : .18 + .14 * tint, 0);
  wood.push({ from: { ...fork, radius: thick * .34 }, to: tip, turn: Math.atan2(fork.z - tip.z, tip.x - fork.x), root });
}

// A root wash lies on the real terrain, including steep banks. Only
// re-ink it when the set of nearby plants changes, in quarter-metre steps.
const RES = 512;
const METRE = 4;
// Wet ground round the trout pond: full at the outer edge of its lip and dry
// this many metres up the bank. pondside() in b2/ground-marks.js counts on it.
const SEEP = 2.4;
type Seep = { col: number; row: number; wet: number; pools: number };
let seep: Seep[] | undefined;
// For each map square near the pond, by column and row of quarter metres on
// the lake grid, how wet the bank makes it and how much of the pools under the
// reeds it keeps. pondside() reads the damp channel as the distance to the
// water, so on the ground it paints there is nothing else in that channel.
function pondSeep(): Seep[] {
  if (seep) return seep;
  const near = new Map<number, number>();
  const edge = pondBrink().map(({ x, z, out, lip }) => ({ x: x + out.x * lip, z: z + out.z * lip, out }));
  edge.forEach((a, i) => {
    const b = edge[Math.min(i + 1, edge.length - 1)], dx = b.x - a.x, dz = b.z - a.z, long = dx * dx + dz * dz;
    // The last point of one bank does not join the first of the other.
    const joined = long > 0 && long < 1;
    for (let col = Math.floor((a.x - SEEP) * METRE); col <= (a.x + SEEP) * METRE; col++) {
      for (let row = Math.floor((a.z - SEEP) * METRE); row <= (a.z + SEEP) * METRE; row++) {
        const u = (col + .5) / METRE - a.x, v = (row + .5) / METRE - a.z;
        const t = joined ? Math.max(0, Math.min(1, (u * dx + v * dz) / long)) : 0;
        const far = Math.hypot(u - t * dx, v - t * dz), key = col * 65536 + row, was = near.get(key);
        // Below zero on the water's side of the edge.
        const signed = (u - t * dx) * a.out.x + (v - t * dz) * a.out.z < 0 ? -far : far;
        if (far < SEEP && (was === undefined || far < Math.abs(was))) near.set(key, signed);
      }
    }
  });
  seep = [];
  const marsh = CLEARINGS.find(p => p.id === 'heron_marsh')!;
  const west = Math.min(...edge.map(p => p.x)) - 9, east = Math.max(...edge.map(p => p.x)) + 9;
  const north = Math.min(...edge.map(p => p.z)) - 9, south = Math.max(...edge.map(p => p.z)) + 9;
  for (let col = Math.floor(west * METRE); col <= east * METRE; col++) for (let row = Math.floor(north * METRE); row <= south * METRE; row++) {
    const x = (col + .5) / METRE, z = (row + .5) / METRE;
    // The same two ovals as in the shader.
    const along = alongWay(marsh, x, z), across = acrossWay(marsh, x, z);
    const outside = Math.min(Math.hypot(across - 52, .83 * (along - 53)) - 10, Math.hypot(across - 44, .68 * (along - 34)) - 6);
    if (outside > 8) continue;
    const far = near.get(col * 65536 + row);
    seep.push({ col, row, wet: far === undefined ? 0 : 255 * (1 - Math.max(0, far) / SEEP), pools: THREE.MathUtils.smoothstep(outside, 4, 8) });
  }
  return seep;
}

// The slope a plant stands on. Not every one carries it, so ask the ground,
// once for each. Low by the water nothing is steep.
const slopes = new WeakMap<Root, Point>();
function slopeUnder(p: Root): Point | undefined {
  const known = p.bank ?? p.matSlope ?? p.slope;
  if (known || p.y <= 1.4) return known;
  let slope = slopes.get(p);
  if (!slope) {
    const y = nearGroundAt(p.x, p.z);
    slopes.set(p, slope = { x: (nearGroundAt(p.x + .3, p.z) - y) / .3, z: (nearGroundAt(p.x, p.z + .3) - y) / .3 });
  }
  return slope;
}

// A shrub on a steep face grows out along it. Stood up straight it is cut off
// by the hill along a ruled line. Trees with a leader stand up straight.
const UPRIGHT = new Set<Spray>(['spruce', 'cedar', 'tamarack', 'jackpine', 'snag', 'coppice']);
function hug(p: Root): Point | undefined {
  if (!p.bush && !p.sapling || UPRIGHT.has(p.front)) return undefined;
  const slope = slopeUnder(p), grade = slope ? Math.hypot(slope.x, slope.z) : 0;
  if (!slope || grade < .3) return undefined;
  const share = .52 * Math.min(1, (grade - .3) / .2) * Math.min(1, 1.1 / grade);
  return { x: share * slope.x, z: share * slope.z };
}

class Litter {
  private readonly pixels = new Uint8Array(2 * RES * RES);
  // What lies between plants that stand together on bare stone. It adds up.
  private readonly beds = new Uint8Array(RES * RES);
  readonly map = new THREE.DataTexture(this.pixels, RES, RES, THREE.RGFormat);

  constructor() {
    this.map.minFilter = this.map.magFilter = THREE.LinearFilter;
  }

  // A few tapering strokes continue the roots over the ground. They
  // stay put when a tall plant parts to let the camera through.
  private runner(x: number, z: number, angle: number, length: number, curl: number, load = 249): void {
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
          const at = 2 * (j * RES + k);
          this.pixels[at] = Math.max(this.pixels[at], shade * load * (1 - .386 * t));
        }
      }
    }
  }

  update(x: number, z: number, roots: readonly Root[], stones: readonly Stone[], clumps: readonly MossClump[]): void {
    this.pixels.fill(0);
    this.beds.fill(0);
    // One step of soil all over Drying Rocks, far too faint to see. It
    // tells the shader to run groundMarks() on the stone, which clears the
    // moss that lies hidden under it.
    const { x: a, y: b, z: dx, w: dz } = GU.uDrying.value;
    if (dx * dx + dz * dz > .5 && (x - a) ** 2 + (z - b) ** 2 < 160 ** 2)
      for (let i = 0; i < this.pixels.length; i += 2) this.pixels[i] = 1;
    const cairn = GU.uCairn.value, bald = cairn.z * cairn.z + cairn.w * cairn.w > .5 ? cairn : undefined;
    const cx = Math.round(x), cz = Math.round(z), hanging = new Map<string, { heart: Point; plants: Root[] }>();
    for (const p of roots) {
      if (p.afloat || p.swale) continue;
      const a = (p.x - cx) * METRE + RES / 2 - .5, b = (p.z - cz) * METRE + RES / 2 - .5;
      // Low grass admits light between its blades. Reduce the pool of
      // shadow under each tuft to the footprint of its basal leaves.
      const grass = !p.bush && (p.front === 'grass' || p.front === 'oats');
      // A crust of lichen lies flat on the stone and throws no shade to speak of.
      const crust = !p.bush && p.front === 'lichen';
      // On a rock face all of them are rooted in cracks. The shade stays about the
      // stem and leaves the stone between two of them bare.
      const surface = slopeUnder(p);
      const face = surface && p.y > 1.4 && Math.hypot(surface.x, surface.z) > .48;
      if (face && p.y > 1.9 && p.height > .4 && !inTroutPond(p.x, p.z, 14)) {
        const i = Math.floor((5 * p.x - 12 * p.z) / 13 / MOSS_CELL), j = Math.floor((12 * p.x + 5 * p.z) / 13 / MOSS_CELL), cell = `${i},${j}`;
        if (!hanging.has(cell)) hanging.set(cell, { heart: mossHeart(i, j), plants: [] });
        hanging.get(cell)!.plants.push(p);
      }
      const heath = p.rock && !p.bush && !!HEATH[p.front];
      // A flower throws less shade than a shrub, and a smaller patch of it.
      const grown = Math.min(1, Math.max(0, p.height - .2) / .8);
      const radius = (heath ? .52 * p.width + .06 : p.rock ? .32 * p.width + .16 : face ? .36 * p.width + .2 : grass ? .49 * p.width + .12 : crust ? .5 * p.width + .04 : p.bank ? (.5 + .27 * grown) * p.width + .1 + .14 * grown : p.bush ? .58 * p.width + .16 : (.5 + .1 * grown) * p.width + .08 + .09 * grown) * METRE;
      // The second channel carries damp soil. Give each clump of
      // cattails a broad irregular bed, even on the driest landing.
      const wet = (p.front === 'cattail' || p.front === 'rush' || p.front === 'iris' || p.front === 'sedge') && (p.y < 1.4 || inTroutPond(p.x, p.z, 14));
      const pool = wet ? radius * (p.front === 'cattail' ? 1.36 : 1.09) : radius;
      if (a + pool < 0 || b + pool < 0 || a - pool > RES || b - pool > RES) continue;
      const intensity = face ? 220 : p.bush ? 255 : crust ? 38 : p.rock ? Math.min(200, 110 + 90 * p.height) : p.bank ? 116 + 72 * grown : grass ? Math.min(168, 74 + 126 * p.height) : Math.min(250, 132 + 118 * grown);
      const r2 = radius * radius, area = pool * pool;
      // Measure distance over the slope to keep the shadow in
      // contact without drawing a long dark stain down the rock.
      for (let j = Math.max(0, Math.ceil(b - pool)); j <= Math.min(RES - 1, b + pool); j++) {
        for (let i = Math.max(0, Math.ceil(a - pool)); i <= Math.min(RES - 1, a + pool); i++) {
          const dh = surface ? surface.x * (i - a) + surface.z * (j - b) : 0;
          const d2 = (i - a) ** 2 + (j - b) ** 2 + dh * dh;
          if (d2 >= area) continue;
          const at = 2 * (j * RES + i);
          if (wet) this.pixels[at + 1] = Math.max(this.pixels[at + 1], (p.front === 'cattail' ? 255 : 120 + 90 * grown) * (1 - d2 / area));
          const f = 1 - d2 / r2;
          if (f <= 0) continue;
          // Let the shade reach out past the leaves that cast it.
          // On a bank the shader washes brown earth in wherever it is dark, so stay near the stem.
          // Low heath hides the ground right out to its last twigs.
          const wash = heath ? Math.min(1, 2.6 * f) : grass ? f ** 2.4 : p.bank ? f * f : f ** 1.25;
          this.pixels[at] = Math.max(this.pixels[at], wash * intensity);
        }
      }
      // On stone a bed of soil runs from each to its neighbours. One by itself has a
      // faint ring, and where three or four reach the same spot the soil closes.
      if ((p.rock || bald && !p.bank && !p.slope && !p.sapling && !surface && p.y > .6 && p.height < 1.2 && (p.x - bald.x) ** 2 + (p.z - bald.y) ** 2 < 3600) && !p.bush && !crust) {
        const reach = (.62 * p.width + .3) * METRE, most = 26 + 34 * Math.min(1, p.width);
        for (let j = Math.max(0, Math.ceil(b - reach)); j <= Math.min(RES - 1, b + reach); j++) {
          for (let i = Math.max(0, Math.ceil(a - reach)); i <= Math.min(RES - 1, a + reach); i++) {
            const f = 1 - ((i - a) ** 2 + (j - b) ** 2) / (reach * reach);
            if (f > 0) this.beds[j * RES + i] = Math.min(84, this.beds[j * RES + i] + most * Math.min(1, 1.7 * f));
          }
        }
      }
      if (p.slope) {
        const run = p.width * METRE;
        if (p.front === 'windfall') {
          // Carry the contact wash along the two buried ends. Long
          // running roots would falsely darken the path beside a log.
          this.runner(a, b, p.turn - Math.PI / 2, run * (.27 + .08 * p.tint), .13);
          this.runner(a, b, p.turn + Math.PI / 2, run * (.32 - .07 * p.tint), -.16);
          continue;
        }
        const load = face ? 140 : 249;
        this.runner(a, b, p.turn + bearings(p)[1], run * .61, .64 - p.tint, load);
        this.runner(a, b, p.turn + 1.57, run * (.4 + .2 * p.tint), -.48, load);
        this.runner(a, b, p.turn + 3.23, run * (.64 - .25 * p.tint), .63, load);
      }
    }
    for (let i = 0; i < this.beds.length; i++) if (this.beds[i] > this.pixels[2 * i]) this.pixels[2 * i] = this.beds[i];
    if (inTroutPond(cx, cz, RES / METRE)) for (const { col, row, wet, pools } of pondSeep()) {
      const i = col - METRE * cx + RES / 2, j = row - METRE * cz + RES / 2;
      if (i < 0 || j < 0 || i >= RES || j >= RES) continue;
      const at = 2 * (j * RES + i) + 1;
      this.pixels[at] = Math.max(wet, this.pixels[at] * pools);
    }
    // A little damp earth at each stone's foot. Follow the same
    // elliptical axes as the lid and stop outside the near patch.
    for (const stone of stones) {
      const a = (stone.x - cx) * METRE + RES / 2 - .5;
      const b = (stone.z - cz) * METRE + RES / 2 - .5;
      const major = stone.radius * METRE + .91;
      const minor = stone.depth * METRE + .79;
      const r = Math.max(major, minor);
      if (a + r < 0 || b + r < 0 || a - r >= RES || b - r >= RES) continue;
      const c = Math.cos(stone.turn), s = Math.sin(stone.turn);
      const ink = Math.min(173, 47 + stone.radius * 421);
      for (let j = Math.max(0, Math.ceil(b - r)); j <= Math.min(RES - 1, b + r); j++) {
        for (let i = Math.max(0, Math.ceil(a - r)); i <= Math.min(RES - 1, a + r); i++) {
          const u = ((i - a) * c + (j - b) * s) / major;
          const v = ((j - b) * c - (i - a) * s) / minor;
          const density = 1 - u * u - v * v;
          if (density <= 0) continue;
          const at = 2 * (j * RES + i);
          this.pixels[at] = Math.max(this.pixels[at], density * ink);
        }
      }
    }
    stampRockFeet(this.pixels, cx, cz, RES, METRE);
    // The two lowest bits at the middle of a cell say if moss is heaped
    // there: 1 for none, 2 for a clump, 3 for a big one. As a change to the
    // soil that is far too faint to see.
    const mark = (a: number, b: number, code: number) => {
      // The small step keeps a middle off the edge of its texel.
      const i = Math.floor((a - cx) * METRE + .04) + RES / 2, j = Math.floor((b - cz) * METRE + .04) + RES / 2;
      if (i < 0 || j < 0 || i >= RES || j >= RES) return;
      const at = 2 * (j * RES + i);
      this.pixels[at] = this.pixels[at] & 252 | code;
    };
    // On a cliff every shrub stands in a ledge of its own. footholds() in
    // b2/ground-marks.js draws them, and it reads where off the damp channel,
    // for no soil is damp up there. Texels by the middle of a cell hold its two
    // widest plants: how far the ledge runs, where the stem is, and the sum of
    // those three, so that a patch of damp soil is never read for a ledge.
    for (const { heart, plants } of hanging.values()) {
      plants.sort((a, b) => b.width - a.width);
      const [first] = plants, second = plants.find(p => Math.hypot(p.x - first.x, p.z - first.z) > .75);
      [first, second].forEach((p, n) => {
        if (!p) return;
        const note = [200 * THREE.MathUtils.clamp(.13 + .33 * p.width, .22, 1.1), 128 + 70 * (p.x - heart.x), 128 + 70 * (p.z - heart.z)].map(Math.round);
        note.push(note[0] + note[1] + note[2] & 255);
        const i = Math.floor((heart.x - cx) * METRE + .04) + RES / 2 + 3 * n - 3, j = Math.floor((heart.z - cz) * METRE + .04) + RES / 2 + 1;
        if (i < 0 || j < 0 || i + 2 >= RES || j + 1 >= RES || nearGroundAt(heart.x, heart.z) < 1.15) return;
        note.forEach((value, k) => { this.pixels[2 * (k < 3 ? j * RES + i + k : (j + 1) * RES + i) + 1] = value; });
      });
    }
    mossCells(cx - RES / 2 / METRE, cz - RES / 2 / METRE, RES / METRE, (_, __, a, b) => mark(a, b, 1));
    for (const p of clumps) mark(p.x, p.z, p.big ? 3 : 2);
    for (const { x: a, z: b, code } of trailTurns()) {
      if (Math.max(Math.abs(a - cx), Math.abs(b - cz)) > RES / 2 / METRE) continue;
      mark(a + .25, b, code & 3);
      mark(a, b + .25, code >> 2 & 3);
      mark(a - .25, b, code >> 4 & 3);
      mark(a, b - .25, code >> 6);
    }
    this.map.needsUpdate = true;
    landingInk(cx, cz, GU.uLanding.value, GU.uShingle.value);
    GU.tLitter.value = this.map;
    GU.uLitter.value.set(cx, cz, METRE / RES);
  }

  dispose(): void {
    if (GU.tLitter.value === this.map) {
      GU.tLitter.value = null;
      GU.uLitter.value.z = 0;
      GU.uShingle.value.w = 0;
    }
    this.map.dispose();
  }
}

// One tapered trunk and 31 boughs, each made from the same six faces.
// Keep this count shared with the shader's spacing along the leader.
export const SAPLING_ROWS = 32;
export const JUNIPER_ROWS = 9 * (3 + 4 + 1);
export const SAPLING_FADE = .42;

// How much larger than 256 pixels each plant is painted. Some phones and older graphics
// cards take no sheet over 8,192 pixels, and at 22 rows this comes to 8,096.
const SHARP = 1.4375;

// A sheet stands in its own shade: each texel of the shadow map holds one depth,
// and where the sun rakes along the sheet the next few centimetres lie behind it.
// Small leaves hid that. On a painted mass it shows as stripes. Ask a little
// nearer the sun, the more so the steeper its light comes in.
const OWN_SHADE = 'float exposure = shadowWash(P + vec3(0.,.095,0.));';
const CLEAR_SHADE = `vec3 beam = normalize(vec3(uShadeMatrix[0].z,uShadeMatrix[1].z,uShadeMatrix[2].z));
      vec3 sheet = cross(dFdx(vWorld),dFdy(vWorld));
      float faces = clamp(abs(dot(beam,sheet)) / max(length(sheet),1e-12),.2,1.);
      float exposure = shadowWash(P + vec3(0.,.095,0.) - beam * (.02 + .08 * sqrt(1. - faces * faces) / faces));`;

// A walker looks down on low heath, and upright sheets seen from above look like
// planks laid in an X. Lean each one back from the eye, the more so the squarer
// it faces that way. Its foot stays put. One seen along its edge leans nowhere,
// and gives way to the other two.
const swung = (d: number) => `mat2(${[Math.cos(d), -Math.sin(d), Math.sin(d), Math.cos(d)].map(v => v.toFixed(4))})`;
const CREEPERS = `if (aInst.w < .5 && cell == ${SPRAY_INK.juniper}.) {`;
const LEANING = `bool heath = aInst.w < .5 && (cell == ${SPRAY.sweetfern}. || cell == ${SPRAY.blueberry}. || cell == ${SPRAY.bearberry}.
    || cell == ${SPRAY_INK.blueberryTurn}. || cell == ${SPRAY_INK.blueberryWine}. || cell == ${SPRAY_INK.blueberryRust}. || cell == ${SPRAY_INK.crowberry}. || cell == ${SPRAY_INK.cinquefoil}. || cell == ${SPRAY.dogwood}. && M[1].y < .8);
  bool upright = !heath && !crown && !roots && !frond && !cushion && !(${[SPRAY_INK.juniper, SPRAY_INK.shallows, SPRAY_INK.inlet, SPRAY_INK.margin].map(ink => `cell == ${ink}.`).join(' || ')});
  if (heath || upright && aInst.w < .5) if (abs(aTex.z) > .5) {
    mat2 square = aTex.z < 0. ? ${swung(SQUARE - SECOND_FAN)} : ${swung(BETWEEN - LOW_FAN)};
    stem.xz = square * stem.xz;
    bladeNormal.xz = square * bladeNormal.xz;
  }
  float towards = dot(normalize((mat3(M) * vec3(bladeNormal.x,0.,bladeNormal.z)).xz),normalize(sight.xz + .0001));
  vec2 ray = normalize(bladeNormal.xz);
  float was = aTex.z < -.5 ? .26 : aTex.z > .5 ? .34 : .1, now = heath ? .3 * was : was;
  #ifndef CASTING
  if (heath) {
    now -= towards * clamp(sight.y / range,0.,.65) * (.2 + .85 * M[1].y / width);
    // The third sheet only fills in where it faces the eye. Askew it is a plank.
    float edgeOn = aTex.z > .5 ? smoothstep(.42,.6,abs(towards)) : smoothstep(.24,.4,abs(towards));
    coverage *= mix(edgeOn,1.,smoothstep(9.,14.,range));
  } else if (upright && aInst.w < .5) {
    // The rest stands upright. A sheet askew to the eye is a streaked column, so it
    // goes, all of it at once and leaf by leaf, and leaves the plant to the others.
    // Looked down on, two sheets that open like a vase are the sides of a bowl:
    // there the one that faces the eye the squarer stands alone and lies back.
    // Right under the lens it only stands up, or its tips would swing into the frame.
    float above = smoothstep(.1,.32,(sight.y - .55 * M[1].y) / range);
    now = mix(was,.3 * was - .4 * smoothstep(3.6,5.8,range) * towards * M[1].y / width,above);
    vec2 eye = normalize(vec2(dot(M[0].xz,sight.xz),dot(M[2].xz,sight.xz)) + .0001);
    float ahead = aTex.z > .5 ? 1. : (aTex.z < -.5 ? 1. : -1.) * (abs(eye.x) - abs(eye.y));
    float least = mix(.47 + .11 * smoothstep(.8,1.6,M[1].y),aTex.z > .5 ? .8 : .58,above);
    coverage *= mix(smoothstep(least,least + .08,abs(towards)) * smoothstep(-.06,.06,ahead + 1. - above),
      smoothstep(.16,.34,abs(towards)),smoothstep(14.,26.,range));
  }
  #endif
  if (heath || upright && aInst.w < .5) {
    stem.xz += ray * (now - was) * aTex.y;
    bladeNormal = vec3(ray.x,-now,ray.y);
  }
  `;
// Seen along its edge a sheet is no plant any more, only a row of dashes, and a
// big-leaved one a streaked column well before that. It goes leaf by leaf: dot by
// dot it would hang in the air as pepper. The pen has to leave it out as well, or
// the outline of the missing leaves stays behind and the ground inside it is bare
// of its washes. What floats on the water is meant to be seen from low down.
const FLOATING = 'vInfo.x > .99 && vInfo.y > 1.5';
const SOLID = 'if (spray.a < mix(.48, .29, smoothstep(4., 24., dist))) discard;';
const SHEETS = 'uniform sampler2D tSprays;';
const FOLDED = 'float cover = mix(smoothstep(.146, .45, broadside), 1., .72 * steep);';
const ASKEW = `${FOLDED}
      if (shrub) coverage *= mix(smoothstep(.36 + .16 * steep,.45 + .17 * steep,broadside),smoothstep(.16,.34,broadside),smoothstep(14.,26.,range));`;
const WASHED = 'base *= spray.rgb / spray.a;';
const FOOTED = `${WASHED}
    base *= mix(vec3(.5,.56,.62),vec3(1.),smoothstep(-.02,vFoot.y,vFoot.x + .06 * (stand - .5)));`;
const LOOKS: [string, string][] = [
  ['uniform float uSprayRows;', 'uniform float uSprayRows;\nin vec2 aHill;\nout vec3 vFoot;'],
  [FOLDED, ASKEW],
  // A larch turns as a whole tree, the same one far off as near by. Half of it
  // gold and half green it shows a ruled seam down the middle.
  [`if (cell == float(TAMARACK_CELL) && age < .4) cell = ${SPRAY_INK.tamarackGold}.;`,
    `if (cell == float(TAMARACK_CELL) && fract(aInst.z * 5.71) > .5) cell = ${SPRAY_INK.tamarackGold}.;`],
  ['if (aInst.w < -.5) {\n    youngTree(M);', 'vFoot = vec3(9.);\n  if (aInst.w < -.5) {\n    youngTree(M);'],
];
// The ground cuts a sheet off along a ruled line, on a hillside right through its
// leaves. Some of them stop a few centimetres short of that, and the lowest hand's
// breadth stands in shade.
const BROADSIDE = `${SOLID}
    float stand = 0.;
    if (vFoot.x < .55) {
      stand = vnoise(vWorld.xz * 19.);
      float through = smoothstep(.08,.45,vFoot.z - vFoot.x), least = .62 * vFoot.y * (stand - .4);
      if (through > 0.) least += through * (.45 * vnoise(vWorld.xz * 4.7 + vWorld.y * 2.3) + .12 * stand - .17);
      if (vFoot.x < least) discard;
    }
    if (uFlip > 0. && !(${FLOATING})) {
      vec3 plane = cross(dFdx(vWorld),dFdy(vWorld));
      float facing = abs(dot(cameraPosition - vWorld,plane)) / max(dist * length(plane),1e-12);
      if (facing < .17 + .07 * vnoise(vL.xy * vec2(textureSize(tSprays,0)) / 17.)) discard;
    }`;
// Warm pockets along the banks tint every plant in them. Those painted in their
// autumn colours need little of it, or crimson and the last green all go orange.
const BRONZE = 'float bronze = smoothstep(.33, .86, warm) * smoothstep(.13,.76,level);';
const TURNED = `float turned = cell == ${SPRAY.sumac}. || cell >= ${SPRAY_INK.sumacHigh}. && cell <= ${SPRAY_INK.dogwoodTurn}. ? .22 : 1.;
  float bronze = turned * smoothstep(.33, .86, warm) * smoothstep(.13,.76,level);`;
const FLAME = 'float flame = smoothstep(-.15, .66, bank + .5 * (aInst.z - .5));';
// Close by, a sheet seen along its edge is a row of dashes standing in the air.
// It goes sooner than the shared shader lets it. Two more stand at the same root.
const SLIVER = 'smoothstep(.045, .205, broadside)';
// The same for birch and rowan in the brush, where a leafy sheet at a slant is a
// streaked column.
const SLANT = 'coverage *= smoothstep(.055, .24, broadside);';
// A plant fades by losing its pixels one by one, and turns to pepper on the way.
// Let it lose whole leaves, the ones in shade first. The last few would hang in
// the air by themselves, so they all go at once.
const PEPPER = 'else if (hash12(texel) >= vInfo.w) discard;';
const NEEDLES = 'float cutoff = mix(hash12(texel), 1. - spray.a, .42);';
// Far off, where the brush runs out, holes in it are lace against the sky. There
// a plant goes from its outer boughs inward and stays whole at the heart.
const HEART = `vec2 bough = fract(vL.xy * vec2(4.,${ROWS}.)) - vec2(.5,.2);
        float inward = clamp(.02 + 1.05 * length(bough * vec2(1.8,1.05)) + .5 * (vnoise(texel / 21.) - .5),.02,.98), off = smoothstep(13.,19.,dist);`;
const CLUMPS = `${HEART}
        float cutoff = mix(mix(clamp(.5 + 1.7 * (vnoise(texel / 7.) - .5),.02,.98), 1. - spray.a, .3), inward, off);`;
const LEAVES = `else {
        ${HEART}
        if (mix(clamp(.5 + 1.5 * (vnoise(texel / 17.) - .5) + .4 * (.45 - smoothstep(.1,.5,dot(spray.rgb,vec3(.3,.6,.1)) / spray.a)),.02,.98), inward, max(.6,off)) >= vInfo.w) discard;
      }`;
// The shrubs whose leaves are big enough to tell one from the next.
const BROAD_LEAVES: (keyof typeof SPRAY_INK)[] = ['willow', 'sumac', 'alder', 'thorn', 'dogwood', 'hazel', 'rowan', 'hobblebush', 'osier', 'witchhazel',
  'birchSpur', 'birchFork', 'birchLean', 'birchYoung', 'coppice', 'sumacHigh', 'sumacLow', 'rowanBare', 'dogwoodTurn'];
const FADING = 'vInfo = vec4(ink, 0., walkThrough ? 1. : 0., coverage);';
// What lies on the water is no plant. It takes no autumn colour, no light comes
// through it, it is lit from above, and it stays whole however low the eye is.
const AFLOAT = `bool afloat = aInst.w < .5 && (cell == ${SPRAY_INK.shallows}. || cell == ${SPRAY_INK.inlet}. || cell == ${SPRAY_INK.margin}.);
  if (afloat) {
    vColor = vec3(1.);
    vL.z = .09;
    coverage = 1. - smoothstep(reach * (falloff + .13 * aInst.z), reach - 2., distance(root, uReach.xy));
    vFoot = vec3(9.);
    // Turned about, the two short sheets of a bank would lay its water on the land.
    if (cell == ${SPRAY_INK.margin}. && abs(aTex.z) > .5) coverage = 0.;
  }
  if (aInst.w < .5 && cell >= ${SPRAY_INK.swaleSedge}. && cell <= ${SPRAY_INK.swaleBloom}.) coverage *= smoothstep(${SWALE_NEAR}.,${SWALE_NEAR + 9}.,distance(root,uReach.xy));
  `;
const ROUNDED = 'vN = vec3(local.x, width * .27, local.z);';
// The same goes for a tall fern or heath, the more so the narrower it stands.
const GONE = `#ifndef CASTING
  if (aInst.w < .5 && !crown && !upright) {
    float slant = abs(dot(normalize(mat3(M) * vec3(normal.x,0.,normal.z)),sight)) / range;
    coverage *= mix(1.,smoothstep(.3,.5,slant * min(1.,1.25 * width / M[1].y)),smoothstep(.8,1.3,M[1].y));
  }
#endif
  if (!crown && !cushion) vFoot = vec3(wp.y - M[3].y - dot(aHill,wp.xz - M[3].xz),min(mix(.19,.36,aInst.w),.3 * M[1].y),stem.y * M[1].y);
  bool broad = !crown && (${BROAD_LEAVES.map(kind => `cell == ${SPRAY_INK[kind]}.`).join(' || ')});
  ` + AFLOAT + FADING.replace('0.', 'afloat ? 2. : broad ? 1. : 0.').replace('coverage', 'coverage < .26 ? 0. : coverage');
// The leaves that would hide the walker are cut away. Take no more than that,
// let the cut follow the leaves and ink its edge, or it looks like a bite out of
// the shrub.
const APERTURE = 'if (length(gap) < aperture || dist < 1.1) discard;';
const FRAYED = `float fray = length(gap) - aperture + .2 - .24 * (vnoise(vWorld.xz * 2.4 + vWorld.y * vec2(1.7,2.2)) - .45)
        - .05 * (.5 - smoothstep(.1,.5,dot(spray.rgb,vec3(.3,.6,.1)) / spray.a));
      if (fray < 0. || dist < 1.1) discard;
      if (fray < .02) spray.rgb *= .55;`;

// The strokes that run over the pond run on over what floats at its edge. They
// are drawn in the dam's own frame, so ask the dam where it stands.
const SHADED = 'c *= mix(vec3(1.), vec3(.58,.69,.81), exposure * day);';
const rippled = () => {
  const { centre, c, s } = damFrame(), n = (v: number) => v.toFixed(5);
  return SHADED + `
    if (${FLOATING}) {
      vec2 q = mat2(${n(c)},${n(s)},${n(-s)},${n(c)}) * (P.xz - vec2(${n(centre.x)},${n(centre.z)})) * vec2(.96,7.4);
      float run = vnoise(q + vec2(uTime * .27,-uTime * .67)), turn = vnoise(q * .42 - uTime * vec2(.25,.21)), wet = smoothstep(.02,.12,base.b - base.r);
      c = mix(c * mix(1.,.85 + .23 * turn,wet),vec3(.84,.99,.94) * uLight,wet * .65 * smoothstep(.698,.81,.65 * run + .35 * turn) * (1. - smoothstep(19.,46.,dist)));
    }`;
};

export class Understory {
  private readonly reach = new THREE.Vector4(Infinity, Infinity, GREEN, EDGE);
  private readonly atlas = paintSprays(SHARP);
  private readonly litter = new Litter();
  private readonly material = undergrowthMaterial(this.atlas, this.reach);
  readonly mesh = new THREE.InstancedMesh(sprays(), this.material, MAX_ROOTS);
  private readonly accents = new THREE.InstancedBufferAttribute(new Float32Array(MAX_ROOTS * 4), 4);
  private readonly companion = new THREE.InstancedBufferAttribute(new Uint8Array(MAX_ROOTS), 1);
  private readonly transition = new THREE.InstancedBufferAttribute(new Float32Array(MAX_ROOTS), 1);
  // The slope of the ground under each plant.
  private readonly hill = new THREE.InstancedBufferAttribute(new Float32Array(MAX_ROOTS * 2), 2);
  private crowns = new Map<Root, number>();
  private lastPaint = -Infinity;
  private readonly plots = new Map<number, Bank & { floor?: Root[]; moss?: MossClump[] }>();
  private readonly stones: Stone[] = [];
  private readonly moss: MossClump[] = [];
  private readonly transform = new THREE.Matrix4();
  private previous = { x: Infinity, z: Infinity };
  private occupied: Point[] = [];
  private readonly active: Root[] = [];
  private readonly wood: Limb[] = [];
  private readonly wings?: Pollinators;

  constructor(withWildlife = true) {
    // The material counts rows of 256 pixels. This sheet is larger than that.
    this.material.uniforms.uSprayRows.value = ROWS;
    const drying = CLEARINGS.find(p => p.id === 'dam_crest');
    if (drying) GU.uDrying.value.set(drying.from.x, drying.from.z, drying.dx, drying.dz);
    const marsh = CLEARINGS.find(p => p.id === 'heron_marsh');
    if (marsh) GU.uTrout.value.set(marsh.from.x, marsh.from.z, marsh.dx, marsh.dz);
    const cairn = CLEARINGS.find(p => p.id === 'the_beacon');
    if (cairn) GU.uCairn.value.set(cairn.from.x, cairn.from.z, cairn.dx, cairn.dz);
    for (const pass of [this.material, this.material.userData.mirror]) {
      if (!pass.fragmentShader.includes(OWN_SHADE) || ![SHEETS, SOLID, WASHED].every(line => pass.fragmentShader.includes(line)) || !pass.fragmentShader.includes(SHADED) || !pass.fragmentShader.includes(APERTURE) || !pass.fragmentShader.includes(PEPPER) || !pass.fragmentShader.includes(NEEDLES) || ![CREEPERS, BRONZE, FLAME, FADING, ROUNDED, SLIVER, SLANT, ...LOOKS.map(([line]) => line)].every(line => pass.vertexShader.includes(line)))
        console.warn('undergrowth: the shared shader has lines this file no longer knows');
      for (const [line, more] of LOOKS) pass.vertexShader = pass.vertexShader.replace(line, more);
      pass.vertexShader = pass.vertexShader.replace(CREEPERS, LEANING + CREEPERS).replace(BRONZE, TURNED).replace(FLAME, FLAME.replace('=', '= turned *'))
        .replace(FADING, GONE).replace(ROUNDED, ROUNDED.replace('= ', '= afloat ? vec3(0.,1.,0.) : ')).replace(SLIVER, 'smoothstep(.13, .31, broadside)').replace(SLANT, SLANT.replace('.055, .24', '.19, .42'));
      pass.fragmentShader = pass.fragmentShader.replace(SHEETS, SHEETS + '\nin vec3 vFoot;').replace(SOLID, BROADSIDE).replace(WASHED, FOOTED).replace(OWN_SHADE, CLEAR_SHADE).replace(APERTURE, FRAYED).replace(PEPPER, LEAVES).replace(NEEDLES, CLUMPS).replace(SHADED, rippled());
      pass.defines.GRASS_CELL = SPRAY.grass;
      pass.defines.OAT_CELL = SPRAY.oats;
      pass.defines.FERN_CELL = SPRAY.fern;
      pass.defines.BRACKEN_CELL = SPRAY.bracken;
      pass.defines.FERN_CURL = SPRAY_INK.fernCurl;
      pass.defines.BRACKEN_CURL = SPRAY_INK.brackenCurl;
      pass.defines.LICHEN_CELL = SPRAY.lichen;
      pass.defines.JACKPINE_CELL = SPRAY.jackpine;
      pass.defines.SAPLING_TIPS = SAPLING_ROWS - 2;
      pass.defines.SAPLING_FADE = SAPLING_FADE;
      pass.defines.SPRUCE_CELL = SPRAY.spruce;
      pass.defines.CEDAR_CELL = SPRAY.cedar;
      pass.defines.TAMARACK_CELL = SPRAY.tamarack;
      pass.defines.BARK_CELL = BARK;
      pass.defines.FIRST_ROOT = SPRAY.buttress;
      pass.defines.LAST_ROOT = SPRAY.rootwood;
    }
    this.mesh.name = 'Fern beds, shore plants and the bush edge';
    // Before the trees and everything built. A leaf is quicker to paint than
    // what stands behind it, and none of that need be painted where one hides it.
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.geometry.setAttribute('aInst', this.accents);
    this.mesh.geometry.setAttribute('aCompanion', this.companion);
    this.mesh.geometry.setAttribute('aTransition', this.transition);
    this.mesh.geometry.setAttribute('aHill', this.hill);
    this.hill.setUsage(THREE.DynamicDrawUsage);
    this.transition.setUsage(THREE.DynamicDrawUsage);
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
    const resized = this.reach.z !== green;
    const same = !resized && this.sameCamp(camp);
    this.reach.set(x, z, green, edge);
    const step = (x - this.previous.x) ** 2 + (z - this.previous.z) ** 2;
    // Replaying a landing can reset the paint clock in place. In
    // that case a stored transition can be minutes in the future.
    const rewind = GU.uTime.value < this.lastPaint;
    this.lastPaint = GU.uTime.value;
    if (!rewind && same && step < 9) return;
    // A timed quality probe can redraw both rungs in one frame.
    // Never keep the outgoing rung's extra branches on a rollback.
    const jump = resized || rewind || step > 64;
    this.previous.x = x;
    this.previous.z = z;
    if (!same) this.occupied = camp.flatMap(({ position: p }) => p ? [{ x: p.x, z: p.z }] : []);
    const needed = new Set<number>();
    this.active.length = 0;
    this.wood.length = 0;
    this.stones.length = 0;
    this.moss.length = 0;
    // Beyond the usual ground cover, cache just the banks. Include a
    // five-metre overhang for plants rooted outside their parent's plot.
    const grove = light ? 77 : 128;
    const span = grove + 6;
    const rangeOf = (p: Root) => p.range ? Math.min(green, p.range) : p.sapling ? grove : longView(p) ? edge : green;
    const occupied = (x: number, z: number, room: number) =>
      this.occupied.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < room * room);
    for (let col = Math.floor((x - span) / PLOT); col <= Math.floor((x + span) / PLOT); col++) {
      for (let row = Math.floor((z - span) / PLOT); row <= Math.floor((z + span) / PLOT); row++) {
        const dx = Math.max(0, Math.abs(x - (col + .5) * PLOT) - PLOT / 2);
        const dz = Math.max(0, Math.abs(z - (row + .5) * PLOT) - PLOT / 2);
        if (dx * dx + dz * dz > span * span) continue;
        const key = col * 65536 + row;
        needed.add(key);
        let plot = this.plots.get(key);
        if (!plot) {
          plot = bankPlot(col, row);
          this.plots.set(key, plot);
        }
        const close = dx * dx + dz * dz <= (edge + 6) ** 2;
        if (close) {
          if (!plot.floor) {
            plot.floor = plantPlot(col, row);
            plot.stones.push(...forestShelves(col, row, plot.floor), ...trailChips(col, row, plot.floor));
            carryPlot(col, row, plot.floor, plot.stones);
            plot.moss = mossClumps(col, row, plot.floor, plot.stones);
          }
          for (const p of plot.moss!) if (!occupied(p.x, p.z, 3.35)) this.moss.push(p);
          for (const stone of plot.stones) {
            if ((x - stone.x) ** 2 + (z - stone.z) ** 2 > (edge + 1) ** 2) continue;
            if (!occupied(stone.x, stone.z, 2.35 + stone.radius)) this.stones.push(stone);
          }
        }
        for (const plants of [plot.plants, close ? plot.floor : undefined]) {
          if (!plants) continue;
          for (const plant of plants) {
            const range = rangeOf(plant);
            const d2 = (x - plant.x) ** 2 + (z - plant.z) ** 2;
            if (d2 > (range + 1) ** 2 || plant.swale && d2 < SWALE_NEAR ** 2) continue;
            if (!plant.bush && occupied(plant.x, plant.z, 2.35 + plant.width * .6)) continue;
            this.active.push(plant);
          }
        }
      }
    }
    for (const key of this.plots.keys()) if (!needed.has(key)) this.plots.delete(key);
    // Give fallen pines priority over small scree, even across seams.
    // Keep every complete high outcrop. Resolve its wood below.
    const fallen = this.active.filter(p => p.front === 'windfall');
    let keep = 0;
    for (const q of this.stones) {
      if (q.rise > .03 && q.rise < .92 && fallen.some(p => overRock(p, q))) continue;
      this.stones[keep++] = q;
    }
    this.stones.length = keep;
    // Only draw full forks where the entire tree clears the rock. On
    // scree keep just the leafy mat so no painted branch cuts the slab.
    for (let i = 0; i < this.active.length; i++) {
      const p = this.active[i];
      if (!p.slope) continue;
      if (this.stones.some(q => overRock(p, q))) {
        this.active[i] = { ...p, front: p.back === 'fern' ? 'bracken' : 'fern',
          height: p.height * .69, width: p.width * .72 };
      } else if ((x - p.x) ** 2 + (z - p.z) ** 2 <= 13 ** 2) windfall(p, this.wood);
    }
    // Each fork also gets one little clump of ground cover at its bend.
    const remaining = MAX_ROOTS - this.wood.length * 1.25;
    // Never split a shelf, even when a whole rocky point fits in view.
    const limit = Math.floor(remaining / 12);
    if (this.stones.length > limit) {
      const distance = (p: Point) => (p.x - x) ** 2 + (p.z - z) ** 2;
      this.stones.sort((a, b) => distance(a) - distance(b));
      this.stones.length = limit;
    }
    const slots = remaining - this.stones.length * 3;
    if (this.active.length > slots) {
      const distance = (p: Root) => ((p.x - x) ** 2 + (p.z - z) ** 2) / rangeOf(p) ** 2;
      this.active.sort((a, b) => distance(a) - distance(b));
      this.active.length = slots;
    }
    this.mesh.count = this.active.length;
    this.wings?.settle(this.active, this.previous);
    this.litter.update(x, z, this.active, this.stones, this.moss);
    this.mesh.visible = this.mesh.count > 0 || this.stones.length > 0;
    for (let i = 0; i < this.mesh.count; i++) {
      const p = this.active[i];
      const c = Math.cos(p.turn) * p.width, s = Math.sin(p.turn) * p.width;
      if (p.afloat) {
        // Its three sheets lie one on another, a finger's width above the water.
        const run = p.height / p.width;
        this.transform.set(c, s * run, 0, p.x, 0, .008, .03, p.y + WATER, -s, c * run, 0, p.z, 0, 0, 0, 1);
        this.mesh.setMatrixAt(i, this.transform);
        const own = SPRAY_INK[p.pool ?? 'shallows'];
        this.accents.setXYZW(i, own, own, p.tint, 0);
        this.companion.setX(i, rangeOf(p));
        continue;
      }
      const slope = p.slope ?? p.bank ?? p.matSlope ?? hug(p);
      const riseX = slope ? slope.x * c - slope.z * s : 0;
      const riseZ = slope ? slope.x * s + slope.z * c : 0;
      const tip = p.bank && p.front !== 'lichen'
        ? -.21 * p.height / Math.max(1, Math.hypot(p.bank.x, p.bank.z)) : 0;
      this.transform.set(c, tip * (p.bank?.x ?? 0), s, p.x, riseX, p.height, riseZ, p.y,
        -s, tip * (p.bank?.z ?? 0), c, p.z, 0, 0, 0, 1);
      this.mesh.setMatrixAt(i, this.transform);
      const ground = slopeUnder(p);
      this.hill.setXY(i, ground?.x ?? 0, ground?.z ?? 0);
      // Blades that stand among the leaves of low heath show only as cut slips.
      // A bright shrub is one plant down to its foot, and a crust of lichen has
      // no leafy sheet standing up in it.
      const closed = p.swale || !p.bush && (BRIGHT.has(p.front) || p.front === 'lichen' || (p.back === 'grass' || p.back === 'oats') && (p.front === 'sweetfern' || !!HEATH[p.front]));
      const own = frontDrawing(p);
      this.accents.setXYZW(i, own, closed ? own : SPRAY[p.back], p.tint, +p.bush);
      const choices = p.bush && !p.slope ? COMPANIONS[p.front] : undefined;
      const index = choices ? Math.floor(p.tint * choices.length) : 0;
      const other = choices && choices[index] === p.back ? choices[(index + 1) % choices.length] : choices?.[index];
      // Soft plants always repeat their front, leaving this byte free
      // to carry the draw distance without adding a vertex attribute.
      // In the brush a rowan holds its leaves on one side longer than on the other.
      const beside = p.front === 'rowan' && p.tint > .52 ? SPRAY_INK.rowanBare : other && SPRAY[other];
      this.companion.setX(i, !p.bush ? rangeOf(p) : other ? beside! : own);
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
        this.hill.setXY(j, slope.x, slope.z);
        this.accents.setXYZW(j, BARK + 1 + Math.floor((1 - root.tint) * 2.99), SPRAY.juniper, root.tint, 0);
        this.companion.setX(j, 11);
      }
    }
    // Three instances share a transform. The first two wrap the six
    // walls, the third closes the top with three pairs of triangles.
    for (const p of this.stones) {
      const c = Math.cos(p.turn), s = Math.sin(p.turn);
      const along = (p.grade.x * c + p.grade.z * s) * p.radius;
      const across = (p.grade.z * c - p.grade.x * s) * p.depth;
      this.transform.set(c * p.radius, 0, -s * p.depth, p.x, along, p.rise, across, p.y,
        s * p.radius, 0, c * p.depth, p.z, 0, 0, 0, 1);
      for (let part = 0; part < 3; part++) {
        const i = this.mesh.count++;
        this.mesh.setMatrixAt(i, this.transform);
        this.accents.setXYZW(i, 0, 0, p.tint, 2 + part);
        this.companion.setX(i, 0);
      }
    }
    // Use free rows of the same mesh for the nearest crowns. A tree
    // either gets every limb or keeps its existing painted silhouette.
    // No plant, rock or fallen branch loses its place in the buffer.
    const rows = SAPLING_ROWS;
    const clock = 1 + GU.uTime.value;
    const distance = (p: Root) => (p.x - x) ** 2 + (p.z - z) ** 2;
    const closeTrees: number[] = [];
    const junipers: number[] = [];
    for (let i = 0; i < this.active.length; i++) {
      const p = this.active[i];
      if (p.front === 'juniper' && !p.bush && distance(p) < 13 ** 2) junipers.push(i);
      if ((p.front === 'spruce' || p.front === 'cedar' || p.front === 'jackpine' || p.front === 'tamarack') && p.height > 1.2 && distance(p) < 17 ** 2) closeTrees.push(i);
    }
    closeTrees.sort((a, b) => distance(this.active[a]) - distance(this.active[b]));
    const next = new Map<Root, number>();
    // The nearest trees can trade places every three metres. Hold the
    // outgoing crown for one more update, then let the shader crossfade
    // both forms on the paint clock, including shadows and reflections.
    const room = Math.floor((MAX_ROOTS - this.mesh.count) / rows);
    const treeLimit = Math.min(light ? 6 : 14, room);
    // From nine metres on the shader thins the limbs out into specks, so there
    // the painted sheets alone make a cleaner tree.
    const close = (tree: Root) => distance(tree) < 9.2 ** 2;
    const put = (index: number, start: number) => {
      const tree = this.active[index];
      next.set(tree, start);
      this.transition.setX(index, start);
      this.mesh.getMatrixAt(index, this.transform);
      this.accents.setY(index, -1 - SPRAY[tree.back]);
      for (let j = 0; j < rows; j++) {
        const i = this.mesh.count++;
        this.mesh.setMatrixAt(i, this.transform);
        this.accents.setXYZW(i, SPRAY[tree.front], +tree.bush, tree.tint, -1 - j);
        this.companion.setX(i, SPRAY[tree.front]);
        this.transition.setX(i, start);
      }
    };
    if (!jump) {
      for (let rank = 0; rank < closeTrees.length && next.size < room; rank++) {
        const index = closeTrees[rank], tree = this.active[index];
        const previous = this.crowns.get(tree);
        if (previous === undefined) continue;
        const remaining = Math.max(0, SAPLING_FADE - (clock - Math.abs(previous)));
        if (rank < treeLimit && close(tree)) put(index, previous >= 0 ? previous : clock - remaining);
        else if (previous >= 0 && distance(tree) < 14 ** 2) put(index, remaining - clock);
      }
    }
    for (const index of closeTrees.slice(0, treeLimit)) {
      if (next.size >= room || !close(this.active[index])) break;
      if (!next.has(this.active[index])) put(index, jump ? 0 : clock);
    }
    this.crowns = next;
    // Nine juniper stems each carry two folded wings and one spine.
    // Three clusters of three fruits use four rows apiece. Exchange
    // the entire plant together and only when spare rows permit.
    const sprays = JUNIPER_ROWS;
    const available = Math.floor((MAX_ROOTS - this.mesh.count) / (sprays + 1));
    junipers.sort((a, b) => distance(this.active[a]) - distance(this.active[b]));
    for (const index of junipers.slice(0, Math.min(light ? 16 : 32, available))) {
      const p = this.active[index];
      this.mesh.getMatrixAt(index, this.transform);
      this.accents.setY(index, -1 - SPRAY[p.back]);
      this.transition.setX(index, 0);
      if (distance(p) > 6.3 ** 2) {
        // From six metres on the shader thins the shoots out into specks.
        // Keep a whole painted bush behind them until the player is closer.
        const i = this.mesh.count++;
        this.mesh.setMatrixAt(i, this.transform);
        this.accents.setXYZW(i, SPRAY.juniper, SPRAY[p.back], p.tint, 0);
        this.companion.setX(i, rangeOf(p));
        this.transition.setX(i, 0);
        this.hill.setXY(i, this.hill.getX(index), this.hill.getY(index));
      }
      for (let j = 0; j < sprays; j++) {
        const i = this.mesh.count++;
        this.mesh.setMatrixAt(i, this.transform);
        this.accents.setXYZW(i, SPRAY.juniper, 0, p.tint, 5 + j);
        this.companion.setX(i, SPRAY.juniper);
      }
    }
    for (const attribute of [this.mesh.instanceMatrix, this.accents, this.companion, this.transition, this.hill]) {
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
    this.crowns.clear();
  }
}
