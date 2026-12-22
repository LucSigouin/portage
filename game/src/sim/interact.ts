import type { ItemAmount, LandmarkKind, NodeDefinition, NodeId, NpcId, StationId } from '../data/types.ts';
import { bridgeBetween, onBridge } from '../data/road.ts';
import { HULL_TIERS } from '../data/canoe.ts';
import { NPCS, NPC_IDS } from '../data/dialogue.ts';
import { ITEMS, STATIONS } from '../data/items.ts';
import { LOOT_TABLES, NODES, NODES_BY_ID, NODES_BY_ISLAND } from '../data/nodes.ts';
import { TUNING } from '../data/tuning.ts';
import { CAMP_LAYOUTS, ISLANDS_BY_ID, spotPosition } from '../data/world.ts';
import {
  distanceToBed, emit, emptyMissing, grantItems, hasAttachment, hasMissing, hasTool, portableInReach,
} from './inventory.ts';
import { distanceToWild, forgetRefilledWild, wildNodesNear } from './gathering.ts';
import { paddleInReach } from './crossing.ts';
import { dadAtCairn } from './lastact.ts';
import { questGateOpen, updateQuests } from './quests.ts';
import { nextRandom, randomInteger } from './random.ts';
import { approachTo, bodyBlocked, campBlocks, freeSpotNear } from './solids.ts';
import { walkable } from './country.ts';
import { BELL_POST, nearDock, nearestPlank, onGangway } from './dock.ts';
import { pageOnIsland, pilotReach } from './pilot.ts';
import { SWIM_OUT_PROMPT, canSwimOut } from './swimout.ts';
import { findStandingSpot, groundHeight, terrainHeight } from './world.ts';
import type { Command, GameState, Missing, NodeState, PlayerState } from './types.ts';

const CANOE_NODES = NODES.filter((definition) => definition.reach === 'canoe');

/** Index used for "pick up what was left behind". */
export const PICK_UP_ACTION = -1;

/**
 * The thing the interact key would act on right now. One press dispatches
 * the `command` it carries: scavenge a node, talk, board, land, sleep.
 */
export type Interactable =
  | {
    kind: 'node';
    nodeId: NodeId;
    name: string;
    prompt: string;
    /** Action index in the node definition, or -1 to pick up leftovers. */
    actionIndex: number;
    /** False when a tool, attachment or quest step is missing. */
    available: boolean;
    missing: Missing | null;
    command: Command;
    distance: number;
  }
  | { kind: 'npc'; npcId: NpcId; name: string; prompt: string; command: Command; distance: number }
  | { kind: 'bell'; name: string; prompt: string; command: Command; distance: number }
  | { kind: 'paddle'; name: string; prompt: string; command: Command; distance: number }
  | { kind: 'pilot'; name: string; prompt: string; command: Command; distance: number }
  | { kind: 'board'; name: string; prompt: string; command: Command; distance: number }
  | { kind: 'land'; name: string; prompt: string; command: Command; distance: number }
  | { kind: 'bed'; name: string; prompt: string; command: Command; distance: number }
  /**
   * A bench to work at: the stump bench in a camp, or a portable station ashore. No command: the interact key opens
   * the crafting panel, as the crafting key does (Luc's list, line 21). The panel is the screen's, not the rules'.
   * A camp's fire is one too (Luc, Round 4: "f at fire should open cooking yes"): `station` says which station the
   * key was pressed at, so the screen can open on what that one makes. Left out, it is the bench.
   */
  | { kind: 'bench'; name: string; prompt: string; distance: number; station?: StationId };

/** The camp landmarks that are a bench to work at. */
const BENCH_KINDS: readonly LandmarkKind[] = ['stump_bench'];

/**
 * The camp landmarks that are a lit fire to cook at, with the station each is and the words on the key (Luc, Round 4:
 * "the fire you cant interact with it?", then "f at fire should open cooking yes"). Tink's hearth is his forge: the
 * key says so, and the panel it opens lists what a fire makes there too.
 */
const FIRE_KINDS: Partial<Record<LandmarkKind, { station: StationId; name: string; prompt: string }>> = {
  campfire: { station: 'fire', name: 'Campfire', prompt: 'Cook at the fire' },
  forge_hearth: { station: 'forge', name: 'Forge', prompt: 'Use the forge' },
};

