/** Low plants along the actual worn ribbon, including its wandering bends.
 * Positions belong to 20 m plots, so a patch can straddle a tile seam. */
import { COUNTRY } from '../../data/country.ts';
import { MAIN_CARRIES } from '../../data/falls.ts';
import { FISH_BLAZE, HOURGLASS } from '../../data/hourglass.ts';
import { bypasses } from '../../data/river.ts';
import { bushEdge } from '../../sim/country.ts';
import { lakeNoise } from '../../sim/lakes.ts';
import { nearGroundAt } from '../ground.ts';
import { dryRows, trailRows, trailSeed, type TrailRow } from '../portage-trails.ts';
import { seededRandom } from '../scatter.ts';
import type { Clearing } from './clearings.ts';
import type { Root, Stone } from './understory.ts';
import type { Spray } from '../art/sprays.ts';

type Point = { x: number; z: number };
type Plant = (u: number, v: number, front: Spray, back: Spray, height: number, width: number, r: () => number) => void;
type Site = (u: number, v: number, radius: number) => (Point & { y: number }) | undefined;
type Soil = {
  nearbyClearings(west: number, north: number): Clearing[];
  offSite(places: Clearing[], x: number, z: number, room: number): boolean;
  fitsBank(plant: Root, slope: Point, air: number): boolean;
  seated(p: Stone, shelf: boolean, lift: number): boolean;
};

function grade({ x, z }: Point, d: number): Point {
  return {
    x: (nearGroundAt(x + d, z) - nearGroundAt(x - d, z)) / (2 * d),
    z: (nearGroundAt(x, z + d) - nearGroundAt(x, z - d)) / (2 * d),
  };
}

// The plants on the crossing anticipate the country at the far end.
type Bed = { leaf: Spray; runner: Spray; flower: Spray; tree: Spray; shrub: Spray; reach: number; spread: number };
const beds: Record<string, Bed> = {
  'c-p1': { tree: 'tamarack', shrub: 'willow', flower: 'iris', leaf: 'sedge', runner: 'fern', reach: 1.1, spread: 1.44 },
  'c-p2': { tree: 'blackSpur', shrub: 'sumac', flower: 'fireweed', leaf: 'bracken', runner: 'oats', reach: .85, spread: 1.6 },
  'c-p3': { tree: 'coppice', shrub: 'dogwood', flower: 'trillium', leaf: 'fern', runner: 'sweetfern', reach: 1.03, spread: 1.68 },
  'c-p4': { tree: 'jackpine', shrub: 'thorn', flower: 'goldenrod', leaf: 'sweetfern', runner: 'oats', reach: .62, spread: 1.46 },
  'c-p5': { tree: 'cedar', shrub: 'witchhazel', flower: 'bell', leaf: 'juniper', runner: 'fern', reach: .86, spread: 1.87 },
  'c-p6': { tree: 'bentSpur', shrub: 'rowan', flower: 'fireweed', leaf: 'bracken', runner: 'juniper', reach: .91, spread: 1.81 },
  'the-gate': { tree: 'coppice', shrub: 'hobblebush', flower: 'daisy', leaf: 'oats', runner: 'grass', reach: .91, spread: 1.34 },
  'draw-falls': { tree: 'silverSpur', shrub: 'alder', flower: 'trillium', leaf: 'fern', runner: 'sedge', reach: 1.09, spread: 1.64 },
  'twin-chutes': { tree: 'tamarack', shrub: 'osier', flower: 'iris', leaf: 'rush', runner: 'sedge', reach: 1.08, spread: 1.19 },
  'granite-narrows': { tree: 'forkedSpur', shrub: 'juniper', flower: 'bell', leaf: 'juniper', runner: 'sweetfern', reach: .66, spread: 2.12 },
};

