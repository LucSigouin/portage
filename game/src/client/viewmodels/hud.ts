/** The HUD: meters, water gauge, hotbar, quest tracker, compass, prompt and status lines. */
import { ISLANDS_BY_ID, ITEMS, QUEST_LIST, REGIONS_BY_ID, TUNING, WEATHER } from '../../data/index.ts';
import { CREW_MARKS } from '../../data/crew.ts';
import { CAMP_NAMES } from '../../data/camp.ts';
import { benchHint, unpackHint } from '../camp-guide.ts';
import type { KeyBindings, Settings } from '../../settings/index.ts';
import {
  MAXIMUM_TRACKED, beachedInTheBush, quickSlotsOf, bearingBetween, bearingDifference, bearingVector, canoeAtPutIn, hullGrounding, PUT_IN,
  crewCanoeAcrossWater, playerOf, selectActiveQuests, selectCanoeStats, selectInteractable,
  selectMeters, selectTimeOfDay, selectWeather,
} from '../../sim/index.ts';
import type { CanoeState, GameState, PlayerId, PlayerState, QuestView, TimeOfDay } from '../../sim/index.ts';
import { canoeVelocity } from '../../sim/canoe.ts';
import { HOST_QUIET_TEXT } from './crew.ts';
import { atTheShore } from './shore.ts';
import { crossingWords } from './crossing.ts';
import { buildSideActions } from './sideactions.ts';
import { compassPings, mainGoal, sideGoal } from './compassmarks.ts';
import { nextStep } from './questguide.ts';
import { buildPinCards } from './pins.ts';
import { carryHint, fallsHint, gateHint, riverHint, portageLine, portagePrompt } from './portage.ts';
import { SLEEP_FROM_TEXT, bearingDegrees, cardinalName, distanceText, durationText, primaryKey, waterPercent } from './format.ts';
import type {
  CompassMarkModel, CompassModel, CrewRowModel, HotbarSlotModel, HudModel, MeterModel,
  ObjectiveRowModel, PromptModel, QuestTrackerModel, Tone, WaterGaugeModel,
} from './types.ts';

/** Degrees to two decimals: fine enough for the compass to glide, coarse enough to sit still. */
const hundredths = (degrees: number): number => Math.round(degrees * 100) / 100;
const HOTBAR_ACTIONS = ['tool1', 'tool2', 'tool3', 'tool4', 'tool5'] as const;

export function objectiveRows(quest: QuestView): ObjectiveRowModel[] {
  const supplies = quest.questId === 'first_haul' ? ['Any wood for knife · 2 driftwood for pitch', 'Cattail fiber · 2 for knife, 2 spare'] : [];
  return quest.objectives.map((objective, index) => ({
    text: supplies[index] ?? objective.text,
    progressText: objective.required > 1 ? `${Math.floor(objective.progress)} / ${objective.required}` : '',
    done: objective.done,
  }));
}

export function buildMeters(state: GameState, playerId: PlayerId): MeterModel[] {
  const meters = selectMeters(state, playerId);
  return [
    { id: 'hunger', label: 'Hunger', value: Math.round(meters.hunger), cap: 100, low: meters.low.hunger, pattern: 'stripes' },
    { id: 'thirst', label: 'Thirst', value: Math.round(meters.thirst), cap: 100, low: meters.low.thirst, pattern: 'waves' },
    { id: 'energy', label: 'Energy', value: Math.round(meters.energy), cap: meters.energyCap, low: meters.low.energy, pattern: 'dots', ...(meters.wellFed ? { note: 'Well fed' } : {}) },
  ];
}

/**
 * A crewmate this close is with you: no distance beside their name and no mark of their own on the
 * compass or the map. Further off they get both. The whole canoe is well inside it.
 */
export const CREW_WITH_YOU_METRES = 10;

/** How a crew member is told apart: their label and toque colour, by player id. */
export function crewMark(playerId: PlayerId): { label: string; color: string } {
  const mark = CREW_MARKS[playerId] ?? CREW_MARKS[0]!;
  return { label: mark.label, color: mark.toque };
}

/** A crew member as the crew reads them: their own name if they gave one, else their mark's label, and their toque colour. */
export function crewTag(player: PlayerState): { label: string; color: string } {
  const mark = crewMark(player.id);
  return { label: player.name || mark.label, color: mark.color };
}

