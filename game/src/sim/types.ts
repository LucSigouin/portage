import type { Ping } from './pings.ts';
import type { CampStation } from '../data/camp.ts';
import type { DropLedger } from './takeback.ts';
import type { BuildVote, VoteEnded } from './vote.ts';
import type {
  AttachmentId, BottleId, Difficulty, FlagId, HullTierId, IslandId, ItemAmount, ItemId, NodeId, NpcId, QuestId,
  QuestStatus, RecipeId, RegionId, StationId, ToolId, WeatherKind,
} from '../data/types.ts';
import type { CharacterId } from '../data/cast.ts';
import type { FinishId } from '../data/finishes.ts';
import type { PilotPage } from '../data/pilot.ts';

/**
 * Bump when the shape of GameState changes; add a migration in `src/save/`.
 * 4: the crew's chart (`seen`), and each player follows their own quests (`trackedQuestIds`).
 * 5: the lake country (`worldId`).
 * 6: the fog of war is gone (`seen` is no longer kept): the paper map shows the whole country from the start, and
 *    what the crew has earned is each place's name, by a first visit (`discoveredIslands`).
 * 7: the portage: a player may carry the canoe over land (`PlayerState.mode` 'portage', `CanoeState.portagedBy`).
 * 8: the side lakes (wave 7): five places more (`IslandId`), six quests more (`QuestId`, a key in `quests`), five
 *    keepsakes (`ItemId`), and the world `lakes-c-3` (Trout Dam moved to Hourglass Pond, Supper Rock took its seat).
 * 9: each player's portable camp, deployed on an island or packed for travel.
 * 10: workbench, smoker and forge live ashore. The firebox stays aboard.
 */
export const STATE_VERSION = 10;

/** The crew: one to four players share the canoe. */
export const MAXIMUM_PLAYERS = 4;

/** 0 to 3. Stable for the life of a player; also their index into a crew's inputs. */
export type PlayerId = number;

/** One per owner and station. Packed pieces keep their place in the layout relative to its first station. */
export interface CampPiece {
  station: CampStation;
  owner: PlayerId;
  position: { x: number; z: number } | null;
  islandId: IslandId | null;
  heading: number;
  offset?: { x: number; z: number };
}

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

/** A stack in the backpack or the cargo. */
export type ItemStack = ItemAmount;

export interface GameOptions {
  difficulty?: Difficulty;
  /** New journeys start ashore. The afloat setup is the base for staged shots, replays and the bot. */
  start?: 'island' | 'afloat';
  /** Players at the start, 1 to 4. Default 1. */
  crew?: number;
}

/**
 * The input for one step: a single `StepInput` drives player 0, or a list
 * indexed by player id drives the crew. A player with no entry holds still.
 */
export type CrewInput = StepInput | readonly (StepInput | undefined)[];

/**
 * Per-frame analog intent. Never key codes: the client maps keys, sticks or
 * touch onto these. Every field is optional in spirit; use `NEUTRAL_INPUT` as
 * the base.
 */
export interface StepInput {
  /** Canoe: -1 back-paddle to +1 paddle. */
  paddle: number;
  /** Canoe: -1 turn to port to +1 turn to starboard. */
  steer: number;
  /** Canoe: hold for a power stroke (costs energy). */
  powerStroke: boolean;
  /** Canoe: hold to bail. Paddling stops while bailing. */
  bail: boolean;
  /** On foot: strafe, -1 left to +1 right of the camera. */
  moveX: number;
  /** On foot: -1 toward the camera to +1 away from it. */
  moveY: number;
  /** On foot: hold to run (costs energy). */
  run: boolean;
  /**
   * On foot: nothing was heard from this player for this step (a guest whose walk has not reached the host yet).
   * They stay exactly as they are, speed and all, instead of slowing down as if they had let go of the keys.
   */
  hold?: boolean;
  /** On foot: the jump key is down. One press is one jump (`PlayerState.leap`). Left out: not down. */
  jump?: boolean;
  /** Bearing the camera looks along, radians (0 = north, clockwise). */
  cameraYaw: number;
}