// Vary the existing silhouettes on the closed side. Keep every stem at
// the walking limit and the ground layer under its crown.
function fringe(plants: Root[], rows: TrailRow[], habitat: Bed): void {
  if (!rows.length) return;
  const changed: Root[] = [];
  for (const p of plants) {
    if (!p.bush || p.slope || p.height < 1.8 || bushEdge(p.x, p.z) > 4.8) continue;
    if (!rows.some(q => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 105)) continue;
    const open = lakeNoise(p.x, p.z, 7.3, 704);
    if (open + .74 * p.tint < .3) continue;
    // Keep the gaps between dead tops and young white trunks. A run
    // of identical tall forks would make a second palisade.
    const tree = p.height > 3 || p.tint > .81;
    const front = tree ? habitat.tree : habitat.shrub;
    const distance = tree ? 4.8 : 2.36;
    if (changed.some(q => q.front === front && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < distance ** 2)) continue;
    changed.push(p);
    p.front = front;
    p.back = front === habitat.leaf ? habitat.runner : habitat.leaf;
    if (tree) {
      const h = 3.81 + 2.84 * p.tint + open;
      p.height = front === 'coppice' ? h * .68 : Math.max(p.height, h);
      p.width = Math.min(p.width, 2.53 + .73 * p.tint);
    } else {
      p.height = 1.86 + .97 * p.tint;
      p.width = Math.min(p.width, 1.86 + .45 * open);
    }
  }
}

function paths() {
  return [...COUNTRY.links, ...MAIN_CARRIES, ...bypasses].flatMap((link, index) => {
    if (link.kind !== 'portage') return [];
    const seed = trailSeed(link, index);
    const survey = trailRows(link, seed);
    const rows = dryRows(survey, nearGroundAt);
    const mid = bypasses.includes(link) ? undefined : survey[Math.floor(survey.length / 2)];
    const xs = rows.map(p => p.x), zs = rows.map(p => p.z);
    const centre = mid ? rows.indexOf(mid) : -1;
    return [{ id: link.id, seed, rows, mid, centre, west: Math.min(...xs), east: Math.max(...xs),
      north: Math.min(...zs), south: Math.max(...zs) }];
  });
}

type Path = ReturnType<typeof paths>[number];
let carries: Path[] | undefined;

