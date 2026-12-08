/**
 * The bench: verbs that take the running game to any moment, and read it back. `window.__bench` in a page opened
 * with `?bench=1` (`index.ts`), `e2e/bench.mjs` from the command line, and the unit tests with a fake world view.
 *
 * Every verb returns plain JSON and waits until the world has settled (`host.waitFrames`). A verb changes the game
 * the way play does wherever the game has a way: the rules' commands, the session's intents, the bot. Where it
 * sets a thing by hand (the clock, the weather, the canoe's pieces), the game's own staging code does it the same
 * way for its staged pictures (`client/debug/staging.ts`), and `state()` shows the result.
 */
import { BOT_SEED } from '../bot/bot.ts';
import {
  ATTACHMENTS, ATTACHMENT_IDS, BOTTLE_IDS, CHARACTER_IDS, ISLANDS_BY_ID, ITEMS, ITEM_IDS, NODES, NPC_IDS, PLACES_BY_ID,
  QUESTS, REGION_IDS, STATIONS, TOOL_IDS, TUNING, WEATHER_KINDS, isStackable,
} from '../data/index.ts';
import type { AttachmentId, CharacterId, IslandId, ItemId, NpcId, QuestId, RegionId, StationId, ToolId, WeatherKind } from '../data/index.ts';
import { COUNTRY } from '../data/country.ts';
import { freeSpotNear, setPlayerCharacter, terrainHeight } from '../sim/index.ts';
import type { GameState } from '../sim/index.ts';
import { placeAt, placeNear } from '../sim/country.ts';
import { putDown } from '../sim/portage.ts';
import { grantItems } from '../sim/inventory.ts';
import { updateQuests } from '../sim/quests.ts';
import type { App } from '../client/app.ts';
import type { CameraPose } from '../client/camera.ts';
import { SETTINGS_TABS } from '../client/panels.ts';
import type { OpenablePanelId, SettingsTabId } from '../client/contracts.ts';
import { alongTrail, carryAt } from '../client/debug/portagestage.ts';
import { beachAt, floatAt, gameAfterQuest, placeSight, setClock, setWeather, standAtPlace, teleport } from '../client/debug/staging.ts';
import { toastForEvent } from '../client/viewmodels/toasts.ts';
import { openWater } from '../client/debug/waters.ts';
import { stageVote } from '../client/debug/votestage.ts';
import { populate } from '../look/animals/habits.ts';
import type { Habit } from '../look/animals/habits.ts';
import { carryIds, list, placeIds, screenIds } from './catalog.ts';
import { buildPiece, handOver, jumpToQuest, playBot, questStep, setDownThing, settleRules, standAtNode, standBy, toCanoe, upgradeHull, waterNear } from './play.ts';
import { placeableFor } from '../data/stations.ts';
import { SCENES } from './scenes.ts';
import { readState } from './state.ts';
import type { AnimalSeen } from './state.ts';

/** What the world view offers the bench, when it is the real one: all optional, a fake has none. */
export interface BenchLook {
  sync(...parts: unknown[]): void;
  render(camera: CameraPose): void;
  settle?(): void;
  renderStats?(): { drawCalls: number; triangles: number };
}

export interface BenchHost {
  app: App;
  look?: BenchLook | null;
  /** Let this many frames be drawn (the browser's own frames, or `app.frame` in a test). */
  waitFrames(count: number): Promise<void>;
  /** Show or hide the interface layer. */
  setHudShown?(shown: boolean): void;
  /** The look's animals: the drawn ones, and their calm switch. */
  animals?(): { seen: AnimalSeen[]; setCalm(calm: boolean): void } | null;
  /** Wait for the graphics card to finish the frame (`gl.finish`), for an honest drawing time. */
  finishDrawing?(): void;
  /** Console errors and page errors seen since the page opened. */
  errors: string[];
  /** A clock in milliseconds. */
  now?(): number;
}

/** The player's meters the bench can set: the game has these three and no health. */
const METER_KEYS = ['hunger', 'thirst', 'energy'] as const;

type CameraMode = 'play' | 'orbit' | 'top' | 'free';

/**
 * A stand `metres` from `point` with a camera's room behind it: the side toward `shore` first, then round the point.
 * A side is refused where the ground 3 to 7 m behind the stand rises more than 1.5 m over it (the camera behind the
 * figure would sit in the slope or against a wall), or where the stand is water.
 */
/** True when the ground 3 to 7 m behind a figure (facing `heading`) rises no more than 1.5 m over its feet. */
function cameraRoom(stand: { x: number; z: number }, heading: number): boolean {
  const height = terrainHeight(stand.x, stand.z);
  const back = { x: -Math.sin(heading), z: Math.cos(heading) };
  const side = { x: -back.z, z: back.x };
  for (const behind of [3, 5, 7]) {
    for (const across of [-2, 0, 2]) {
      if (terrainHeight(stand.x + back.x * behind + side.x * across, stand.z + back.z * behind + side.z * across) - height > 1.5) return false;
    }
  }
  return true;
}

function clearStand(point: { x: number; z: number }, shore: { x: number; z: number }, metres = 9): { x: number; z: number; turned: boolean } {
  const toShore = Math.atan2(shore.x - point.x, -(shore.z - point.z));
  let first: { x: number; z: number } | null = null;
  for (let index = 0; index < 16; index += 1) {
    const bearing = toShore + (index % 2 === 1 ? 1 : -1) * Math.ceil(index / 2) * (Math.PI / 8);
    const want = { x: point.x + Math.sin(bearing) * metres, z: point.z - Math.cos(bearing) * metres };
    const stand = freeSpotNear(want.x, want.z, 6) ?? want;
    first ??= stand;
    const height = terrainHeight(stand.x, stand.z);
    if (height < 0.2) continue;
    if (cameraRoom(stand, Math.atan2(point.x - stand.x, -(point.z - stand.z)))) return { ...stand, turned: index > 0 };
  }
  return { ...(first ?? point), turned: false };
}

interface FrameSample { rules: number; drawing: number; interface: number; total: number; drawCalls: number; triangles: number }

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/** A bearing word or radians. 0 is north, pi/2 east. */
function headingOf(facing: unknown, fallback: number): number {
  if (typeof facing === 'number' && Number.isFinite(facing)) return facing;
  const words: Record<string, number> = { n: 0, ne: Math.PI / 4, e: Math.PI / 2, se: (3 * Math.PI) / 4, s: Math.PI, sw: (5 * Math.PI) / 4, w: (3 * Math.PI) / 2, nw: (7 * Math.PI) / 4 };
  const word = typeof facing === 'string' ? facing.toLowerCase().replace(/^north/, 'n').replace(/^south/, 's').replace(/east$/, 'e').replace(/west$/, 'w') : '';
  return words[word] ?? fallback;
}

