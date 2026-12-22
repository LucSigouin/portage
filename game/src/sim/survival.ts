import { bonus } from './perks.ts';
import type { IslandId, ItemAmount } from '../data/types.ts';
import { TUNING } from '../data/tuning.ts';
import { WEATHER } from '../data/weather.ts';
import { beachCanoe, settleCanoe } from './canoe.ts';
import { strokeEffort } from './crossing.ts';
import { clearSpot, disembarkSpot, shoreSpotBeside } from './interact.ts';
import {
  addToStacks, atCanoe, campInReach, cargoSlots, connectedPlayers, distanceToBed, emit, freeSeat, hasAttachment, playersAboard, portableInReach,
} from './inventory.ts';
import { notifySlept, updateQuests } from './quests.ts';
import { updateRainFilled } from './rainfill.ts';
import { endTakeBacksFrom } from './takeback.ts';
import type { FailCause, GameState, ItemStack, PlayerState } from './types.ts';
import { washUpPoint } from './washup.ts';
import { groundHeight, islandAt, islandLanding, landingBerth, nearestIsland, regionAt, terrainHeight } from './world.ts';
import { updateWeather } from './weather.ts';

const { daySeconds, hourSeconds } = TUNING.time;

/** Hour of the day, 0 to 24. */
export function hourOfDay(time: number): number {
  return (((time % daySeconds) + daySeconds) % daySeconds) / hourSeconds;
}

export function isNight(time: number): boolean {
  const hour = hourOfDay(time);
  return hour >= TUNING.time.nightStartHour || hour < TUNING.time.dawnHour;
}

/** Seconds until the next dawn. */
export function secondsUntilDawn(time: number): number {
  const hour = hourOfDay(time);
  const hours = hour < TUNING.time.dawnHour ? TUNING.time.dawnHour - hour : 24 - hour + TUNING.time.dawnHour;
  return hours * hourSeconds;
}

function fireInReach(state: GameState, player: PlayerState): boolean {
  return !!campInReach(player) || state.camp.some((piece) => piece.station === 'fire' && portableInReach(player, piece));
}

/** True when a fire, a lit lantern or the canopy keeps the cold off this player. */
export function isSheltered(state: GameState, player: PlayerState, byFire = fireInReach(state, player)): boolean {
  if (byFire) return true;
  if (!atCanoe(state, player)) return false;
  return hasAttachment(state, 'canopy') || hasAttachment(state, 'firebox')
    || (hasAttachment(state, 'lantern_mast') && state.canoe.lanternLit);
}

function warnWhenLow(state: GameState, player: PlayerState, meter: 'hunger' | 'thirst' | 'energy', before: number, after: number): void {
  const threshold = TUNING.survival.lowMeterWarning;
  if (before > threshold && after <= threshold) emit(state, { type: 'meter_low', meter }, player);
}

/** Well fed: hunger and thirst both at `wellFedAtLeast` or more. Energy's costs over time are then cut (`updateSurvival`). */
export function isWellFed(player: Pick<PlayerState, 'hunger' | 'thirst'>): boolean {
  const atLeast = TUNING.survival.wellFedAtLeast;
  return player.hunger >= atLeast && player.thirst >= atLeast;
}

