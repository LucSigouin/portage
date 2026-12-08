/**
 * The undergrowth of one island, grown by rule (Luc: "the islands need to be more dense and filled with things").
 *
 * The ground is walked on a jittered grid (`STEP` metres) over the island's plan, the walkable ground round it down to
 * the water (its shore, where a canoe lands), the shallows, and the thick bush just past it. At each point:
 *
 * - ground cover, low, almost everywhere (grass, moss, sedge, flowers, pebbles: the character's `low` mix; on the
 *   beach its `beach` mix), so no patch of lawn is left bare;
 * - a clump of the middle layer (ferns, bushes, fireweed, sedge) by chance, with the chance a "thickness": more at the
 *   island's edges, by rocks, trunks and fallen wood, in drifts of a slow noise, less in the open;
 * - in the shallows, reeds in beds and lily pads where the water is calm, by the character's taste for them;
 * - in the thick bush at the edge (no walker goes there), the edge belt: deadfall, young trees, big shrubs, rocks;
 * - under the island's own trees, the forest floor: ferns and moss round each trunk, now and then a young tree at its foot.
 *
 * Then the island's small scenes (`scenes.ts`). Every placement passes one rule (`refusal`, `ground.ts`): never on the
 * ground the game keeps open (landings, the way up, camps but for ankle-deep cover in their ring, landmarks, nodes),
 * only low cover round a thing the player gathers, and nothing hard and taller than a step where a walker passes.
 * Pure and seeded: the same island is filled the same way for every player and every visit.
 */
import type { IslandDefinition } from '../../../data/index.ts';
import { hashText, seededRandom } from '../../../sim/index.ts';
import { CAMP_CLEARING } from '../../../sim/scatter.ts';
import { baseRoughnessAt } from '../../../sim/world.ts';
import { placeNear, walkable } from '../../../sim/country.ts';
import { characterFor, pick } from './character.ts';
import type { Character } from './character.ts';
import { blockedHere, islandGround, refusal } from './ground.ts';
import { KINDS, STEP_OVER } from './kinds.ts';
import type { DenseKind, DensePlacement } from './kinds.ts';
import { planReach } from './measure.ts';
import { scenesFor } from './scenes.ts';

/** Metres between the points the ground is walked at (each moved up to half of it at random). */
export const STEP = 1.7;
/** How far past the plan's rim the walkable ground round an island is grown, metres. */
export const GROWN_PAST_RIM = 30;
/** The calmest water lily pads lie on (the lake's roughness, `baseRoughnessAt`); see the shallows below. */
export const LILY_CALM = 0.35;
/** Tries at ankle-deep tufts in a camp's ring, beyond the island's own clumps. */
export const CAMP_RING_TUFTS = 420;
/** Metres between the carpet's short tufts. */
export const TUFT_STEP = 0.95;
/** Rise over run past which a hillside grows thicker. */
export const HILL_SLOPE = 0.18;
/** Metres into the thick bush the edge belt reaches. */
const BELT = 9;

/** Each middle-layer kind's clump: members at most, and its spread in metres. */
const CLUMP: Partial<Record<DenseKind, { most: number; spread: number }>> = {
  fern: { most: 8, spread: 1.7 }, bush: { most: 4, spread: 1.4 }, shrub: { most: 3, spread: 1.8 }, grass: { most: 7, spread: 1.2 },
  flowers: { most: 7, spread: 1.1 }, fireweed: { most: 9, spread: 1.6 }, sedge: { most: 7, spread: 1.1 }, reeds: { most: 6, spread: 1.2 },
  stone: { most: 3, spread: 1 }, moss: { most: 4, spread: 1.2 }, pebble: { most: 6, spread: 0.9 },
};

