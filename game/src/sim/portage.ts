/**
 * The portage: carrying the canoe over land (the plan's stage 6, hard part 4, as picked; Luc's rulings of
 * 2026-11-15). One trip: everything stays in the canoe, its cargo, its chests and every bolted part, and only the
 * hull's weight slows the carry.
 *
 * - Lift only a beached canoe, standing by its hull, with nobody sitting in it (`portage_lift`). The first to lift
 *   leads and steers: they walk as a walker does, at the carry's speed and turn (`TUNING.portage`), and the canoe goes
 *   with them. The hull's middle comes onto them at the lift (alone they carry it by its middle).
 * - Anyone else on foot by the hull may take hold (the same command). They go where the canoe puts them, in a line
 *   under it. The speed bonus for carrying alone ends when another player takes hold.
 *   With two or more the leader is at the bow, so the hull goes back to make room.
 * - The leader sets it down anywhere they stand (`portage_set_down`): where the hull touches ground it rests as
 *   beached, at a shore with water under all of it it floats. Anyone else holding it lets go with the same command,
 *   and the carry goes on without them. Nobody is locked in.
 * - A carrier who drops out (away, taken out, or worn out) sets it down at once, where it is. It runs on the host.
 *
 * The seam with the look (frozen, `scratch/map/brief-wave6.md`): `PlayerState.mode` is 'portage' for each
 * carrier, `CanoeState.portagedBy` lists them with `[0]` leading, and while carried `canoe.position` is the hull's
 * centre on the ground under the carriers, `canoe.heading` the way it points and `canoe.beached` false.
 */
import { BRIDGE, bridgeFloor, onBridge } from '../data/road.ts';
import { TUNING } from '../data/tuning.ts';
import { FISH_BLAZE, TRAIL_FISH } from '../data/hourglass.ts';
import { HULL_TIERS } from '../data/canoe.ts';
import { beachCanoe, settleCanoe } from './canoe.ts';
import type { CrewMember } from './canoe.ts';
import { failure, success } from './crafting.ts';
import { stepOnFoot } from './foot.ts';
import type { FootLimits } from './foot.ts';
import { clearSpot, distanceToHull } from './interact.ts';
import { emit, grantItems } from './inventory.ts';
import { isWellFed } from './survival.ts';
import type { CommandResult, FailureReason, GameState, PlayerId, PlayerState } from './types.ts';
import { groundHeight, hullGrounding, islandAt, regionAt, terrainHeight } from './world.ts';
import { onGangway, tieAlongside } from './dock.ts';
import { walkable } from './country.ts';
import { bodyBlocked } from './solids.ts';

/** True while someone carries the canoe. A save from before the portage has no list: it is not carried. */
export function isCarried(state: GameState): boolean {
  return (state.canoe.portagedBy?.length ?? 0) > 0;
}

/** The player who leads the carry and steers it, or null when the canoe is not carried. */
export function portageLeader(state: GameState): PlayerState | null {
  const id = state.canoe.portagedBy?.[0];
  return id === undefined ? null : state.players.find((player) => player.id === id) ?? null;
}

/** True when this player leads the carry. */
export function isPortageLeader(state: GameState, playerId: PlayerId): boolean {
  return state.canoe.portagedBy?.[0] === playerId;
}

/**
 * True when this player's walk is their own keys: on foot, or leading the carry. A carrier who only holds on goes
 * where the canoe puts them. The co-op host follows a guest's walk only for these (`net/host.ts`, `net/walk.ts`).
 */
export function walksOnFoot(state: GameState, player: PlayerState): boolean {
  return player.mode === 'foot' || (player.mode === 'portage' && isPortageLeader(state, player.id));
}

/** The carry's walking speed, metres per second, for this many carriers and this hull tier (0 is the first). */
export function portageSpeed(carriers: number, hullTier: number): number {
  const tuning = TUNING.portage;
  const index = Math.max(0, Math.min(tuning.speedByCarriers.length - 1, carriers - 1));
  const speed = tuning.speedByCarriers[index]! - tuning.speedLostPerHullTier * Math.max(0, hullTier);
  return Math.max(tuning.slowestSpeed, index === 0 ? speed * tuning.soloSpeedMultiplier : speed);
}

/** How the leader walks under the canoe right now: the carry's speed and its turn. */
export function portageLimits(state: GameState): FootLimits {
  return { speed: portageSpeed(Math.max(1, state.canoe.portagedBy?.length ?? 1), state.canoe.hullTier), turnRate: TUNING.portage.turnRate };
}

/**
 * Where each carrier stands, metres along the hull from its middle (forward is toward the bow), in the order of
 * `portagedBy`. Alone under the middle; two at the bow and the stern; three with one between; four evenly spaced.
 */