export interface NodeState {
  /**
   * Per action: the world time it is available again. null = gone for good.
   * A node with no entry in `GameState.nodes` has never been touched.
   */
  readyAt: (number | null)[];
  /** Loot that did not fit, waiting to be picked up. */
  leftover: ItemStack[];
}

/** Longest name a player may carry, in letters. The crew list has room for this many. */
export const MAXIMUM_NAME_LENGTH = 12;

/** A walker's way of going: see `PlayerState.gait`. */
export interface Gait {
  speed: number;
  x: number;
  z: number;
}

/** A jump under way, or the jump key still down after one: see `PlayerState.leap`. */
export interface Leap {
  /**
   * Steps since the feet left the ground. The air lasts `airSteps()` of them (the height is `leapHeight`), then the
   * knees give for `landSteps()` more. 0: on the ground, only the key is still down.
   */
  steps: number;
  /** The jump key was down on the last step: the next jump needs it let go first. */
  held: boolean;
  /** The key was pressed again late in the fall: jump again on landing. */
  again: boolean;
}

export interface PlayerState {
  id: PlayerId;
  /** What the player typed as their name, at most `MAXIMUM_NAME_LENGTH` letters. Empty: show the crew mark's label. */
  name: string;
  /**
   * Who this player is drawn as, picked on the pick screen (`data/cast.ts`). Absent in every save from before
   * there was a pick, and for a player nobody picked for: read it with `characterOf`, never raw. The rules
   * never read it.
   */
  character?: CharacterId;
  /**
   * False while the player is away: their screen closed or never opened. They keep
   * their seat or their spot ashore, their backpack and their place in the crew; their
   * meters stand still, they cannot fail and the night does not wait for them.
   * Change it only through `setConnected`.
   */
  connected: boolean;
  /** 'portage': on foot with a hold on the carried canoe (`src/sim/portage.ts`, `CanoeState.portagedBy`). */
  mode: 'canoe' | 'foot' | 'portage';
  /** Seat in the canoe while aboard, 0 to 3 (see `seatTransformForHull`). null on foot. */
  seat: number | null;
  position: Vector3;
  /** Bearing the player faces, radians. */
  heading: number;
  /**
   * On foot: the walking speed along the heading, metres per second, and where the last step on foot left the player.
   * A player found anywhere else was put there by something other than walking (a landing, a fail, a load) and
   * starts from a stand. Absent until the first step on foot, and in saves from before it existed.
   */
  gait?: Gait;
  /**
   * On foot: a jump, from the step the feet leave the ground until the knees have straightened after the landing
   * (and for as long after that as the key stays down). Absent the rest of the time, and in every save from before
   * jumping. `position.y` stays the ground's height all through: the height of the jump is `leapHeight(leap)`.
   */
  leap?: Leap;
  hunger: number;
  thirst: number;
  energy: number;
  backpack: ItemStack[];
  /** The tool in this player's hand, picked from the crew's tools (`GameState.tools`). */
  selectedTool: ToolId | null;
  /**
   * This player's own order of the crew's tool belt: slot by slot, null for an empty slot. Absent until the player moves a tool, and in saves from before it existed: then the belt
   * is in the order the crew got its tools. Read it with `beltOf` (`inventory.ts`), never raw.
   */
  toolSlots?: (ToolId | null)[];
  /** Personal supplies carried in five slots, separate from the pack and cargo. */
  quickSlots?: (ItemStack | null)[];
  /** Island the player stands on, when on foot. */
  islandId: IslandId | null;
  regionId: RegionId;
  running: boolean;
  /** True while a power stroke, run or bail is draining energy. */
  exerting: boolean;
  /** True while this player is paddling the canoe, forward or back. */
  paddling: boolean;
  /** True while this player is bailing the canoe. */
  bailing: boolean;
  /** Lying down at a bed, waiting for the rest of the crew. The night skips once everyone is. */
  asleep: boolean;
  /** The conversation this player is in. It holds them still, nobody else. */
  dialogue: DialogueState | null;
  /**
   * The quests on this player's own card, in the order they were picked, up to three (`src/sim/tracking.ts`).
   * The first is the one the world's quest mark points to. Each player's own: the quests themselves are the crew's.
   */
  trackedQuestIds: QuestId[];
  /**
   * This player's last drops, while they may still be taken back (`src/sim/takeback.ts`). Absent until the player's
   * first drop, and in every save from before it existed.
   */
  drops?: DropLedger;
  /**
   * The recipes this player keeps on their screen, oldest first, up to three (`src/sim/pins.ts`). Their own.
   * Absent until the first pin, and in every save from before pins.
   */
  pinnedRecipeIds?: RecipeId[];
}