export function actionReady(state: GameState, nodeId: NodeId, actionIndex: number): boolean {
  const nodeState = state.nodes[nodeId];
  if (!nodeState) return true;
  const readyAt = nodeState.readyAt[actionIndex];
  return readyAt !== null && readyAt <= state.time;
}

/** What a node action still needs: tool, attachment or quest progress. */
function actionMissing(state: GameState, definition: NodeDefinition, actionIndex: number): Missing {
  const action = definition.actions[actionIndex];
  const missing = emptyMissing();
  if (action.tool && !hasTool(state, action.tool)) missing.tools.push(action.tool);
  if (action.attachment && !hasAttachment(state, action.attachment)) missing.attachments.push(action.attachment);
  return missing;
}

function actionAllowed(state: GameState, definition: NodeDefinition, actionIndex: number): boolean {
  const action = definition.actions[actionIndex];
  if (action.questGate && !questGateOpen(state, action.questGate, definition.id)) return false;
  return !hasMissing(actionMissing(state, definition, actionIndex));
}

/**
 * Which action the interact key would run on a node, or null when the node
 * has nothing to offer. Order: leftovers, then the action matching the
 * selected tool, then the first action the player can do, then the first one
 * still available (reported with what it is missing).
 */
export function chooseNodeAction(
  state: GameState,
  player: PlayerState,
  definition: NodeDefinition,
): { actionIndex: number; allowed: boolean } | null {
  const nodeState = state.nodes[definition.id];
  if (nodeState && nodeState.leftover.length > 0) return { actionIndex: PICK_UP_ACTION, allowed: true };
  const ready = definition.actions.map((_, index) => index).filter((index) => actionReady(state, definition.id, index));
  if (ready.length === 0) return null;
  const selectedTool = player.selectedTool;
  const selected = ready.find((index) => selectedTool !== null && definition.actions[index].tool === selectedTool
    && actionAllowed(state, definition, index));
  if (selected !== undefined) return { actionIndex: selected, allowed: true };
  const allowed = ready.find((index) => actionAllowed(state, definition, index));
  if (allowed !== undefined) return { actionIndex: allowed, allowed: true };
  return { actionIndex: ready[0], allowed: false };
}

function nodeInteractable(state: GameState, player: PlayerState, definition: NodeDefinition, distance: number): Interactable | null {
  if (definition.typeId === 'beacon_lamp' && dadAtCairn(state)) return null;
  const choice = chooseNodeAction(state, player, definition);
  if (!choice) return null;
  const command: Command = { type: 'scavenge' };
  if (choice.actionIndex === PICK_UP_ACTION) {
    return {
      kind: 'node', nodeId: definition.id, name: definition.name, prompt: `Pick up from ${definition.name}`,
      actionIndex: PICK_UP_ACTION, available: true, missing: null, command, distance,
    };
  }
  const action = definition.actions[choice.actionIndex];
  const missing = actionMissing(state, definition, choice.actionIndex);
  let prompt = definition.bottleId === 'bottle_01' ? 'Read Tom’s note' : `${action.verb}: ${definition.name}`;
  if (!choice.allowed) {
    if (missing.tools.length > 0) prompt = `${definition.name} needs ${ITEMS[missing.tools[0]].name.toLowerCase()}`;
    else if (missing.attachments.length > 0) prompt = `${definition.name} needs the ${missing.attachments[0].replace(/_/g, ' ')}`;
    else prompt = `${definition.name}: not yet`;
  }
  return {
    kind: 'node', nodeId: definition.id, name: definition.name, prompt,
    actionIndex: choice.actionIndex,
    available: choice.allowed, missing: hasMissing(missing) ? missing : null, command, distance,
  };
}

/** Distance from a point to the canoe's centreline (bow to stern). */
export function distanceToHull(state: GameState, x: number, z: number): number {
  const canoe = state.canoe;
  const forwardX = Math.sin(canoe.heading);
  const forwardZ = -Math.cos(canoe.heading);
  const offsetX = x - canoe.position.x;
  const offsetZ = z - canoe.position.z;
  const half = BOARDING_HALF;
  const alongHull = Math.max(-half, Math.min(half, offsetX * forwardX + offsetZ * forwardZ));
  const horizontal = Math.hypot(offsetX - forwardX * alongHull, offsetZ - forwardZ * alongHull);
  // A walker overhead cannot loot or board through the deck.
  if ((onBridge(x, z) || onBridge(canoe.position.x, canoe.position.z)) &&
    bridgeBetween(x, z, groundHeight(x, z), canoe.position)) return Infinity;
  return horizontal;
}