export function portageSlots(count: number): number[] {
  const lead = TUNING.portage.leadOffset;
  if (count <= 1) return [0];
  if (count === 2) return [lead, -lead];
  if (count === 3) return [lead, 0, -lead];
  return [lead, lead / 3, -lead / 3, -lead];
}

/**
 * The carry laid out from the leader: the hull's middle, and the spot of each carrier in the order of `portagedBy`.
 * The leader's own spot is where they stand. Pure: the guest's screen draws its own carry with it, from where its own
 * walk has it (`net/guest.ts`).
 */
export function portageLayout(count: number, leader: { x: number; z: number }, heading: number): { centre: { x: number; z: number }; spots: { x: number; z: number }[] } {
  const slots = portageSlots(count);
  const forwardX = Math.sin(heading);
  const forwardZ = -Math.cos(heading);
  const centre = { x: leader.x - forwardX * slots[0]!, z: leader.z - forwardZ * slots[0]! };
  return { centre, spots: slots.map((along) => ({ x: centre.x + forwardX * along, z: centre.z + forwardZ * along })) };
}

/** Put the canoe and every carrier where the leader's spot says. The leader is not moved. */
function placeCarry(state: GameState): void {
  const canoe = state.canoe;
  const leader = portageLeader(state);
  if (!leader) return;
  const crew = canoe.portagedBy.map((id) => state.players.find((player) => player.id === id)!);
  const { centre, spots } = portageLayout(crew.length, leader.position, leader.heading);
  canoe.heading = leader.heading;
  canoe.position.x = centre.x;
  canoe.position.z = centre.z;
  crew.forEach((carrier, index) => {
    if (index === 0) return;
    const spot = spots[index]!;
    carrier.position.x = spot.x;
    carrier.position.z = spot.z;
    carrier.position.y = groundHeight(spot.x, spot.z);
    carrier.heading = leader.heading;
  });
  // On the ground under the carriers: the mean of their feet.
  canoe.position.y = crew.reduce((sum, carrier) => sum + carrier.position.y, 0) / crew.length;
  canoe.pitch = 0;
  canoe.roll = 0;
  canoe.beached = false;
}

/** Why this player may not lift the canoe or take hold of it now, or null when they may. */
export function liftRefusal(state: GameState, player: PlayerState): FailureReason | null {
  if (player.mode === 'portage') return 'hands_full';
  if (player.mode === 'canoe') return 'already_aboard';
  if (distanceToHull(state, player.position.x, player.position.z) > TUNING.canoe.boardRange) return 'not_at_canoe';
  if (player.energy < TUNING.survival.minimumEnergyToExert) return 'too_tired';
  if (isCarried(state)) return null;
  if (state.players.some((other) => other.mode === 'canoe')) return 'crew_aboard';
  if (!state.canoe.beached) return 'canoe_not_beached';
  return null;
}

/** Ready a player to be carried along: on foot under the canoe, out of any walk or jump they were in. */
function takeHold(player: PlayerState): void {
  player.mode = 'portage';
  player.seat = null;
  player.running = false;
  player.bailing = false;
  player.exerting = false;
  delete player.leap;
  delete player.gait;
}

/** `portage_lift`: lift the beached canoe, or take hold of it while it is carried. */
export function liftCanoe(state: GameState, player: PlayerState): CommandResult {
  const refused = liftRefusal(state, player);
  if (refused) return failure(refused);
  const canoe = state.canoe;
  if (!canoe.portagedBy) canoe.portagedBy = [];
  if (canoe.portagedBy.length === 0) {
    // The leader turns to face along the hull, and its middle comes onto them.
    takeHold(player);
    player.heading = canoe.heading;
    canoe.portagedBy.push(player.id);
    canoe.speed = 0;
    canoe.sailRaised = false;
    canoe.bailing = false;
    placeCarry(state);
    emit(state, { type: 'portage_lifted' }, player);
  } else {
    takeHold(player);
    canoe.portagedBy.push(player.id);
    placeCarry(state);
    emit(state, { type: 'portage_held' }, player);
  }
  return success();
}

/** Metres to the side of the hull's line a carrier steps out to: clear of the gunwale, still in reach to board or lift. */
const STEP_ASIDE = 1;

/**
 * A carrier steps out from under the canoe onto ground they may stand on: beside the hull at their own spot, to the
 * right first, then the left; else their own spot; else the leader's.
 */
