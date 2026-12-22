/**
 * Read-only views of the state for UI and rendering. Selectors never mutate.
 * Those about a player take a `playerId` (player 0 by default): each screen
 * asks for its own player.
 */
import { bonus, recipeYield } from './perks.ts';
import type {
  AttachmentId, IslandId, ItemId, NpcId, QuestId, QuestStatus, RecipeId, RegionId, StationId, ToolId,
  Transform, WeatherKind,
} from '../data/types.ts';
import { ATTACHMENTS, ATTACHMENT_IDS, HULL_TIERS, attachmentTransformForHull } from '../data/canoe.ts';
import { NPCS, NPC_IDS } from '../data/dialogue.ts';
import { NODES_BY_ID } from '../data/nodes.ts';
import { MAIN_QUESTS, QUESTS, QUEST_LIST } from '../data/quests.ts';
import { RECIPES, RECIPE_IDS } from '../data/recipes.ts';
import { TUNING } from '../data/tuning.ts';
import { WEATHER } from '../data/weather.ts';
import { ISLANDS, ISLANDS_BY_ID, spotPosition } from '../data/world.ts';
import { canCrossFog, canoeStability, floodRate, sailFactor } from './canoe.ts';
import { CLICKS_FROM, islandCharted, placeInSight, radioMarks } from './charted.ts';
import { visibleDialogueOptions } from './commands.ts';
import {
  accessibleStations, attachmentMissing, craftableCount, hullUpgradeMissing, recipeMissing, toolAlreadyOwned,
} from './crafting.ts';
import { findInteractable } from './interact.ts';
import type { Interactable } from './interact.ts';
import {
  atCanoe, cargoAccessible, cargoSlots, emptyMissing, hasAttachment, hasMissing, outputFits, playerOf,
} from './inventory.ts';
import { shownInLog } from './tracking.ts';
import { objectiveRequired, questWords } from './quests.ts';
import { hourOfDay, isNight, isSheltered, isWellFed, respawnPoint, sleepBlocked } from './survival.ts';
import { waitingForRain } from './rainfill.ts';
import type { SleepBlock } from './survival.ts';
import type { GameState, ItemStack, Missing, PlayerId, Vector3 } from './types.ts';
import { placeGround, placeLanding } from './country.ts';
import { terrainHeight, waterRoughnessAt } from './world.ts';

/** The middle of a place's ground, a fresh point each time. */
const placeMiddle = (placeId: IslandId): { x: number; z: number } => ({ x: placeGround(placeId).x, z: placeGround(placeId).z });

/** The current interactable and its prompt, or null. */
export function selectInteractable(state: GameState, playerId: PlayerId = 0): Interactable | null {
  const player = playerOf(state, playerId);
  // Nothing to press here: an emptied rain barrel still says why (`sim/rainfill.ts`).
  return findInteractable(state, player) ?? waitingForRain(state, player);
}

export interface RecipeAvailability {
  recipeId: RecipeId;
  /** False while a survivor has yet to teach it. */
  known: boolean;
  /** A tool the crew already shares. It cannot be made twice. */
  alreadyOwned?: boolean;
  /** The recipe is ready but one output cannot fit after spending the inputs. */
  needsSpace?: boolean;
  craftable: boolean;
  /** How many could be made right now. */
  maximumCount: number;
  /** What one craft still needs. Empty lists when craftable. */
  missing: Missing;
}

/** Every recipe with whether it can be made and what it is missing. */
export function selectCraftableRecipes(state: GameState, playerId: PlayerId = 0): RecipeAvailability[] {
  const player = playerOf(state, playerId);
  return RECIPE_IDS.map((recipeId) => {
    const alreadyOwned = toolAlreadyOwned(state, recipeId);
    const missing = alreadyOwned ? emptyMissing() : recipeMissing(state, player, recipeId);
    const { requiresFlag: flag, inputs } = RECIPES[recipeId];
    const ready = !alreadyOwned && !hasMissing(missing);
    const needsSpace = ready && !outputFits(state, player, inputs, recipeYield(state, recipeId), 1);
    return {
      recipeId,
      known: flag === null || state.flags[flag] === true,
      alreadyOwned,
      needsSpace,
      craftable: ready && !needsSpace,
      maximumCount: craftableCount(state, player, recipeId),
      missing,
    };
  });
}