/** A canoe piece the crew keeps on every screen until it is built (`src/sim/pins.ts`). */
export interface PinnedBuild {
  /** An attachment, or the hull tier to build up to. */
  piece: AttachmentId | HullTierId;
  /** Who pinned it. */
  by: PlayerId;
}

export interface CanoeState {
  /** Absent on old saves and before the crew repaints Pines. */
  finish?: FinishId;
  /** Host's inscription. Missing on old saves and unnamed boats. */
  name?: string;
  /** Hull centre. y follows the water surface, or the ground when beached. */
  position: Vector3;
  heading: number;
  /** Forward speed along the heading, metres per second. Negative when backing. */
  speed: number;
  /** Radians, positive bow up. For rendering. */
  pitch: number;
  /** Radians, positive starboard down. For rendering. */
  roll: number;
  /** 0 to 100. 100 capsizes. */
  waterLevel: number;
  hullTier: number;
  attachments: AttachmentId[];
  cargo: ItemStack[];
  /** Touching ground, or pulled up by the player. False while carried. */
  beached: boolean;
  /**
   * Who carries the canoe over land (`src/sim/portage.ts`): empty unless it is carried. `[0]` leads and steers; the
   * others took hold after. While carried, `position` is the hull's centre on the ground under the carriers and
   * `heading` the way it points: the rules set both, the look lifts the hull overhead.
   */
  portagedBy: PlayerId[];
  /** Last disembarkation, distinct from merely scraping rocks on the way. */
  lastLanding?: { x: number; z: number; heading: number; islandId: IslandId | null };
  /** Where the canoe last touched ground. The canopy respawns here. */
  lastBeached: { x: number; z: number; heading: number; islandId: IslandId | null };
  sailRaised: boolean;
  lanternLit: boolean;
  /** A line trails astern from the fishing rig (`trail_line`). Absent when it is in. */
  lineOut?: true;
  /** True while anyone aboard is bailing. */
  bailing: boolean;
  /** True while the fog is turning the canoe around. */
  lostInFog: boolean;
  /** True while rough water is coming over the side. */
  takingWater: boolean;
  swampWarned: boolean;
  /** Fractions toward the next clean water, fish. */
  rainProgress: number;
  fishProgress: number;
}

export interface WeatherState {
  kind: WeatherKind;
  /** Seconds until `nextKind` takes over. The sky shows what is coming. */
  secondsRemaining: number;
  nextKind: WeatherKind;
  nextSeconds: number;
  /** 0 to 1. Eases in and out; scales the storm roughness bonus. */
  stormLevel: number;
  /** Bearing the wind blows toward, radians. It swings to a new bearing, it never jumps. */
  windDirection: number;
  /**
   * Radians the wind still has to swing, signed (positive is clockwise). 0 when it is steady.
   * A save from before the wind swung has no such number: missing reads as 0, so it loads as it is.
   */
  windTurn?: number;
  /** Metres per second, eased toward `windTarget`. */
  windSpeed: number;
  windTarget: number;
  stormWarned: boolean;
  /** Weather changes since the last storm ended. Storms need a gap. */
  changesSinceStorm: number;
}

export interface QuestState {
  /** An available request the crew has heard about. Omitted once accepted. */
  offered?: true;
  status: QuestStatus;
  /** One number per objective. An objective is done at its required count. */
  progress: number[];
}

export interface DialogueState {
  npcId: NpcId;
  nodeId: string;
}

export interface Statistics {
  fails: number;
  itemsCrafted: number;
  nodesHarvested: number;
  smokedCount: number;
  cachesHauled: number;
  distancePaddled: number;
  distanceWalked: number;
}

/**
 * The whole game. Plain JSON data: no classes, functions, Maps or Sets, no
 * undefined, NaN or Infinity. `JSON.stringify(state)` is a complete save.
 */
