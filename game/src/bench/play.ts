/**
 * The bench's way into the story: a game played to a quest's step the way play gets there.
 *
 * - The bot plays it (`bot/bot.ts`, by player inputs, Dad's side trips on): the main line and Dad's spots and his
 *   envelope are all played by the bot, and the game is stopped at the first moment the quest stands at the step.
 * - The bot has no road to the survivors' errands, the jar count, the smoker count and the sunk loads. For those the
 *   bot plays the whole game first, and then the rest is done through the rules' own commands: the quest is accepted
 *   at its giver, the goods a step asks for are handed over (`grantItems`, as a find does), a piece is built from the
 *   canoe builder's command, a jar or a sunk load is taken by `scavenge` beside it, fish go through the smoker by
 *   `craft`, and a quest is handed in at its giver. Nothing sets a quest's own fields.
 *
 * Every helper here also serves the bench's other verbs: stand by a survivor, take a node, build a piece.
 */
import { createBotDriver } from '../bot/bot.ts';
import {
  ATTACHMENTS, HULL_TIERS, ISLANDS_BY_ID, NODES, NPCS, QUESTS, RECIPES, RECIPE_IDS, TUNING, spotPosition,
} from '../data/index.ts';
import { placeableReach } from '../data/stations.ts';
import type { AttachmentId, ItemAmount, NodeDefinition, NpcId, PlaceableId, QuestId } from '../data/index.ts';
import {
  FIXED_STEP, NEUTRAL_INPUT, approachTo, createGame, dispatch, drainEvents, freeSpotNear, step, terrainHeight,
} from '../sim/index.ts';
import type { CommandResult, GameState, PlacedThing, PlayerState } from '../sim/index.ts';
import { distanceToThing, placeRefusal, placedThings, USE_RANGE } from '../sim/placed.ts';
import { grantItems } from '../sim/inventory.ts';
import { objectiveRequired, updateQuests } from '../sim/quests.ts';
import { beachAt, floatAt, teleport } from '../client/debug/staging.ts';

/** How a jump got there, in words an agent can read. */
export interface Jump {
  state: GameState;
  how: string[];
  /** True when the quest stands at the step asked for. */
  reached: boolean;
}

/** The longest the bot is let play, seconds of game: the whole game with Dad's spots is about 190 minutes. */
const BOT_LIMIT_SECONDS = 5 * 3600;

const lead = (state: GameState): PlayerState => state.players[0];

/** Objectives of a quest that are done now. */
export function stepsDone(state: GameState, questId: QuestId): number {
  const progress = state.quests[questId].progress;
  return QUESTS[questId].objectives.filter((objective, index) => progress[index] >= objectiveRequired(objective)).length;
}

/** The step a quest stands at: its done objectives while it is open, all of them once it is done, -1 before it is given. */
export function questStep(state: GameState, questId: QuestId): number {
  const status = state.quests[questId].status;
  if (status === 'completed') return QUESTS[questId].objectives.length;
  if (status === 'active' || status === 'ready') return Math.min(stepsDone(state, questId), QUESTS[questId].objectives.length - 1);
  return -1;
}

/** True when the quest stands at `wanted` or past it: done for the last step, open with that many done before. */
function atStep(state: GameState, questId: QuestId, wanted: number): boolean {
  const count = QUESTS[questId].objectives.length;
  const status = state.quests[questId].status;
  if (wanted >= count) return status === 'completed';
  if (status === 'completed') return true;
  return (status === 'active' || status === 'ready') && stepsDone(state, questId) >= wanted;
}

/** Run a few fixed steps with nobody at the keys, so the rules look round, then forget the events. */
export function settleRules(state: GameState, seconds = 0.2): void {
  for (let tick = 0; tick < seconds / FIXED_STEP; tick += 1) step(state, NEUTRAL_INPUT, FIXED_STEP);
  drainEvents(state);
}

/**
 * A new game, played by the bot until `until` says stop (checked before every step) or the bot is done. The bot
 * takes Dad's side trips too, so his spots and his envelope are on its road.
 */
