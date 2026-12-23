import { isCharacterId } from '../data/cast.ts';
import type { Difficulty } from '../data/types.ts';
import { TUNING } from '../data/tuning.ts';
import { WORLD_ID } from '../data/country.ts';
import { START } from '../data/world.ts';
import type { CrewMember } from './canoe.ts';
import { leaveCamp } from './camp.ts';
import { stepOnFoot } from './foot.ts';
import { canoeAtPutIn, standOnFirstIsland, startAtPutIn } from './putin.ts';
import type { PutInSequence } from './putin.ts';
import { addToStacks, cargoSlots, connectedPlayers, emit, freeSeat, playerOf } from './inventory.ts';
import { refillLostFinds } from './keepsakes.ts';
import { listenForStroke } from './lodge.ts';
import { noticeFinishes } from './finishes.ts';
import { updatePlaces } from './places.ts';
import { createQuestStates, updateQuests } from './quests.ts';
import { seedToRandomState } from './random.ts';
import { applyCapsize, applyExhaustion, skipNightIfCrewAsleep, updatePassiveAttachments, updateSurvival } from './survival.ts';
import { MAXIMUM_NAME_LENGTH, MAXIMUM_PLAYERS, STATE_VERSION } from './types.ts';
import type { CrewInput, GameEvent, GameOptions, GameState, PlayerId, PlayerState, StepInput } from './types.ts';
import { settleCanoe, stepCanoe } from './canoe.ts';
import { createWeather, rollNextWeather, updateWeather } from './weather.ts';
import { updatePings } from './pings.ts';
import { settleVote } from './vote.ts';
import { defaultTracking } from './tracking.ts';
import { updateChart } from './charted.ts';
import { islandAt, landingBerth, regionAt, waterRoughnessAt, waveHeight } from './world.ts';
import { drainPortageEnergy, releasePortage, standBesideCarry, stepPortage } from './portage.ts';
import { stepCrossing } from './crossing.ts';
import { stepRod } from './fishing.ts';
import { stepLastAct } from './lastact.ts';

/** The fixed simulation step, seconds. */
export const FIXED_STEP: number = TUNING.fixedStep;

/** An input with nothing pressed. Spread it and override what is held. */
export const NEUTRAL_INPUT: Readonly<StepInput> = Object.freeze({
  paddle: 0, steer: 0, powerStroke: false, bail: false,
  moveX: 0, moveY: 0, run: false, cameraYaw: 0,
});

/** The meters a new player starts with. Their pack starts empty. */
export const STARTING_METERS: Readonly<Pick<PlayerState, 'hunger' | 'thirst' | 'energy'>> = Object.freeze({ hunger: 80, thirst: 75, energy: 90 });

/**
 * Put one more player in the canoe, in the lowest free seat, with the
 * starting kit. Returns them, or null when the crew is already four.
 */
export function addPlayer(state: GameState): PlayerState | null {
  if (state.players.length >= MAXIMUM_PLAYERS) return null;
  let id = 0;
  while (state.players.some((player) => player.id === id)) id += 1;
  const canoe = state.canoe;
  const player: PlayerState = {
    id,
    name: '',
    connected: true,
    mode: 'canoe',
    seat: freeSeat(state),
    position: { ...canoe.position },
    heading: canoe.heading,
    ...STARTING_METERS,
    backpack: [],
    selectedTool: null,
    islandId: null,
    regionId: regionAt(canoe.position.x, canoe.position.z).id,
    running: false,
    exerting: false,
    paddling: false,
    bailing: false,
    asleep: false,
    dialogue: null,
    trackedQuestIds: defaultTracking(state),
  };
  state.players.push(player);
  state.players.sort((first, second) => first.id - second.id);
  // Joining while the canoe is carried: beside the leader, on foot (`portage.ts`).
  if (canoeAtPutIn(state) && !state.players.some((other) => other !== player && other.mode === 'canoe')) standOnFirstIsland(player);
  else standBesideCarry(state, player);
  return player;
}

/**
 * A name as the game keeps it: no control characters, single spaces, at most
 * `MAXIMUM_NAME_LENGTH` letters. Anything may come in; this is what goes on the player.
 */
