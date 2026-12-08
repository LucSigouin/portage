/**
 * Small scenes, a few an island, chosen by its seed from what its character allows (`character.ts`): things that tell
 * a story and reward a walk. Each is made from the models that exist and the coded shapes; each placement passes the
 * same rule as all the undergrowth (`refusal` in `ground.ts`), so a scene never stands on open ground, a node, or
 * where it would block a walker the rules let through: on open ground its logs lie sunk and its stones are low.
 *
 * - fallen: a tree come down, ferns along it, moss on it, a stone at its root.
 * - ring: a ring of stones in the grass.
 * - firepit: an old fire's ash in a ring of stones, a log to sit on, a stump.
 * - rockpile: a pile of stones at the water's edge, at a point of the shore.
 * - stumps: stumps the beavers chewed by the water, a felled log, sedge.
 * - mossy: one of the island's own boulders, moss at its foot, ferns behind, a young tree against it.
 * - nest: a loon's nest in the reeds at a low shore.
 * - tangle: in the thick bush at the island's edge, logs across each other and young trees through them.
 * - cutover: a patch of old cut stumps with fireweed between.
 */
import { hashText, seededRandom } from '../../../sim/index.ts';
import { waterlines } from '../../../sim/solids.ts';
import type { Character, SceneId } from './character.ts';
import { pick } from './character.ts';
import { blockedHere, refusal } from './ground.ts';
import type { Circle, IslandGround } from './ground.ts';
import { KINDS, STEP_OVER } from './kinds.ts';
import type { DenseKind, DensePlacement } from './kinds.ts';
import { planReach } from './measure.ts';

export interface Scene { id: SceneId; x: number; z: number; radius: number; placements: DensePlacement[] }

/** Metres a scene keeps from another and from the open ground. */
const SCENE_ROOM = 3;