export interface GameState {
  version: number;
  /** The world this game is played in (`WORLD_ID` in `data/country.ts`). A save from another world is refused. */
  worldId: string;
  seed: number;
  /** Seeded generator state. Advance only through `src/sim/random.ts`. */
  randomState: number;
  difficulty: Difficulty;
  /** Fixed steps simulated. */
  tick: number;
  /** Frame time not yet simulated, seconds. */
  stepAccumulator: number;
  /** World clock, seconds since midnight of day 1. Sleep and fails jump it. */
  time: number;
  /** Seconds actually played (stepped). */
  playedSeconds: number;
  /** The crew, one to four, always in id order. Player 0 is there from the start. */
  players: PlayerState[];
  /** Crew members share the use of placed stations. Only the owner can pack or deploy them. */
  camp: CampPiece[];
  canoe: CanoeState;
  weather: WeatherState;
  /** Sparse: only nodes that have been touched. */
  nodes: Record<NodeId, NodeState>;
  quests: Record<QuestId, QuestState>;
  /** The spots the crew has marked on the map, one a player (`src/sim/pings.ts`). Absent until the first ping. */
  pings?: Ping[];
  /** The crew's open vote on a canoe build (`src/sim/vote.ts`). Absent unless one is open. Never saved. */
  vote?: BuildVote;
  /** The crew's tool belt: a tool anyone finds, makes or is given is everyone's at once. Takes no slot, never lost. */
  tools: ToolId[];
  /** Unique finds and quest items, held by the crew as one. Take no slot, never lost. */
  keyItems: Partial<Record<ItemId, number>>;
  flags: Partial<Record<FlagId, boolean>>;
  discoveredIslands: IslandId[];
  /**
   * The places the crew has reached (`data/places.ts`): each gets its arrival card once. A save from before the
   * cards has no such list: `sim/places.ts` then works out what that crew already knows.
   */
  reachedPlaces?: string[];
  /** The canoe pieces the crew has pinned, oldest first, up to two (`src/sim/pins.ts`). Absent until the first pin. */
  pinnedBuilds?: PinnedBuild[];
  bottlesFound: BottleId[];
  /** Keep the loose page on top until the next jar is found. */
  lastPilotPage?: { page: PilotPage; jars: number };
  /** Power strokes that interrupted a Trout Dam delivery in the last day. */
  lodgeAlarms?: number[];
  /** When the loons went quiet at the mouth of the channel, in `time` seconds (`sim/crossing.ts`). Absent until the crew gets there. */
  loonsQuietAt?: number;
  /** When Dad's signal fire was lit, in `time` seconds (`sim/lastact.ts`). Absent before, and in a save lit before the plane was built: no plane then. */
  beaconLitAt?: number;
  /** False while the ending card is open, true after dismissal. Older free-play saves have neither. */
  endingDismissed?: boolean;
  /** Island of the last camp slept at. */
  respawnCampIslandId: IslandId;
  /** Rewards that did not fit. Collected with `claim_rewards`. */
  pendingRewards: ItemStack[];
  statistics: Statistics;
  /** Drained by the client each frame with `drainEvents`. */
  events: GameEvent[];
}

// --- Commands ---------------------------------------------------------------

export type Container = 'backpack' | 'cargo';