export function cleanPlayerName(name: unknown): string {
  if (typeof name !== 'string') return '';
  const tidy = name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(tidy).slice(0, MAXIMUM_NAME_LENGTH).join('').trim();
}

/** Give a player a name (cleaned and cut to length). Empty goes back to the crew mark's label. */
export function setPlayerName(state: GameState, playerId: PlayerId, name: unknown): void {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (player) player.name = cleanPlayerName(name);
}

/**
 * Say who a player is: one of the four of the cast (`data/cast.ts`), and nothing else. Anything else changes nothing.
 * Only the drawing reads it. No rule does, and a new game sets none.
 */
export function setPlayerCharacter(state: GameState, playerId: PlayerId, character: unknown): void {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (player && isCharacterId(character)) player.character = character;
}

/**
 * Mark a player away or back. Going away lets go of everything they held (the
 * paddle, a talk, a bed) and keeps the rest: seat or spot, backpack, meters.
 * If the ones left are all asleep, the night skips now. Tells the crew, unless
 * `quiet`. Returns false when there is no such player or nothing changed.
 */
export function setConnected(state: GameState, playerId: PlayerId, connected: boolean, quiet = false): boolean {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || player.connected === connected) return false;
  player.connected = connected;
  delete player.fishing;
  player.paddling = false;
  player.bailing = false;
  player.exerting = false;
  player.running = false;
  player.asleep = false;
  player.dialogue = null;
  // A carrier who goes away sets the canoe down at once, where it is (`portage.ts`).
  if (!connected) releasePortage(state, player.id);
  // An away player is not stepped: one who left in the middle of a jump is put down.
  if (player.leap !== undefined) delete player.leap;
  if (!quiet) emit(state, { type: 'crew_changed', who: player.id, change: connected ? 'back' : 'away' });
  if (!connected) skipNightIfCrewAsleep(state, playerOf(state, connectedPlayers(state)[0]?.id ?? player.id));
  return true;
}

/**
 * Take a player out of the game for good: the host's doing, never the player's own (Luc: "the host needs to be able
 * to kick inactive players"). The figure, the seat and the map mark go. What the backpack held stays with the crew:
 * into the canoe's cargo first, then into the others' backpacks, the ones here before the ones away. Returns how many
 * items found no room and are lost, or null when there is no such player or they are the last one.
 */
export function removePlayer(state: GameState, playerId: PlayerId): number | null {
  const index = state.players.findIndex((candidate) => candidate.id === playerId);
  if (index < 0 || state.players.length <= 1) return null;
  // A carrier taken out sets the canoe down first, where it is (`portage.ts`).
  releasePortage(state, playerId);
  const [player] = state.players.splice(index, 1);
  const others = [...state.players].sort((first, second) => Number(second.connected) - Number(first.connected));
  leaveCamp(state, playerId, others);
  let lost = 0;
  for (const stack of player!.backpack) {
    let left = addToStacks(state.canoe.cargo, cargoSlots(state), stack.itemId, stack.count);
    for (const other of others) {
      if (left <= 0) break;
      left = addToStacks(other.backpack, TUNING.inventory.backpackSlots, stack.itemId, left);
    }
    lost += left;
  }
  if (state.pings) state.pings = state.pings.filter((ping) => ping.playerId !== playerId);
  const here = connectedPlayers(state)[0];
  if (here) skipNightIfCrewAsleep(state, here);
  return lost;
}

/**
 * Start a new game. The valley is the same for everyone; the seed decides
 * loot rolls and weather. Standard difficulty and a crew of one unless
 * `options` says otherwise.
 */