export function scenesFor(ground: IslandGround, character: Character, planArea: number): Scene[] {
  const { island } = ground;
  const random = seededRandom(hashText(`${island.id}.scenes`));
  const wanted = Math.min(character.sceneCount, 1 + Math.floor(planArea / 1500));
  const scenes: Scene[] = [];
  const taken: Circle[] = [];
  const shores = waterlines(island);
  const tint = (base: [number, number, number], spread = 0.08): [number, number, number] => base.map((value) => value * (1 - spread + random() * spread * 2)) as [number, number, number];

  /** Add a placement if the rule admits it; a log on open ground is sunk until only STEP_OVER of it shows. */
  const put = (out: DensePlacement[], kind: DenseKind, x: number, z: number, scale: number, yaw = random() * Math.PI * 2, colour?: [number, number, number], float = false): boolean => {
    const height = ground.height(x, z);
    let y = float ? Math.max(height, -0.3) : height;
    const tall = KINDS[kind].tallest * scale;
    if (kind === 'log') {
      // A log lies along its yaw: its ends' ground decides how it lies; on a slope it is left out.
      const half = 1.4 * scale;
      const ends = [-1, 1].map((side) => ground.height(x + Math.cos(yaw) * half * side, z - Math.sin(yaw) * half * side));
      if (Math.abs(ends[0] - ends[1]) > 0.35) return false;
      y = Math.min(height, ...ends);
      const blocked = [-1, 0, 1].every((side) => blockedHere(x + Math.cos(yaw) * half * side * 0.9, z - Math.sin(yaw) * half * side * 0.9));
      if (!blocked && tall > STEP_OVER) y -= tall - STEP_OVER + 0.04;
    }
    const placement: DensePlacement = { kind, x, y, z, yaw, scale, roll: random() * 0.6, ...(colour ? { tint: colour } : {}) };
    if (refusal(ground, placement)) return false;
    out.push(placement);
    return true;
  };

  /** A spot for a scene of `radius`: dry, fairly flat, off the open ground, the nodes and other scenes. */
  const spotOnLand = (radius: number, test: (x: number, z: number) => boolean = () => true): { x: number; z: number } | null => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const reach = 0.25 + random() * 0.7;
      const x = island.center.x + Math.cos(angle) * reach * island.radiusX * Math.cos(island.rotation) - Math.sin(angle) * reach * island.radiusZ * Math.sin(island.rotation);
      const z = island.center.z + Math.cos(angle) * reach * island.radiusX * Math.sin(island.rotation) + Math.sin(angle) * reach * island.radiusZ * Math.cos(island.rotation);
      const height = ground.height(x, z);
      if (height < 0.5) continue;
      if (Math.abs(ground.height(x + radius, z) - ground.height(x - radius, z)) > 0.8 || Math.abs(ground.height(x, z + radius) - ground.height(x, z - radius)) > 0.8) continue;
      if (ground.open.edge(x, z) < radius + 1) continue;
      if (ground.nodes.edge(x, z) < radius + 4) continue;
      if (ground.campRing && Math.hypot(ground.campRing.x - x, ground.campRing.z - z) < ground.campRing.radius + radius) continue;
      if (taken.some((circle) => Math.hypot(circle.x - x, circle.z - z) < circle.radius + radius + SCENE_ROOM)) continue;
      if (!test(x, z)) continue;
      return { x, z };
    }
    return null;
  };
  const spotOnShore = (inland: number, low: number, high: number): { x: number; z: number; outX: number; outZ: number } | null => {
    for (let attempt = 0; attempt < 40 && shores.length > 0; attempt += 1) {
      const line = shores[Math.floor(random() * shores.length)];
      const x = line.x - line.outX * inland;
      const z = line.z - line.outZ * inland;
      const height = ground.height(x, z);
      if (height < low || height > high) continue;
      if (ground.open.edge(x, z) < 3 || ground.nodes.edge(x, z) < 6) continue;
      if (taken.some((circle) => Math.hypot(circle.x - x, circle.z - z) < circle.radius + 3 + SCENE_ROOM)) continue;
      return { x, z, outX: line.outX, outZ: line.outZ };
    }
    return null;
  };
  /** A point in the thick bush just past the island's walkable ground. */
  const spotInBush = (): { x: number; z: number } | null => {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const past = 3 + random() * 8;
      const rimX = island.center.x + Math.cos(angle) * (island.radiusX + past);
      const rimZ = island.center.z + Math.sin(angle) * (island.radiusZ + past);
      if (!blockedHere(rimX, rimZ) || ground.height(rimX, rimZ) < 0.6) continue;
      if (planReach(island, rimX, rimZ) < 1) continue;
      if (taken.some((circle) => Math.hypot(circle.x - rimX, circle.z - rimZ) < circle.radius + 4 + SCENE_ROOM)) continue;
      return { x: rimX, z: rimZ };
    }
    return null;
  };

  const make: Record<SceneId, () => Scene | null> = {
    fallen: () => {
      const at = spotOnLand(2.5);
      if (!at) return null;
      const out: DensePlacement[] = [];
      const yaw = random() * Math.PI * 2;
      const scale = 0.85 + random() * 0.3;
      if (!put(out, 'log', at.x, at.z, scale, yaw, tint(character.logTint))) return null;
      const alongX = Math.cos(yaw);
      const alongZ = -Math.sin(yaw);
      for (let index = 0; index < 9; index += 1) {
        const along = (random() - 0.5) * 2.6 * scale;
        const side = (random() < 0.5 ? -1 : 1) * (0.55 + random() * 0.7);
        put(out, index % 3 === 2 ? 'moss' : 'fern', at.x + alongX * along - alongZ * side, at.z + alongZ * along + alongX * side, 0.7 + random() * 0.5);
      }
      put(out, 'stone', at.x + alongX * 1.7 * scale, at.z + alongZ * 1.7 * scale, 0.8 + random() * 0.2);
      put(out, 'moss', at.x - alongX * 1.6 * scale, at.z - alongZ * 1.6 * scale, 1);
      return { id: 'fallen', x: at.x, z: at.z, radius: 2.5, placements: out };
    },
    ring: () => {
      const at = spotOnLand(1.8);
      if (!at) return null;
      const out: DensePlacement[] = [];
      const stones = 8 + Math.floor(random() * 3);
      for (let index = 0; index < stones; index += 1) {
        const angle = (index / stones) * Math.PI * 2 + random() * 0.2;
        put(out, 'stone', at.x + Math.cos(angle) * 1.25, at.z + Math.sin(angle) * 1.25, 0.75 + random() * 0.25);
      }
      for (let index = 0; index < 4; index += 1) put(out, 'grass', at.x + (random() - 0.5) * 1.2, at.z + (random() - 0.5) * 1.2, 0.6 + random() * 0.3);
      put(out, 'flowers', at.x, at.z, 0.8, undefined, character.blooms[0]);
      return out.length >= 6 ? { id: 'ring', x: at.x, z: at.z, radius: 1.8, placements: out } : null;
    },
    firepit: () => {
      const at = spotOnLand(2.6);
      if (!at) return null;
      const out: DensePlacement[] = [];
      if (!put(out, 'ash', at.x, at.z, 1)) return null;
      for (let index = 0; index < 7; index += 1) {
        const angle = (index / 7) * Math.PI * 2 + random() * 0.25;
        put(out, 'stone', at.x + Math.cos(angle) * 0.9, at.z + Math.sin(angle) * 0.9, 0.6 + random() * 0.2, undefined, [0.75, 0.72, 0.7]);
      }
      const seat = random() * Math.PI * 2;
      put(out, 'log', at.x + Math.cos(seat) * 2.1, at.z + Math.sin(seat) * 2.1, 0.75, -seat + Math.PI / 2, tint(character.logTint));
      put(out, 'stump', at.x + Math.cos(seat + 2.4) * 1.9, at.z + Math.sin(seat + 2.4) * 1.9, 1);
      return { id: 'firepit', x: at.x, z: at.z, radius: 2.6, placements: out };
    },
    rockpile: () => {
      const at = spotOnShore(-1.5 + random() * 2, -0.8, 0.5);
      if (!at) return null;
      const out: DensePlacement[] = [];
      for (let index = 0; index < 9; index += 1) {
        const x = at.x + (random() - 0.5) * 2.8 + at.outX * random() * 1.5;
        const z = at.z + (random() - 0.5) * 2.8 + at.outZ * random() * 1.5;
        const deep = ground.height(x, z) < -0.35;
        // In the water a big stone may stand: only its top shows above the surface.
        put(out, deep && index % 3 === 0 ? 'rock' : index % 2 === 0 ? 'stone' : 'pebble', x, z, deep ? 0.5 + random() * 0.3 : 0.8 + random() * 0.4);
      }
      return out.length >= 4 ? { id: 'rockpile', x: at.x, z: at.z, radius: 2.5, placements: out } : null;
    },
    stumps: () => {
      const at = spotOnShore(2.5 + random() * 3, 0.15, 1.4);
      if (!at) return null;
      const out: DensePlacement[] = [];
      if (!put(out, 'stumps', at.x, at.z, 0.55, Math.atan2(at.outX, at.outZ))) return null;
      const yaw = Math.atan2(-at.outZ, at.outX) + (random() - 0.5) * 0.6;
      put(out, 'log', at.x + at.outX * 1.8, at.z + at.outZ * 1.8, 0.7, yaw, tint([0.95, 0.85, 0.72]));
      for (let index = 0; index < 6; index += 1) put(out, 'sedge', at.x + (random() - 0.5) * 4, at.z + (random() - 0.5) * 4, 0.7 + random() * 0.4);
      return { id: 'stumps', x: at.x, z: at.z, radius: 2.6, placements: out };
    },
    mossy: () => {
      const candidates = ground.boulders.filter((boulder) => boulder.radius > 0.35 && ground.nodes.edge(boulder.x, boulder.z) > 6 && ground.open.edge(boulder.x, boulder.z) > 2
        && !taken.some((circle) => Math.hypot(circle.x - boulder.x, circle.z - boulder.z) < circle.radius + 3 + SCENE_ROOM));
      if (candidates.length === 0) return null;
      const boulder = candidates[Math.floor(random() * candidates.length)];
      const out: DensePlacement[] = [];
      for (let index = 0; index < 5; index += 1) {
        const angle = random() * Math.PI * 2;
        put(out, 'moss', boulder.x + Math.cos(angle) * (boulder.radius + 0.25), boulder.z + Math.sin(angle) * (boulder.radius + 0.25), 0.6 + random() * 0.4, undefined, [1.05, 1.1, 0.95]);
      }
      const behind = random() * Math.PI * 2;
      for (const turn of [-0.5, 0.5]) put(out, 'fern', boulder.x + Math.cos(behind + turn) * (boulder.radius + 1.5), boulder.z + Math.sin(behind + turn) * (boulder.radius + 1.5), 0.8 + random() * 0.3);
      // The young tree against it, inside the boulder's own solid: the rules already stop a walker there.
      put(out, random() < 0.5 ? 'spruceling' : 'birchling', boulder.x + Math.cos(behind) * boulder.radius * 0.7, boulder.z + Math.sin(behind) * boulder.radius * 0.7, 0.55 + random() * 0.25);
      return { id: 'mossy', x: boulder.x, z: boulder.z, radius: boulder.radius + 1.8, placements: out };
    },
    nest: () => {
      const at = spotOnShore(0.6 + random() * 1.2, -0.15, 0.35);
      if (!at) return null;
      const out: DensePlacement[] = [];
      if (!put(out, 'nest', at.x, at.z, 1, random() * Math.PI * 2, undefined, true)) return null;
      for (let index = 0; index < 7; index += 1) {
        const angle = random() * Math.PI * 2;
        const out1 = 1 + random() * 1.4;
        put(out, index < 4 ? 'reeds' : 'sedge', at.x + Math.cos(angle) * out1, at.z + Math.sin(angle) * out1, 0.7 + random() * 0.3, undefined, undefined, true);
      }
      return { id: 'nest', x: at.x, z: at.z, radius: 2.4, placements: out };
    },
    tangle: () => {
      const at = spotInBush();
      if (!at) return null;
      const out: DensePlacement[] = [];
      const yaw = random() * Math.PI;
      put(out, 'log', at.x, at.z, 1, yaw, tint(character.logTint));
      put(out, 'log', at.x + Math.cos(yaw) * 0.6, at.z - Math.sin(yaw) * 0.6, 0.9, yaw + 1.1 + random() * 0.6, tint(character.logTint));
      for (let index = 0; index < 4; index += 1) put(out, random() < 0.5 ? 'birchling' : 'spruceling', at.x + (random() - 0.5) * 4, at.z + (random() - 0.5) * 4, 0.6 + random() * 0.4);
      for (let index = 0; index < 5; index += 1) put(out, 'fern', at.x + (random() - 0.5) * 4, at.z + (random() - 0.5) * 4, 0.8 + random() * 0.4);
      return out.length >= 4 ? { id: 'tangle', x: at.x, z: at.z, radius: 3, placements: out } : null;
    },
    cutover: () => {
      const at = spotOnLand(3.5);
      if (!at) return null;
      const out: DensePlacement[] = [];
      for (let index = 0; index < 6; index += 1) put(out, 'stump', at.x + (random() - 0.5) * 6, at.z + (random() - 0.5) * 6, 0.85 + random() * 0.3, undefined, character.id === 'burn' ? [0.35, 0.32, 0.3] : undefined);
      for (let index = 0; index < 8; index += 1) put(out, 'fireweed', at.x + (random() - 0.5) * 6.5, at.z + (random() - 0.5) * 6.5, 0.8 + random() * 0.35);
      put(out, 'log', at.x + (random() - 0.5) * 3, at.z + (random() - 0.5) * 3, 0.8, random() * Math.PI, tint(character.logTint));
      return out.length >= 6 ? { id: 'cutover', x: at.x, z: at.z, radius: 3.5, placements: out } : null;
    },
  };

  const tried = new Set<SceneId>();
  for (let attempt = 0; attempt < 12 && scenes.length < wanted; attempt += 1) {
    // Each kind of scene once an island first, then repeats.
    const weights = Object.fromEntries(Object.entries(character.scenes).map(([id, weight]) => [id, tried.has(id as SceneId) && tried.size < Object.keys(character.scenes).length ? 0 : weight])) as Partial<Record<SceneId, number>>;
    const id = pick(weights, random());
    if (!id) break;
    tried.add(id);
    const scene = make[id]();
    if (!scene) continue;
    scenes.push(scene);
    taken.push({ x: scene.x, z: scene.z, radius: scene.radius });
  }
  return scenes;
}