/** Discrete actions of one player. Send with `dispatch(state, command, playerId)`. */
export type Command =
  | { type: 'craft'; recipeId: RecipeId; count?: number }
  | { type: 'build_camp'; station: CampStation }
  | { type: 'pack_camp'; station?: CampStation }
  | { type: 'place_camp'; station: CampStation; build: boolean; x: number; z: number; heading: number }
  | { type: 'unpack_camp' }
  | { type: 'upgrade_hull' }
  | { type: 'paint_canoe'; finish: FinishId }
  | { type: 'read_pilot'; page: PilotPage }
  | { type: 'build_attachment'; attachmentId: AttachmentId }
  /** This player's answer to the crew's open vote on a canoe build (`src/sim/vote.ts`). */
  | { type: 'vote_build'; yes: boolean }
  | { type: 'stow_backpack' }
  | { type: 'move_stack'; from: Container; slot: number; to: number; itemId: ItemId }
  | { type: 'transfer'; from: Container; itemId: ItemId; count: number }
  | { type: 'discard'; from: Container; itemId: ItemId; count: number }
  /** Take back this player's own drop numbered `drop`, for a few seconds after it (`src/sim/takeback.ts`). */
  | { type: 'take_back'; drop: number }
  /** Hand `count` of an item from this player's backpack to the crewmate `to`, standing close (`src/sim/give.ts`). */
  | { type: 'give'; to: PlayerId; itemId: ItemId; count: number }
  | { type: 'eat'; itemId: ItemId }
  | { type: 'drink'; itemId: ItemId }
  /** One named stack only. The host determines the quantity from the player's meter. */
  | { type: 'consume_stack'; from: Container; slot: number; itemId: ItemId }
  | { type: 'ring_bell' }
  | { type: 'fill_water'; count: number }
  /** Scavenge, or pick up what was left, at the node the interact key points at. One press, done. */
  | { type: 'scavenge'; expectedNode?: NodeId }
  | { type: 'sleep' }
  /** Get up again while waiting for the rest of the crew to sleep. */
  | { type: 'wake' }
  | { type: 'board' }
  | { type: 'disembark' }
  | { type: 'talk'; npcId: NpcId }
  | { type: 'choose_dialogue_option'; optionIndex: number }
  | { type: 'end_dialogue' }
  | { type: 'accept_quest'; questId: QuestId }
  | { type: 'turn_in_quest'; questId: QuestId }
  /** Follow a quest on this player's card (`tracked` true, the default) or stop. `questId` null stops following all. */
  | { type: 'track_quest'; questId: QuestId | null; tracked?: boolean }
  | { type: 'toggle_lantern' }
  /** Let a line out astern from the fishing rig, or bring it in. */
  | { type: 'trail_line'; out: boolean }
  /** Take Tom's old paddle out of the leaning pine (`sim/crossing.ts`). */
  | { type: 'take_paddle' }
  | { type: 'select_tool'; toolId: ToolId | null }
  /** Put a tool on a slot of this player's own belt (0 is the first). The tool that was there takes its old slot. */
  | { type: 'move_tool'; toolId: ToolId; slot: number }
  /** Assign a shortcut, swap an existing one or clear it. Two nulls clear all five. */
  | { type: 'assign_quick'; itemId: ItemId | null; slot: number | null; from?: Container; index?: number }
  | { type: 'use_quick'; itemId: ItemId; slot: number }
  | { type: 'move_quick'; itemId: ItemId; slot: number; to: Container | number }
  | { type: 'set_sail'; raised: boolean }
  | { type: 'claim_rewards' }
  | { type: 'set_difficulty'; difficulty: Difficulty }
  /** Mark a spot on the map for the crew, or take a ping down: this player's or a crewmate's (`src/sim/pings.ts`). */
  | { type: 'ping'; x: number; z: number }
  | { type: 'clear_ping'; playerId: PlayerId }
  /** Keep a recipe on this player's own screen (`pinned` true) or take it down (`src/sim/pins.ts`). */
  | { type: 'pin_recipe'; recipeId: RecipeId; pinned: boolean }
  /** Keep a canoe piece (an attachment or a hull tier) on the whole crew's screens, or take it down. */
  | { type: 'pin_build'; piece: AttachmentId | HullTierId; pinned: boolean }
  /** Lift the beached canoe to carry it over land, or take hold of it while a crewmate carries (`src/sim/portage.ts`). */
  | { type: 'portage_lift' }
  /** The leader sets the carried canoe down where it is; anyone else holding it lets go. */
  | { type: 'portage_set_down' };