export function createGame(seed: number, options: GameOptions = {}): GameState {
  const difficulty: Difficulty = options.difficulty ?? 'standard';
  const start = START.canoe;
  const berth = landingBerth(START.islandId, 0);
  const state: GameState = {
    version: STATE_VERSION,
    worldId: WORLD_ID,
    seed,
    randomState: seedToRandomState(seed),
    difficulty,
    tick: 0,
    stepAccumulator: 0,
    time: TUNING.time.startHour * TUNING.time.hourSeconds,
    playedSeconds: 0,
    players: [],
    camp: [],
    canoe: {
      position: { x: start.x, y: 0, z: start.z },
      heading: start.heading,
      speed: 0,
      pitch: 0,
      roll: 0,
      waterLevel: TUNING.canoe.startWaterLevel,
      hullTier: 0,
      attachments: [],
      cargo: [],
      beached: false,
      portagedBy: [],
      lastBeached: { ...berth, islandId: START.islandId },
      sailRaised: false,
      lanternLit: false,
      bailing: false,
      lostInFog: false,
      takingWater: false,
      swampWarned: false,
      rainProgress: 0,
    },
    weather: createWeather(),
    nodes: {},
    quests: createQuestStates(),
    tools: ['bailing_can'],
    keyItems: {},
    flags: {},
    discoveredIslands: [START.islandId],
    reachedPlaces: [],
    bottlesFound: [],
    respawnCampIslandId: START.islandId,
    pendingRewards: [],
    statistics: {
      fails: 0, itemsCrafted: 0, nodesHarvested: 0, smokedCount: 0, cachesHauled: 0,
      distancePaddled: 0, distanceWalked: 0,
    },
    events: [],
  };
  rollNextWeather(state);
  state.canoe.position.y = waveHeight(start.x, start.z, state.time, waterRoughnessAt(start.x, start.z, 0));
  const crew = Math.max(1, Math.min(MAXIMUM_PLAYERS, Math.floor(options.crew ?? 1)));
  for (let count = 0; count < crew; count += 1) addPlayer(state);
  if (options.start === 'island') startAtPutIn(state);
  emit(state, { type: 'quest_started', questId: 'bail_out' });
  return state;
}

/** One player's region, island underfoot and the places whose names the crew writes. Cheap, run a few times a second. */
function updateSurroundings(state: GameState, player: PlayerState): void {
  const regionId = regionAt(player.position.x, player.position.z).id;
  if (regionId !== player.regionId) {
    player.regionId = regionId;
    // A region is a water: it is entered, and said to be, only by a player aboard the canoe afloat. On a mainland a
    // walker's region changes with the nearest water, without a word and without credit ("Cross into the Reach").
    if (player.mode === 'canoe' && !state.canoe.beached) emit(state, { type: 'region_entered', regionId }, player);
  }
  if (player.mode !== 'canoe') player.islandId = islandAt(player.position.x, player.position.z);
  updateChart(state, player);
}

/**
 * One fixed step. `inputs` is indexed by player id. Players are stepped in
 * id order, so the same inputs always give the same state.
 */