// A normal at a single row can point back across the path on a tight turn.
// Check against the adjacent line segments, including the curve's inside.
function room(rows: TrailRow[], i: number, x: number, z: number, radius: number): boolean {
  for (let j = Math.max(1, i - 10); j < Math.min(i + 11, rows.length); j++) {
    const a = rows[j - 1], b = rows[j];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    if ((x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2 < radius * radius) return false;
  }
  return true;
}

export function carryVerge(west: number, north: number, size: number, plants: Root[],
  stones: Stone[], soil: Soil): void {
  const nearby = (p: Point, margin: number) => p.x >= west - margin && p.x < west + size + margin &&
    p.z >= north - margin && p.z < north + size + margin;
  for (const path of carries ??= paths()) {
    if (path.west > west + size + 11 || path.east < west - 11 || path.north > north + size + 11 || path.south < north - 11) continue;
    const { id, rows, mid } = path;
    const habitat = beds[id];
    if (!habitat) continue;
    const edge = rows.filter((q, i) => i > 14 && i + 14 < rows.length && nearby(q, 11));
    fringe(plants, edge, habitat);
    const places = soil.nearbyClearings(west, north);
    for (let i = 11; i < rows.length - 11; i++) {
      const p = rows[i];
      if (!nearby(p, 7)) continue;
      for (const side of [-1, 1]) {
        const site: Site = (u, v, radius) => {
          const x = p.x - p.acrossZ * u + p.acrossX * v * side;
          const z = p.z + p.acrossX * u + p.acrossZ * v * side;
          if (x < west || x >= west + size || z < north || z >= north + size) return;
          if (mid && Math.abs((x - mid.x) * mid.acrossZ - (z - mid.z) * mid.acrossX) < 4.6 + radius &&
              Math.abs((x - mid.x) * mid.acrossX + (z - mid.z) * mid.acrossZ) < 3.15 + radius) return;
          if (id === HOURGLASS.id && Math.hypot(x - FISH_BLAZE.x, z - FISH_BLAZE.z) < 4 + radius) return;
          if (bushEdge(x, z) > 0 || !room(rows, i, x, z, 1 + radius) || !soil.offSite(places, x, z, radius)) return;
          const y = nearGroundAt(x, z);
          if (y < .19) return;
          return { x, y, z };
        };
        const plant: Plant = (u, v, front, back, height, width, r) => {
          const turn = Math.PI * 2 * r(), tint = r();
          // The shelf over Sliver Lake already has thick shingle and
          // heather. Small tufts yield to that stone and its ground tint.
          if (id === 'c-p4' && height < .39 && tint < .48) return;
          height = Math.min(1.16, height);
          const point = site(u, v, .71 * width);
          if (!point) return;
          const gap = width * .18;
          if (plants.some(q => !q.bush && (q.x - point.x) ** 2 + (q.z - point.z) ** 2 < gap * gap)) return;
          const slope = grade(point, .38 * width);
          const range = height < .31 ? 13 : height < .43 ? 15 : id === 'c-p4' ? 18 : 28;
          const tuft = { ...point, front, back, turn, tint, width, height, bush: false, matSlope: slope, range };
          if (soil.fitsBank(tuft, slope, Math.min(.012, height * .044))) plants.push(tuft);
        };
        const scree = id === 'granite-narrows' || id === 'c-p6';
        if (mid && Math.abs(i - path.centre) === 8) clearingEdge(path, habitat, i, side, plant);
        shingle(path, i, side, scree, site, stones, soil);
        const seed = (salt: number) => seededRandom(path.seed ^ Math.imul(i * side, salt));
        groundCover(habitat, p, side, scree, seed, plant);
        runners(habitat, id, seed, plant);
        flowers(habitat.flower, seed(57121), plant);
        grasses(p, path.seed + side, seed(17341), plant);
      }
    }
  }
}

// A crescent of flowering plants follows the light at the approach
// to each rest. Taper it into lower leaves at both ends.
function clearingEdge({ seed, centre }: Path, habitat: Bed, i: number, side: number, plant: Plant): void {
  const drift = seededRandom(seed + (i * side) * 479);
  const lead = (i < centre ? 1 : -1) * (seed % 3 ? 1 : -1);
  const main = lead === side;
  const wide = 1.66 + .78 * drift();
  const dir = i < centre ? -1 : 1;
  const n = main ? 31 : 15;
  for (let k = 0; k < n; k++) {
    const t = (k / n - .5) * 2;
    const bank = .87 + .83 * drift();
    const u = (3.9 * t - .82) * dir + drift() - .5;
    const v = wide + 1.44 * t * t - .7 * t + 2.07 * (bank - 1.16);
    const h = (.94 - .68 * t * t) * bank * (main ? .72 : .56);
    const flower = main && k % 4 === 0 && t > -.46 && t < .54;
    const kind = flower ? habitat.flower : k % 3 ? habitat.leaf : habitat.runner;
    plant(u, v, kind, 'grass', h, h * (flower ? 1.02 : 1.49), drift);
  }
}

function shingle({ id, seed, rows }: Path, i: number, side: number, scree: boolean,
  site: Site, stones: Stone[], soil: Soil): void {
  const p = rows[i];
  // Short fans of shingle where a single larger flake has split.
  // The gravel on Sliver Lake already has a dense field of chips.
  const rock = seededRandom(seed ^ Math.imul(i * side, 97111));
  if (rock() < (scree ? .128 : id === 'c-p4' ? .018 : .083)) {
    const v = 1.55 + 1.21 * rock();
    const angle = (rock() - .5) * 1.78;
    const long = Math.atan2(p.acrossX, -p.acrossZ) - angle * side;
    const span = .19 + rock() * (scree ? .33 : .21);
    const tint = .1 + .57 * rock();
    for (const arm of [0, -1, 1]) {
      const u = arm * span * (1 + .64 * rock());
      const radius = arm ? span * (.23 + .46 * rock()) : span;
      const depth = radius * (.43 + .4 * rock());
      const turn = long + (rock() - .5) * .58;
      const q = site(u * Math.cos(angle), v + u * Math.sin(angle) + .15 * rock(), radius);
      if (!q) continue;
      const chip = { ...q, radius, depth, turn, tint, grade: grade(q, radius), rise: .022 };
      if (soil.seated(chip, false, .003)) stones.push(chip);
    }
  }
}

// Each layer has an independent stream. A missing root at a seam or
// a rock face must not advance the streams on the neighbouring plot.
type Stream = (salt: number) => () => number;

function groundCover(habitat: Bed, p: Point, side: number, scree: boolean, seed: Stream, plant: Plant): void {
  // A few broken patches of moss and short shoots soften the
  // step between the grass and the trampled edge of the trail.
  const low = seed(27281);
  const bank = lakeNoise(p.x, p.z, 4.7, side + 4338);
  if (bank + .67 * low() > .34) {
    const v = 1.22 + .63 * low();
    const bend = low() - .5;
    for (let k = -2; k <= 2; k++) {
      const h = (.25 - k * k * .021) * (.74 + .46 * low());
      const moss = (scree || bank < .17) && k % 2 === 0;
      const front = moss ? 'lichen' : k ? 'grass' : habitat.runner;
      plant(k * .32 + .27 * low(), v + .97 * (low() - .5) + bend * k,
        front, moss ? 'lichen' : 'grass', moss ? .095 : h, moss ? .54 : h * 1.94, low);
    }
  }
}

function grasses(p: Point, patchSeed: number, r: () => number, plant: Plant): void {
  const patch = lakeNoise(p.x, p.z, 4.8, patchSeed);
  if (patch + .76 * r() > .42) {
    const v = 1.38 + 1.12 * r();
    const straw = patch > .25;
    for (let j = 0; j < 3; j++) {
      const h = .19 + r() * .23;
      plant(r() - .5, v + .62 * (r() - .5), straw && j === 0 ? 'oats' : 'grass', 'grass', h, h * 1.73, r);
    }
  }
}

function runners(habitat: Bed, id: string, seed: Stream, plant: Plant): void {
  // Bleed uneven lobes of leaves out from the wood edge.
  // Even on the taller shoots, leave the outermost twigs below
  // the gunwale. Only the old bush line carries woody stems.
  const leaf = seed(61099);
  if (leaf() < .28) {
    const spread = 3.36 + 1.62 * leaf();
    const reach = .77 + .41 * leaf();
    const lean = leaf() - .5;
    for (let k = -2; k <= 2; k++) {
      const v = spread + lean * k + (leaf() - .5) * 1.24;
      const h = reach * (1 - .121 * k * k) * (.79 + .36 * leaf());
      const short = v < 3 || Math.abs(k) === 2;
      plant(k * .76 + leaf() * .56, v, short ? habitat.runner : habitat.shrub === 'rowan' ? 'sumac' : habitat.shrub,
        habitat.leaf, Math.min(h, short ? .67 : 1.16), h * 1.49, leaf);
    }
  }
  // Ferns spread along low hollows. The arc of a runner turns back
  // towards the brush, leaving pockets of open ground between fans.
  const bed = seed(39113);
  if (bed() < (id === 'c-p4' ? .16 : .27)) {
    const spread = 2.3 + 1.74 * bed();
    const lean = 1.6 * bed() - .8;
    const high = .75 + .36 * bed();
    const kind = bed() > .28 ? habitat.leaf : habitat.runner;
    for (let k = -3; k <= 3; k++) {
      const t = k / 3;
      const h = high * habitat.reach * (.81 + .29 * bed() - .58 * t * t);
      const reach = spread + lean * t + .43 * t * t + (bed() - .5) * 1.18;
      plant(1.96 * t + .58 * bed(), reach, k % 3 ? kind : habitat.runner, 'grass', h, h * habitat.spread, bed);
    }
  }
}

function flowers(flower: Spray, bloom: () => number, plant: Plant): void {
  // A little group grows from one seed head. The tallest spikes
  // stand at the back, with shorter plants spilling down the bank.
  if (bloom() < .144) {
    const stature = flower === 'trillium' ? .61 : flower === 'fireweed' || flower === 'goldenrod' ? 1.19 : .91;
    const v = 2.18 + 1.83 * bloom();
    const count = 3 + Math.floor(bloom() * 5);
    for (let j = 0; j < count; j++) {
      const t = j / count;
      const h = stature * (1.14 - .57 * t) * (.72 + .41 * bloom());
      plant(1.68 * t * Math.cos(2.4 * j), v + t * (Math.sin(2.4 * j) - .47),
        flower, 'grass', h, h * (.73 + .42 * bloom()), bloom);
    }
  }
}