export class Bench {
  readonly host: BenchHost;
  seed = BOT_SEED;
  private held = false;
  private hudShown = true;
  private cameraMode: CameraMode = 'play';
  private freePose: CameraPose | null = null;
  private topHeight = 160;
  private lastJump: string[] | null = null;
  private readonly messages: { clock: string; text: string; tone: string }[] = [];
  private readonly samples: FrameSample[] = [];
  private current: FrameSample = { rules: 0, drawing: 0, interface: 0, total: 0, drawCalls: 0, triangles: 0 };
  private habits: Habit[] | null = null;

  constructor(host: BenchHost) {
    this.host = host;
    this.listen();
  }

  private get app(): App {
    return this.host.app;
  }

  private now(): number {
    return this.host.now?.() ?? Date.now();
  }

  // --- Wiring ------------------------------------------------------------------------------------------------------

  /** Hear the game's notes, time each part of a frame, and hold the free camera's pose. On this instance only. */
  private listen(): void {
    const app = this.app;
    const toasts = app.toasts;
    const add = toasts.add.bind(toasts);
    toasts.add = (input) => {
      const game = app.session.game;
      const hour = game ? ((game.time % TUNING.time.daySeconds) / TUNING.time.hourSeconds) : 0;
      const clock = `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`;
      this.messages.push({ clock, text: input.text, tone: input.tone });
      if (this.messages.length > 60) this.messages.splice(0, this.messages.length - 60);
      add(input);
    };
    const session = app.session;
    const advance = session.advance.bind(session);
    session.advance = (frameSeconds, cameraYaw) => {
      const from = this.now();
      const events = advance(frameSeconds, cameraYaw);
      this.current = { rules: this.now() - from, drawing: 0, interface: 0, total: 0, drawCalls: 0, triangles: 0 };
      return events;
    };
    const look = this.host.look;
    if (look) {
      const sync = look.sync.bind(look);
      look.sync = (...parts: unknown[]) => {
        const from = this.now();
        sync(...parts);
        this.current.drawing += this.now() - from;
      };
      const render = look.render.bind(look);
      look.render = (pose: CameraPose) => {
        const from = this.now();
        render(this.poseFor(pose));
        if (this.timing) this.host.finishDrawing?.();
        this.current.drawing += this.now() - from;
        const stats = look.renderStats?.();
        this.current.drawCalls = stats?.drawCalls ?? 0;
        this.current.triangles = stats?.triangles ?? 0;
      };
    }
    const gameInterface = (app as unknown as { gameInterface: { update(model: unknown): void } }).gameInterface;
    const update = gameInterface.update.bind(gameInterface);
    gameInterface.update = (model) => {
      const from = this.now();
      update(model);
      this.current.interface = this.now() - from;
      this.current.total = this.current.rules + this.current.drawing + this.current.interface;
      if (this.timing) this.samples.push({ ...this.current });
    };
  }

  private timing = false;

  /** The pose the look draws: the game's, or the bench's own camera. */
  private poseFor(pose: CameraPose): CameraPose {
    if (this.cameraMode === 'free' && this.freePose) return this.freePose;
    if (this.cameraMode === 'top') {
      const game = this.app.session.game;
      const at = game?.players[0].position ?? pose.target;
      return { position: { x: at.x, y: at.y + this.topHeight, z: at.z + 0.01 }, target: { x: at.x, y: at.y, z: at.z }, fieldOfView: pose.fieldOfView };
    }
    return pose;
  }

  /** The pose the picture is drawn from: the game's camera, or the bench's top or free camera over it. */
  private shownPose(): CameraPose | null {
    return this.app.lastPose ? this.poseFor(this.app.lastPose) : null;
  }

  /** Let the world settle: the look draws a few frames, the camera lands. */
  private async settle(frames = 4): Promise<void> {
    await this.host.waitFrames(frames);
  }

  /** The game being played, or a new one at the start of the story. Never a save: the bench plays in a sandbox. */
  private game(): GameState {
    const session = this.app.session;
    if (!session.game) this.adopt(gameAfterQuest(this.seed, null));
    return session.game!;
  }

  /** Put a state in play, keeping the bench's hold, the player's look and the camera behind them. */
  private adopt(state: GameState): void {
    const session = this.app.session;
    const character = session.game?.players[0]?.character;
    if (character && !state.players[0].character) setPlayerCharacter(state, state.players[0].id, character);
    session.adoptGame(state);
    session.frozen = this.held;
    this.snapCamera();
  }

  private snapCamera(): void {
    (this.app as unknown as { snapCamera: boolean }).snapCamera = true;
  }

  /** After a verb moved the player: the camera snaps, the frozen game draws once, the look lands on the weather. */
  private async moved(): Promise<void> {
    this.snapCamera();
    this.host.look?.settle?.();
    this.app.frame(0);
    if (this.cameraMode === 'orbit' && this.orbit) this.app.camera.setOrbit(this.orbitFor(this.orbit));
    await this.settle();
  }

  private orbit: { yaw?: number; pitch?: number; distance?: number } | null = null;

  private orbitFor(orbit: { yaw?: number; pitch?: number; distance?: number }): { yaw?: number; pitch?: number; distance?: number } {
    const game = this.app.session.game;
    const heading = game ? (game.players[0].mode === 'canoe' ? game.canoe.heading : game.players[0].heading) : 0;
    return { ...orbit, ...(orbit.yaw === undefined ? {} : { yaw: heading + orbit.yaw }) };
  }

  /** A rules change: let the rules look round once, with the hold kept. */
  private ruled(state: GameState): void {
    updateQuests(state);
  }

  // --- Reading ------------------------------------------------------------------------------------------------------

  list(): ReturnType<typeof list> {
    return list();
  }

  state(): Record<string, unknown> {
    const animals = this.host.animals?.() ?? null;
    return readState(this.app, {
      messages: this.messages, errors: this.host.errors, animals: animals?.seen ?? [], hudShown: this.hudShown, held: this.held,
      camera: { mode: this.cameraMode, position: this.shownPose()?.position ?? null, target: this.shownPose()?.target ?? null },
      seed: this.seed, lastJump: this.lastJump,
    });
  }

  /** What a frame costs: the median and the slowest of `frames` frames, in milliseconds, split by part. */
  async frame(options: { frames?: number } = {}): Promise<Record<string, unknown>> {
    const frames = clamp(Math.round(options.frames ?? 30), 1, 600);
    this.samples.length = 0;
    this.timing = true;
    try {
      await this.host.waitFrames(frames);
    } finally {
      this.timing = false;
    }
    const taken = this.samples.splice(0);
    const median = (pick: (sample: FrameSample) => number): number => {
      const values = taken.map(pick).sort((first, second) => first - second);
      return values.length ? Math.round(values[Math.floor(values.length / 2)] * 100) / 100 : 0;
    };
    const slowest = (pick: (sample: FrameSample) => number): number => Math.round(Math.max(0, ...taken.map(pick)) * 100) / 100;
    return {
      frames: taken.length,
      milliseconds: {
        rules: median((sample) => sample.rules), drawing: median((sample) => sample.drawing), interface: median((sample) => sample.interface), total: median((sample) => sample.total),
      },
      slowest: { rules: slowest((sample) => sample.rules), drawing: slowest((sample) => sample.drawing), interface: slowest((sample) => sample.interface), total: slowest((sample) => sample.total) },
      drawCalls: median((sample) => sample.drawCalls),
      triangles: median((sample) => sample.triangles),
      note: this.host.finishDrawing ? 'drawing waits for the graphics card (gl.finish) on each timed frame' : 'drawing is the script\'s time only',
    };
  }