function fixedStep(state: GameState, inputs: readonly (StepInput | undefined)[], opening?: PutInSequence): void {
  const deltaSeconds = FIXED_STEP;
  const timeBefore = state.time;
  state.tick += 1;
  state.time += deltaSeconds;
  state.playedSeconds += deltaSeconds;
  stepCrossing(state, deltaSeconds);
  updateWeather(state, deltaSeconds);

  // A conversation or a bed holds a player still. So does being away.
  const crew: CrewMember[] = state.players.map((player) => ({
    player,
    input: player.fishing || player.dialogue || player.asleep || !player.connected ? NEUTRAL_INPUT : inputs[player.id] ?? NEUTRAL_INPUT,
  }));
  // The canoe is shared: it moves once, for everyone aboard.
  const aboard = crew.filter((member) => member.player.mode === 'canoe');
  if (aboard.some((member) => member.player.connected)) {
    stepCanoe(state, aboard, deltaSeconds);
    listenForStroke(state);
  } else if (aboard.length > 0) {
    // Only away players aboard: the canoe waits where it is. No drift, no leak, nothing to capsize.
    state.canoe.speed = 0;
    state.canoe.bailing = false;
    state.canoe.takingWater = false;
    settleCanoe(state, deltaSeconds);
    for (const { player } of aboard) {
      player.position.x = state.canoe.position.x;
      player.position.y = state.canoe.position.y;
      player.position.z = state.canoe.position.z;
      player.heading = state.canoe.heading;
    }
  }
  // The carried canoe goes with its leader, and everyone holding it with the canoe (`portage.ts`).
  const carried = stepPortage(state, crew, deltaSeconds);
  for (const { player, input } of crew) {
    // An away player's meters stand still.
    if (!player.connected) continue;
    if (player.fishing) stepRod(state, player, player.fishing, deltaSeconds);
    let moving: boolean;
    if (player.mode === 'portage') {
      moving = carried;
      updateSurvival(state, player, { moving }, deltaSeconds);
      drainPortageEnergy(state, player, moving, deltaSeconds);
      continue;
    }
    if (player.mode === 'canoe') {
      moving = input.paddle !== 0;
      // Nobody is in the air aboard: a jump cut short by boarding is over.
      if (player.leap !== undefined) delete player.leap;
    } else {
      const inspecting = player.id === 0 && opening?.step(state, player, input, deltaSeconds);
      if (!inspecting) stepOnFoot(state, player, input, deltaSeconds);
      moving = Math.hypot(input.moveX, input.moveY) > 0.01 || !!(inspecting && player.gait?.speed);
    }
    updateSurvival(state, player, { moving }, deltaSeconds);
  }
  updatePassiveAttachments(state, deltaSeconds, timeBefore);
  if (state.tick % 10 === 0) {
    for (const player of state.players) updateSurroundings(state, player);
    updatePlaces(state);
    noticeFinishes(state);
    refillLostFinds(state);
    updateQuests(state);
    updatePings(state);
  } else if (state.canoe.waterLevel <= TUNING.canoe.firstBailLevel
    && state.quests.bail_out.status === 'active' && !state.quests.bail_out.progress[0]) {
    // Latch the crossing on this very stroke. The leak can take it back
    // above the line before the next ten-tick poll if the player lets go.
    updateQuests(state);
  }
  // The crew's vote on a canoe build: its clock, and anyone who went away (`vote.ts`).
  if (state.vote !== undefined) settleVote(state);
  // The last act: the plane passes over Dad's fire once (`lastact.ts`).
  stepLastAct(state);

  // A capsize takes everyone aboard. A player out of energy fails alone.
  // An away player cannot fail: a capsize leaves them in their seat, and their energy stands still.
  const present = connectedPlayers(state);
  if (state.canoe.waterLevel >= TUNING.canoe.capsizeLevel && present.some((player) => player.mode === 'canoe')) applyCapsize(state);
  for (const player of present) {
    if (player.energy > 0) continue;
    // Worn out under the canoe: it is set down where it is first (`portage.ts`).
    releasePortage(state, player.id);
    applyExhaustion(state, player);
  }
}

/**
 * Advance the simulation by a frame. `input` is one player's intent (player
 * 0) or the crew's, indexed by player id. `deltaSeconds` is real frame time;
 * the simulation runs whole fixed steps of 1/60 s out of it and keeps the
 * rest in `state.stepAccumulator`. Mutates and returns `state`.
 */
export function step(state: GameState, input: CrewInput, deltaSeconds: number, opening?: PutInSequence): GameState {
  if (!(deltaSeconds > 0)) return state;
  const inputs: readonly (StepInput | undefined)[] = Array.isArray(input) ? input : [input as StepInput];
  state.stepAccumulator += Math.min(deltaSeconds, TUNING.maximumFrameSeconds);
  while (state.stepAccumulator >= FIXED_STEP - 1e-9) {
    fixedStep(state, inputs, opening);
    state.stepAccumulator -= FIXED_STEP;
  }
  if (state.stepAccumulator < 0) state.stepAccumulator = 0;
  return state;
}

/** Take every queued event and empty the queue. Call once per frame. */
export function drainEvents(state: GameState): GameEvent[] {
  const events = state.events;
  state.events = [];
  return events;
}

/**
 * A short, stable fingerprint of the whole state (FNV-1a over its JSON). Two
 * runs with the same seed and inputs give the same hash.
 */
export function hashState(state: GameState): string {
  const text = JSON.stringify(state);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