const BOARDING_HALF = 2.4;

function tiePoint(x: number, z: number, heading: number): { x: number; z: number } | null {
  if (!nearDock(x, z)) return null;
  for (const station of [0, BOARDING_HALF, -BOARDING_HALF]) {
    const px = x + station * Math.sin(heading), pz = z - station * Math.cos(heading);
    const spot = nearestPlank(px, pz);
    if (Math.hypot(spot.x - px, spot.z - pz) <= TUNING.canoe.boardRange) return spot;
  }
  return null;
}

/** Crew on the boards may board at the tie-up as well as at the hull.
 * The last person off a long canoe needs room beside the first three. */
export function boardingDistance(state: GameState, x: number, z: number): number {
  const hull = distanceToHull(state, x, z);
  const { position, heading, beached } = state.canoe;
  // A hull put down on the bridge is available for a lift, never a launch.
  if (beached && onBridge(position.x, position.z) && position.y >= groundHeight(position.x, position.z)) return Infinity;
  if (!beached || !onGangway(x, z)) return hull;
  const tied = tiePoint(position.x, position.z, heading);
  return tied ? Math.min(hull, Math.hypot(tied.x - x, tied.z - z)) : hull;
}

/**
 * Where someone would step ashore from a hull lying at this point and heading, or null. `bush` false leaves the
 * thick bush out of it (`findStandingSpot`), to ask whether there is ground beside the hull at all.
 */
export function shoreSpotBeside(x: number, z: number, heading: number, bush = true): { x: number; z: number } | null {
  const forwardX = Math.sin(heading);
  const forwardZ = -Math.cos(heading);
  const reach = TUNING.canoe.disembarkReach;
  const tied = tiePoint(x, z, heading);
  if (tied) return tied;
  for (const alongHull of [2.2, 0, -2.2]) {
    const spot = findStandingSpot(x + forwardX * alongHull, z + forwardZ * alongHull, reach, bush);
    if (spot) return spot;
  }
  return null;
}

/** Where a player would step ashore from the canoe, or null. */
export function disembarkSpot(state: GameState): { x: number; z: number } | null {
  const { position, heading } = state.canoe;
  return shoreSpotBeside(position.x, position.z, heading);
}

/**
 * True when the canoe lies beached where the thick bush comes down to the water (a lake divide or a place divide):
 * there is ground beside the hull, and none of it a walker may stand on. Nobody steps out here; the screen says why.
 */
export function beachedInTheBush(state: GameState): boolean {
  const canoe = state.canoe;
  if (!canoe.beached || disembarkSpot(state)) return false;
  return shoreSpotBeside(canoe.position.x, canoe.position.z, canoe.heading, false) !== null;
}

/** Largest distance at which two people on foot count as standing on the same spot, metres. */
const ELBOW_ROOM = 0.6;

/** Resolve the actual step once on landing. The prompt's first standing point
 * can be directly under the bow. Prefer dry sand, then the shallowest wading
 * point, keeping the same reach and leaving the crew able to board again. */
export function stepAshore(state: GameState, player: PlayerState, landing: { x: number; z: number }): { x: number; z: number } {
  if (onGangway(landing.x, landing.z)) return clearSpot(state, player, landing);
  const { position, heading, hullTier } = state.canoe;
  const { length, beam } = HULL_TIERS[hullTier].dimensions;
  const forwardX = Math.sin(heading);
  const forwardZ = -Math.cos(heading);
  const reach = TUNING.canoe.disembarkReach;
  let bestHeight = -TUNING.foot.disembarkDepth;
  let best: { x: number; z: number } | null = null;
  // Search outwards from the same three stations as shoreSpotBeside.
  for (let radius = 0.5; radius <= reach; radius += 0.5) {
    for (const station of [2.2, 0, -2.2]) {
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const along = station + radius * Math.cos(angle);
        const across = radius * Math.sin(angle);
        if (along * along + across * across > reach * reach) continue;
        if (Math.abs(along) < length / 2 + TUNING.foot.bodyRadius && Math.abs(across) < beam / 2 + TUNING.foot.bodyRadius) continue;
        const x = position.x + forwardX * along - forwardZ * across;
        const z = position.z + forwardZ * along + forwardX * across;
        const height = terrainHeight(x, z);
        if (height <= bestHeight || distanceToHull(state, x, z) > TUNING.canoe.boardRange || !walkable(x, z) || bodyBlocked(x, z)) continue;
        if (campBlocks(state, x, z)) continue;
        if (state.players.some((other) => other !== player && other.mode === 'foot'
          && Math.hypot(other.position.x - x, other.position.z - z) < ELBOW_ROOM)) continue;
        bestHeight = height;
        best = { x, z };
      }
    }
    if (best && bestHeight >= 0.08) return best;
  }
  return best ?? clearSpot(state, player, landing);
}