export function playBot(seed: number, until: (state: GameState) => boolean): { state: GameState; minutes: number; stopped: 'reached' | 'bot_done' | 'too_long' } {
  const state = createGame(seed);
  const driver = createBotDriver(state, { sideQuests: true });
  for (;;) {
    if (until(state)) return { state, minutes: state.playedSeconds / 60, stopped: 'reached' };
    const input = driver.next();
    drainEvents(state);
    if (input === null) return { state, minutes: state.playedSeconds / 60, stopped: 'bot_done' };
    step(state, input, FIXED_STEP);
    if (state.playedSeconds > BOT_LIMIT_SECONDS) return { state, minutes: state.playedSeconds / 60, stopped: 'too_long' };
  }
}

// --- Standing places ----------------------------------------------------------------------------------------------

export function npcPosition(npcId: NpcId): { x: number; z: number } {
  const npc = NPCS[npcId];
  return spotPosition(ISLANDS_BY_ID[npc.islandId], npc.spot);
}

/** On foot within talking reach of a survivor, facing them, the canoe beached on their place's landing. */
export function standBy(state: GameState, npcId: NpcId): void {
  const npc = NPCS[npcId];
  beachAt(state, npc.islandId);
  const at = npcPosition(npcId);
  const reach = Math.max(0.8, TUNING.foot.npcRange * 0.6);
  const stand = freeSpotNear(at.x + reach, at.z + reach * 0.4, 3) ?? approachTo(at.x, at.z);
  teleport(state, npc.islandId, stand.x, stand.z);
  lead(state).heading = Math.atan2(at.x - stand.x, -(at.z - stand.z));
}

/** Water near a point, `metres` out: the first of 16 bearings, then wider rings, deep enough to float. */
export function waterNear(x: number, z: number, metres = 4): { x: number; z: number; heading: number } | null {
  if (terrainHeight(x, z) < -0.6) return { x, z, heading: 0 };
  for (let ring = metres; ring <= metres + 40; ring += 2) {
    for (let index = 0; index < 16; index += 1) {
      const bearing = (index / 16) * 2 * Math.PI;
      const px = x + Math.sin(bearing) * ring;
      const pz = z - Math.cos(bearing) * ring;
      if (terrainHeight(px, pz) < -0.6) return { x: px, z: pz, heading: Math.atan2(x - px, -(z - pz)) };
    }
  }
  return null;
}

/** Beside a node, where a player who walked or paddled there would stand to take it. */
export function standAtNode(state: GameState, node: NodeDefinition): void {
  if (node.reach === 'canoe') {
    const water = waterNear(node.position.x, node.position.z, 2.5);
    if (water) {
      floatAt(state, water.x, water.z, water.heading);
      return;
    }
  }
  beachAt(state, node.islandId);
  const stand = approachTo(node.position.x, node.position.z);
  teleport(state, node.islandId, stand.x, stand.z);
  lead(state).heading = Math.atan2(node.position.x - stand.x, -(node.position.z - stand.z));
}

/** Take a node the way a player does: stand by it and press the interact key once (the `scavenge` command). */
export function takeNode(state: GameState, node: NodeDefinition): CommandResult {
  standAtNode(state, node);
  settleRules(state, 0.1);
  // Rested, so the effort is never refused for want of energy: a player would have slept first.
  lead(state).energy = Math.max(lead(state).energy, 90);
  const result = dispatch(state, { type: 'scavenge' });
  settleRules(state, 0.1);
  return result;
}

/** At the canoe, beached on the landing of the place the player is at (or the canoe was last left at). */
export function toCanoe(state: GameState): void {
  beachAt(state, lead(state).islandId ?? state.canoe.lastBeached.islandId ?? 'home_knoll');
}

// --- Building -----------------------------------------------------------------------------------------------------

/** Hand the player a cost, as finds do. Leftovers that did not fit go to the cargo. */
export function handOver(state: GameState, items: readonly ItemAmount[]): void {
  const left = grantItems(state, lead(state), [...items]);
  if (left.length > 0) {
    for (const stack of left) {
      const kept = state.canoe.cargo.find((entry) => entry.itemId === stack.itemId);
      if (kept) kept.count += stack.count;
      else state.canoe.cargo.push({ ...stack });
    }
  }
  updateQuests(state);
}