/** Drain and restore one player's three meters for one fixed step. */
export function updateSurvival(state: GameState, player: PlayerState, input: { moving: boolean }, deltaSeconds: number): void {
  const tuning = TUNING.survival;
  const scale = TUNING.difficultyDrainScale[state.difficulty];
  const hungerBefore = player.hunger;
  const thirstBefore = player.thirst;
  const energyBefore = player.energy;

  player.hunger = Math.max(0, player.hunger
    - tuning.hungerPerSecond * scale * (player.exerting ? tuning.exertionHungerMultiplier : 1) * deltaSeconds);
  player.thirst = Math.max(0, player.thirst
    - tuning.thirstPerSecond * scale * (player.exerting ? tuning.exertionThirstMultiplier : 1) * deltaSeconds);

  // Well fed, every cost below is cut to its share. The gains are whole either way.
  const costShare = isWellFed(player) ? tuning.wellFedEnergyCostShare : 1;
  let energyRate = 0;
  if (player.exerting) {
    const effort = costShare * (1 - bonus(state, 'dads_envelope'));
    if (player.mode === 'foot' && !player.bailing) energyRate -= tuning.runEnergyPerSecond * effort;
    else energyRate -= (player.bailing ? tuning.bailEnergyPerSecond : tuning.powerStrokeEnergyPerSecond * strokeEffort(state)) * effort;
  } else {
    energyRate += input.moving ? tuning.lightActivityEnergyPerSecond : tuning.restEnergyPerSecond;
  }
  const byFire = fireInReach(state, player);
  const sheltered = isSheltered(state, player, byFire);
  if (byFire) energyRate += tuning.fireWarmthEnergyPerSecond;
  if (!sheltered) {
    if (isNight(state.time)) energyRate -= tuning.coldNightEnergyPerSecond * scale * costShare * (1 - bonus(state, 'dads_spot_5'));
    energyRate -= tuning.stormEnergyPerSecond * scale * state.weather.stormLevel * costShare * (1 - bonus(state, 'ten_bottles'));
  }
  const starving = player.hunger <= 0 || player.thirst <= 0;
  if (starving) energyRate = Math.min(energyRate, 0) - tuning.starvingEnergyPerSecond * scale;
  let energy = player.energy + energyRate * deltaSeconds;
  if (starving) energy = Math.min(energy, tuning.starvingEnergyCap);
  player.energy = Math.max(0, Math.min(100, energy));

  warnWhenLow(state, player, 'hunger', hungerBefore, player.hunger);
  warnWhenLow(state, player, 'thirst', thirstBefore, player.thirst);
  warnWhenLow(state, player, 'energy', energyBefore, player.energy);
}

function addToCargo(state: GameState, itemId: ItemAmount['itemId'], count: number): number {
  const leftover = addToStacks(state.canoe.cargo, cargoSlots(state), itemId, count);
  if (leftover < count) emit(state, { type: 'item_gained', itemId, count: count - leftover, container: 'cargo' });
  return count - leftover;
}

/** A trailed line fishes between a drift and a power stroke. Slower it sinks, faster it skips. Metres per second. */
export const LINE_SPEED = { minimum: 0.4, maximum: 4 } as const;

/** True while a line can be out at all: the rig is built, the canoe is afloat and someone is aboard to mind it. */
export function lineHolds(state: GameState): boolean {
  return hasAttachment(state, 'fishing_rig') && !state.canoe.beached && state.canoe.portagedBy.length === 0
    && state.players.some((player) => player.mode === 'canoe' && player.connected);
}

/** True while the trailed line can take a fish: out, and at a speed a fish follows. */
export function lineFishes(state: GameState): boolean {
  const speed = Math.abs(state.canoe.speed);
  return state.canoe.lineOut === true && speed >= LINE_SPEED.minimum && speed <= LINE_SPEED.maximum;
}

/**
 * Attachments that work by themselves: the rain catcher, the fishing rig and
 * the planter. Runs every step and through sleep.
 */