/**
 * A spot beside `spot` that no other player is standing on, so a crew stepping
 * ashore does not pile onto one point. Alone, or with the spot free, it is `spot`.
 */
export function clearSpot(state: GameState, player: PlayerState, spot: { x: number; z: number }): { x: number; z: number } {
  const crowded = (x: number, z: number): boolean => campBlocks(state, x, z) || state.players.some((other) => other !== player && other.mode === 'foot'
    && Math.hypot(other.position.x - x, other.position.z - z) < ELBOW_ROOM);
  // Never inside a tree, a rock or a landmark: the nearest clear ground, where there is any.
  const clear = bodyBlocked(spot.x, spot.z) ? freeSpotNear(spot.x, spot.z, CLEAR_REACH) ?? spot : spot;
  if (!crowded(clear.x, clear.z)) return clear;
  if (onGangway(clear.x, clear.z)) {
    // On the T-head the spare room runs across the pier. Try that
    // aisle before stepping back out of boarding reach on the long hull.
    for (const radius of [.69, 1.38, 2.07]) {
      for (let i = 0; i < 24; i++) {
        const angle = i * Math.PI / 12;
        const x = clear.x + Math.sin(angle) * radius;
        const z = clear.z - Math.cos(angle) * radius;
        if (onGangway(x, z) && !crowded(x, z) && !bodyBlocked(x, z)) return { x, z };
      }
    }
  }
  for (const radius of [0.9, 1.4, 2]) {
    for (let step = 0; step < 8; step += 1) {
      const angle = state.canoe.heading + (step / 8) * 2 * Math.PI;
      const x = clear.x + Math.sin(angle) * radius;
      const z = clear.z - Math.cos(angle) * radius;
      if ((onGangway(x, z) || terrainHeight(x, z) >= -TUNING.foot.disembarkDepth)
        && !crowded(x, z) && !bodyBlocked(x, z)) return { x, z };
    }
  }
  return clear;
}

/** How far a landing or a waking looks for clear ground round a spot in a solid, metres. */
const CLEAR_REACH = 4;

/**
 * Everyone on foot who stands in something solid steps to the nearest clear ground. For a save made before the
 * thing they stand in was solid (Luc, Round 4: scavenge spots and survivors are solid now, and a spot was stood on
 * to use it). Run once when a save is loaded: in play nothing puts a walker in a solid. Returns how many moved.
 */
export function standClear(state: GameState): number {
  let moved = 0;
  for (const player of state.players) {
    if (player.mode !== 'foot' || !bodyBlocked(player.position.x, player.position.z)) continue;
    const spot = freeSpotNear(player.position.x, player.position.z, CLEAR_REACH);
    if (!spot) continue;
    player.position.x = spot.x;
    player.position.z = spot.z;
    player.position.y = groundHeight(spot.x, spot.z);
    moved += 1;
  }
  return moved;
}

type StationPrompt = Extract<Interactable, { kind: 'bench' }>;
type RankStation = (station: StationPrompt, alignment: number) => void;
const STATION_FACING = .72; // Cosine of about 44 degrees to either side of the walker.