  // --- Where and when ------------------------------------------------------------------------------------------------

  /**
   * Go to a place: an island id (`home_knoll`), a landmark place (`landmark:orchard_hill:farmhouse`), a survivor
   * (`odile`), a lake (`lake:shallows` for a region's open water, `lake:c-foot` for a water of the lake data), a
   * jar or node id, `forest`, a carry (`c-p1`: the canoe on the shoulders, `along` 0 to 1 of the trail, 0.5 by
   * default; `carry: false` stands there on foot), or a point `{x, z}`. Options: `onWater` (afloat at the nearest
   * water), `facing`.
   */
  async goto(target: string | { x: number; z: number }, options: { onWater?: boolean; facing?: number | string; along?: number; carry?: boolean } = {}): Promise<Record<string, unknown>> {
    const state = this.game();
    const lead = state.players[0];
    if (state.canoe.portagedBy.length > 0 && !putDown(state)) {
      // The rules found no ground to set it on here: the carriers let go where they stand.
      state.canoe.portagedBy = [];
      for (const player of state.players) if (player.mode === 'portage') player.mode = 'foot';
    }
    let how: string;
    if (typeof target === 'object' && target !== null) {
      this.gotoPoint(state, target.x, target.z, options);
      how = `point ${Math.round(target.x)}, ${Math.round(target.z)}`;
    } else if (typeof target === 'string' && target in ISLANDS_BY_ID) {
      if (options.onWater) {
        const shore = ISLANDS_BY_ID[target as IslandId].approach;
        const water = waterNear(shore.x, shore.z, 6) ?? { x: shore.x, z: shore.z, heading: 0 };
        floatAt(state, water.x, water.z, headingOf(options.facing, Math.atan2(ISLANDS_BY_ID[target as IslandId].center.x - water.x, -(ISLANDS_BY_ID[target as IslandId].center.z - water.z))));
        how = `afloat off ${ISLANDS_BY_ID[target as IslandId].name}`;
      } else {
        standAtPlace(state, target as IslandId);
        let turned = false;
        if (!cameraRoom(lead.position, lead.heading)) {
          // The ground behind the figure rises into the camera (a quarry's wall, a bank): stand on a side with room.
          const sight = placeSight(target as IslandId);
          const stand = clearStand(sight, ISLANDS_BY_ID[target as IslandId].approach, 8);
          teleport(state, placeAt(stand.x, stand.z) ?? (target as IslandId), stand.x, stand.z);
          lead.heading = Math.atan2(sight.x - stand.x, -(sight.z - stand.z));
          turned = true;
        }
        if (options.facing !== undefined) lead.heading = headingOf(options.facing, lead.heading);
        how = `on foot at ${ISLANDS_BY_ID[target as IslandId].name}, 8 m from its camp, facing it${turned ? ', from the side whose ground leaves the camera clear' : ''}`;
      }
    } else if (typeof target === 'string' && target in PLACES_BY_ID) {
      const place = PLACES_BY_ID[target];
      const point = place.points[0] ?? ISLANDS_BY_ID[place.islandId].center;
      beachAt(state, place.islandId);
      const stand = clearStand(point, ISLANDS_BY_ID[place.islandId].approach);
      teleport(state, placeAt(stand.x, stand.z) ?? place.islandId, stand.x, stand.z);
      lead.heading = headingOf(options.facing, Math.atan2(point.x - stand.x, -(point.z - stand.z)));
      how = `on foot 9 m from ${place.name}, facing it${stand.turned ? ', from the side whose ground leaves the camera clear' : ''}`;
    } else if (typeof target === 'string' && (NPC_IDS as string[]).includes(target)) {
      standBy(state, target as NpcId);
      how = `beside ${target}`;
    } else if (typeof target === 'string' && target.startsWith('lake:')) {
      const name = target.slice('lake:'.length);
      if ((REGION_IDS as string[]).includes(name)) {
        const water = openWater(name as RegionId);
        floatAt(state, water.x, water.z, headingOf(options.facing, water.heading));
        how = `afloat on open water of ${name}, bow down its longest run`;
      } else {
        const water = COUNTRY.waters.find((entry) => entry.id === name);
        if (!water) throw new Error(`no lake ${name}: lake:<region id> or lake:<water id> (list().lakes)`);
        const [ax, az, , bx, bz] = water.pieces[0];
        const middle = waterNear((ax + bx) / 2, (az + bz) / 2, 2) ?? { x: ax, z: az, heading: 0 };
        floatAt(state, middle.x, middle.z, headingOf(options.facing, middle.heading));
        how = `afloat on water ${name}`;
      }
    } else if (typeof target === 'string' && carryIds().includes(target)) {
      const link = COUNTRY.links.find((entry) => entry.id === target);
      if (!link || link.kind !== 'portage') throw new Error(`goto: ${target} is no carry`);
      const share = clamp(Number(options.along ?? 0.5), 0, 1);
      const along = alongTrail(link.path, share);
      this.gotoPoint(state, along.x, along.z, { facing: options.facing ?? along.heading });
      if (options.carry === false) how = `on foot on the carry ${target} (${link.from} to ${link.to}), ${Math.round(share * 100)}% of the way`;
      else {
        // The canoe is set down on the trail by hand (as the portage stage does), then lifted the way a player lifts
        // it, by the rules' own `portage_lift`, so the carry is the rules' and holds while the game runs.
        carryAt(state, along);
        state.canoe.portagedBy = [];
        state.canoe.beached = true;
        lead.mode = 'foot';
        lead.position = { x: along.x, y: terrainHeight(along.x, along.z), z: along.z };
        lead.heading = along.heading;
        lead.energy = Math.max(lead.energy, TUNING.survival.minimumEnergyToExert + 1);
        const lifted = this.app.session.dispatch({ type: 'portage_lift' }, true) as { ok?: boolean; reason?: string } | undefined;
        if (state.canoe.portagedBy.length === 0) throw new Error(`goto ${target}: the rules would not lift the canoe there (${JSON.stringify(lifted)})`);
        how = `carrying the canoe over ${target} (${link.from} to ${link.to}), ${Math.round(share * 100)}% of the way`;
      }
    } else if (target === 'forest') {
      const trail = COUNTRY.links.find((link) => link.kind === 'portage');
      const along = trail && trail.kind === 'portage' ? alongTrail(trail.path, 0.45) : { x: 0, z: 0, heading: 0 };
      const side = along.heading + Math.PI / 2;
      const want = { x: along.x + Math.sin(side) * 18, z: along.z - Math.cos(side) * 18 };
      this.gotoPoint(state, want.x, want.z, { facing: options.facing ?? along.heading });
      how = 'on foot in the bush 18 m beside the first portage trail';
    } else if (typeof target === 'string' && NODES.some((node) => node.id === target)) {
      standAtNode(state, NODES.find((node) => node.id === target)!);
      how = `beside ${target}`;
    } else {
      throw new Error(`goto: no place "${String(target)}". Places: list().places; also lake:<id>, a survivor, a node id, forest, {x, z}`);
    }
    settleRules(state, 0.05);
    await this.moved();
    return { ok: true, how, where: (this.state() as { summary: string }).summary };
  }