/**
 * Build a canoe piece through the builder's own command, at the canoe on Home Knoll's beach: the hull it needs
 * first, the pieces it needs first, its tools and its cost handed over. Each line of `how` says what was done.
 */
export function buildPiece(state: GameState, attachmentId: AttachmentId, how: string[] = []): boolean {
  if (state.canoe.attachments.includes(attachmentId)) return true;
  const definition = ATTACHMENTS[attachmentId];
  for (const needed of definition.requiresAttachments) if (!buildPiece(state, needed, how)) return false;
  if (!upgradeHull(state, definition.minimumHullTier, how)) return false;
  toCanoe(state);
  handOver(state, [...definition.cost, ...definition.tools.map((toolId) => ({ itemId: toolId, count: 1 }))]);
  const result = dispatch(state, { type: 'build_attachment', attachmentId });
  how.push(result.ok ? `built ${definition.name} (build_attachment)` : `could not build ${definition.name}: ${result.reason}`);
  return result.ok;
}

/**
 * Set a camp thing down the way play does, through `place_thing`: made by hand if the crew has none, then set down on
 * open ground a few steps from the canoe, beached on the landing of the place the player is at, with the player
 * standing beside it in reach. One of its kind already in reach is used as it is.
 */
export function setDownThing(state: GameState, kind: PlaceableId, how: string[] = []): PlacedThing | null {
  toCanoe(state);
  const player = lead(state);
  const standing = placedThings(state).find((thing) => thing.kind === kind && distanceToThing(player, thing) <= USE_RANGE);
  if (standing) return standing;
  if ((state.keyItems[kind] ?? 0) < 1) {
    const recipe = RECIPES[kind];
    handOver(state, [...recipe.inputs, ...recipe.tools.map((toolId) => ({ itemId: toolId, count: 1 }))]);
    const made = dispatch(state, { type: 'craft', recipeId: kind });
    if (!made.ok) {
      how.push(`could not make the ${recipe.name}: ${made.reason}`);
      return null;
    }
    how.push(`made a ${recipe.name} (craft)`);
  }
  const canoe = state.canoe.position;
  const islandId = player.islandId;
  const reach = placeableReach(kind);
  for (const radius of [5, 6.5, 8, 9.5, 11, 12.5]) {
    for (let index = 0; index < 16; index += 1) {
      const angle = (index / 16) * Math.PI * 2;
      const x = canoe.x + Math.cos(angle) * radius;
      const z = canoe.z + Math.sin(angle) * radius;
      const stand = { x: x - Math.cos(angle) * (reach + 1), z: z - Math.sin(angle) * (reach + 1) };
      const at = { ...player, position: { x: stand.x, y: terrainHeight(stand.x, stand.z), z: stand.z } };
      if (!islandId || placeRefusal(state, at, kind, x, z, 0) !== null) continue;
      player.position = at.position;
      const result = dispatch(state, { type: 'place_thing', itemId: kind, x, z, turn: 0 });
      if (!result.ok) continue;
      how.push(`set down the ${kind} (place_thing) at ${x.toFixed(1)},${z.toFixed(1)}`);
      settleRules(state, 0.05);
      return placedThings(state).find((thing) => thing.kind === kind && distanceToThing(player, thing) <= USE_RANGE) ?? null;
    }
  }
  how.push(`no open ground for the ${kind} by the canoe on ${islandId}`);
  return null;
}

/** Bring the hull up to `tier` through `upgrade_hull`, one tier at a time. */
export function upgradeHull(state: GameState, tier: number, how: string[] = []): boolean {
  while (state.canoe.hullTier < tier) {
    const next = HULL_TIERS[state.canoe.hullTier + 1];
    toCanoe(state);
    handOver(state, [...next.cost, ...next.tools.map((toolId) => ({ itemId: toolId, count: 1 }))]);
    const result = dispatch(state, { type: 'upgrade_hull' });
    how.push(result.ok ? `hull up to ${next.name} (upgrade_hull)` : `could not build ${next.name}: ${result.reason}`);
    if (!result.ok) return false;
  }
  return true;
}