/** The nearest action wins. Only when that action is crafting can facing break a close call. */
export function findInteractable(state: GameState, player: PlayerState): Interactable | null {
  if (player.dialogue) return null;
  if (player.asleep) {
    return { kind: 'bed', name: 'Camp', prompt: 'Get up (waiting for the crew to sleep)', command: { type: 'wake' }, distance: 0 };
  }
  let best: Interactable | null = null;
  const consider = (candidate: Interactable | null): void => {
    if (candidate && (!best || candidate.distance < best.distance)) best = candidate;
  };

  if (player.mode === 'canoe') {
    for (const definition of CANOE_NODES) {
      const distance = Math.hypot(definition.position.x - state.canoe.position.x, definition.position.z - state.canoe.position.z);
      if (distance <= TUNING.foot.canoeNodeRange) consider(nodeInteractable(state, player, definition, distance));
    }
    const paddle = paddleInReach(state, player);
    if (paddle !== null) {
      consider({ kind: 'paddle', name: 'Tom’s old paddle', prompt: 'Take Tom’s old paddle', command: { type: 'take_paddle' }, distance: paddle });
    }
    if (!best && disembarkSpot(state)) {
      best = { kind: 'land', name: 'Shore', prompt: 'Land', command: { type: 'disembark' }, distance: 0 };
    }
    // Gathering and landing keep the key. Under way, the builder's Sleep
    // button is always available without putting sleep on a stray press.
    if (!best && hasAttachment(state, 'canopy') && Math.abs(state.canoe.speed) < .5) {
      return { kind: 'bed', name: 'Canopy', prompt: 'Sleep aboard until morning', command: { type: 'sleep' }, distance: 0 };
    }
    return best;
  }

  // Keep this choice separate from the actual distance used for loot, boarding, etc.
  // A station straight ahead can win by up to one metre, tapering to zero at the sides.
  let preferred: StationPrompt | null = null;
  let bestCost = Infinity;
  const rank: RankStation = (candidate, alignment) => {
    if (candidate.distance > TUNING.foot.benchRange) return;
    const cost = candidate.distance - Math.max(0, alignment - STATION_FACING) / (1 - STATION_FACING);
    if (cost < bestCost) {
      preferred = candidate;
      bestCost = cost;
    }
  };
  const fixedStation = (candidate: StationPrompt, point: { x: number; z: number }) => {
    consider(candidate);
    // A fire's interaction distance starts at its rim. Aim at the centre.
    const dx = point.x - player.position.x, dz = point.z - player.position.z;
    const ahead = dx * Math.sin(player.heading) - dz * Math.cos(player.heading);
    rank(candidate, ahead / (Math.hypot(dx, dz) || 1));
  };

  if (player.islandId) {
    if (player.mode === 'foot' && player.islandId === 'steeple_rock') {
      const distance = Math.hypot(BELL_POST.x - player.position.x, BELL_POST.z - player.position.z);
      if (distance <= TUNING.foot.nodeRange) consider({
        kind: 'bell', distance, name: 'Dock bell', prompt: 'Ring the bell', command: { type: 'ring_bell' },
      });
    }
    const page = pageOnIsland(player.islandId);
    if (page) {
      const distance = pilotReach(state, player, page);
      if (distance !== null) consider({
        kind: 'pilot', distance, command: { type: 'read_pilot', page },
        name: page === 'pilot_log' ? 'Ranger’s log' : 'Pilot’s tin',
        prompt: page === 'pilot_log' ? 'Read the ranger’s log' : 'Open the pilot’s tin',
      });
    }
    for (const definition of NODES_BY_ISLAND[player.islandId]) {
      if (definition.reach !== 'foot') continue;
      const distance = Math.hypot(definition.position.x - player.position.x, definition.position.z - player.position.z);
      // A spot inside a landmark (an attic in a roof, the lamp at the tower's foot) is reached from its edge.
      const depth = approachTo(definition.position.x, definition.position.z).depth;
      if (distance <= TUNING.foot.nodeRange + depth) consider(nodeInteractable(state, player, definition, distance - depth));
    }
  }
  // The woods stretch beyond named places. Reach wild trees and rocks by
  // distance to their surface, even after the last place name clears.
  for (const wild of wildNodesNear(player.position.x, player.position.z)) {
    const distance = distanceToWild(wild, player.position.x, player.position.z);
    if (distance <= TUNING.nodes.wildReach) consider(nodeInteractable(state, player, wild.definition, distance));
  }
  if (player.islandId) {
    for (const npcId of NPC_IDS) {
      const npc = NPCS[npcId];
      if (npc.islandId !== player.islandId || (npcId === 'dad' && !dadAtCairn(state))) continue;
      const position = spotPosition(ISLANDS_BY_ID[npc.islandId], npc.spot);
      const distance = Math.hypot(position.x - player.position.x, position.z - player.position.z);
      if (distance <= TUNING.foot.npcRange) {
        consider({ kind: 'npc', npcId, name: npc.name, prompt: npcId === 'dad'
          ? state.flags.beacon_lit ? 'Remember Dad' : 'Light Dad’s signal fire'
          : `Talk to ${npc.name}`, command: { type: 'talk', npcId }, distance });
      }
    }
    // A bench: F opens the crafting panel. Only where the camp has the bench station.
    if (ISLANDS_BY_ID[player.islandId].camp?.stations.includes('bench')) {
      for (const landmark of CAMP_LAYOUTS[player.islandId]?.landmarks ?? []) {
        if (!BENCH_KINDS.includes(landmark.kind)) continue;
        const distance = Math.hypot(landmark.x - player.position.x, landmark.z - player.position.z);
        if (distance <= TUNING.foot.benchRange) fixedStation({ kind: 'bench', name: 'Stump bench', prompt: 'Use the bench', distance, station: 'bench' }, landmark);
      }
    }
    // A lit fire: F opens the crafting panel, as at the bench. A fire is solid, so it is used from its edge: the
    // key reaches as far past the ring of stones as it does from a bench's middle.
    for (const landmark of CAMP_LAYOUTS[player.islandId]?.landmarks ?? []) {
      const fire = FIRE_KINDS[landmark.kind];
      if (!fire || !ISLANDS_BY_ID[player.islandId].camp?.stations.includes(fire.station)) continue;
      const distance = Math.hypot(landmark.x - player.position.x, landmark.z - player.position.z);
      const depth = approachTo(landmark.x, landmark.z).depth;
      if (distance <= TUNING.foot.benchRange + depth) {
        fixedStation({ kind: 'bench', name: fire.name, prompt: fire.prompt, distance: Math.max(0, distance - depth), station: fire.station }, landmark);
      }
    }
    // Only a bed sleeps: the lean-to, a bedroll, the keeper's hut. The fire warms and cooks.
    const bed = distanceToBed(player);
    if (bed !== null) consider({ kind: 'bed', name: 'Camp', prompt: 'Sleep until morning', command: { type: 'sleep' }, distance: bed });
  }
  const hullDistance = boardingDistance(state, player.position.x, player.position.z);
  if (hullDistance <= TUNING.canoe.boardRange) {
    consider({ kind: 'board', name: 'Canoe', prompt: 'Board the canoe', command: { type: 'board' }, distance: hullDistance });
  } else if (canSwimOut(state, player, hullDistance)) {
    // Shore resources must not steal the rejoin key once the player has waded in.
    return { kind: 'board', name: 'Canoe', prompt: SWIM_OUT_PROMPT, command: { type: 'board' }, distance: hullDistance };
  }
  const nearest = state.camp.length ? stationPrompt(state, player, best, rank) : best;
  return nearest?.kind === 'bench' && nearest.distance <= TUNING.foot.benchRange ? preferred ?? nearest : nearest;
}