function stepOut(state: GameState, carrier: PlayerState, leaderSpot: { x: number; z: number }): void {
  const { x, z } = carrier.position;
  const heading = state.canoe.heading;
  const standable = (spot: { x: number; z: number }): boolean => walkable(spot.x, spot.z)
    && (onGangway(spot.x, spot.z) || onBridge(spot.x, spot.z) || terrainHeight(spot.x, spot.z) >= -TUNING.foot.wadeDepth) && !bodyBlocked(spot.x, spot.z);
  const candidates = [
    { x: x + Math.cos(heading) * STEP_ASIDE, z: z + Math.sin(heading) * STEP_ASIDE },
    { x: x - Math.cos(heading) * STEP_ASIDE, z: z - Math.sin(heading) * STEP_ASIDE },
    { x, z },
  ];
  const own = candidates.find(standable) ?? leaderSpot;
  carrier.mode = 'foot';
  const spot = clearSpot(state, carrier, own);
  carrier.position.x = spot.x;
  carrier.position.z = spot.z;
  carrier.position.y = groundHeight(spot.x, spot.z);
  carrier.islandId = islandAt(spot.x, spot.z);
  carrier.regionId = regionAt(spot.x, spot.z).id;
  delete carrier.gait;
}

/**
 * Set the carried canoe down where it is, for everyone holding it. Where the hull touches ground it rests as beached;
 * with water under all of it, it floats. Returns false when it was not carried.
 */
export function putDown(state: GameState): boolean {
  const canoe = state.canoe;
  if (!isCarried(state)) return false;
  const leader = portageLeader(state);
  const crew = canoe.portagedBy.map((id) => state.players.find((player) => player.id === id)).filter((player) => player !== undefined);
  const leaderSpot = leader ? { x: leader.position.x, z: leader.position.z } : { x: canoe.position.x, z: canoe.position.z };
  canoe.portagedBy = [];
  for (const carrier of crew) stepOut(state, carrier, leaderSpot);
  canoe.speed = 0;
  canoe.beached = false;
  // A carry can be interrupted on the bridge. Rest it lengthwise between
  // the rails, at the level of the boards, leaving room to lift it again.
  const onDeck = onBridge(leaderSpot.x, leaderSpot.z);
  if (onDeck) {
    canoe.position.x = BRIDGE.x;
    canoe.position.z = leaderSpot.z;
    canoe.heading = Math.cos(canoe.heading) < 0 ? Math.PI : 0;
  }
  const moored = tieAlongside(leaderSpot.x, leaderSpot.z, HULL_TIERS[canoe.hullTier].dimensions.length);
  if (moored) {
    canoe.position.x = moored.x;
    canoe.position.z = moored.z;
    canoe.heading = moored.heading;
  }
  canoe.position.y = terrainHeight(canoe.position.x, canoe.position.z);
  const afloat = !onDeck && !moored && hullGrounding(canoe.position.x, canoe.position.z, canoe.heading, canoe.hullTier) <= 0;
  if (!afloat) {
    beachCanoe(state);
    canoe.lastLanding = { ...canoe.lastBeached };
  }
  // Onto the water or the ground at once: nobody is aboard to settle it later.
  if (onDeck) {
    canoe.position.y = groundHeight(BRIDGE.x, leaderSpot.z) + HULL_TIERS[canoe.hullTier].dimensions.draft;
    const slope = bridgeFloor(leaderSpot.z + .5) - bridgeFloor(leaderSpot.z - .5);
    canoe.pitch = -Math.atan(slope) * Math.cos(canoe.heading);
  } else settleCanoe(state, 1);
  emit(state, { type: 'portage_set_down', afloat }, leader ?? undefined);
  emit(state, { type: 'autosave_requested', reason: 'landing' });
  return true;
}

/** `portage_set_down`: the leader sets the canoe down where it is; anyone else holding it lets go. */
export function setDownCanoe(state: GameState, player: PlayerState): CommandResult {
  if (player.mode !== 'portage' || !state.canoe.portagedBy?.includes(player.id)) return failure('not_carrying');
  if (isPortageLeader(state, player.id)) {
    putDown(state);
    return success();
  }
  const leader = portageLeader(state)!;
  state.canoe.portagedBy = state.canoe.portagedBy.filter((id) => id !== player.id);
  stepOut(state, player, { x: leader.position.x, z: leader.position.z });
  // The others close up: the leader stays where they are, the hull and the rest move to the new line.
  placeCarry(state);
  emit(state, { type: 'portage_let_go' }, player);
  return success();
}

/**
 * A carrier dropped out (gone away, taken out of the game, worn out): the canoe is set down at once, where it is.
 * Run on the host, which runs the rules. Nothing happens for a player who was not carrying.
 */
export function releasePortage(state: GameState, playerId: PlayerId): void {
  if (state.canoe.portagedBy?.includes(playerId)) putDown(state);
}

/**
 * A player who joins while the canoe is carried: nobody sits in a carried canoe, so they stand on foot beside the
 * leader instead of in a seat.
 */