export function updatePassiveAttachments(state: GameState, deltaSeconds: number, timeBefore: number): void {
  const canoe = state.canoe;
  // The barrels ashore fill by the same rain, on the same two clocks (the step and a night slept).
  updateRainFilled(state, deltaSeconds);
  if (hasAttachment(state, 'rain_catcher') && WEATHER[state.weather.kind].rain) {
    canoe.rainProgress = Math.min(1, canoe.rainProgress + deltaSeconds * (1 + bonus(state, 'dads_spot_2')) / TUNING.canoe.rainCatcherSecondsPerWater);
    if (canoe.rainProgress >= 1 && addToCargo(state, 'clean_water', 1) > 0) {
      canoe.rainProgress = 0;
      emit(state, { type: 'rain_collected' });
    }
  }
  if (canoe.lineOut && !lineHolds(state)) delete canoe.lineOut;
  if (hasAttachment(state, 'fishing_rig') && (canoe.beached || lineFishes(state))) {
    canoe.fishProgress = Math.min(1, canoe.fishProgress + deltaSeconds * (1 + bonus(state, 'dads_spot_1')) / TUNING.canoe.fishingRigSecondsPerFish);
    if (canoe.fishProgress >= 1 && addToCargo(state, 'raw_fish', 1) > 0) {
      canoe.fishProgress = 0;
      emit(state, { type: 'fish_caught' });
    }
  }
  if (hasAttachment(state, 'planter')) {
    const dawnOffset = TUNING.time.dawnHour * hourSeconds;
    const dawnsBefore = Math.floor((timeBefore - dawnOffset) / daySeconds);
    const dawnsNow = Math.floor((state.time - dawnOffset) / daySeconds);
    if (dawnsNow > dawnsBefore) {
      const yieldScale = 1 + bonus(state, 'odile_garden_afloat');
      const gathered = addToCargo(state, 'berries', TUNING.canoe.planterBerries * yieldScale)
        + addToCargo(state, 'cattail_root', TUNING.canoe.planterRoots * yieldScale);
      if (gathered > 0) emit(state, { type: 'planter_harvested' });
    }
  }
}

/**
 * Jump the world clock, keeping weather and passive attachments running.
 * `sleepers` are the players whose hunger and thirst drain through it.
 */
function skipTime(state: GameState, seconds: number, drainMultiplier: number, sleepers: readonly PlayerState[]): void {
  const scale = TUNING.difficultyDrainScale[state.difficulty];
  let remaining = seconds;
  while (remaining > 1e-9) {
    const chunk = Math.min(1, remaining);
    const timeBefore = state.time;
    state.time += chunk;
    updateWeather(state, chunk);
    updatePassiveAttachments(state, chunk, timeBefore);
    remaining -= chunk;
  }
  for (const player of sleepers) {
    player.hunger = Math.max(0, player.hunger - TUNING.survival.hungerPerSecond * scale * drainMultiplier * seconds);
    player.thirst = Math.max(0, player.thirst - TUNING.survival.thirstPerSecond * scale * drainMultiplier * seconds);
  }
}

export type SleepBlock = 'no_bed_in_reach' | 'not_tired';

/** Why this player cannot sleep here and now, or null. */
export function sleepBlocked(state: GameState, player: PlayerState): SleepBlock | null {
  const aboardBed = hasAttachment(state, 'canopy') && (player.mode === 'canoe'
    || (player.mode === 'foot' && state.canoe.beached && atCanoe(state, player)));
  const portableBed = state.camp.some(piece => piece.station === 'bed' && portableInReach(player, piece));
  if (!aboardBed && !portableBed && distanceToBed(player) === null) return 'no_bed_in_reach';
  const hour = hourOfDay(state.time);
  const bedtime = hour >= TUNING.time.sleepFromHour || hour < TUNING.time.dawnHour;
  if (!bedtime && player.energy > TUNING.time.sleepWhenEnergyAtMost) return 'not_tired';
  return null;
}

/**
 * A player lies down. The night only skips once the whole crew is asleep:
 * then everyone sleeps until dawn, energy refills, the respawn camp is set
 * and the clock jumps. Returns the hours slept, or 0 while still waiting.
 */
export function sleep(state: GameState, player: PlayerState): number {
  player.asleep = true;
  return skipNightIfCrewAsleep(state, player);
}

/**
 * Skip to dawn if everyone who is not away is asleep (and someone is). The
 * night never waits for an away player, and passes them by: their meters
 * stand still. `actor` is the one whose lying down, or leaving, settled it.
 * Returns the hours slept, or 0.
 */