/** Let the walker turn between a renewable gathering spot and their gear.
 * Keep the usual distance priority for boarding, letters, loot and quests. */
function stationPrompt(state: GameState, player: PlayerState, current: Interactable | null, rank: RankStation): Interactable | null {
  const { x, z } = player.position;
  const fx = Math.sin(player.heading), fz = -Math.cos(player.heading);
  const node = current?.kind === 'node' && current.actionIndex >= 0 ? NODES_BY_ID[current.nodeId] : null;
  const gather = node && current?.kind === 'node' && node.actions[current.actionIndex]?.respawnDays != null;
  const behind = gather && (node.position.x - x) * fx + (node.position.z - z) * fz < -.35;
  let best = current;
  let score = current && !behind ? current.distance : Infinity;
  for (const piece of state.camp) {
    const { position, station } = piece;
    if (!position || !portableInReach(player, piece)) continue;
    const dx = position.x - x, dz = position.z - z;
    const distance = Math.hypot(dx, dz);
    const alignment = (dx * fx + dz * fz) / (distance || 1);
    const inFront = alignment > STATION_FACING;
    if (gather && !inFront) continue;
    if (distance > TUNING.foot.benchRange) {
      // Farther out, only offer a station the walker faces, in direct
      // sight, within the same six metres the craft menu already uses.
      if (!inFront || (current && !behind)) continue;
      let clear = true;
      for (let d = .5; d < distance - .5; d += .4) {
        if (bodyBlocked(x + dx * d / distance, z + dz * d / distance, .08)) { clear = false; break; }
      }
      if (!clear) continue;
    }
    if (station === 'bed') {
      if (distance < score) {
        best = { kind: 'bed', name: 'Portable bed', prompt: 'Sleep until morning', command: { type: 'sleep' }, distance };
        score = distance;
      }
      continue;
    }
    const name = STATIONS[station].name;
    const prompt = station === 'fire' ? 'Cook at the fire' : 'Use the ' + name.toLowerCase();
    const candidate: StationPrompt = { kind: 'bench', name, prompt, distance, station };
    rank(candidate, alignment);
    if (distance >= score) continue;
    best = candidate;
    score = distance;
  }
  return best;
}