export interface BuildOptions {
  /** False unless the canoe is beached and the player is at it. */
  canBuildHere: boolean;
  blockedReason: 'canoe_not_beached' | 'not_at_canoe' | null;
  /** The next hull tier, or null at the last tier. */
  hull: { tier: number; buildable: boolean; missing: Missing } | null;
  attachments: {
    attachmentId: AttachmentId;
    built: boolean;
    buildable: boolean;
    missing: Missing;
    /** Where it sits on the current hull, in canoe space. */
    transform: Transform;
  }[];
}

/** The canoe builder panel: the next hull and every attachment. */
export function selectBuildOptions(state: GameState, playerId: PlayerId = 0): BuildOptions {
  const player = playerOf(state, playerId);
  const blockedReason = !state.canoe.beached ? 'canoe_not_beached' : !atCanoe(state, player) ? 'not_at_canoe' : null;
  const canBuildHere = blockedReason === null;
  const hullMissing = hullUpgradeMissing(state, player);
  return {
    canBuildHere,
    blockedReason,
    hull: hullMissing
      ? { tier: state.canoe.hullTier + 1, buildable: canBuildHere && !hasMissing(hullMissing), missing: hullMissing }
      : null,
    attachments: ATTACHMENT_IDS.map((attachmentId) => {
      const built = state.canoe.attachments.includes(attachmentId);
      const missing = attachmentMissing(state, player, attachmentId);
      return {
        attachmentId, built, missing,
        buildable: canBuildHere && !built && !hasMissing(missing),
        transform: attachmentTransformForHull(attachmentId, Math.max(state.canoe.hullTier, ATTACHMENTS[attachmentId].minimumHullTier)),
      };
    }),
  };
}

export interface CanoeStats {
  hullTier: number;
  hullName: string;
  stability: number;
  /** Water roughness where the canoe is, weather included. */
  roughnessHere: number;
  cargoSlots: number;
  cargoUsed: number;
  paddleSpeed: number;
  powerStrokeSpeed: number;
  sailMaximumSpeed: number;
  hasSail: boolean;
  /** 0 to 1: how well the sail would pull on the current heading. */
  sailFactor: number;
  turnRate: number;
  /** Water level points per second from the hull leak. */
  leakPerSecond: number;
  /** Water level points per second from rough water, right now. */
  floodPerSecond: number;
  bailPerSecond: number;
  canCrossFog: boolean;
  /** Stations the canoe carries. */
  stations: StationId[];
}

export function selectCanoeStats(state: GameState): CanoeStats {
  const hull = HULL_TIERS[state.canoe.hullTier];
  const hasRudder = hasAttachment(state, 'rudder');
  return {
    hullTier: hull.tier,
    hullName: hull.name,
    stability: canoeStability(state),
    roughnessHere: waterRoughnessAt(state.canoe.position.x, state.canoe.position.z, state.weather.stormLevel),
    cargoSlots: cargoSlots(state),
    cargoUsed: state.canoe.cargo.length,
    paddleSpeed: TUNING.canoe.paddleSpeed * hull.speedMultiplier * (1 + bonus(state, 'dads_spot_4')),
    powerStrokeSpeed: TUNING.canoe.powerStrokeSpeed * hull.speedMultiplier,
    sailMaximumSpeed: TUNING.canoe.sailMaximumSpeed * (1 + bonus(state, 'wren_bell_rope')),
    hasSail: hasAttachment(state, 'mast_sail'),
    sailFactor: sailFactor(state.canoe.heading, state.weather.windDirection, hasRudder),
    turnRate: hasRudder ? TUNING.canoe.rudderTurnRate : TUNING.canoe.turnRate,
    leakPerSecond: hull.leakPerSecond,
    floodPerSecond: state.canoe.beached ? 0 : floodRate(state),
    bailPerSecond: TUNING.canoe.bailPerSecond,
    canCrossFog: canCrossFog(state),
    stations: state.canoe.attachments
      .map((attachmentId) => ATTACHMENTS[attachmentId].station)
      .filter((station): station is StationId => station !== null),
  };
}