export function skipNightIfCrewAsleep(state: GameState, actor: PlayerState): number {
  const sleepers = connectedPlayers(state);
  if (sleepers.length === 0 || !sleepers.every((member) => member.asleep)) return 0;

  for (const member of sleepers) {
    const camp = campInReach(member);
    if (camp?.camp?.sleep) state.respawnCampIslandId = camp.id;
  }
  const seconds = secondsUntilDawn(state.time);
  skipTime(state, seconds, TUNING.survival.sleepDrainMultiplier, sleepers);
  const hours = seconds / hourSeconds;
  for (const member of sleepers) {
    const starving = member.hunger <= 0 || member.thirst <= 0;
    member.energy = starving ? TUNING.survival.starvingEnergyCap : 100;
    member.asleep = false;
    emit(state, { type: 'slept', hours, islandId: member.islandId }, member);
  }
  emit(state, { type: 'autosave_requested', reason: 'sleeping' });
  notifySlept(state);
  updateQuests(state, actor);
  return hours;
}

/** Where a fail or a capsize puts the canoe: the berth, and the place it is at (null on a shore with no place). */
interface WakePoint { placeId: IslandId | null; x: number; z: number; heading: number }

/**
 * Where a collapse puts a player: the camp they last slept at (Home Knoll by default), by its own landing, or with
 * the canopy wherever the canoe was last beached, which may be a shore with no place (`placeId` null).
 */
function wakePoint(state: GameState): WakePoint & { mobile: boolean } {
  if (hasAttachment(state, 'canopy')) {
    const { x, z, heading, islandId } = state.canoe.lastBeached;
    return { placeId: islandId, x, z, heading, mobile: true };
  }
  const placeId = state.respawnCampIslandId;
  return { placeId, ...landingBerth(placeId, state.canoe.hullTier), mobile: false };
}

/**
 * Where a collapse puts a player, for the map and the words on the screen: `wakePoint`, with `islandId` always a
 * place. Under the canopy on a shore with no place it is the place nearest that shore, for a name to go by.
 * A sinking returns to the last landing (`washUpPoint`).
 */
export function respawnPoint(state: GameState): { islandId: IslandId; x: number; z: number; heading: number; mobile: boolean } {
  const { placeId, x, z, heading, mobile } = wakePoint(state);
  return { islandId: placeId ?? nearestIsland(x, z), x, z, heading, mobile };
}

/** Take a share of every stack. Returns what went, one entry per item. */
function loseShare(stacks: ItemStack[], share = .5): ItemAmount[] {
  const lost: ItemAmount[] = [];
  for (const stack of stacks) {
    const loss = Math.floor(stack.count * share);
    if (loss > 0) {
      stack.count -= loss;
      const existing = lost.find((entry) => entry.itemId === stack.itemId);
      if (existing) existing.count += loss;
      else lost.push({ itemId: stack.itemId, count: loss });
    }
  }
  return lost;
}

/** A failed player comes round: meters at 50, out of any talk or bed. */
function comeRound(player: PlayerState): void {
  player.hunger = TUNING.survival.failMeterValue;
  player.thirst = TUNING.survival.failMeterValue;
  player.energy = TUNING.survival.failMeterValue;
  player.exerting = false;
  player.running = false;
  player.paddling = false;
  player.bailing = false;
  player.asleep = false;
  player.dialogue = null;
}

function standAt(player: PlayerState, spot: { x: number; z: number }): void {
  player.mode = 'foot';
  player.seat = null;
  player.position.x = spot.x;
  player.position.z = spot.z;
  player.position.y = groundHeight(spot.x, spot.z);
  player.islandId = islandAt(spot.x, spot.z);
}

/**
 * The canoe is lost and washes ashore with `victims`: they wake at `respawn`
 * with the canoe beached beside them, six hours later, meters
 * at 50, a share of every cargo stack gone. Tools, attachments and key items
 * are untouched, and so is anyone not among the victims.
 */