  private gotoPoint(state: GameState, x: number, z: number, options: { onWater?: boolean; facing?: number | string }): void {
    const heading = headingOf(options.facing, state.players[0].heading);
    if (options.onWater || terrainHeight(x, z) < 0) {
      const water = terrainHeight(x, z) < -0.6 ? { x, z } : waterNear(x, z, 2) ?? { x, z };
      floatAt(state, water.x, water.z, heading);
      return;
    }
    const placeId = placeAt(x, z) ?? placeNear(x, z);
    beachAt(state, placeId);
    const stand = freeSpotNear(x, z, 4) ?? { x, z };
    teleport(state, placeAt(stand.x, stand.z) ?? placeId, stand.x, stand.z);
    state.players[0].heading = heading;
  }

  /** Set the clock to an hour of the same day, 0 to 24 (13.5 is half past one). */
  async time(hour: number): Promise<Record<string, unknown>> {
    if (!Number.isFinite(hour) || hour < 0 || hour > 24) throw new Error('time: an hour from 0 to 24');
    setClock(this.game(), hour % 24);
    await this.moved();
    return { ok: true, clock: (this.state() as { time: unknown }).time };
  }

  /**
   * Set the weather, as the staged storm does (`setWeather`), held for an hour of game so a picture is not cut by the
   * next change. A storm before the outrigger is a storm the dice would not roll: `state()` says what is set.
   */
  async weather(kind: WeatherKind): Promise<Record<string, unknown>> {
    if (!WEATHER_KINDS.includes(kind)) throw new Error(`weather: one of ${WEATHER_KINDS.join(', ')}`);
    const state = this.game();
    setWeather(state, kind);
    state.weather.secondsRemaining = 3600;
    state.weather.nextKind = kind;
    await this.moved();
    return { ok: true, weather: kind };
  }

  // --- The pack, the meters, the canoe ---------------------------------------------------------------------------

  /** Give items the way a find does (`grantItems`): tools to the belt, key items to the crew, the rest into the pack. */
  async give(itemId: ItemId, count = 1): Promise<Record<string, unknown>> {
    if (!(itemId in ITEMS)) throw new Error(`give: no item ${itemId} (list().items)`);
    const state = this.game();
    const left = grantItems(state, state.players[0], [{ itemId, count: Math.max(1, Math.round(count)) }]);
    this.ruled(state);
    await this.settle(2);
    return { ok: left.length === 0, given: itemId, count, didNotFit: left };
  }

  /** One of every item, as far as the pack and the cargo hold. What did not fit is listed. */
  async giveAll(): Promise<Record<string, unknown>> {
    const state = this.game();
    const left = grantItems(state, state.players[0], ITEM_IDS.map((itemId) => ({ itemId, count: 1 })));
    this.ruled(state);
    await this.settle(2);
    return { ok: true, items: ITEM_IDS.length, didNotFit: left.map((stack) => stack.itemId) };
  }

  /** Empty the backpack (and the cargo with `{cargo: true}`). Tools and key items are the crew's and stay. */
  async clearPack(options: { cargo?: boolean } = {}): Promise<Record<string, unknown>> {
    const state = this.game();
    state.players[0].backpack = [];
    if (options.cargo) state.canoe.cargo = [];
    this.ruled(state);
    await this.settle(2);
    return { ok: true };
  }

  /** Set hunger, thirst and energy, 0 to 100. Any other key, or a value that is no number, is refused: nothing is set. */
  async meters(values: { hunger?: number; thirst?: number; energy?: number }): Promise<Record<string, unknown>> {
    if (typeof values !== 'object' || values === null || Array.isArray(values)) throw new Error(`meters: an object of ${METER_KEYS.join(', ')}, 0 to 100`);
    const unknown = Object.keys(values).filter((key) => !(METER_KEYS as readonly string[]).includes(key));
    if (unknown.length > 0) throw new Error(`meters: no meter ${unknown.join(', ')}. The game's meters: ${METER_KEYS.join(', ')}`);
    const notNumbers = METER_KEYS.filter((key) => values[key] !== undefined && !Number.isFinite(Number(values[key])));
    if (notNumbers.length > 0) throw new Error(`meters: ${notNumbers.join(', ')} must be a number from 0 to 100`);
    const lead = this.game().players[0];
    for (const key of METER_KEYS) if (values[key] !== undefined) lead[key] = clamp(Number(values[key]), 0, 100);
    await this.settle(2);
    return { ok: true, hunger: lead.hunger, thirst: lead.thirst, energy: lead.energy };
  }

  /**
   * Set the canoe: `hull` (tier 0 to 3, built up through `upgrade_hull`, or set down by hand), `parts` (attachment ids:
   * each built through `build_attachment` with its cost handed over; the rest taken off), `water` (0 to 100), `sail`,
   * `lantern` (the rules' own commands).
   */
  async canoe(options: { hull?: number; parts?: AttachmentId[] | 'all'; water?: number; sail?: boolean; lantern?: boolean }): Promise<Record<string, unknown>> {
    const state = this.game();
    const how: string[] = [];
    if (options.hull !== undefined) {
      const tier = clamp(Math.round(options.hull), 0, 3);
      if (tier > state.canoe.hullTier) upgradeHull(state, tier, how);
      else if (tier < state.canoe.hullTier) {
        state.canoe.hullTier = tier;
        state.canoe.attachments = state.canoe.attachments.filter((id) => ATTACHMENTS[id].minimumHullTier <= tier);
        how.push(`hull set down to tier ${tier} by hand`);
      }
    }
    if (options.parts !== undefined) {
      const wanted = options.parts === 'all' ? [...ATTACHMENT_IDS] : options.parts;
      for (const id of wanted) if (!(id in ATTACHMENTS)) throw new Error(`canoe: no part ${id} (list().canoeParts)`);
      const keep = state.canoe.attachments.filter((id) => wanted.includes(id));
      if (keep.length !== state.canoe.attachments.length) how.push(`took off ${state.canoe.attachments.filter((id) => !wanted.includes(id)).join(', ')}`);
      state.canoe.attachments = keep;
      for (const id of wanted) buildPiece(state, id, how);
    }
    if (options.water !== undefined) state.canoe.waterLevel = clamp(options.water, 0, 100);
    if (options.sail !== undefined && state.canoe.sailRaised !== options.sail) this.app.session.dispatch({ type: 'set_sail', raised: options.sail }, true);
    if (options.lantern !== undefined && state.canoe.lanternLit !== options.lantern) this.app.session.dispatch({ type: 'toggle_lantern' }, true);
    this.ruled(state);
    await this.moved();
    return { ok: true, how, hull: state.canoe.hullTier, parts: [...state.canoe.attachments], sail: state.canoe.sailRaised, lantern: state.canoe.lanternLit };
  }