export interface ObjectiveView {
  text: string;
  progress: number;
  required: number;
  done: boolean;
}

export interface QuestView {
  questId: QuestId;
  name: string;
  description: string;
  kind: 'main' | 'side';
  status: QuestStatus;
  giver: NpcId | null;
  tracked: boolean;
  objectives: ObjectiveView[];
}

/** The quests on a player's card, in the order they were picked. */
const trackedBy = (state: GameState, playerId: PlayerId): readonly QuestId[] =>
  state.players.find((player) => player.id === playerId)?.trackedQuestIds ?? [];

function questView(state: GameState, questId: QuestId, tracked: readonly QuestId[]): QuestView {
  const definition = QUESTS[questId];
  const questState = state.quests[questId];
  // A place in the words is Tom's description until its name is on the crew's map (call B, `questWords`).
  const words = questWords(state, questId);
  return {
    questId,
    name: definition.name,
    description: words.description,
    kind: definition.kind,
    status: questState.status,
    giver: definition.giver,
    tracked: tracked.includes(questId),
    objectives: definition.objectives.map((objective, index) => {
      const required = objectiveRequired(objective);
      const progress = Math.min(required, questState.progress[index]);
      return { text: words.objectives[index] ?? objective.text, progress, required, done: progress >= required };
    }),
  };
}

/**
 * Active and ready quests with objective progress, for one player's card. The
 * quests that player follows come first, in the order they picked them.
 */
export function selectActiveQuests(state: GameState, playerId: PlayerId = 0): QuestView[] {
  const tracked = trackedBy(state, playerId);
  const place = (questId: QuestId): number => {
    const index = tracked.indexOf(questId);
    return index < 0 ? tracked.length : index;
  };
  return QUEST_LIST
    .filter((definition) => {
      const status = state.quests[definition.id].status;
      return (status === 'active' || status === 'ready') && shownInLog(state, definition.id);
    })
    .map((definition) => questView(state, definition.id, tracked))
    .sort((first, second) => place(first.questId) - place(second.questId));
}

/** Everything for one player's quest log: active, ready, on offer and completed. */
export function selectQuestLog(state: GameState, playerId: PlayerId = 0): QuestView[] {
  const tracked = trackedBy(state, playerId);
  return QUEST_LIST
    .filter((definition) => shownInLog(state, definition.id))
    .map((definition) => questView(state, definition.id, tracked));
}

/** The radio's own mark on the map, where the clicks come from. */
export const RADIO_MARK_LABEL = 'Three clicks';

export interface MapMarker {
  kind: 'player' | 'canoe' | 'respawn' | 'quest' | 'survivor';
  label: string;
  position: { x: number; z: number };
  islandId: IslandId | null;
  questId: QuestId | null;
}

export interface MapData {
  /** True with the map table aboard: it writes the name of each place the canoe comes in sight of, with a bearing. */
  fullChart: boolean;
  islands: {
    islandId: IslandId;
    name: string;
    regionId: RegionId;
    position: { x: number; z: number };
    radiusX: number;
    radiusZ: number;
    rotation: number;
    discovered: boolean;
    /** Bearing and distance from the player. Only with the map table. */
    bearing: number | null;
    distance: number | null;
  }[];
  markers: MapMarker[];
}