function rollLoot(state: GameState, lootTableId: string): ItemAmount[] {
  const table = LOOT_TABLES[lootTableId];
  const totals = new Map<ItemAmount['itemId'], number>();
  const add = (itemId: ItemAmount['itemId'], count: number): void => {
    if (count > 0) totals.set(itemId, (totals.get(itemId) ?? 0) + count);
  };
  for (const entry of table.guaranteed) add(entry.itemId, randomInteger(state, entry.minimum, entry.maximum));
  const totalWeight = table.pool.reduce((sum, entry) => sum + entry.weight, 0);
  for (let roll = 0; roll < table.rolls && totalWeight > 0; roll += 1) {
    let pick = nextRandom(state) * totalWeight;
    for (const entry of table.pool) {
      pick -= entry.weight;
      if (pick < 0) {
        add(entry.itemId, randomInteger(state, entry.minimum, entry.maximum));
        break;
      }
    }
  }
  return [...totals].map(([itemId, count]) => ({ itemId, count }));
}

function nodeStateFor(state: GameState, definition: NodeDefinition): NodeState {
  let nodeState = state.nodes[definition.id];
  if (!nodeState) {
    nodeState = { readyAt: definition.actions.map(() => 0), leftover: [] };
    state.nodes[definition.id] = nodeState;
  }
  return nodeState;
}

/** `items` less what is in `leftover`: what actually reached the player. */
function taken(items: ItemAmount[], leftover: ItemAmount[]): ItemAmount[] {
  return items
    .map(({ itemId, count }) => ({ itemId, count: count - leftover.filter((stack) => stack.itemId === itemId).reduce((sum, stack) => sum + stack.count, 0) }))
    .filter((stack) => stack.count > 0);
}

/**
 * Scavenge a node action, or pick up what an earlier one left behind. It
 * happens at once: the loot is rolled and handed over, the energy is spent
 * and the action goes on its respawn clock. Returns what the player got.
 * The caller has checked the tool, the quest gate and the energy.
 */
export function completeHarvest(state: GameState, player: PlayerState, definition: NodeDefinition, actionIndex: number): ItemAmount[] {
  // The state keeps only the trees in use: those that have refilled are let go first.
  forgetRefilledWild(state);
  const nodeState = nodeStateFor(state, definition);
  if (actionIndex === PICK_UP_ACTION) {
    const waiting = nodeState.leftover;
    nodeState.leftover = grantItems(state, player, waiting);
    return taken(waiting, nodeState.leftover);
  }
  const action = definition.actions[actionIndex];
  const loot = rollLoot(state, action.lootTableId);
  const leftover = grantItems(state, player, loot);
  for (const stack of leftover) {
    nodeState.leftover.push(stack);
    emit(state, { type: 'item_left_behind', nodeId: definition.id, itemId: stack.itemId, count: stack.count }, player);
  }
  // One wait for every action that refills (Luc, 2026-11-13: ten minutes); a never stays empty for good.
  // A barrel waits for rain instead (`sim/rainfill.ts` holds its clock back through every dry second).
  nodeState.readyAt[actionIndex] = action.respawnDays === null ? null
    : state.time + (action.fillsWithRain ? TUNING.nodes.rainFillSeconds : TUNING.nodes.refillSeconds);
  player.energy = Math.max(0, player.energy - action.energyCost);
  state.statistics.nodesHarvested += 1;
  emit(state, { type: 'node_depleted', nodeId: definition.id }, player);
  if (definition.bottleId && !state.bottlesFound.includes(definition.bottleId)) {
    state.bottlesFound.push(definition.bottleId);
    emit(state, { type: 'bottle_found', bottleId: definition.bottleId }, player);
  }
  if (definition.typeId === 'wreck_buoy') {
    state.statistics.cachesHauled += 1;
    emit(state, { type: 'cache_hauled', nodeId: definition.id });
  }
  updateQuests(state, player);
  return taken(loot, leftover);
}