  /** Who the player is drawn as: one of the cast (list().characters). */
  async character(who: CharacterId): Promise<Record<string, unknown>> {
    if (!CHARACTER_IDS.includes(who)) throw new Error(`character: one of ${CHARACTER_IDS.join(', ')}`);
    const state = this.game();
    setPlayerCharacter(state, state.players[0].id, who);
    await this.settle(2);
    return { ok: true, character: who };
  }

  /** Hold a tool in the hand (list().tools) the way the tool belt does (`select_tool`); given first if not owned. `none` empties the hand. */
  async hold(tool: ToolId | 'none'): Promise<Record<string, unknown>> {
    const state = this.game();
    const lead = state.players[0];
    let given = false;
    if (tool !== 'none') {
      if (!TOOL_IDS.includes(tool)) throw new Error(`hold: one of ${TOOL_IDS.join(', ')} or none`);
      if (!state.tools.includes(tool)) {
        grantItems(state, lead, [{ itemId: tool, count: 1 }]);
        given = true;
      }
    }
    this.app.session.dispatch({ type: 'select_tool', toolId: tool === 'none' ? null : tool }, true);
    await this.moved();
    return { ok: lead.selectedTool === (tool === 'none' ? null : tool), holding: lead.selectedTool, given };
  }

  // --- The story ----------------------------------------------------------------------------------------------------

  /** Put the story at a quest's step the way play gets there (`play.ts`): 0 given, n done. A step left out: done. */
  async quest(questId: QuestId, at?: number): Promise<Record<string, unknown>> {
    const definition = QUESTS[questId];
    if (!definition) throw new Error(`quest: no quest ${questId} (list().quests)`);
    const wanted = at ?? definition.objectives.length;
    const jump = jumpToQuest(questId, wanted, this.seed);
    this.adopt(jump.state);
    this.lastJump = jump.how;
    // At the moment it is given, play shows the game's own note for it ("New quest: ..."); the jump drained that
    // event, so the note is raised here from the same event and the same words. A quest that starts hidden with the
    // game (`hiddenUntilProgress`) is given unseen: no note.
    if (wanted === 0 && questStep(jump.state, questId) === 0 && !definition.hiddenUntilProgress) {
      const note = toastForEvent({ type: 'quest_started', questId }, jump.state, this.app.session.localPlayerId);
      if (note) this.app.toasts.add(note);
    }
    await this.moved();
    return { ok: jump.reached, quest: questId, asked: wanted, step: questStep(jump.state, questId), of: definition.objectives.length, how: jump.how };
  }

  /** A new game at the start of the story, on the bench's seed (or the one given). */
  async reset(options: { seed?: number } = {}): Promise<Record<string, unknown>> {
    if (options.seed !== undefined) this.seed = Math.max(0, Math.round(options.seed));
    this.adopt(gameAfterQuest(this.seed, null));
    this.lastJump = null;
    await this.moved();
    return { ok: true, seed: this.seed };
  }

  /**
   * A new game on the bench's seed (or the one given), played by the bot's own inputs (`bot/`, the driver the bot's
   * tests use) for `seconds` of game time, then shown: the moment play reaches after that long, not a posed one.
   */
  async play(seconds: number, options: { seed?: number } = {}): Promise<Record<string, unknown>> {
    if (!(seconds >= 0)) throw new Error('play: seconds of game time, 0 or more');
    if (options.seed !== undefined) this.seed = Math.max(0, Math.round(options.seed));
    const run = playBot(this.seed, (state) => state.playedSeconds >= seconds);
    this.adopt(run.state);
    this.lastJump = [`the bot played ${Math.round(run.minutes * 60)} s of game time on seed ${this.seed} (${run.stopped})`];
    await this.moved();
    return { ok: run.stopped === 'reached', seconds: Math.round(run.minutes * 60), seed: this.seed, stopped: run.stopped };
  }

  // --- Screens -----------------------------------------------------------------------------------------------------