/** A slow value noise, 0 to 1, seeded: the drifts growth gathers in. */
function noise(seed: number): (x: number, z: number) => number {
  const at = (column: number, row: number): number => (Math.imul(Math.imul(column, 374761393) ^ Math.imul(row, 668265263) ^ seed, 1274126177) >>> 0) / 4294967296;
  const smooth = (value: number): number => value * value * (3 - 2 * value);
  return (x, z) => {
    const column = Math.floor(x);
    const row = Math.floor(z);
    const sx = smooth(x - column);
    const sz = smooth(z - row);
    const top = at(column, row) + (at(column + 1, row) - at(column, row)) * sx;
    const bottom = at(column, row + 1) + (at(column + 1, row + 1) - at(column, row + 1)) * sx;
    return top + (bottom - top) * sz;
  };
}

/** Metres from a point outward to the plan's rim (0 inside), roughly. */
function pastRim(island: IslandDefinition, x: number, z: number): number {
  const reach = planReach(island, x, z);
  if (reach <= 1) return 0;
  const span = Math.hypot(x - island.center.x, z - island.center.z);
  return span - span / reach;
}

export interface Grown { placements: DensePlacement[]; scenes: { id: string; x: number; z: number }[]; character: Character['id'] }

/** The whole undergrowth of an island. */
export function growIsland(island: IslandDefinition): Grown {
  const ground = islandGround(island);
  const character = characterFor(island);
  const random = seededRandom(hashText(`${island.id}.grow`));
  const drift = noise(hashText(`${island.id}.drift`));
  // Which kind leads where: neighbouring clumps share a kind, so growth lies in patches, not a sprinkle.
  const leads = noise(hashText(`${island.id}.leads`));
  const placements: DensePlacement[] = [];
  const tint = (base: [number, number, number], spread: number): [number, number, number] => base.map((value) => value * (1 - spread + random() * spread * 2)) as [number, number, number];
  const colourFor = (kind: DenseKind, bloom: [number, number, number]): [number, number, number] | undefined => {
    switch (kind) {
      case 'grass': case 'sedge': case 'tuft': return tint(character.grassTint, 0.07);
      case 'fern': return tint(character.id === 'burn' ? [1.1, 1, 0.75] : [1, 1, 1], 0.08);
      case 'flowers': return bloom;
      // Fireweed at three stages side by side (in bloom, gone over, still in bud), so a stand never reads as one colour.
      case 'fireweed': { const stage = random(); return tint(stage < 0.55 ? [1, 1, 1] : stage < 0.8 ? [0.8, 0.7, 0.82] : [0.72, 1.02, 0.72], 0.1); }
      case 'moss': return character.id === 'rock' || character.id === 'gravel' ? tint([1.25, 1.2, 1.02], 0.08) : tint([1, 1, 1], 0.1);
      case 'log': return tint(character.logTint, 0.1);
      case 'shrub': case 'bush': return tint([0.7, 0.78, 0.62], 0.08);
      case 'stump': return character.id === 'burn' ? [0.35, 0.32, 0.3] : undefined;
      default: return undefined;
    }
  };

  /** Place one thing if the rule admits it. A hard thing on open ground is sunk to a step, or left out. */
  const put = (kind: DenseKind, x: number, z: number, scale: number, colour?: [number, number, number], yaw = random() * Math.PI * 2): boolean => {
    const height = ground.height(x, z);
    let y = kind === 'reeds' ? Math.max(height, -0.3) : kind === 'lily' ? 0.02 : height;
    if (kind === 'log') {
      const half = 1.4 * scale;
      const ends = [-1, 1].map((side) => ground.height(x + Math.cos(yaw) * half * side, z - Math.sin(yaw) * half * side));
      if (Math.abs(ends[0] - ends[1]) > 0.35 || Math.min(...ends) < 0.05) return false;
      y = Math.min(height, ...ends);
      const blocked = [-1, 0, 1].every((side) => blockedHere(x + Math.cos(yaw) * half * side * 0.9, z - Math.sin(yaw) * half * side * 0.9));
      if (!blocked) y -= KINDS.log.tallest * scale - STEP_OVER + 0.04;
    }
    const placement: DensePlacement = { kind, x, y, z, yaw, scale, roll: random(), ...(colour ? { tint: colour } : {}) };
    if (refusal(ground, placement)) return false;
    placements.push(placement);
    return true;
  };

  /** A clump of one kind round a point. */
  const clump = (kind: DenseKind, x: number, z: number, thickness: number, bloom: [number, number, number]): void => {
    const shape = CLUMP[kind] ?? { most: 3, spread: 1.2 };
    const members = 2 + Math.floor(random() * (shape.most - 1) * Math.min(1.3, thickness) * character.clumpSize);
    for (let index = 0; index < members; index += 1) {
      const angle = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * shape.spread * character.clumpSize;
      // Bigger in the clump's middle, smaller at its rim.
      const size = (0.75 + random() * 0.5) * (1.1 - (out / (shape.spread * character.clumpSize + 0.01)) * 0.3);
      put(kind, x + Math.cos(angle) * out, z + Math.sin(angle) * out, size, colourFor(kind, bloom));
    }
  };

  // --- The forest floor under the island's own trees, and moss at the foot of its boulders and crags ----------
  for (const trunk of ground.trunks) {
    const members = 2 + Math.floor(random() * 4);
    for (let index = 0; index < members; index += 1) {
      const angle = random() * Math.PI * 2;
      const out = trunk.radius + 0.5 + random() * 2.2;
      const roll = random();
      const kind: DenseKind = trunk.kind === 'birch' ? (roll < 0.5 ? 'fern' : roll < 0.75 ? 'grass' : 'flowers') : roll < 0.45 ? 'moss' : roll < 0.85 ? 'fern' : 'grass';
      put(kind, trunk.x + Math.cos(angle) * out, trunk.z + Math.sin(angle) * out, 0.7 + random() * 0.5, colourFor(kind, character.blooms[0]));
    }
    // A young tree at its foot, inside the trunk's own solid.
    if (random() < 0.22) {
      const angle = random() * Math.PI * 2;
      put(trunk.kind === 'birch' ? 'birchling' : 'spruceling', trunk.x + Math.cos(angle) * trunk.radius * 0.6, trunk.z + Math.sin(angle) * trunk.radius * 0.6, 0.45 + random() * 0.3);
    }
  }
  for (const rock of [...ground.boulders, ...ground.crags]) {
    const members = 1 + Math.floor(random() * 3);
    for (let index = 0; index < members; index += 1) {
      const angle = random() * Math.PI * 2;
      put('moss', rock.x + Math.cos(angle) * (rock.radius + 0.15 + random() * 0.5), rock.z + Math.sin(angle) * (rock.radius + 0.15 + random() * 0.5), 0.6 + random() * 0.5, colourFor('moss', character.blooms[0]));
    }
  }

  // --- The scenes ---------------------------------------------------------------------------------------
  const planArea = Math.PI * island.radiusX * island.radiusZ;
  const scenes = scenesFor(ground, character, planArea);
  for (const scene of scenes) placements.push(...scene.placements);
  const inScene = (x: number, z: number): boolean => scenes.some((scene) => Math.hypot(scene.x - x, scene.z - z) < scene.radius);

  // --- The ground walked point by point --------------------------------------------------------------------
  const reach = Math.max(island.radiusX, island.radiusZ) + GROWN_PAST_RIM + BELT;
  for (let gx = island.center.x - reach; gx <= island.center.x + reach; gx += STEP) {
    for (let gz = island.center.z - reach; gz <= island.center.z + reach; gz += STEP) {
      const x = gx + (random() - 0.5) * STEP;
      const z = gz + (random() - 0.5) * STEP;
      const rolls = [random(), random(), random(), random()];
      const past = pastRim(island, x, z);
      if (past > GROWN_PAST_RIM + BELT) continue;
      const height = ground.height(x, z);
      if (height < -1.5) continue;
      const inPlan = past === 0;
      // Ground round the plan nearer another place is that place's to grow.
      if (!inPlan && placeNear(x, z) !== island.id) continue;
      const walk = walkable(x, z);
      const bloom = character.blooms[Math.floor(drift(x / 9 + 40, z / 9) * 7) % character.blooms.length];
      const flow = drift(x / 13, z / 13);

      // The shallows: reed beds and lily pads.
      if (height < -0.05) {
        if (height > -0.85 && rolls[0] < 0.3 * character.reeds * (0.4 + flow * 1.4)) clump('reeds', x, z, 1, bloom);
        // Lily pads only on water that never moves more than a hand's width (`LILY_CALM`): the water's waves would
        // drown and lift a pad that lies still. No lake of the game is that calm yet (roughness 1 to 3, waves of
        // 0.18 m and more), so none is drawn: wanted in `scratch/revamp/dense/wanted.md`.
        else if (height < -0.45 && rolls[1] < 0.09 * character.lilies * (0.3 + flow * 1.6) && baseRoughnessAt(x, z) <= LILY_CALM) put('lily', x, z, 0.8 + rolls[2] * 0.6, undefined);
        continue;
      }
      // The edge belt, in the thick bush: only near walkable ground (what can be seen from it).
      if (!walk) {
        if (past === 0 && planReach(island, x, z) < 0.9) continue;
        const nearOpen = [0, 1, 2, 3, 4, 5].some((side) => walkable(x + Math.cos(side * 1.047) * BELT, z + Math.sin(side * 1.047) * BELT));
        if (!nearOpen || height < 0.3) continue;
        if (rolls[0] < 0.75) {
          const kind = pick(character.edge, rolls[1]) ?? 'fern';
          const scale = kind === 'birchling' || kind === 'spruceling' ? 0.5 + rolls[2] * 0.5 : kind === 'rock' ? 0.6 + rolls[2] * 0.6 : 0.8 + rolls[2] * 0.5;
          put(kind, x, z, scale, colourFor(kind, bloom));
          if (rolls[3] < 0.6) put('fern', x + (random() - 0.5) * 2, z + (random() - 0.5) * 2, 0.9 + random() * 0.4, colourFor('fern', bloom));
        }
        continue;
      }
      if (!inPlan && past > GROWN_PAST_RIM) continue;
      const beach = height < 0.9 && !inPlan;
      const wet = height < 0.35;
      // How thick growth is here: the edges, by solids, in drifts; less in the open middle.
      const edge = inPlan ? Math.max(0, (planReach(island, x, z) - 0.72) / 0.28) * 0.3 : 0.3;
      const solidGap = ground.solids.edge(x, z);
      const bySolid = solidGap < 3 ? 0.3 * (1 - Math.max(0, solidGap) / 3) : 0;
      // A hillside grows thicker than flat ground (low shrub holds a slope; a hill is seen from below, side on).
      const slope = Math.hypot(ground.height(x + 1, z) - ground.height(x - 1, z), ground.height(x, z + 1) - ground.height(x, z - 1)) / 2;
      const onHill = slope > HILL_SLOPE ? Math.min(0.7, (slope - HILL_SLOPE) * 2) : 0;
      const thickness = Math.max(0.1, 0.5 + edge + bySolid + onHill + (flow - 0.45) * 1.1);

      // Ground cover: one low thing almost everywhere, two where it is thick.
      const covers = rolls[0] < 0.55 + thickness * 0.35 ? (rolls[1] < thickness * 0.35 ? 2 : 1) : 0;
      for (let index = 0; index < covers; index += 1) {
        const kind = pick(beach ? character.beach : character.low, random()) ?? 'grass';
        if (wet && kind !== 'pebble' && kind !== 'stone' && kind !== 'sedge' && kind !== 'log') continue;
        const scale = kind === 'log' ? 0.55 + random() * 0.3 : kind === 'moss' ? 0.8 + random() * 0.5 : 0.6 + random() * 0.6;
        // Driftwood on a beach is bleached grey.
        const colour = kind === 'log' && beach ? tint([1.45, 1.4, 1.32], 0.06) : colourFor(kind, bloom);
        put(kind, x + (random() - 0.5) * STEP * 0.6, z + (random() - 0.5) * STEP * 0.6, scale, colour);
      }
      // The water's edge: reeds where it is wettest, pebbles washed together, now and then a bleached log.
      if (wet) {
        if (height < 0.12 && rolls[2] < 0.28 * character.reeds * (0.5 + flow)) clump('reeds', x, z, 0.8, bloom);
        else if (rolls[2] < 0.16) clump('pebble', x, z, 1, bloom);
        else if (rolls[3] < 0.05 * ((character.beach.log ?? 0) + 0.3)) put('log', x, z, 0.5 + random() * 0.35, tint([1.45, 1.4, 1.32], 0.06));
        continue;
      }
      // A clump of the middle layer.
      if (inScene(x, z)) continue;
      // In the thickest drifts a clump at nearly every point: a carpet of one kind.
      const carpet = flow > 0.62 ? 2.4 : 1;
      if (rolls[2] < character.clumps * STEP * STEP * thickness * 2 * carpet) {
        const lead = random() < 0.75 ? leads(x / 16, z / 16) : rolls[3];
        const kind = pick(beach ? { ...character.beach, sedge: (character.beach.sedge ?? 0) + 2, grass: (character.beach.grass ?? 0) + 1 } : character.middle, lead) ?? 'grass';
        if (CLUMP[kind]) clump(kind, x, z, thickness, bloom);
        else put(kind, x, z, 0.7 + random() * 0.4, colourFor(kind, bloom));
      }
    }
  }
  // --- The camp's ring on foot: ankle-deep grass and flowers all round it (wave A's, its own seed), by the same rule ----
  if (ground.camp) {
    const ring = seededRandom(hashText(`${island.id}.dense`));
    for (let attempt = 0; attempt < CAMP_RING_TUFTS; attempt += 1) {
      const angle = ring() * Math.PI * 2;
      const out = Math.sqrt(ring()) * CAMP_CLEARING;
      const x = ground.camp.x + Math.cos(angle) * out;
      const z = ground.camp.z + Math.sin(angle) * out;
      const kind: DenseKind = ring() < 0.7 ? 'grass' : 'flowers';
      const yaw = ring() * Math.PI * 2;
      const scale = 0.6 + ring() * 0.35;
      const height = ground.height(x, z);
      const placement: DensePlacement = { kind, x, y: height, z, yaw, scale, roll: ring() };
      if (height >= 0.3 && !refusal(ground, placement)) placements.push(placement);
    }
  }
  // --- The carpet: short grass tufts close together over every bit of dry walkable ground (cheap, drawn near only) ----
  const tufts = character.id === 'rock' ? 0.55 : character.id === 'gravel' || character.id === 'works' ? 0.65 : 0.9;
  const fine = TUFT_STEP;
  for (let gx = island.center.x - reach; gx <= island.center.x + reach; gx += fine) {
    for (let gz = island.center.z - reach; gz <= island.center.z + reach; gz += fine) {
      const x = gx + (random() - 0.5) * fine;
      const z = gz + (random() - 0.5) * fine;
      const roll = random();
      const past = pastRim(island, x, z);
      if (past > GROWN_PAST_RIM) continue;
      if (roll > tufts * (0.75 + drift(x / 13, z / 13) * 0.5) * (ground.open.edge(x, z) < 0 ? 0.9 : 1)) continue;
      const height = ground.height(x, z);
      // Down to just above the wet edge: the bank a canoe lands on is grass too.
      if (height < 0.14) continue;
      if (past > 0 && (placeNear(x, z) !== island.id || !walkable(x, z))) continue;
      put('tuft', x, z, 0.75 + random() * 0.6, tint(character.grassTint, 0.1));
    }
  }
  return { placements, scenes: scenes.map(({ id, x, z }) => ({ id, x, z })), character: character.id };
}