/** The name the crew reads for a player id: their own name, else their mark's label. */
export function crewName(state: GameState, playerId: PlayerId): string {
  const player = state.players.find((candidate) => candidate.id === playerId);
  return player ? crewTag(player).label : crewMark(playerId).label;
}

/** The crewmates of `playerId` who are somewhere else, each with the distance and bearing to them. */
export function crewElsewhere(state: GameState, playerId: PlayerId): { player: PlayerState; distance: number; bearing: number }[] {
  const viewer = playerOf(state, playerId);
  const elsewhere: { player: PlayerState; distance: number; bearing: number }[] = [];
  for (const player of state.players) {
    if (player.id === viewer.id) continue;
    const distance = Math.hypot(player.position.x - viewer.position.x, player.position.z - viewer.position.z);
    if (distance < CREW_WITH_YOU_METRES) continue;
    elsewhere.push({ player, distance, bearing: bearingBetween(viewer.position.x, viewer.position.z, player.position.x, player.position.z) });
  }
  return elsewhere;
}

/** "Aboard", "Ashore · Home Knoll", "Asleep · Home Knoll": where one player is, from their own state. */
function crewPlace(player: PlayerState): Pick<CrewRowModel, 'where' | 'placeText'> {
  const island = player.mode !== 'canoe' && player.islandId ? ISLANDS_BY_ID[player.islandId].name : null;
  const where = player.asleep ? 'asleep' : player.mode === 'canoe' ? 'aboard' : 'ashore';
  const word = { asleep: 'Asleep', aboard: 'Aboard', ashore: 'Ashore' }[where];
  return { where, placeText: island ? `${word} · ${island}` : player.asleep && player.mode === 'canoe' ? 'Asleep · aboard' : word };
}

/** The crew list: one row a player, in player order. Empty when playing alone. */
function buildCrew(state: GameState, playerId: PlayerId, hostId: PlayerId | null): CrewRowModel[] {
  if (state.players.length < 2) return [];
  const viewer = playerOf(state, playerId);
  const elsewhere = crewElsewhere(state, playerId);
  return state.players.map((player) => {
    const meters = buildMeters(state, player.id);
    const away = elsewhere.find((entry) => entry.player.id === player.id);
    return {
      playerId: player.id,
      ...crewTag(player),
      you: player.id === viewer.id,
      host: hostId !== null && player.id === hostId,
      away: !player.connected,
      ...crewPlace(player),
      distanceText: away ? distanceText(away.distance) : '',
      meters,
      lowText: meters.some((meter) => meter.low)
        ? `low ${meters.filter((meter) => meter.low).map((meter) => meter.label.toLowerCase()).join(', ')}`
        : '',
    };
  });
}

function buildWaterGauge(state: GameState, playerId: PlayerId): WaterGaugeModel {
  const meters = selectMeters(state, playerId);
  const stats = selectCanoeStats(state);
  const aboard = playerOf(state, playerId).mode === 'canoe';
  const gain = stats.leakPerSecond + stats.floodPerSecond;
  const afloat = aboard && !state.canoe.beached;
  const rate = (afloat ? gain : 0) - (state.canoe.bailing ? stats.bailPerSecond : 0);
  const trend = rate > 0.05 ? 'rising' : rate < -0.05 ? 'falling' : 'steady';
  let label = 'Dry';
  if (state.canoe.bailing) label = 'Bailing';
  else if (afloat && state.canoe.takingWater) label = 'Taking on water';
  else if (afloat && stats.leakPerSecond > 0) label = 'Leaking';
  else if (meters.waterLevel >= 1) label = 'Water aboard';
  return {
    visible: aboard || meters.waterLevel >= 1,
    value: waterPercent(state),
    warning: meters.low.swamping,
    trend,
    label,
  };
}

export function buildHotbar(state: GameState, bindings: KeyBindings, playerId: PlayerId): HotbarSlotModel[] {
  const slots = quickSlotsOf(state, playerOf(state, playerId));
  return HOTBAR_ACTIONS.map((action, index) => {
    const { itemId, count, use } = slots[index];
    return {
      number: index + 1, keyLabel: primaryKey(bindings, action), keyCodes: bindings[action],
      itemId, count, name: itemId ? ITEMS[itemId].name : '',
      intent: use ? { type: 'command', command: use } : null,
    };
  });
}