export type FailureReason =
  | 'unknown_id'
  | 'recipe_locked'
  | 'missing_requirements'
  | 'inventory_full'
  | 'hull_at_maximum'
  | 'already_built'
  | 'finish_locked'
  | 'canoe_not_beached'
  | 'not_at_canoe'
  | 'not_aboard'
  | 'already_aboard'
  | 'no_shore_in_reach'
  | 'item_not_held'
  | 'already_full'
  | 'not_edible'
  | 'not_drinkable'
  | 'no_water_in_reach'
  | 'no_bed_in_reach'
  | 'not_tired'
  | 'too_tired'
  | 'nothing_in_reach'
  | 'npc_out_of_reach'
  | 'no_dialogue_open'
  | 'invalid_option'
  | 'in_dialogue'
  | 'quest_not_available'
  | 'quest_not_ready'
  | 'tool_not_owned'
  /** A drop refused: a tool, a key item, or a stack an open quest of the crew's still asks for. */
  | 'tool_kept'
  | 'key_item_kept'
  | 'quest_needs_item'
  /** A drop asked back that is back already or was never made, and one whose few seconds are over. */
  | 'nothing_to_take_back'
  | 'take_back_too_late'
  /** A give refused (`src/sim/give.ts`): to yourself, to nobody, to one who is away or too far or has no room, a tool or a key item, a stack that is smaller than it was. */
  | 'give_to_self'
  | 'no_such_crewmate'
  | 'crewmate_away'
  | 'crewmate_too_far'
  | 'crewmate_bag_full'
  | 'tool_is_shared'
  | 'key_item_is_shared'
  | 'stack_changed'
  | 'nothing_to_claim'
  /** The command was sent for a player who is away. */
  | 'player_away'
  | 'invalid_amount'
  /** A player's card already follows three quests. */
  | 'tracking_full'
  /** A ping off the round chart, and a ping within a second of this player's last. */
  | 'off_the_map'
  | 'ping_too_soon'
  /** The crew's vote on a canoe build (`src/sim/vote.ts`): a second ask while one is open, an answer with none open, the asker's own answer. */
  | 'vote_open'
  | 'no_vote_open'
  | 'own_vote'
  /** The portage (`src/sim/portage.ts`): someone sits in the canoe, the canoe is carried (no boarding it), the hands are on the canoe, nothing is held. */
  | 'crew_aboard'
  | 'canoe_carried'
  | 'hands_full'
  | 'not_carrying';

/**
 * What a failed command still needs. The UI turns this into
 * "needs hammer" or "needs 3 more plank".
 */
export interface Missing {
  /** The missing driftwood stands for any eligible handle wood. */
  handleWood?: true;
  /** Items short, with the count still needed. */
  items: ItemAmount[];
  tools: ToolId[];
  station: StationId | null;
  /** Hull tier required, when the hull is too small. */
  hullTier: number | null;
  attachments: AttachmentId[];
  flag: FlagId | null;
}

export interface CommandSuccess {
  ok: true;
  /** Items the command put in the player's hands, if any. */
  gained: ItemAmount[];
  /** Items the command used up, if any. */
  spent: ItemAmount[];
}

export interface CommandFailure {
  ok: false;
  reason: FailureReason;
  missing: Missing | null;
}

export type CommandResult = CommandSuccess | CommandFailure;

// --- Events -----------------------------------------------------------------

export type FailCause = 'capsized' | 'exhausted';

/**
 * Things that happened, for sounds, toasts and effects. An event one player
 * caused or suffered carries their `playerId`; an event about the canoe, the
 * quests or the world carries none and is for the whole crew.
 */
export type GameEvent = GameEventBody & { playerId?: PlayerId };