/** Where a quest's next step is: the island, and the spot on it. Null when it points nowhere. */
function objectivePlace(state: GameState, questId: QuestId): { islandId: IslandId; x: number; z: number } | null {
  const definition = QUESTS[questId];
  const progress = state.quests[questId].progress;
  const atSurvivor = (npcId: NpcId): { islandId: IslandId; x: number; z: number } => {
    const npc = NPCS[npcId];
    return { islandId: npc.islandId, ...spotPosition(ISLANDS_BY_ID[npc.islandId], npc.spot) };
  };
  for (let index = 0; index < definition.objectives.length; index += 1) {
    const objective = definition.objectives[index];
    if (progress[index] >= objectiveRequired(objective)) continue;
    if (objective.type === 'land') return { islandId: objective.islandId, ...placeLanding(objective.islandId).shore };
    if (objective.type === 'talk') return atSurvivor(objective.npcId);
    if (objective.type === 'node') {
      const node = NODES_BY_ID[objective.nodeId];
      return { islandId: node.islandId, x: node.position.x, z: node.position.z };
    }
  }
  return definition.giver && state.quests[questId].status === 'ready' ? atSurvivor(definition.giver) : null;
}

/** Island a quest objective points at, if it points anywhere. */
function objectiveIsland(state: GameState, questId: QuestId): IslandId | null {
  return objectivePlace(state, questId)?.islandId ?? null;
}

export interface QuestTarget {
  questId: QuestId;
  islandId: IslandId;
  /** The landing, the survivor or the node the next step is at. `y` is the ground there, or the water. */
  position: Vector3;
}

/**
 * Where the first quest on a player's card (or, with none followed, the first
 * active one) sends them next, for a mark in the world. Null when its next
 * step has no place, or the place's name is not on the crew's map, it is out of the player's sight, and there is
 * no radio to mark it: the same rule as the quest marks on the map. (A place in sight is marked without its name:
 * since the name waits for a landing, sight alone keeps the way to a new place shown, as it was before the ruling.)
 */
export function selectTrackedQuestTarget(state: GameState, playerId: PlayerId = 0): QuestTarget | null {
  const quest = selectActiveQuests(state, playerId)[0];
  return quest ? selectQuestTarget(state, quest.questId, playerId) : null;
}

const placeMarked = (state: GameState, islandId: IslandId, playerId: PlayerId): boolean => {
  const { x, z } = playerOf(state, playerId).position;
  return islandCharted(state, islandId) || radioMarks(state, islandId) || placeInSight(islandId, x, z);
};

/** Where a survivor stands, under the same rule as a quest's place. */
export function selectSurvivorTarget(state: GameState, npcId: NpcId, playerId: PlayerId = 0): { x: number; z: number } | null {
  const { islandId, spot } = NPCS[npcId];
  return placeMarked(state, islandId, playerId) ? spotPosition(ISLANDS_BY_ID[islandId], spot) : null;
}

/** The next step of any open quest, under the rule above. */
export function selectQuestTarget(state: GameState, questId: QuestId, playerId: PlayerId = 0): QuestTarget | null {
  const place = objectivePlace(state, questId);
  if (!place || !placeMarked(state, place.islandId, playerId)) return null;
  return {
    questId,
    islandId: place.islandId,
    position: { x: place.x, y: Math.max(0, terrainHeight(place.x, place.z)), z: place.z },
  };
}

/**
 * Discovered islands and markers. A quest's place is marked once its name is on the map or it is in sight; the radio
 * marks the place the clicks come from before either, and, until Dad's fire is lit, marks it even with no quest there.
 */