/**
 * The quests on this player's card: every one they follow, in the order they picked them (three at most), or,
 * following none, the first active one.
 */
function buildTrackers(state: GameState, playerId: PlayerId, settings: Settings): QuestTrackerModel[] {
  const quests = selectActiveQuests(state, playerId);
  const followed = quests.filter((quest) => quest.tracked).slice(0, MAXIMUM_TRACKED);
  const keys = settings.controls.keyBindings;
  return (followed.length > 0 ? followed : quests.slice(0, 1)).map((quest, index) => ({
    questId: quest.questId, name: quest.name, kind: quest.kind, ready: quest.status === 'ready',
    tip: settings.gameplay.hints && (index === 0 || quest.status === 'ready')
      ? nextStep(state, playerId, quest, keys)?.tip ?? '' : '',
    logKey: index === 0 && settings.gameplay.hints && keys.questLog.length ? primaryKey(keys, 'questLog') : '',
    objectives: objectiveRows(quest),
  }));
}

function buildCompass(state: GameState, cameraYaw: number, playerId: PlayerId): CompassModel {
  const { x, z } = playerOf(state, playerId).position;
  const mark = (id: string, kind: CompassMarkModel['kind'], label: string, bearing: number, distance: number | null): CompassMarkModel => ({
    id, kind, label,
    bearingDegrees: bearingDegrees(bearing),
    relativeDegrees: hundredths((bearingDifference(bearing, cameraYaw) * 180) / Math.PI),
    distanceText: distance === null ? '' : distance < 10 ? `${Math.ceil(distance)} m` : distanceText(distance),
  });
  const marks: CompassMarkModel[] = [
    mark('north', 'cardinal', 'N', 0, null),
    mark('east', 'cardinal', 'E', Math.PI / 2, null),
    mark('south', 'cardinal', 'S', Math.PI, null),
    mark('west', 'cardinal', 'W', -Math.PI / 2, null),
  ];
  // Steer to the objective itself. The chart pin sits in the middle of the
  // island, which can be another 70 m inland when the bow touches sand.
  const at = (id: string, kind: CompassMarkModel['kind'], goal: { label: string; x: number; z: number; about?: boolean }): CompassMarkModel => {
    const made = mark(id, kind, goal.label, bearingBetween(x, z, goal.x, goal.z), Math.hypot(goal.x - x, goal.z - z));
    return goal.about ? { ...made, distanceText: `about ${made.distanceText}` } : made;
  };
  const main = mainGoal(state, playerId);
  // The beach the first quest asks for is under the bow already: nothing left to point at.
  const landed = main?.questId === 'bail_out' && playerOf(state, playerId).mode === 'canoe'
    && state.canoe.beached && state.canoe.lastBeached.islandId === 'home_knoll';
  if (main && !landed) marks.push(at('quest', 'quest', main));
  const side = sideGoal(state, playerId);
  if (side) marks.push(at('side', 'side', side));
  for (const ping of compassPings(state, playerId, (id) => crewName(state, id))) {
    marks.push({ ...at(`ping-${ping.playerId}`, 'ping', ping), color: ping.color });
  }
  if (playerOf(state, playerId).mode === 'foot') {
    const point = state.canoe.position;
    const distance = Math.hypot(point.x - x, point.z - z);
    marks.push(mark('canoe', 'canoe', 'Canoe', bearingBetween(x, z, point.x, point.z), distance));
  }
  // A crewmate somewhere else: a mark in their colour at their bearing, to find them by.
  for (const { player, distance, bearing } of crewElsewhere(state, playerId)) {
    const { label, color } = crewTag(player);
    marks.push({ ...mark(`crew-${player.id}`, 'crew', label, bearing, distance), color, crewIndex: state.players.indexOf(player) });
  }
  const heading = hundredths((cameraYaw * 180) / Math.PI) % 360;
  return { headingDegrees: heading < 0 ? heading + 360 : heading, cardinal: cardinalName(cameraYaw, 8), marks };
}

/** The prompt aboard a canoe beached where the thick bush comes down to the water. */
export const BUSH_TO_THE_WATER_TEXT = 'Thick bush to the water: no way ashore here';