  /** Open a screen (list().screens) the way the player meets it. */
  async open(screen: string): Promise<Record<string, unknown>> {
    if (!screenIds().includes(screen)) throw new Error(`open: no screen ${screen} (list().screens)`);
    const session = this.app.session;
    const [name, detail] = screen.split(':');
    const lobbyOnly = ['save_slots', 'crew_join', 'character_select', 'credits', 'lobby'];
    if (lobbyOnly.includes(name)) {
      if (session.game) session.quitToLobby();
      session.handleIntent({ type: 'resume' });
      await this.settle(2);
      if (name === 'character_select') session.handleIntent({ type: 'new_game', slot: 0 });
      else if (name !== 'lobby') session.handleIntent({ type: 'open_panel', panel: name as OpenablePanelId });
      await this.settle();
      return this.opened(screen);
    }
    const state = this.game();
    this.clearCards();
    session.handleIntent({ type: 'resume' });
    switch (name) {
      case 'play':
        break;
      case 'settings':
      case 'how_to_play':
      case 'feedback':
      case 'crew_host':
        session.handleIntent({ type: 'open_panel', panel: 'pause' });
        session.handleIntent({ type: 'open_panel', panel: name });
        if (detail) session.handleIntent({ type: 'select_settings_tab', tab: detail as SettingsTabId });
        break;
      case 'confirm':
        session.handleIntent({ type: 'open_panel', panel: 'pause' });
        session.handleIntent({ type: 'quit_to_lobby' });
        break;
      case 'dialogue':
        standBy(state, detail as NpcId);
        settleRules(state, 0.05);
        await this.moved();
        session.dispatch({ type: 'talk', npcId: detail as NpcId });
        this.app.frame(0);
        break;
      case 'trip_plan': {
        this.adopt(gameAfterQuest(this.seed, null));
        session.tripPlan = true;
        break;
      }
      case 'jar_card': {
        const node = detail
          ? NODES.find((entry) => entry.bottleId === detail)
          : NODES.find((entry) => entry.bottleId !== null && !state.bottlesFound.includes(entry.bottleId));
        if (!node) throw new Error(detail ? `open jar_card: no jar ${detail} (list().jars)` : 'open jar_card: every jar is found in this game');
        if (detail && state.bottlesFound.includes(detail as never)) throw new Error(`open jar_card:${detail}: that jar is found already in this game (reset first)`);
        standAtNode(state, node);
        settleRules(state, 0.05);
        await this.moved();
        state.players[0].energy = Math.max(state.players[0].energy, 90);
        session.dispatch({ type: 'scavenge' });
        await this.run(0.1);
        break;
      }
      case 'arrival': {
        const reached = new Set(state.reachedPlaces ?? []);
        const islandId = (Object.keys(ISLANDS_BY_ID) as IslandId[]).find((id) => !reached.has(`island:${id}`) && id !== state.players[0].islandId);
        if (!islandId) throw new Error('open arrival: every place is reached in this game');
        standAtPlace(state, islandId);
        await this.moved();
        await this.run(0.3);
        break;
      }
      case 'built_view': {
        toCanoe(state);
        const buildable = (): AttachmentId | undefined => ATTACHMENT_IDS.find((id) => !state.canoe.attachments.includes(id) && ATTACHMENTS[id].minimumHullTier <= state.canoe.hullTier
          && ATTACHMENTS[id].requiresAttachments.every((needed) => state.canoe.attachments.includes(needed)));
        // Nothing fits this hull yet: the next hull first, through the rules, as a player would.
        while (!buildable() && state.canoe.hullTier < 3 && upgradeHull(state, state.canoe.hullTier + 1)) toCanoe(state);
        const attachmentId = buildable();
        if (!attachmentId) throw new Error('open built_view: nothing left to build on this hull');
        handOver(state, [...ATTACHMENTS[attachmentId].cost, ...ATTACHMENTS[attachmentId].tools.map((toolId) => ({ itemId: toolId, count: 1 }))]);
        await this.moved();
        session.handleIntent({ type: 'open_panel', panel: 'canoe_builder' });
        session.handleIntent({ type: 'command', command: { type: 'build_attachment', attachmentId } });
        break;
      }
      case 'vote':
        stageVote(state, 'ask');
        break;
      case 'ending': {
        const jump = jumpToQuest('the_beacon', QUESTS.the_beacon.objectives.length, this.seed);
        this.adopt(jump.state);
        this.lastJump = jump.how;
        await this.moved();
        // The plane comes over and goes on; the card opens when it has (`data/lastact.ts`): about a minute of game.
        for (let second = 0; second < 120 && !session.isOpen('credits'); second += 1) await this.run(1, false);
        break;
      }
      default:
        session.handleIntent({ type: 'open_panel', panel: name as OpenablePanelId });
    }
    this.app.frame(0);
    await this.settle();
    return this.opened(screen);
  }

  private opened(screen: string): Record<string, unknown> {
    const read = this.state() as { screen: Record<string, unknown> };
    const ok = screenShown(screen, read.screen);
    return { ok, screen, shown: read.screen, ...(ok ? {} : { reason: `${screen} did not open: the game refused it here (see shown)` }) };
  }

  /** Close what is open: every panel and card, back to the plain play view (or the bare lobby). */
  async close(): Promise<Record<string, unknown>> {
    this.clearCards();
    this.app.session.handleIntent({ type: 'resume' });
    if (this.app.session.screen === 'lobby') this.app.session.handleIntent({ type: 'close_panel' });
    await this.settle(2);
    return this.opened('play');
  }

  private clearCards(): void {
    const session = this.app.session;
    session.tripPlan = false;
    session.endBuiltView();
    // A conversation is the rules' own: it ends the way the player ends it.
    if (session.game?.players[0].dialogue) session.dispatch({ type: 'end_dialogue' }, true);
    this.app.arrivals.clear();
    if (session.game?.vote) delete session.game.vote;
  }

  // --- Animals and stations ---------------------------------------------------------------------------------------

  /**
   * Go and see an animal: the animals live in the look at fixed homes, so this takes you to the one of that kind
   * nearest `near` (a place id, `{x, z}`, or the player), at an hour it is out, 12 m off and facing it, with the
   * animals calm so it stays for the picture. It makes no animal.
   */
  async spawn(kind: string, options: { near?: string | { x: number; z: number }; close?: boolean; distance?: number; fov?: number } = {}): Promise<Record<string, unknown>> {
    const state = this.game();
    this.habits ??= populate();
    const candidates = this.habits.filter((habit) => habit.kind === kind && !habit.sign);
    if (candidates.length === 0) throw new Error(`spawn: no animal ${kind} (list().animals)`);
    const lead = state.players[0];
    const near = typeof options.near === 'object' ? options.near
      : typeof options.near === 'string' && options.near in ISLANDS_BY_ID ? ISLANDS_BY_ID[options.near as IslandId].center : lead.position;
    candidates.sort((first, second) => Math.hypot(first.home.x - near.x, first.home.z - near.z) - Math.hypot(second.home.x - near.x, second.home.z - near.z));
    const day = Math.floor(state.time / TUNING.time.daySeconds);
    // Each animal of the kind at each hour it is out; for a close look, the moments it is on the ground or water first.
    const moments: { animal: Habit; hour: number; flying: boolean }[] = [];
    for (const animal of candidates) {
      for (const hour of [6.5, 12, 17.5, 9, 20, 15, 22, 3]) {
        const time = day * TUNING.time.daySeconds + hour * TUNING.time.hourSeconds;
        if (animal.update({ time, hour, state, people: [] })) moments.push({ animal, hour, flying: animal.act.fly > 0.5 });
      }
    }
    if (options.close) moments.sort((first, second) => Number(first.flying) - Number(second.flying));
    // How far the close camera stands, how high, and how high it aims: a small bird is framed at 2 to 3 m, low.
    const away_ = clamp(Number(options.distance ?? 5), 1, 40);
    const lift = Math.max(0.6, away_ * 0.44);
    const aim = away_ < 4 ? 0.2 : 0.5;
    for (const { animal, hour } of moments) {
      {
        const time = day * TUNING.time.daySeconds + hour * TUNING.time.hourSeconds;
        if (!animal.update({ time, hour, state, people: [] })) continue;
        const at = { x: animal.at.x, z: animal.at.z };
        const height = animal.at.y;
        setClock(state, hour);
        const onWater = terrainHeight(at.x, at.z) < -0.3;
        const away = onWater ? 16 : 11;
        let placed = false;
        for (let index = 0; index < 16 && !placed; index += 1) {
          const bearing = (index / 16) * 2 * Math.PI;
          const x = at.x + Math.sin(bearing) * away;
          const z = at.z - Math.cos(bearing) * away;
          const facing = Math.atan2(at.x - x, -(at.z - z));
          if (terrainHeight(x, z) < -0.6) {
            floatAt(state, x, z, facing);
            placed = true;
          } else if (terrainHeight(x, z) > 0.2 && !onWater) {
            const placeId = placeAt(x, z) ?? placeNear(x, z);
            beachAt(state, placeId);
            const stand = freeSpotNear(x, z, 3);
            if (!stand) continue;
            teleport(state, placeAt(stand.x, stand.z) ?? placeId, stand.x, stand.z);
            state.players[0].heading = Math.atan2(at.x - stand.x, -(at.z - stand.z));
            placed = true;
          }
        }
        if (!placed) continue;
        this.host.animals?.()?.setCalm(true);
        settleRules(state, 0.05);
        if (options.close) {
          // A free camera `distance` (5 m by default) from the animal, on the player's side, a little above it.
          const from = state.players[0].position;
          const length = Math.max(0.01, Math.hypot(from.x - at.x, from.z - at.z));
          const ground = Math.max(0, terrainHeight(at.x, at.z), Number.isFinite(height) ? height - 0.3 : 0);
          this.cameraMode = 'free';
          this.orbit = null;
          this.freePose = {
            position: { x: at.x + ((from.x - at.x) / length) * away_, y: ground + lift, z: at.z + ((from.z - at.z) / length) * away_ },
            target: { x: at.x, y: ground + aim, z: at.z },
            fieldOfView: clamp(Number(options.fov ?? this.app.session.settings.graphics.fieldOfView), 10, 120),
          };
        }
        await this.moved();
        // The look draws the animal where its own clock has it: aim at that one when the look says.
        const drawn = this.host.animals?.()?.seen.find((seen) => seen.id === animal.id);
        if (options.close && drawn && this.freePose && Math.hypot(drawn.x - at.x, drawn.z - at.z) > 0.5) {
          const from = state.players[0].position;
          const length = Math.max(0.01, Math.hypot(from.x - drawn.x, from.z - drawn.z));
          const ground = Math.max(0, terrainHeight(drawn.x, drawn.z));
          this.freePose = { ...this.freePose, position: { x: drawn.x + ((from.x - drawn.x) / length) * away_, y: ground + lift, z: drawn.z + ((from.z - drawn.z) / length) * away_ }, target: { x: drawn.x, y: ground + aim, z: drawn.z } };
          await this.moved();
        }
        return { ok: true, animal: animal.id, kind, hour, at: { x: Math.round(at.x), z: Math.round(at.z) }, drawnAt: drawn ? { x: Math.round(drawn.x), z: Math.round(drawn.z) } : null, calm: true, camera: options.close ? 'close' : this.cameraMode };
      }
    }
    throw new Error(`spawn: no ${kind} is out at any hour tried near there`);
  }