type GameEventBody =
  /** `dropId`: the gain is this player's drop of that number, taken back. `givenBy`: the crewmate who handed it over (`src/sim/give.ts`). */
  | { type: 'item_gained'; itemId: ItemId; count: number; container: Container | 'belt' | 'key_items'; dropId?: number; givenBy?: PlayerId }
  /** `dropId`: the player dropped it by hand, and may take that drop back for a few seconds (`src/sim/takeback.ts`). `givenTo`: nothing was lost, it went to that crewmate. */
  | { type: 'item_lost'; itemId: ItemId; count: number; dropId?: number; givenTo?: PlayerId }
  | { type: 'item_left_behind'; nodeId: NodeId; itemId: ItemId; count: number }
  | { type: 'crafted'; recipeId: RecipeId; count: number; produced?: number }
  | { type: 'camp_changed'; action: 'build' | 'pack' | 'unpack'; stations: CampStation[] }
  | { type: 'finish_earned'; finish: FinishId }
  | { type: 'pilot_read'; page: PilotPage }
  | { type: 'canoe_painted'; finish: FinishId }
  | { type: 'bell_rung' }
  | { type: 'ate'; itemId: ItemId }
  | { type: 'drank'; itemId: ItemId }
  | { type: 'harvest_started'; nodeId: NodeId; actionIndex?: number }
  | { type: 'harvest_blocked'; nodeId: NodeId; missing: Missing }
  | { type: 'node_depleted'; nodeId: NodeId }
  | { type: 'bottle_found'; bottleId: BottleId }
  | { type: 'cache_hauled'; nodeId: NodeId }
  | { type: 'quest_started'; questId: QuestId }
  | { type: 'quest_advanced'; questId: QuestId; tinkSignal?: true; objectiveIndex: number; progress: number; required: number }
  | { type: 'quest_ready'; questId: QuestId }
  | { type: 'quest_completed'; questId: QuestId }
  /** `builtBy`: the player who built it. The event is still the whole crew's (no `playerId`): each screen shows the piece (`client/builtview.ts`). */
  | { type: 'hull_upgraded'; tier: number; builtBy?: PlayerId }
  | { type: 'attachment_built'; attachmentId: AttachmentId; builtBy?: PlayerId }
  | { type: 'weather_changed'; kind: WeatherKind }
  | { type: 'storm_warning'; secondsUntilStorm: number }
  | { type: 'rough_water'; roughness: number; stability: number }
  | { type: 'swamping_warning'; waterLevel: number }
  | { type: 'capsized' }
  | { type: 'exhausted' }
  | { type: 'washed_ashore'; cause: FailCause; islandId: IslandId | null; lost: ItemAmount[] }
  | { type: 'canoe_beached'; islandId: IslandId | null }
  | { type: 'canoe_launched' }
  /** The portage (`src/sim/portage.ts`): this player lifted the canoe, took hold of it, let go of it, or set it down (`afloat`: at a shore, it floats). */
  | { type: 'portage_lifted' }
  | { type: 'portage_held' }
  | { type: 'portage_let_go' }
  | { type: 'portage_set_down'; afloat: boolean }
  | { type: 'boarded' }
  | { type: 'landed'; islandId: IslandId | null }
  | { type: 'slept'; hours: number; islandId: IslandId | null }
  | { type: 'region_entered'; regionId: RegionId }
  | { type: 'island_discovered'; islandId: IslandId }
  /** The crew got to a place for the first time (`sim/places.ts`). Crew-wide: it carries no `playerId`. */
  | { type: 'place_reached'; placeId: string }
  | { type: 'fog_turned_back' }
  | { type: 'meter_low'; meter: 'hunger' | 'thirst' | 'energy' }
  | { type: 'dialogue_opened'; npcId: NpcId }
  | { type: 'dialogue_closed'; npcId: NpcId }
  /** A line of a talk: the survivor's page, or, with `optionIndex` (into the page's own `options`), this player's answer on it. */
  | { type: 'spoken'; npcId: NpcId; nodeId: string; optionIndex?: number }
  | { type: 'lantern_toggled'; lit: boolean }
  | { type: 'sail_changed'; raised: boolean }
  | { type: 'line_trailed'; out: boolean }
  | { type: 'paddle_found' }
  | { type: 'rain_collected' }
  | { type: 'fish_caught' }
  | { type: 'planter_harvested' }
  | { type: 'rewards_pending' }
  | { type: 'autosave_requested'; reason: 'landing' | 'sleeping' | 'carry' }
  | { type: 'game_completed' }
  /** Tom told you what happened: the first time `tom_found` is set (`sim/commands.ts`). */
  | { type: 'tom_met' }
  /** The bush plane is over Dad's lit fire, once, low (`sim/lastact.ts`): the moment it answers. */
  | { type: 'plane_passed' }
  /** `who` marked a spot on the map for the crew (`sim/pings.ts`). Crew-wide: it carries no `playerId`. */
  | { type: 'spot_marked'; who: PlayerId }
  /** The crew's vote on a canoe build ended without the piece (`sim/vote.ts`). Crew-wide: it carries no `playerId`. */
  | VoteEnded
  /** The crew changed: `who` joined, went away or came back. Crew-wide: it carries no `playerId`. */
  | { type: 'crew_changed'; who: PlayerId; change: 'joined' | 'away' | 'back' };

export type GameEventType = GameEvent['type'];