export function standBesideCarry(state: GameState, player: PlayerState): void {
  const leader = portageLeader(state);
  if (!leader || player.mode !== 'canoe') return;
  player.seat = null;
  player.position = { ...leader.position };
  player.heading = leader.heading;
  stepOut(state, player, { x: leader.position.x, z: leader.position.z });
}

/** The commands a carrier may not send: the hands are on the canoe. */
const HANDS_ON_THE_CANOE: readonly string[] = [
  'scavenge', 'sleep', 'board', 'disembark', 'talk', 'craft', 'fill_water', 'give', 'upgrade_hull', 'build_attachment',
  'build_camp', 'pack_camp', 'unpack_camp', 'place_camp', 'paint_canoe', 'read_pilot', 'ring_bell',
];

/** Why this command is refused for this player because of the carry, or null. A carrier's hands are full; a carried canoe takes nobody aboard. */
export function portageRefusal(state: GameState, player: PlayerState, type: string): FailureReason | null {
  if (player.mode === 'portage' && HANDS_ON_THE_CANOE.includes(type)) return 'hands_full';
  if (type === 'board' && isCarried(state)) return 'canoe_carried';
  return null;
}

/**
 * One fixed step of the carry. The leader walks on their own keys at the carry's speed; the canoe and everyone else
 * holding it follow. A carry with a carrier who is away, or who is not on the list's terms any more, is set down at
 * once. Returns true when the canoe moved this step. `crew` is every player with the input they hold this step.
 */
export function stepPortage(state: GameState, crew: readonly CrewMember[], deltaSeconds: number): boolean {
  if (!isCarried(state)) return false;
  const carriers = state.canoe.portagedBy.map((id) => state.players.find((player) => player.id === id));
  if (carriers.some((carrier) => !carrier || !carrier.connected || carrier.mode !== 'portage')) {
    putDown(state);
    return false;
  }
  const leader = carriers[0]!;
  const input = crew.find((member) => member.player === leader)?.input;
  const { x, z } = leader.position;
  if (input) stepOnFoot(state, leader, input, deltaSeconds, portageLimits(state));
  leader.running = false;
  leader.exerting = false;
  placeCarry(state);
  state.canoe.speed = leader.gait?.speed ?? 0;
  for (const carrier of carriers) {
    carrier!.running = false;
    carrier!.exerting = false;
  }
  const moved = leader.position.x !== x || leader.position.z !== z;
  // One cache per crew. The full walkable width counts, including the inside of the bend.
  if (moved && !state.flags.hourglass_fish && Math.hypot(leader.position.x - FISH_BLAZE.x, leader.position.z - FISH_BLAZE.z) <= 5) {
    state.flags.hourglass_fish = true;
    const left = grantItems(state, leader, [{ itemId: 'smoked_fish', count: TRAIL_FISH }]);
    if (left.length) {
      state.pendingRewards.push(...left);
      emit(state, { type: 'rewards_pending' });
    }
    emit(state, { type: 'autosave_requested', reason: 'carry' });
  }
  return moved;
}

/**
 * The carry's cost to one carrier for one step, after `updateSurvival` ran for them with `moving`: what it gave back
 * for a walk or a stand is taken back, and while the canoe moves `TUNING.portage.energyPerSecond` is spent (cut to the
 * well-fed share). Standing still under it neither rests nor tires.
 */
export function drainPortageEnergy(state: GameState, player: PlayerState, moving: boolean, deltaSeconds: number): void {
  if (player.mode !== 'portage') return;
  const survival = TUNING.survival;
  const before = player.energy;
  const starving = player.hunger <= 0 || player.thirst <= 0;
  const given = starving ? 0 : moving ? survival.lightActivityEnergyPerSecond : survival.restEnergyPerSecond;
  const cost = moving ? TUNING.portage.energyPerSecond * (isWellFed(player) ? survival.wellFedEnergyCostShare : 1) : 0;
  player.energy = Math.max(0, Math.min(100, player.energy - (given + cost) * deltaSeconds));
  if (before > survival.lowMeterWarning && player.energy <= survival.lowMeterWarning) emit(state, { type: 'meter_low', meter: 'energy' }, player);
}

/**
 * The command the portage key sends for this player now, or null when it would do nothing: lift or take hold by a
 * canoe that may be lifted, set down for the leader, let go for anyone else holding it.
 */
export function portageCommand(state: GameState, playerId: PlayerId): { type: 'portage_lift' } | { type: 'portage_set_down' } | null {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || player.dialogue || player.asleep) return null;
  if (player.mode === 'portage') return { type: 'portage_set_down' };
  if (player.mode !== 'foot') return null;
  if (distanceToHull(state, player.position.x, player.position.z) > TUNING.canoe.boardRange) return null;
  if (!isCarried(state) && (!state.canoe.beached || state.players.some((other) => other.mode === 'canoe'))) return null;
  return { type: 'portage_lift' };
}