  /**
   * Build a station (list().stations) the way play does: the camp thing that is it (firebox, workbench, smoker, forge)
   * made by hand and set down through `place_thing` a few steps from the canoe, beached on the landing of `near` (a
   * place id) or of where the player is, the player beside it. The hands need nothing built; a camp's fire and stump
   * bench stand at every camp already.
   */
  async build(station: StationId, options: { near?: string } = {}): Promise<Record<string, unknown>> {
    if (!(station in STATIONS)) throw new Error(`build: no station ${station} (list().stations)`);
    const state = this.game();
    if (options.near) {
      if (!(options.near in ISLANDS_BY_ID)) throw new Error(`build: near must be a place id, not ${options.near}`);
      beachAt(state, options.near as IslandId);
    }
    if (station === 'hands') return { ok: true, station, how: ['the hands need nothing built'] };
    const kind = placeableFor(station);
    if (!kind) throw new Error(`build: no camp thing is the ${station}`);
    const how: string[] = [];
    const thing = setDownThing(state, kind, how);
    settleRules(state, 0.05);
    await this.moved();
    return { ok: thing !== null, station, thing: kind, placedId: thing?.id ?? null, how };
  }

  // --- The camera, the interface, time --------------------------------------------------------------------------

  /**
   * The camera. `play`: the game's own, snapped behind. `orbit`: yaw (radians turned from the way the subject faces),
   * pitch (above level), distance (metres). `top`: straight down from `height` metres (default 160). `free`: from
   * `{x, y, z}` looking at `{tx, ty, tz}`.
   */
  async camera(options: { mode?: CameraMode | 'look'; at?: string | { x: number; z: number }; lift?: number; side?: number; yaw?: number; pitch?: number; distance?: number; height?: number; x?: number; y?: number; z?: number; tx?: number; ty?: number; tz?: number; fov?: number }): Promise<Record<string, unknown>> {
    if (options.mode === 'look') return this.look(options);
    const mode = options.mode ?? (options.x !== undefined ? 'free' : options.distance !== undefined || options.pitch !== undefined || options.yaw !== undefined ? 'orbit' : 'play');
    if (!['play', 'orbit', 'top', 'free'].includes(mode)) throw new Error('camera: mode play, orbit, top, free or look');
    this.cameraMode = mode;
    this.orbit = null;
    this.freePose = null;
    if (mode === 'top') this.topHeight = clamp(options.height ?? 160, 5, 3000);
    if (mode === 'free') {
      const need = ['x', 'y', 'z', 'tx', 'ty', 'tz'] as const;
      for (const key of need) if (typeof options[key] !== 'number') throw new Error('camera free: x, y, z, tx, ty, tz in metres');
      this.freePose = { position: { x: options.x!, y: options.y!, z: options.z! }, target: { x: options.tx!, y: options.ty!, z: options.tz! }, fieldOfView: options.fov ?? this.app.session.settings.graphics.fieldOfView };
    }
    this.snapCamera();
    this.app.frame(0);
    if (mode === 'orbit') {
      this.orbit = { yaw: options.yaw ?? 0, ...(options.pitch === undefined ? {} : { pitch: options.pitch }), ...(options.distance === undefined ? {} : { distance: options.distance }) };
      this.app.camera.setOrbit(this.orbitFor(this.orbit));
    }
    this.app.frame(0);
    await this.settle();
    return { ok: true, mode, pose: this.app.lastPose ? this.poseFor(this.app.lastPose) : null };
  }