function washAshore(state: GameState, cause: FailCause, victims: readonly PlayerState[], respawn: WakePoint): void {
  const canoe = state.canoe;
  const lost = loseShare(canoe.cargo, cause === 'capsized' ? .5 - bonus(state, 'every_last_one') : .5);
  endTakeBacksFrom(state, canoe.cargo);

  skipTime(state, TUNING.time.failSkipHours * hourSeconds, 0, []);
  for (const victim of victims) comeRound(victim);

  canoe.position.x = respawn.x;
  canoe.position.z = respawn.z;
  canoe.heading = respawn.heading;
  canoe.speed = 0;
  canoe.waterLevel = 0;
  canoe.sailRaised = false;
  canoe.bailing = false;
  canoe.lostInFog = false;
  canoe.takingWater = false;
  canoe.swampWarned = false;
  canoe.beached = false;
  beachCanoe(state);
  canoe.position.y = terrainHeight(canoe.position.x, canoe.position.z);
  settleCanoe(state, 1);

  canoe.lastLanding = { ...canoe.lastBeached };
  const spot = disembarkSpot(state);
  for (const victim of victims) {
    if (spot) {
      standAt(victim, clearSpot(state, victim, spot));
    } else {
      if (victim.mode !== 'canoe') victim.seat = freeSeat(state);
      victim.mode = 'canoe';
      victim.position.x = canoe.position.x;
      victim.position.y = canoe.position.y;
      victim.position.z = canoe.position.z;
      victim.islandId = null;
    }
    victim.regionId = regionAt(victim.position.x, victim.position.z).id;
  }
  state.statistics.fails += 1;
  for (const victim of victims) emit(state, { type: 'washed_ashore', cause, islandId: respawn.placeId, lost }, victim);
  updateQuests(state);
}

/** The hull and connected passengers return together. Away players retain their seats. */
export function applyCapsize(state: GameState): void {
  emit(state, { type: 'capsized' });
  const { islandId, x, z, heading } = washUpPoint(state);
  washAshore(state, 'capsized', playersAboard(state).filter((player) => player.connected), { placeId: islandId, x, z, heading });
}

/**
 * A player ran out of energy. In a crew they fail alone: they wake on foot at
 * the respawn point with meters at 50 and half of every backpack stack gone,
 * while the canoe, the cargo, the clock and the others carry on.
 *
 * Two cases take the canoe along, as a capsize would: a crew of one (the solo
 * rule), and the last player aboard a canoe that is afloat, which would
 * otherwise drift off empty and strand the rest. Away players do not count
 * in either: the only one still playing is alone.
 */
export function applyExhaustion(state: GameState, player: PlayerState): void {
  emit(state, { type: 'exhausted' }, player);
  const present = connectedPlayers(state);
  const lastAboardAfloat = player.mode === 'canoe' && !state.canoe.beached
    && present.filter((member) => member.mode === 'canoe').length === 1;
  if (present.length <= 1 || lastAboardAfloat) {
    washAshore(state, 'exhausted', [player], wakePoint(state));
    return;
  }
  const respawn = wakePoint(state);
  const lost = loseShare(player.backpack);
  endTakeBacksFrom(state, player.backpack);
  comeRound(player);
  // Beside the berth; failing that the place's landing, or on a shore with no place the berth itself.
  const spot = shoreSpotBeside(respawn.x, respawn.z, respawn.heading)
    ?? (respawn.placeId !== null ? islandLanding(respawn.placeId).shore : { x: respawn.x, z: respawn.z });
  standAt(player, clearSpot(state, player, spot));
  player.regionId = regionAt(player.position.x, player.position.z).id;
  state.statistics.fails += 1;
  emit(state, { type: 'washed_ashore', cause: 'exhausted', islandId: respawn.placeId, lost }, player);
  updateQuests(state, player);
}