function buildPrompt(state: GameState, settings: Settings, playerId: PlayerId, time: TimeOfDay): PromptModel | null {
  // The portage (`viewmodels/portage.ts`): under the canoe its key is the only prompt; by a carried canoe, taking hold
  // stands where boarding would; by one that may be lifted, the portage key goes on the slip beside the other.
  const portage = portagePrompt(state, settings, playerId);
  if (portage && (playerOf(state, playerId).mode === 'portage' || state.canoe.portagedBy.length > 0)) return { ...portage, mode: 'press' };
  const withPortage = (prompt: PromptModel | null): PromptModel | null => (portage === null ? prompt : prompt ? { ...prompt, also: portage } : { ...portage, mode: 'press' });
  return withPortage(buildInteractPrompt(state, settings, playerId, time));
}

function buildInteractPrompt(state: GameState, settings: Settings, playerId: PlayerId, time: TimeOfDay): PromptModel | null {
  const interactable = selectInteractable(state, playerId);
  // At push-off, point to the first crossing. F still lets the crew step back out if they choose.
  if (interactable?.kind === 'land' && settings.gameplay.hints) {
    if (canoeAtPutIn(state)) return null;
    // The stern can still reach the launch while the compass points across the bay.
    const { x, z } = state.canoe.position;
    if (state.quests.bail_out.status === 'active' && Math.hypot(x - PUT_IN.canoe.x, z - PUT_IN.canoe.z) <= 12) {
      return { text: 'Land back at shore', keyLabel: primaryKey(settings.controls.keyBindings, 'interact'), mode: 'press' };
    }
  }
  if (!interactable) {
    // Beached where the bush comes down to the water: nobody steps out here, so say why, and name no key.
    if (playerOf(state, playerId).mode === 'canoe' && beachedInTheBush(state)) return { text: BUSH_TO_THE_WATER_TEXT, keyLabel: '', mode: 'blocked' };
    return null;
  }
  // A bed by day, to someone who is not worn out: it says when it will have them, and names no key.
  // The key would only be refused.
  if (interactable.kind === 'bed' && interactable.command.type === 'sleep' && time.sleepBlocked === 'not_tired') {
    return { text: `Sleep (after ${SLEEP_FROM_TEXT})`, keyLabel: '', mode: 'blocked' };
  }
  const keyLabel = primaryKey(settings.controls.keyBindings, 'interact');
  const blocked = interactable.kind === 'node' && !interactable.available;
  return { text: interactable.prompt, keyLabel, mode: blocked ? 'blocked' : 'press' };
}

function buildCanoeLines(state: GameState, playerId: PlayerId): { text: string; tone: Tone }[] {
  const carrying = portageLine(state, playerId);
  if (carrying) return [{ text: carrying, tone: 'info' }];
  if (playerOf(state, playerId).mode !== 'canoe') return [];
  const stats = selectCanoeStats(state);
  const canoe = state.canoe;
  const lines: { text: string; tone: Tone }[] = [];
  const { flow, velocityX, velocityZ } = canoeVelocity(state);
  const speed = flow ? Math.hypot(velocityX, velocityZ) : Math.abs(canoe.speed);
  const motion = speed < 0.05 ? 'Stopped' : `${speed.toFixed(1)} m/s`;
  const current = flow ? ` · Current ${cardinalName(Math.atan2(flow.x, -flow.z))}` : '';
  lines.push({ text: canoe.beached ? 'Beached' : motion + current, tone: 'info' });
  if (canoe.name) lines.push({ text: canoe.name, tone: 'info' });
  // The seated paddler puts the roll away. Keep the manifest visible at sea,
  // including any stations that were outside the packing circle at departure.
  const packed: string[] = [];
  let ashore = 0;
  for (const piece of state.camp) {
    if (piece.owner !== playerId) continue;
    if (piece.position) ashore += 1;
    else packed.push(CAMP_NAMES[piece.station]);
  }
  if (packed.length) {
    lines.push({ text: `Camp · ${packed.length} packed${ashore ? ', ' + ashore + ' ashore' : ''}`, tone: 'info' });
    lines.push({ text: packed.join(' · '), tone: 'info' });
  }
  if (stats.hasSail) {
    lines.push({
      text: canoe.sailRaised ? `Sail up, drawing ${Math.round(stats.sailFactor * 100)}%` : 'Sail down',
      tone: canoe.sailRaised && stats.sailFactor < 0.05 ? 'warning' : 'info',
    });
  }
  if (canoe.attachments.includes('lantern_mast')) lines.push({ text: canoe.lanternLit ? 'Lantern lit' : 'Lantern out', tone: 'info' });
  if (!canoe.beached && stats.roughnessHere > stats.stability + 0.01) {
    lines.push({
      text: `Rough water ${stats.roughnessHere.toFixed(1)}, stability ${stats.stability}`,
      tone: 'danger',
    });
  }
  if (canoe.lostInFog) lines.push({ text: 'Lost in the fog: turning back', tone: 'warning' });
  return lines;
}