export function selectMap(state: GameState, playerId: PlayerId = 0): MapData {
  const player = playerOf(state, playerId);
  const fullChart = hasAttachment(state, 'map_table');
  const { x, z } = player.position;
  const discovered = (islandId: IslandId): boolean => islandCharted(state, islandId);
  const markers: MapMarker[] = [
    { kind: 'player', label: 'You', position: { x, z }, islandId: player.islandId, questId: null },
  ];
  if (player.mode === 'foot') {
    markers.push({
      kind: 'canoe', label: 'Canoe', position: { x: state.canoe.position.x, z: state.canoe.position.z },
      islandId: state.canoe.beached ? state.canoe.lastBeached.islandId : null, questId: null,
    });
  }
  const respawn = respawnPoint(state);
  markers.push({ kind: 'respawn', label: 'Respawn', position: { x: respawn.x, z: respawn.z }, islandId: respawn.islandId, questId: null });
  for (const npcId of NPC_IDS) {
    const npc = NPCS[npcId];
    if (!discovered(npc.islandId)) continue;
    // Tom is on the map once he is found, not before: the clicks are what lead to him.
    if (npcId === 'tom' && !state.flags.tom_found) continue;
    if (npcId === 'dad') continue; // The fire holds a memory, not a survivor.
    markers.push({
      kind: 'survivor', label: npc.name, position: spotPosition(ISLANDS_BY_ID[npc.islandId], npc.spot),
      islandId: npc.islandId, questId: null,
    });
  }
  for (const quest of selectActiveQuests(state, playerId)) {
    const islandId = objectiveIsland(state, quest.questId);
    if (!islandId || !(discovered(islandId) || radioMarks(state, islandId) || placeInSight(islandId, x, z))) continue;
    markers.push({ kind: 'quest', label: quest.name, position: placeMiddle(islandId), islandId, questId: quest.questId });
  }
  if (radioMarks(state, CLICKS_FROM) && !state.flags.beacon_lit
    && !markers.some((marker) => marker.kind === 'quest' && marker.islandId === CLICKS_FROM)) {
    markers.push({ kind: 'quest', label: RADIO_MARK_LABEL, position: placeMiddle(CLICKS_FROM), islandId: CLICKS_FROM, questId: null });
  }
  return {
    fullChart,
    islands: ISLANDS.map((definition) => ({
      islandId: definition.id,
      name: definition.name,
      regionId: definition.regionId,
      position: placeMiddle(definition.id),
      radiusX: placeGround(definition.id).halfAlong,
      radiusZ: placeGround(definition.id).halfAcross,
      rotation: placeGround(definition.id).rotation,
      discovered: discovered(definition.id),
      bearing: fullChart ? Math.atan2(placeGround(definition.id).x - x, -(placeGround(definition.id).z - z)) : null,
      distance: fullChart ? Math.hypot(placeGround(definition.id).x - x, placeGround(definition.id).z - z) : null,
    })),
    markers,
  };
}

export interface RespawnPoint {
  islandId: IslandId;
  islandName: string;
  position: { x: number; z: number };
  /** True with the canopy: the point follows the canoe. */
  mobile: boolean;
}

/** Where a fail would put the player. */
export function selectRespawnPoint(state: GameState): RespawnPoint {
  const respawn = respawnPoint(state);
  return {
    islandId: respawn.islandId,
    islandName: ISLANDS_BY_ID[respawn.islandId].name,
    position: { x: respawn.x, z: respawn.z },
    mobile: respawn.mobile,
  };
}

export interface TimeOfDay {
  /** Day number, starting at 1. */
  day: number;
  /** 0 to 24. */
  hour: number;
  /** "07:30". */
  clock: string;
  isNight: boolean;
  /** 0 at midnight, 0.5 at noon. For the sun and sky. */
  dayFraction: number;
  /** Why sleeping is refused right now, or null when it is allowed. */
  sleepBlocked: SleepBlock | null;
}