  /**
   * `camera:{mode:'look', at, distance, height, lift}`: a free camera `distance` metres (4) from a thing, on the
   * player's side of it, `height` (distance x 0.45) over the ground there, aimed `lift` (0.4) over the thing. `at`: a
   * node id (list().ground, a jar), `camp` (the camp of the island the player is on), `canoe`, `player`, or `{x, z}`.
   * `side`: radians turned round the thing from the player's line (1.3 puts the player off to one side of it).
   */
  private async look(options: { at?: string | { x: number; z: number }; distance?: number; height?: number; lift?: number; fov?: number; side?: number }): Promise<Record<string, unknown>> {
    const state = this.game();
    const lead = state.players[0];
    const at = options.at ?? 'player';
    let point: { x: number; y: number; z: number };
    if (typeof at === 'object' && at !== null) point = { x: at.x, y: terrainHeight(at.x, at.z), z: at.z };
    else if (at === 'player') point = { ...lead.position };
    else if (at === 'canoe') point = { ...state.canoe.position };
    else if (at === 'camp') {
      const sight = placeSight(lead.islandId as IslandId);
      point = { x: sight.x, y: terrainHeight(sight.x, sight.z), z: sight.z };
    } else {
      const node = NODES.find((entry) => entry.id === at);
      if (!node) throw new Error(`camera look: at a node id, camp, canoe, player or {x, z}, not ${String(at)}`);
      point = { x: node.position.x, y: Math.max(0, terrainHeight(node.position.x, node.position.z)), z: node.position.z };
    }
    const distance = clamp(Number(options.distance ?? 4), 0.5, 400);
    const height = Number(options.height ?? distance * 0.45);
    let away = { x: lead.position.x - point.x, z: lead.position.z - point.z };
    if (Math.hypot(away.x, away.z) < 0.5) away = { x: -Math.sin(lead.heading), z: Math.cos(lead.heading) };
    const turn = Number(options.side ?? 0);
    away = { x: away.x * Math.cos(turn) - away.z * Math.sin(turn), z: away.x * Math.sin(turn) + away.z * Math.cos(turn) };
    const span = Math.hypot(away.x, away.z);
    const x = point.x + (away.x / span) * distance;
    const z = point.z + (away.z / span) * distance;
    this.cameraMode = 'free';
    this.orbit = null;
    this.freePose = {
      position: { x, y: Math.max(0, terrainHeight(x, z), point.y) + height, z },
      target: { x: point.x, y: point.y + Number(options.lift ?? 0.4), z: point.z },
      fieldOfView: options.fov ?? this.app.session.settings.graphics.fieldOfView,
    };
    this.snapCamera();
    this.app.frame(0);
    await this.settle();
    return { ok: true, mode: 'look', at, pose: this.freePose };
  }

  /** Show or hide the interface: `off` leaves the world alone on the screen. */
  async hud(shown: 'on' | 'off' | boolean): Promise<Record<string, unknown>> {
    this.hudShown = shown === true || shown === 'on';
    this.host.setHudShown?.(this.hudShown);
    await this.settle(2);
    return { ok: true, hud: this.hudShown ? 'on' : 'off' };
  }

  /** Hold the game still: nothing steps, the look still draws and the camera still turns. */
  async pause(): Promise<Record<string, unknown>> {
    this.held = true;
    this.app.session.frozen = true;
    await this.settle(2);
    return { ok: true, held: true };
  }

  /** Let the game run again. */
  async resume(): Promise<Record<string, unknown>> {
    this.held = false;
    this.app.session.frozen = false;
    await this.settle(2);
    return { ok: true, held: false };
  }

  /** Run the game this many seconds of game time, at the keys nobody holds, then hold it again if it was held. */
  async step(seconds: number): Promise<Record<string, unknown>> {
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 3600) throw new Error('step: 0 to 3600 seconds');
    this.game();
    await this.run(seconds);
    await this.settle(2);
    return { ok: true, stepped: seconds, clock: (this.state() as { time: unknown }).time };
  }

  /** Run frames of the real loop's kind: the session steps, the look follows. */
  private async run(seconds: number, wait = true): Promise<void> {
    const session = this.app.session;
    const scale = session.timeScale;
    session.timeScale = 1;
    session.frozen = false;
    let left = seconds;
    while (left > 1e-9) {
      const chunk = Math.min(left, 0.1);
      this.app.frame(chunk);
      left -= chunk;
    }
    session.timeScale = scale;
    session.frozen = this.held;
    if (wait) await this.settle(1);
  }

  /** Game seconds per real second, 1 to 64 (`?speed=`). */
  async speed(times: number): Promise<Record<string, unknown>> {
    this.app.session.timeScale = clamp(Number(times) || 1, 0.1, 64);
    await this.settle(1);
    return { ok: true, speed: this.app.session.timeScale };
  }

  /** A named scene (list().scenes): its verbs, in order. */
  async scene(name: string): Promise<Record<string, unknown>> {
    const scene = SCENES[name];
    if (!scene) throw new Error(`scene: no scene ${name} (list().scenes)`);
    const ran: string[] = [];
    for (const line of scene.steps) {
      await this.call(line.verb, line.args);
      ran.push(`${line.verb}(${line.args.map((arg) => JSON.stringify(arg)).join(', ')})`);
    }
    return { ok: true, scene: name, about: scene.about, ran, where: (this.state() as { summary: string }).summary };
  }

  /** Call a verb by name. The command line and the scenes go through here. */
  async call(verb: string, args: unknown[]): Promise<unknown> {
    const verbs = BENCH_VERBS as readonly string[];
    if (!verbs.includes(verb)) throw new Error(`no verb ${verb}. Verbs: ${BENCH_VERBS.join(', ')}`);
    const method = (this as unknown as Record<string, (...parts: unknown[]) => unknown>)[verb];
    return await method.apply(this, args);
  }
}

/** True when `state().screen` shows the screen asked for. */
export function screenShown(screen: string, shown: Record<string, unknown>): boolean {
  const [name, detail] = screen.split(':');
  switch (name) {
    case 'lobby': return shown.screen === 'lobby' && shown.top === null;
    case 'play': return shown.top === null;
    case 'trip_plan': return shown.tripPlan === true;
    case 'arrival': return typeof shown.arrival === 'string';
    case 'jar_card': return shown.top === 'notebook' && (!detail || (shown.notebook as { page?: string } | undefined)?.page === detail);
    case 'built_view': return Boolean(shown.builtView);
    case 'vote': return Boolean(shown.vote);
    case 'ending': return shown.top === 'credits' && shown.screen === 'game';
    case 'confirm': return shown.confirm === 'quit_to_lobby';
    case 'settings': return shown.top === 'settings' && (!detail || shown.settingsTab === detail);
    default: return shown.top === name;
  }
}

/** The verbs `call` and the command line take. */
export const BENCH_VERBS = [
  'list', 'state', 'frame', 'goto', 'time', 'weather', 'give', 'giveAll', 'clearPack', 'meters', 'canoe', 'character', 'hold',
  'quest', 'reset', 'play', 'open', 'close', 'spawn', 'build', 'camera', 'hud', 'pause', 'resume', 'step', 'speed', 'scene',
] as const;

/** Ids each verb takes, from `list()`: what the unit tests walk through, every entry. */
export function verbIds(): Record<string, string[]> {
  const listed = list();
  return {
    goto: [...placeIds(), ...NPC_IDS, ...REGION_IDS.map((id) => `lake:${id}`), ...COUNTRY.waters.map((water) => `lake:${water.id}`), 'forest', ...carryIds()],
    hold: [...TOOL_IDS],
    ground: listed.ground.map((thing) => thing.node),
    give: [...ITEM_IDS],
    weather: [...WEATHER_KINDS],
    open: [...listed.screens],
    spawn: [...listed.animals],
    build: listed.stations.map((station) => station.id),
    character: [...CHARACTER_IDS],
    scene: [...listed.scenes],
    jars: [...BOTTLE_IDS],
    stackable: ITEM_IDS.filter((itemId) => isStackable(itemId)),
    tabs: [...SETTINGS_TABS],
  };
}