/** True while a quest the crew has been given still asks for the canoe to be bailed. */
function bailStepOpen(state: GameState): boolean {
  return QUEST_LIST.some((quest) => state.quests[quest.id].status === 'active'
    && quest.objectives.some((objective, index) => objective.type === 'bail' && state.quests[quest.id].progress[index] < 1));
}

/** A landing can leave the hull just short of contact, or free to paddle forward.
 * Check a quarter metre each way before suggesting a backstroke. */
function bowAgainstShore(canoe: CanoeState): boolean {
  if (!canoe.beached || Math.abs(canoe.speed) >= 0.2 || canoe.portagedBy.length || canoe.lostInFog) return false;
  const { position, heading, hullTier } = canoe;
  const forward = bearingVector(heading);
  const grounding = (metres: number) =>
    hullGrounding(position.x + forward.x * metres, position.z + forward.z * metres, heading, hullTier);
  const ahead = grounding(0.25);
  if (ahead <= 0) return false;
  const here = grounding(0);
  const astern = grounding(-0.25);
  return ahead >= here && (astern <= 0 || astern < here);
}

function buildHint(state: GameState, settings: Settings, playerId: PlayerId, prompt: PromptModel | null, offerUnpack: boolean): string | { warning: string } | null {
  if (!settings.gameplay.hints) return null;
  const bindings = settings.controls.keyBindings;
  const meters = selectMeters(state, playerId);
  const player = playerOf(state, playerId);
  const aboard = player.mode === 'canoe';
  const firstBail = aboard && meters.waterLevel > TUNING.canoe.firstBailLevel && bailStepOpen(state);
  // Once the bay is crossed the paddler's card at the right asks for it instead (`sideactions.ts`).
  const bayCrossed = state.quests.bail_out.status === 'completed';
  if (firstBail || (aboard && !bayCrossed && !state.canoe.beached && meters.waterLevel >= 40 && !player.bailing)) {
    return `Hold ${primaryKey(bindings, 'bail')} to bail.`;
  }
  if (canoeAtPutIn(state) && aboard) {
    return `Hold ${primaryKey(bindings, 'paddle')} to paddle to the lean-to.`;
  }
  if (meters.low.thirst) return { warning: `Thirsty. Drink from inventory (${primaryKey(bindings, 'inventory')}). Boil water first.` };
  if (meters.low.hunger) return { warning: `Hungry. Eat from the inventory (${primaryKey(bindings, 'inventory')}).` };
  if (meters.low.energy) return { warning: aboard
    ? 'Worn out. Rest your paddle or head for a camp.'
    : 'Worn out. Stand still to rest, or sleep at a bed.' };
  const falls = fallsHint(state, player, settings);
  if (falls) return falls;
  const gate = prompt?.mode !== 'blocked' && gateHint(state, player, settings);
  if (gate) return gate;
  const rapid = !prompt && riverHint(state, player);
  if (rapid) return rapid;
  const first = state.quests.bail_out;
  if (aboard && !state.canoe.beached && first.status === 'active' && first.progress[0] && !first.progress[1]
    && Math.abs(state.canoe.speed) < 0.3 && !player.paddling) {
    const paddle = primaryKey(bindings, 'paddle');
    return player.bailing ? `Release ${primaryKey(bindings, 'bail')}, then hold ${paddle} to paddle.` : `Hold ${paddle} to paddle.`;
  }
  // Keep the first arrival about landing. A blocked forward stroke still counts as paddling.
  const firstLanding = first.status === 'active' && !first.progress[1] && state.canoe.lastBeached.islandId === 'home_knoll';
  if (aboard && !firstLanding && player.connected && !player.asleep && !player.dialogue && !player.bailing && bowAgainstShore(state.canoe)) {
    return bindings.backPaddle.length ? `Hold ${primaryKey(bindings, 'backPaddle')} to back off the shore.` : 'Bind Back-paddle in Controls.';
  }
  if (!prompt && crewCanoeAcrossWater(state, player)) {
    return `Your crew is away. Wade in and press ${primaryKey(bindings, 'interact')} to rejoin the canoe.`;
  }
  const crossing = crossingWords(state, playerId);
  if (crossing) return crossing;
  if (canoeAtPutIn(state) && !aboard && playerId === 0) return 'Walk back to Dad’s canoe at the water’s edge.';
  // Anywhere else, bailing is done from inside the canoe.
  if (!aboard && bailStepOpen(state)) {
    return `Board (${primaryKey(bindings, 'interact')}), then hold ${primaryKey(bindings, 'bail')} to bail.`;
  }
  if (player.mode === 'foot') {
    // A nearby interaction speaks first. Leave the trip to the chopping
    // block free of unpack reminders while the bench is in transit.
    const guide = !prompt || player.islandId === 'the_boathouse' ? benchHint(state, player, bindings, offerUnpack) : null;
    if (guide) return guide;
    const reminder = offerUnpack && !prompt ? unpackHint(state, player, bindings) : null;
    if (reminder) return reminder;
  }
  if (state.pendingRewards.length > 0) return `Rewards are waiting. Make room, then claim them in the inventory (${primaryKey(bindings, 'inventory')}).`;
  const carry = carryHint(state, player, settings);
  if (carry) return carry;
  if (!aboard && player.backpack.length >= TUNING.inventory.backpackSlots) {
    return `Supply slots full. Manage supplies (${primaryKey(bindings, 'inventory')}).`;
  }
  return null;
}