export function selectTimeOfDay(state: GameState, playerId: PlayerId = 0): TimeOfDay {
  const hour = hourOfDay(state.time);
  const wholeHours = Math.floor(hour);
  const minutes = Math.floor((hour - wholeHours) * 60);
  return {
    day: Math.floor(state.time / TUNING.time.daySeconds) + 1,
    hour,
    clock: `${String(wholeHours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
    isNight: isNight(state.time),
    dayFraction: hour / 24,
    sleepBlocked: sleepBlocked(state, playerOf(state, playerId)),
  };
}

export interface WeatherView {
  kind: WeatherKind;
  name: string;
  /** The sky shows what is coming: the next weather and how soon. */
  nextKind: WeatherKind;
  secondsUntilChange: number;
  /** 0 to 1. Storm strength, easing in and out. */
  stormLevel: number;
  /** Bearing the wind blows toward, radians. */
  windDirection: number;
  windSpeed: number;
  raining: boolean;
  visibility: number;
}

export function selectWeather(state: GameState): WeatherView {
  const definition = WEATHER[state.weather.kind];
  return {
    kind: state.weather.kind,
    name: definition.name,
    nextKind: state.weather.nextKind,
    secondsUntilChange: Math.max(0, state.weather.secondsRemaining),
    stormLevel: state.weather.stormLevel,
    windDirection: state.weather.windDirection,
    windSpeed: state.weather.windSpeed,
    raining: definition.rain,
    visibility: definition.visibility,
  };
}

export interface DialogueView {
  npcId: NpcId;
  name: string;
  text: string;
  /** Pass the index to `choose_dialogue_option`. */
  options: { index: number; text: string; offer?: QuestId }[];
}

/** The conversation a player is in, or null. */
export function selectDialogue(state: GameState, playerId: PlayerId = 0): DialogueView | null {
  const player = playerOf(state, playerId);
  if (!player.dialogue) return null;
  const npc = NPCS[player.dialogue.npcId];
  return {
    npcId: npc.id,
    name: npc.name,
    text: npc.nodes[player.dialogue.nodeId].text,
    options: visibleDialogueOptions(state, player).map((option, index) => {
      const offer = option.effects?.find(effect => effect.type === 'accept_quest');
      return { index, text: option.text, ...(offer && { offer: offer.questId }) };
    }),
  };
}

export interface InventoryView {
  backpack: ItemStack[];
  backpackSlots: number;
  cargo: ItemStack[];
  cargoSlots: number;
  /** False when the canoe is out of reach: cargo is shown but cannot be used. */
  cargoAccessible: boolean;
  tools: ToolId[];
  selectedTool: ToolId | null;
  keyItems: { itemId: ItemId; count: number }[];
  pendingRewards: ItemStack[];
  /** Stations in reach right now, hands included. */
  stations: StationId[];
  stackSize: number;
}

export function selectInventory(state: GameState, playerId: PlayerId = 0): InventoryView {
  const player = playerOf(state, playerId);
  return {
    backpack: player.backpack,
    backpackSlots: TUNING.inventory.backpackSlots,
    cargo: state.canoe.cargo,
    cargoSlots: cargoSlots(state),
    cargoAccessible: cargoAccessible(state, player),
    tools: state.tools,
    selectedTool: player.selectedTool,
    keyItems: (Object.entries(state.keyItems) as [ItemId, number][]).map(([itemId, count]) => ({ itemId, count })),
    pendingRewards: state.pendingRewards,
    stations: accessibleStations(state, player),
    stackSize: TUNING.inventory.stackSize,
  };
}

export interface Meters {
  hunger: number;
  thirst: number;
  energy: number;
  /** 40 while starving or parched, otherwise 100. */
  energyCap: number;
  /** Canoe water level, 0 to 100. */
  waterLevel: number;
  /** True when a fire, lit lantern or canopy keeps the cold off. */
  sheltered: boolean;
  /** True while hunger and thirst are both high enough that energy's costs are cut (`isWellFed`). */
  wellFed: boolean;
  low: { hunger: boolean; thirst: boolean; energy: boolean; swamping: boolean };
}

export function selectMeters(state: GameState, playerId: PlayerId = 0): Meters {
  const player = playerOf(state, playerId);
  const { hunger, thirst, energy } = player;
  const threshold = TUNING.survival.lowMeterWarning;
  return {
    hunger, thirst, energy,
    energyCap: hunger <= 0 || thirst <= 0 ? TUNING.survival.starvingEnergyCap : 100,
    waterLevel: state.canoe.waterLevel,
    sheltered: isSheltered(state, player),
    wellFed: isWellFed(player),
    low: {
      hunger: hunger <= threshold,
      thirst: thirst <= threshold,
      energy: energy <= threshold,
      swamping: state.canoe.waterLevel >= TUNING.canoe.swampWarningLevel,
    },
  };
}

/** The main quest in progress, or null once the Beacon is lit. */
export function selectCurrentMainQuest(state: GameState): QuestId | null {
  return MAIN_QUESTS.find((definition) => state.quests[definition.id].status === 'active')?.id ?? null;
}