// --- Quests the bot does not play ---------------------------------------------------------------------------------

/** Do one objective of a quest through the rules. Returns false, with the reason in `how`, if it could not be done. */
function doObjective(state: GameState, questId: QuestId, index: number, how: string[]): boolean {
  const objective = QUESTS[questId].objectives[index];
  const required = objectiveRequired(objective);
  const progress = (): number => state.quests[questId].progress[index];
  switch (objective.type) {
    case 'deliver':
    case 'have_item': {
      const short = required - progress();
      if (short > 0) handOver(state, [{ itemId: objective.itemId, count: short }]);
      how.push(`handed over ${short} ${objective.itemId}`);
      break;
    }
    case 'attachment':
      buildPiece(state, objective.attachmentId, how);
      break;
    case 'placed':
      // Made if need be, then set down by the beached canoe (wave B).
      setDownThing(state, objective.thing, how);
      break;
    case 'bottles':
    case 'caches': {
      const wanted = (node: NodeDefinition): boolean => (objective.type === 'bottles'
        ? node.bottleId !== null && !state.bottlesFound.includes(node.bottleId)
        : node.typeId === 'wreck_buoy' && state.nodes[node.id]?.readyAt[0] !== null && !(state.nodes[node.id]?.readyAt.every((at) => at === null)));
      if (objective.type === 'caches' && !buildPiece(state, 'winch', how)) return false;
      let taken = 0;
      for (const node of NODES) {
        if (progress() >= required) break;
        if (!wanted(node)) continue;
        const result = takeNode(state, node);
        if (result.ok) taken += 1;
        else how.push(`could not take ${node.name} (${node.id}): ${result.reason}`);
      }
      how.push(`took ${taken} ${objective.type === 'bottles' ? 'jars' : 'sunk loads'} by scavenge`);
      break;
    }
    case 'smoke': {
      if (!setDownThing(state, 'smoker', how)) return false;
      const recipeId = RECIPE_IDS.find((id) => RECIPES[id].station === 'smoker');
      if (!recipeId) return false;
      const recipe = RECIPES[recipeId];
      let rounds = 0;
      while (progress() < required && rounds < 20) {
        rounds += 1;
        handOver(state, [...recipe.inputs, ...recipe.tools.map((toolId) => ({ itemId: toolId, count: 1 }))]);
        const result = dispatch(state, { type: 'craft', recipeId });
        if (!result.ok) {
          how.push(`could not smoke (${recipe.name}): ${result.reason}`);
          return false;
        }
      }
      how.push(`smoked ${rounds} times at the smoker set down (craft ${recipe.name})`);
      break;
    }
    default:
      how.push(`no rules road for a ${objective.type} step`);
      return false;
  }
  settleRules(state, 0.1);
  return progress() >= required;
}

/** Accept a quest at its giver, after the quests it needs. */
function giveQuest(state: GameState, questId: QuestId, how: string[]): boolean {
  const definition = QUESTS[questId];
  for (const required of definition.requiresQuests) {
    if (state.quests[required].status !== 'completed' && !finishByRules(state, required, QUESTS[required].objectives.length, how)) return false;
  }
  updateQuests(state);
  const status = state.quests[questId].status;
  if (status === 'active' || status === 'ready' || status === 'completed') return true;
  if (status !== 'available') {
    how.push(`${definition.name} is ${status}`);
    return false;
  }
  if (definition.giver) standBy(state, definition.giver);
  const result = dispatch(state, { type: 'accept_quest', questId });
  how.push(result.ok ? `accepted ${definition.name}${definition.giver ? ` from ${NPCS[definition.giver].name}` : ''}` : `could not accept ${definition.name}: ${result.reason}`);
  return result.ok;
}