/**
 * The HUD of one player (`playerId`, player 0 by default). `cameraYaw` is the
 * bearing the camera looks along; the compass turns with it. `hostQuiet` is true
 * on a guest's screen while the host is unheard.
 */
export function buildHudModel(
  state: GameState, settings: Settings, cameraYaw: number, playerId: PlayerId = 0, hostId: PlayerId | null = null, hostQuiet = false,
  offerUnpack = false, pins = buildPinCards(state, playerId),
): HudModel {
  const player = playerOf(state, playerId);
  const time = selectTimeOfDay(state, playerId);
  const weather = selectWeather(state);
  const trackers = buildTrackers(state, playerId, settings);
  const tracker = trackers[0] ?? null;
  const island = player.mode !== 'canoe' && player.islandId ? ISLANDS_BY_ID[player.islandId].name : null;
  const nextName = WEATHER[weather.nextKind].name.toLowerCase();
  const prompt = buildPrompt(state, settings, playerId, time);
  const hint = buildHint(state, settings, playerId, prompt, offerUnpack);
  return {
    crew: buildCrew(state, playerId, hostId),
    meters: buildMeters(state, playerId),
    water: buildWaterGauge(state, playerId),
    hotbar: buildHotbar(state, settings.controls.keyBindings, playerId),
    shortcutKeys: {
      inventory: primaryKey(settings.controls.keyBindings, 'inventory'),
      crafting: primaryKey(settings.controls.keyBindings, 'craft'),
      canoe_builder: primaryKey(settings.controls.keyBindings, 'canoeBuilder'),
      map: primaryKey(settings.controls.keyBindings, 'map'),
      quest_log: primaryKey(settings.controls.keyBindings, 'questLog'),
      notebook: primaryKey(settings.controls.keyBindings, 'notebook'),
    },
    tracker,
    trackers,
    pins,
    compass: buildCompass(state, cameraYaw, playerId),
    prompt,
    clockText: `Day ${time.day}, ${time.clock}`,
    night: time.isNight,
    weatherText: weather.nextKind === weather.kind
      ? weather.name
      : `${weather.name}, ${nextName} in ${durationText(weather.secondsUntilChange)}`,
    stormWarning: weather.nextKind === 'storm' && weather.kind !== 'storm' && weather.secondsUntilChange <= 90,
    placeText: player.mode === 'canoe' ? REGIONS_BY_ID[player.regionId].name : island ?? 'On shore',
    islandNames: atTheShore(player),
    canoeLines: buildCanoeLines(state, playerId),
    sideActions: buildSideActions(state, settings, playerId),
    hint: hint && typeof hint === 'object' ? hint.warning : hint,
    hintWarning: !!hint && typeof hint === 'object',
    lineNote: hostQuiet ? HOST_QUIET_TEXT : null,
  };
}