/** Take a quest to `wanted` through the rules, on a game the bot has played as far as it goes. */
function finishByRules(state: GameState, questId: QuestId, wanted: number, how: string[]): boolean {
  const definition = QUESTS[questId];
  if (!giveQuest(state, questId, how)) return false;
  for (let index = 0; index < definition.objectives.length && !atStep(state, questId, wanted); index += 1) {
    if (state.quests[questId].progress[index] >= objectiveRequired(definition.objectives[index])) continue;
    // The last step is the hand-in: every objective is done first.
    if (wanted < definition.objectives.length && stepsDone(state, questId) >= wanted) break;
    if (!doObjective(state, questId, index, how)) return false;
  }
  updateQuests(state);
  if (wanted >= definition.objectives.length && state.quests[questId].status !== 'completed') {
    if (definition.giver) standBy(state, definition.giver);
    const result = dispatch(state, { type: 'turn_in_quest', questId });
    how.push(result.ok ? `handed in ${definition.name}` : `could not hand in ${definition.name}: ${result.reason}`);
  }
  settleRules(state, 0.2);
  return atStep(state, questId, wanted);
}

/** One bot run, kept: a copy of the game at the first moment each quest stood at each step, and the end. */
interface Moments {
  seed: number;
  at: Map<string, { state: GameState; minutes: number }>;
  end: { state: GameState; minutes: number; stopped: 'reached' | 'bot_done' | 'too_long' };
}

let kept: Moments | null = null;

const momentKey = (questId: QuestId, at: number): string => `${questId}:${at}`;

/**
 * The bot's whole game once (Dad's side trips on), with a copy kept at the first moment every quest stood at every
 * step it reached. The bot is deterministic for a seed, so a copy is the game a fresh run would stop at.
 */
export function botMoments(seed: number): Moments {
  if (kept && kept.seed === seed) return kept;
  const at = new Map<string, { state: GameState; minutes: number }>();
  const recorded = new Map<QuestId, number>();
  const record = (state: GameState, questId: QuestId): void => {
    const now = questStep(state, questId);
    for (let next = (recorded.get(questId) ?? -1) + 1; next <= now; next += 1) {
      at.set(momentKey(questId, next), { state: structuredClone(state), minutes: state.playedSeconds / 60 });
    }
    if (now > (recorded.get(questId) ?? -1)) recorded.set(questId, now);
  };
  const state = createGame(seed);
  drainEvents(state);
  for (const questId of Object.keys(state.quests) as QuestId[]) record(state, questId);
  const driver = createBotDriver(state, { sideQuests: true });
  let stopped: Moments['end']['stopped'] = 'bot_done';
  for (;;) {
    const input = driver.next();
    const touched = new Set<QuestId>();
    for (const event of drainEvents(state)) {
      if (event.type === 'quest_started' || event.type === 'quest_advanced' || event.type === 'quest_completed') touched.add(event.questId);
    }
    for (const questId of touched) record(state, questId);
    if (input === null) break;
    step(state, input, FIXED_STEP);
    if (state.playedSeconds > BOT_LIMIT_SECONDS) {
      stopped = 'too_long';
      break;
    }
  }
  for (const questId of Object.keys(state.quests) as QuestId[]) record(state, questId);
  kept = { seed, at, end: { state, minutes: state.playedSeconds / 60, stopped } };
  return kept;
}

/**
 * A game at a quest's step, as play gets there: 0 the moment it is given, `n` the moment it is done (n is its
 * number of objectives). The bot plays first; what it has no road to is finished through the rules.
 */
export function jumpToQuest(questId: QuestId, wanted: number, seed: number): Jump {
  const definition = QUESTS[questId];
  if (!definition) throw new Error(`no quest ${questId}`);
  const count = definition.objectives.length;
  if (!Number.isInteger(wanted) || wanted < 0 || wanted > count) throw new Error(`${questId} has steps 0 to ${count}`);
  const moments = botMoments(seed);
  const moment = moments.at.get(momentKey(questId, wanted));
  if (moment) {
    return { state: structuredClone(moment.state), how: [`the bot played ${moment.minutes.toFixed(1)} min of game (seed ${seed}) to this moment`], reached: true };
  }
  const state = structuredClone(moments.end.state);
  const how = [`the bot played its whole road, ${moments.end.minutes.toFixed(1)} min of game (seed ${seed}); then by the rules:`];
  const reached = finishByRules(state, questId, wanted, how);
  drainEvents(state);
  return { state, how, reached };
}
