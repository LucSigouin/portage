/**
 * Where the animals live and what they do: LORE.md, section 6 ("A country full of life"), the reviewer's eight.
 *
 * Every habit is worked out from the world clock (`state.time`), the place and a seed, so it is the same on every
 * crew member's screen. What an animal does when someone comes near (a loon dives, a heron flies off, the gulls go
 * up) reads the crew's positions in the state, which every screen shares, and keeps a little memory in the look
 * (when it took fright). The exception is Trout Dam, where the crew also remembers a missed delivery.
 *
 * The one rule of the section is kept: a heron stands at every fishing spot that is ready, and is gone while the
 * spot is resting (jar 5: "the heron stands where they are").
 *
 * Places are looked up by id: a place that is not in the game (the five side places wait for the carries) is
 * skipped, and its animals come with it.
 */
import { ISLANDS_BY_ID, NODES, TUNING, spotPosition } from '../../data/index.ts';
import type { IslandDefinition, IslandId, NodeDefinition } from '../../data/index.ts';
import { COUNTRY } from '../../data/country.ts';
import { walkable } from '../../sim/country.ts';
import { bodyBlocked } from '../../sim/solids.ts';
import { nearGroundAt } from '../ground.ts';
import { CLEARINGS, onWay } from '../world/clearings.ts';
import type { Clearing } from '../world/clearings.ts';
import { lodgeRun, returningLoon, terrainHeight, waterRoughnessAt, waveHeight } from '../../sim/index.ts';
import type { GameState } from '../../sim/index.ts';
import { Swimmer } from './swimming.ts';
import { act, hash01, placement, seedOf, smooth } from './rig.ts';
import type { Act, Placement } from './rig.ts';

export const ANIMAL_KINDS = ['loon', 'heron', 'beaver', 'otter', 'moose', 'gull', 'jay', 'raven', 'squirrel', 'hare'] as const;
export type AnimalKind = typeof ANIMAL_KINDS[number];

/** The drawn models: one or two a kind (a loon chick, a young gull). */
export const MODEL_NAMES = ['loon', 'loonChick', 'heron', 'beaver', 'otter', 'moose', 'gull', 'gullYoung', 'jay', 'raven', 'squirrel', 'hare', 'loonNest', 'beaverStumps', 'otterSlide', 'mooseTracks', 'whiteRock'] as const;
export type ModelName = typeof MODEL_NAMES[number];

/** Someone the animals mind: a crew member ashore, or the canoe and those aboard. */
export interface Person {
  x: number;
  z: number;
  afloat: boolean;
}

/** What a habit reads each frame. */
export interface World {
  /** The world clock, seconds. */
  time: number;
  /** Hour of the day, 0 to 24. */
  hour: number;
  state: GameState;
  people: Person[];
  /** Foot of the first bound, before the animal crosses the brush. */
  onStartle?: (kind: 'squirrel' | 'hare', x: number, z: number) => void;
}

const TAU = Math.PI * 2;
const HOUR = TUNING.time.hourSeconds;

/** True when `hour` lies between `from` and `to`, round midnight if `to` is the smaller. */
export function withinHours(hour: number, from: number, to: number): boolean {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
}

/** How far into a span of hours, 0 to 1, or -1 outside it. */
function shareOfHours(hour: number, from: number, to: number): number {
  if (!withinHours(hour, from, to)) return -1;
  const length = (to - from + 24) % 24 || 24;
  return ((hour - from + 24) % 24) / length;
}

const ground = (x: number, z: number): number => terrainHeight(x, z);

/** The game's bearing from one point to another: 0 north (-z), PI/2 east. */
export const bearing = (fromX: number, fromZ: number, toX: number, toZ: number): number => Math.atan2(toX - fromX, -(toZ - fromZ));

/** Turn from one bearing toward another by at most `rate` radians. */
function turnToward(from: number, to: number, rate: number): number {
  let difference = ((to - from + Math.PI) % TAU + TAU) % TAU - Math.PI;
  if (Math.abs(difference) > rate) difference = Math.sign(difference) * rate;
  return from + difference;
}

/** The nearest person to a point, and how far: walkers only when `afoot`. */
function nearest(world: World, x: number, z: number, afoot = false): { person: Person | null; distance: number } {
  let best: Person | null = null;
  let distance = Infinity;
  for (const person of world.people) {
    if (afoot && person.afloat) continue;
    const metres = Math.hypot(person.x - x, person.z - z);
    if (metres < distance) {
      distance = metres;
      best = person;
    }
  }
  return { person: best, distance };
}

/**
 * The nearest point to (x, z), ring by ring, whose ground lies between `low` and `high` metres (water is below 0).
 * `from` and `to`: the rings searched, metres. Null when there is none.
 */
export function findGround(x: number, z: number, low: number, high: number, from = 0, to = 60, step = 2): { x: number; z: number } | null {
  for (let radius = from; radius <= to; radius += step) {
    const around = radius === 0 ? 1 : Math.max(8, Math.round((radius * TAU) / step));
    for (let index = 0; index < around; index += 1) {
      const angle = (index / around) * TAU + radius * 0.37;
      const px = x + Math.cos(angle) * radius;
      const pz = z + Math.sin(angle) * radius;
      const height = ground(px, pz);
      if (height >= low && height <= high) return { x: px, z: pz };
    }
  }
  return null;
}

/** The nearest point within `within` metres with water at least half a metre deep all round it for `room` metres. */
function roomyWater(x: number, z: number, room: number, within: number): { x: number; z: number } | null {
  for (let radius = 0; radius <= within; radius += 3) {
    const around = radius === 0 ? 1 : Math.max(8, Math.round((radius * TAU) / 3));
    for (let index = 0; index < around; index += 1) {
      const angle = (index / around) * TAU;
      const px = x + Math.cos(angle) * radius;
      const pz = z + Math.sin(angle) * radius;
      let clear = ground(px, pz) < -1;
      for (let side = 0; side < 12 && clear; side += 1) clear = ground(px + Math.cos((side / 12) * TAU) * room, pz + Math.sin((side / 12) * TAU) * room) < -0.5;
      if (clear) return { x: px, z: pz };
    }
  }
  return null;
}

/** The longest straight run of water at least `depth` deep from a point, over 16 bearings: its far end, or null under `least` metres. */
function waterRun(x: number, z: number, length: number, depth: number, least: number): { x: number; z: number } | null {
  let best: { x: number; z: number; run: number } | null = null;
  for (let index = 0; index < 16; index += 1) {
    const angle = (index / 16) * TAU;
    let run = 0;
    for (let metres = 2; metres <= length; metres += 2) {
      if (ground(x + Math.cos(angle) * metres, z + Math.sin(angle) * metres) > -depth) break;
      run = metres;
    }
    if (!best || run > best.run) best = { x: x + Math.cos(angle) * run, z: z + Math.sin(angle) * run, run };
  }
  return best && best.run >= least ? { x: best.x, z: best.z } : null;
}

/** An oval loop on open water, shrunk until every point of it is at least `depth` deep. Null when none fits. */
function waterLoop(x: number, z: number, radius: number, depth: number): { x: number; z: number; rx: number; rz: number; turn: number } | null {
  for (let size = radius; size >= 10; size *= 0.8) {
    const loop = { x, z, rx: size, rz: size * 0.6, turn: (seedOf(`${x},${z}`) % 628) / 100 };
    let fits = true;
    for (let index = 0; index < 24 && fits; index += 1) {
      const point = loopPoint(loop, index / 24);
      fits = ground(point.x, point.z) < -depth;
    }
    if (fits) return loop;
  }
  return null;
}

function loopPoint(loop: { x: number; z: number; rx: number; rz: number; turn: number }, share: number): { x: number; z: number } {
  const angle = share * TAU;
  const lx = Math.cos(angle) * loop.rx;
  const lz = Math.sin(angle) * loop.rz;
  return { x: loop.x + lx * Math.cos(loop.turn) - lz * Math.sin(loop.turn), z: loop.z + lx * Math.sin(loop.turn) + lz * Math.cos(loop.turn) };
}

/** Along an arc from `from` to `to` (share 0 to 1), `height` metres up at its middle: where a flying thing is, and its bearing. */
function arc(at: Placement, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }, share: number, height: number): void {
  const eased = smooth(0, 1, share);
  at.x = from.x + (to.x - from.x) * eased;
  at.z = from.z + (to.z - from.z) * eased;
  at.y = from.y + (to.y - from.y) * eased + Math.sin(eased * Math.PI) * height;
  at.heading = bearing(from.x, from.z, to.x, to.z);
}

/** One animal: where it is (`at`), what it does (`act`), and how it decides both each frame. */
export abstract class Habit {
  readonly at: Placement = placement();
  readonly act: Act = act();

  readonly id: string;
  readonly kind: AnimalKind;
  readonly model: ModelName;
  /** The middle of where it can be, and how far from it it goes: the cull goes by these. */
  readonly home: { x: number; z: number };
  readonly roam: number;
  /** Drawn within this many metres of the eye. */
  readonly reach: number;
  readonly seed: number;

  constructor(id: string, kind: AnimalKind, model: ModelName, home: { x: number; z: number }, roam: number, reach: number, seed: number) {
    this.id = id;
    this.kind = kind;
    this.model = model;
    this.home = home;
    this.roam = roam;
    this.reach = reach;
    this.seed = seed;
  }

  /** Work out where it is and what it does now. False when it is not out (asleep, away, under the water). */
  abstract update(world: World): boolean;

  /** True for the sign an animal leaves (a nest, a slide), not the animal. */
  get sign(): boolean {
    return false;
  }

  /** Its own seconds: the clock plus a seeded offset, so two of a kind never move as one. */
  protected own(world: World): number {
    return world.time + (this.seed % 997);
  }
}

type Run = { x: number; z: number; dx: number; dz: number; length: number; bow: number };

/** A shallow S through the grass. The middle stays on the track and
 * both ends stay fixed when the animal comes out from cover. */
function alongRun(at: { x: number; z: number }, run: Run, distance: number): void {
  const across = run.bow * Math.sin(Math.PI * distance / run.length);
  at.x = run.x + run.dx * distance - run.dz * across;
  at.z = run.z + run.dz * distance + run.dx * across;
}

/** Pick a real crossing, both verges included. Check the bank along the
 * whole run so the animal can get to cover without going through a rock. */
function crossing(path: Clearing, seed: number): Run | undefined {
  for (let i = 0; i < 12; i++) {
    const at = onWay(path, path.trackLength * (.36 + .41 * hash01(i, seed)));
    const angle = Math.atan2(-at.dx, at.dz) + (hash01(i + 30, seed) - .5) * .94;
    const run = { x: at.x, z: at.z, bow: (hash01(i + 103, seed) - .5) * 2.34,
      dx: Math.cos(angle), dz: Math.sin(angle), length: 5.4 + hash01(i + 60, seed) * 3 };
    let room = true;
    const steps = Math.ceil(2 * run.length / .44);
    for (let k = 0; k <= steps; k++) {
      const t = run.length * (2 * k / steps - 1);
      alongRun(at, run, t);
      const { x, z } = at;
      if (!walkable(x, z) || nearGroundAt(x, z) < .18 || bodyBlocked(x, z, .32)) {
        room = false;
        break;
      }
    }
    if (room) return run;
  }
  return undefined;
}

/** A new tent or station can occupy the middle of a crossing. Keep both
 * stops and the flight to cover on one continuous, unoccupied stretch. */
function freeRun(run: Run, world: World): [number, number] {
  const spans: [number, number][] = [[-run.length, run.length]];
  // Project each occupied disc onto the straight chord. Allow for the
  // widest swing in the grass even when the camp sits outside the chord.
  const clearance = 1.55 + Math.abs(run.bow);
  for (const { position: p } of world.state.camp) {
    if (!p) continue;
    const x = p.x - run.x, z = p.z - run.z;
    const side = x * run.dz - z * run.dx;
    if (Math.abs(side) >= clearance) continue;
    const half = Math.sqrt(clearance ** 2 - side * side), centre = x * run.dx + z * run.dz;
    for (let i = spans.length - 1; i >= 0; i--) {
      const [lo, hi] = spans[i];
      if (centre - half >= hi || centre + half <= lo) continue;
      spans.splice(i, 1);
      if (centre - half > lo) spans.push([lo, centre - half]);
      if (centre + half < hi) spans.push([centre + half, hi]);
    }
  }
  return spans.reduce((a,b) => a[1] - a[0] >= b[1] - b[0] ? a : b, [0,0]);
}

/** One outing has a short stop near shelter and a longer excursion.
 * Sometimes the animal works back along its own bank. When it crosses,
 * it needn't stop in the middle of the trail. */
function forageStop(step: number, seed: number, lo: number, hi: number): number {
  const outing = Math.floor(step / 3);
  // When a camp cuts the route in half, only the outer end still has
  // cover. Feed near the camp, then return to the trees on this side.
  const shelter = (i: number) => lo >= 0 ? 1 : hi <= 0 ? -1 : hash01(i, seed + 37) > .5 ? 1 : -1;
  const side = shelter(outing), target = shelter(outing + 1);
  const beat = step - 3 * outing;
  const share = beat === 0 ? side : beat === 1 ? side * (.46 + .32 * hash01(step, seed))
    : target * (.03 + (side === target ? .34 : .57) * hash01(step, seed));
  return (lo + hi) / 2 + (hi - lo) * .5 * share;
}

/** A short foraging circuit between two patches of cover. A footstep
 * interrupts the circuit. Bound away from the nearest person, wait in
 * cover, then venture out again. Only the fright lives between frames. */
class Forager extends Habit {
  private readonly run: Run;
  private start = -Infinity;
  private leave = -Infinity;
  private from = 0;
  private cover = 0;
  private readonly alarm = { x: 0, z: 0 };

  constructor(id: string, kind: 'squirrel' | 'hare', run: Run, seed: number) {
    super(id, kind, kind, { x: run.x, z: run.z }, run.length + 1, 50, seed);
    this.run = run;
  }

  update(world: World): boolean {
    const hare = this.kind === 'hare';
    const { time, hour } = world;
    if (!withinHours(hour, hare ? 5 : 6, hare ? 21.5 : 19.5) || world.state.weather.kind === 'storm') return false;
    const r = this.run, t = this.own(world), a = this.act;
    const duration = (hare ? 5 : 3.7) + hash01(81, this.seed) * 3;
    const step = Math.floor(t / duration);
    const clock = t - step * duration;
    const [lo, hi] = freeRun(r, world);
    if (hi - lo < 1.4) return false;
    const stop = (k: number) => forageStop(k, this.seed, lo, hi);
    let from = stop(step - 1), to = stop(step);
    const pace = (hare ? 3.37 : 2.9) + hash01(step + 421, this.seed) * 1.23;
    const travel = Math.min(.76 * duration, Math.max(.39, Math.abs(to - from) / pace));
    let progress = clock / travel;
    let at = from + (to - from) * smooth(0, 1, progress);
    if (time < this.start || this.cover < lo || this.cover > hi || this.from < lo || this.from > hi) {
      this.start = this.leave = -Infinity;
    }
    if (time >= this.leave + 1.9) {
      alongRun(this.at, r, at);
      const visitor = nearest(world, this.at.x, this.at.z, true);
      if (visitor.person && visitor.distance < (hare ? 6 : 4.8)) {
        const side = (visitor.person.x - this.at.x) * r.dx + (visitor.person.z - this.at.z) * r.dz;
        this.start = time;
        this.leave = time + 4;
        this.from = at;
        this.alarm.x = this.at.x;
        this.alarm.z = this.at.z;
        // At arm's length, or if the visitor is already on the verge,
        // do not bolt a few centimetres and freeze beside their boots.
        const towardStart = Math.abs(side) < .5 ? at > (lo + hi) * .5 : side > 0;
        this.cover = towardStart ? lo : hi;
        if (Math.abs(this.cover - at) > .6) world.onStartle?.(hare ? 'hare' : 'squirrel', this.at.x, this.at.z);
      }
    }
    if (time < this.leave + 1.9) {
      if (time <= this.leave) {
        // A paddler lingering at the far verge is outside the middle of
        // the run. Do not keep returning to their feet and alarming again.
        if (nearest(world, this.alarm.x, this.alarm.z, true).distance < 7
          || nearest(world, r.x, r.z, true).distance < 7) this.leave = Math.max(this.leave, time + 2.5);
        from = this.from;
        to = this.cover;
        progress = (time - this.start) / Math.max(.22, Math.abs(to - from) / (hare ? 5.2 : 4.4));
      } else {
        from = this.cover;
        to = at;
        progress = (time - this.leave) / 1.9;
      }
      at = from + (to - from) * smooth(0, 1, progress);
    }
    alongRun(this.at, r, at);
    const walking = progress < 1 && Math.abs(to - from) > .2;
    const bounds = Math.max(1, Math.round(Math.abs(to - from) / (hare ? 1.53 : .87)));
    const foot = bounds * smooth(0, 1, progress);
    const hop = walking ? Math.sin(foot * Math.PI) ** 2 : 0;
    this.at.y = nearGroundAt(this.at.x, this.at.z) + hop * (hare ? .22 : .145);
    const tangent = r.bow * Math.PI / r.length * Math.cos(Math.PI * at / r.length);
    const direction = (to < from ? -1 : 1);
    const look = Math.sin(t * .95 + .59 * Math.sin(t * 1.43));
    this.at.heading = bearing(0, 0, (r.dx - r.dz * tangent) * direction, (r.dz + r.dx * tangent) * direction);
    if (!walking) {
      const turn = time >= this.leave + 1.9 && (stop(step + 1) - to) * direction < 0;
      if (turn) this.at.heading += Math.PI * smooth(duration - .52, duration - .045, clock);
      this.at.heading += .18 * look;
    }
    a.gait = walking ? .38 + .62 * hop : 0;
    a.t = walking ? foot : t;
    // Hares listen for longer. A squirrel will sit up briefly between
    // mouthfuls. Ease both motions so the head never snaps into place.
    a.lift = walking ? 0 : time < this.leave ? .89 : smooth(.26, .83, Math.cos(t * (hare ? 1.59 : 2.13) + look));
    a.feed = walking || time < this.leave ? 0 : (1 - a.lift) * smooth(-.47, .46, Math.sin(t * 2.51 + .84 * look));
    a.look = walking ? 0 : Math.sin(t * (hare ? 2.38 : 3.2)) * (.21 + .23 * a.lift);
    return true;
  }
}

// --- The loon --------------------------------------------------------------------------------------------------------

/** A loon of a pair (or the chick): out on open water all day and all night, round a slow loop of its lake. */
class LoonHabit extends Habit {
  private readonly swim = new Swimmer();
  /** Fright: when it last went down for someone, and how far round its loop it came up. */
  private frightAt = -Infinity;
  private fled = 0;
  private pendingFlight = false;

  private readonly loop: { x: number; z: number; rx: number; rz: number; turn: number };
  private readonly slot: number;
  private readonly lead: LoonHabit | null;
  constructor(id: string, model: ModelName, loop: { x: number; z: number; rx: number; rz: number; turn: number }, slot: number, seed: number, lead: LoonHabit | null) {
    super(id, 'loon', model, { x: loop.x, z: loop.z }, Math.max(loop.rx, loop.rz) + 4, 190, seed);
    this.loop = loop;
    this.slot = slot;
    this.lead = lead;
  }

  /** Metres a minute round the loop, as a share of it a second. */
  private get pace(): number {
    return 0.22 / (TAU * Math.sqrt((this.loop.rx * this.loop.rx + this.loop.rz * this.loop.rz) / 2));
  }

  /** Its place on the loop at `time`, as a share. */
  share(time: number): number {
    return time * this.pace + this.slot * 0.035 + this.fled;
  }

  update(world: World): boolean {
    const time = world.time;
    const t = this.own(world);
    this.act.t = t;
    // A chick keeps by its parent: it goes down when the parent does and comes up beside it.
    if (this.lead) {
      if (!this.lead.update(world)) return false;
      const parent = this.lead.at;
      const side = Math.sin(t * 0.13);
      const forwardX = Math.sin(parent.heading);
      const forwardZ = -Math.cos(parent.heading);
      this.at.x = parent.x - forwardX * 0.9 + forwardZ * -0.5 * side;
      this.at.z = parent.z - forwardZ * 0.9 + forwardX * 0.5 * side;
      this.at.y = parent.y;
      this.at.heading = parent.heading + Math.sin(t * 0.21) * 0.3;
      this.at.pitch = parent.pitch;
      this.act.gait = this.lead.act.gait;
      this.act.look = Math.sin(t * 0.37) * 0.7;
      this.act.feed = 0;
      this.act.lift = 0;
      return true;
    }
    // Someone comes within 28 m: it goes down at once and comes up 70 m on round its lake.
    const threat = nearest(world, this.at.x, this.at.z);
    if (threat.distance < 28 && time - this.frightAt > 30) {
      this.frightAt = time;
      this.pendingFlight = true;
    }
    // Keep the visible dive at the point of alarm. Change the surfacing
    // location only once the last tail feathers are below the waves.
    if (this.pendingFlight && time - this.frightAt >= 1) {
      this.pendingFlight = false;
      this.fled += 70 / (TAU * Math.max(this.loop.rx, this.loop.rz));
    }
    // Its own dives: one in every 50 to 80 seconds, under for 12 to 25.
    const period = 50 + hash01(1, this.seed) * 30;
    const shifted = time + hash01(2, this.seed) * period;
    const cycle = Math.floor(shifted / period);
    let into = shifted - cycle * period;
    let under = 12 + hash01(cycle, this.seed) * 13;
    const fright = time - this.frightAt;
    if (fright >= 0 && fright < 24) {
      into = fright;
      under = 24;
    }
    const diving = into < under;
    // Down: a second's tilt and sink, unseen, then a second's rise. Its place round the loop jumps while it is under.
    const sink = diving ? Math.min(1, into) - Math.max(0, into - under + 1) : 0;
    if (diving && sink >= 0.999) return false;
    const share = this.share(time) + Math.sin(cycle * 1.7 + this.seed) * 0.03;
    const point = loopPoint(this.loop, share);
    const ahead = loopPoint(this.loop, share + 0.002);
    this.at.x = point.x;
    this.at.z = point.z;
    this.at.heading = bearing(point.x, point.z, ahead.x, ahead.z) + Math.sin(t * 0.09) * 0.25;
    this.swim.advance(world.state, time, this.at, .22, 9);
    this.at.x = this.swim.x;
    this.at.z = this.swim.z;
    this.at.heading = this.swim.heading;
    this.at.y = this.swim.surface + Math.sin(t * 1.3) * 0.015 - sink * 0.42;
    this.at.roll = 0;
    this.act.gait = 0.6;
    this.act.feed = sink;
    this.act.look = diving ? 0 : Math.sin(t * 0.23) * 0.6 + (threat.distance < 60 && threat.person ? Math.sin(bearing(point.x, point.z, threat.person.x, threat.person.z) - this.at.heading) * 0.5 : 0);
    // Now and then it rears up and beats its wings: the loon's stretch, three seconds in every four minutes or so.
    const stretchPeriod = 200 + hash01(5, this.seed) * 80;
    const stretch = (t % stretchPeriod) / 3;
    this.act.lift = !diving && stretch < 1 ? Math.sin(stretch * Math.PI) : 0;
    this.at.pitch = loonPitch(this.act.lift, sink, into < 1);
    this.at.y += this.act.lift * 0.08;
    return true;
  }
}

// --- The heron -------------------------------------------------------------------------------------------------------

/** How long a heron takes to fly in to a spot that is ready again, or off one that is fished out, seconds. */
export const HERON_FLIGHT_SECONDS = 6;
/** It takes fright within this many metres (LORE.md: "when you come within 10 m"). */
export const HERON_FRIGHT_METRES = 10;

/** True when nothing is left at a node and no action is ready: the world view's own test (`world-view.ts`, `depleted`). */
export function spotResting(state: GameState, node: NodeDefinition): boolean {
  const nodeState = state.nodes[node.id];
  return nodeState !== undefined && nodeState.leftover.length === 0 && nodeState.readyAt.every((readyAt) => readyAt === null || readyAt > state.time);
}

/** When a resting spot was fished out, and when it is ready again: from its `readyAt` and the refill's length. */
function spotTimes(state: GameState, node: NodeDefinition): { spent: number; ready: number } | null {
  const nodeState = state.nodes[node.id];
  if (!nodeState) return null;
  const waits = nodeState.readyAt.filter((readyAt): readyAt is number => readyAt !== null);
  if (waits.length === 0) return null;
  const ready = Math.max(...waits);
  return { spent: ready - TUNING.nodes.refillSeconds, ready };
}

/** The heron at one fishing spot: there while it is ready, gone while it rests. */
export class HeronHabit extends Habit {
  private frightAt = -Infinity;
  private clearSince = -Infinity;
  private away: { x: number; y: number; z: number };

  readonly node: NodeDefinition;
  private readonly stand: { x: number; y: number; z: number };
  constructor(node: NodeDefinition, stand: { x: number; y: number; z: number }) {
    super(`heron.${node.id}`, 'heron', 'heron', { x: stand.x, z: stand.z }, 70, 210, seedOf(node.id));
    this.node = node;
    this.stand = stand;
    // Where it flies to and from: 70 m along the shore, low over the water.
    const angle = hash01(3, this.seed) * TAU;
    this.away = { x: stand.x + Math.cos(angle) * 70, y: stand.y + 9, z: stand.z + Math.sin(angle) * 70 };
  }

  /** The spot's own test, for the tests: is this heron's spot ready now. */
  ready(state: GameState): boolean {
    return !spotResting(state, this.node);
  }

  update(world: World): boolean {
    const { state, time } = world;
    const t = this.own(world);
    this.act.t = t;
    const facing = bearing(this.stand.x, this.stand.z, this.node.position.x, this.node.position.z);
    const resting = spotResting(state, this.node);
    const times = spotTimes(state, this.node);
    // Fright: someone within 10 m, and it is standing. It comes back once nobody has been within 25 m for 20 s.
    const threat = nearest(world, this.stand.x, this.stand.z);
    // Finish a previous return before testing a new approach. A visitor
    // waiting at the rings must not keep re-launching an absent heron.
    const returnAt = Math.max(this.clearSince, this.frightAt + HERON_FLIGHT_SECONDS) + 20;
    if (time >= returnAt + HERON_FLIGHT_SECONDS) this.frightAt = -Infinity;
    if (threat.distance < 25) this.clearSince = time;
    if (threat.distance < HERON_FRIGHT_METRES && !resting && this.frightAt === -Infinity) this.frightAt = time;
    const sinceFright = time - this.frightAt;
    let flight = -1;
    let leaving = false;
    if (resting) {
      // Fished out: it lifts off as the spot is, and is gone till it is ready.
      const since = times ? time - times.spent : Infinity;
      if (since > HERON_FLIGHT_SECONDS) return false;
      flight = since / HERON_FLIGHT_SECONDS;
      leaving = true;
    } else if (sinceFright < HERON_FLIGHT_SECONDS) {
      flight = sinceFright / HERON_FLIGHT_SECONDS;
      leaving = true;
    } else if (sinceFright < Infinity && (time - this.clearSince < 20 || sinceFright < HERON_FLIGHT_SECONDS + 20)) {
      return false;
    } else if (sinceFright < Infinity && time - Math.max(this.clearSince + 20, this.frightAt + HERON_FLIGHT_SECONDS + 20) < HERON_FLIGHT_SECONDS) {
      flight = 1 - (time - Math.max(this.clearSince + 20, this.frightAt + HERON_FLIGHT_SECONDS + 20)) / HERON_FLIGHT_SECONDS;
      leaving = false;
    } else if (times && time - times.ready >= 0 && time - times.ready < HERON_FLIGHT_SECONDS) {
      // Ready again: it flies in.
      flight = 1 - (time - times.ready) / HERON_FLIGHT_SECONDS;
    }
    this.at.roll = 0;
    if (flight >= 0) {
      // Off low over the water with a croak, the neck drawn in, the legs trailing; in, the same road the other way.
      const lift = Math.min(1, flight * 4);
      arc(this.at, this.stand, this.away, flight, 3);
      if (!leaving) this.at.heading += Math.PI;
      this.at.pitch = -0.15 * lift;
      this.act.fly = lift;
      this.act.flap = flight < 0.85 ? 1 : 0.4;
      this.act.feed = 0;
      this.act.lift = 0;
      this.act.gait = 0;
      this.act.look = 0;
      return true;
    }
    // Standing at the rings: still, the odd slow step, a strike every half minute or so.
    this.at.x = this.stand.x;
    this.at.z = this.stand.z;
    this.at.y = this.stand.y;
    this.at.pitch = 0;
    this.act.fly = 0;
    this.act.flap = 0;
    const strikePeriod = 22 + hash01(7, this.seed) * 20;
    const strike = (t % strikePeriod) / 1.4;
    this.act.feed = strike < 1 ? Math.sin(strike * Math.PI) : 0;
    const wadePeriod = 41 + hash01(8, this.seed) * 17;
    const wade = (t % wadePeriod) / 3;
    this.act.gait = wade < 1 ? Math.sin(wade * Math.PI) : 0;
    this.act.lift = threat.distance < 25 ? smooth(25, 14, threat.distance) : 0;
    this.act.look = Math.sin(t * 0.17) * 0.25 + (threat.person && threat.distance < 40 ? Math.sin(bearing(this.stand.x, this.stand.z, threat.person.x, threat.person.z) - facing) * 0.6 : 0);
    this.at.heading = facing + Math.sin(t * 0.05) * 0.15;
    return true;
  }
}

// --- The beaver ------------------------------------------------------------------------------------------------------

/** A visiting loon stretches and turns, then sinks out of sight. */
class TroutLoon extends Habit {
  constructor() {
    super('loon.trout', 'loon', 'loon', { x: -527, z: 590 }, 10, 150, 0);
  }

  update({ time, state }: World): boolean {
    const bird = returningLoon(time, state.lodgeAlarms);
    if (!bird) return false;
    const { x, z, age } = bird;
    const surface = smooth(0, 1.3, age) - smooth(28.4, 30, age);
    this.act.t = time;
    this.act.feed = 1 - surface;
    this.act.look = Math.sin(age * .66) * .55;
    this.act.gait = .53 * surface;
    this.act.lift = smooth(2,3,age) - smooth(5.7,7,age);
    this.at.x = x;
    this.at.z = z;
    this.at.heading = bird.heading;
    this.at.y = waveHeight(x,z,time,waterRoughnessAt(x,z,state.weather.stormLevel)) + .08 * this.act.lift - .52 * this.act.feed;
    this.at.pitch = loonPitch(this.act.lift, this.act.feed, age > 28);
    return true;
  }
}

/** A bird faces local -Z. Positive pitch lifts the breast out of the
 * water, negative pitch puts the bill in first at the start of a dive. */
function loonPitch(lift: number, sink: number, diving: boolean): number {
  return .48 * lift + (diving ? -.76 : .24) * sink;
}

/** The lodge is well up the bank. The animal comes out of the shallows
 * on its feet, leaving the wake on the lake. Both rigs share the stride. */
class LodgeBeaver extends Habit {
  constructor() {
    super('beaver.heron_marsh', 'beaver', 'beaver', { x: -535, z: 612 }, 33, 170, 0);
  }

  update({ time, hour, state }: World): boolean {
    const clock = Math.floor(time / TUNING.time.daySeconds) * TUNING.time.daySeconds + hour * HOUR;
    const run = lodgeRun(Math.abs(clock - time) < .0001 ? time : clock, state.lodgeAlarms);
    if (!run) return false;
    const { x, z, heading, returning, slap } = run;
    const y = nearGroundAt(x, z);
    const v = smooth(-.22, .02, y);
    const step = Math.sin(time * 14);
    const water = waveHeight(x, z, time, waterRoughnessAt(x, z, state.weather.stormLevel));
    this.at.x = x;
    this.at.z = z;
    this.at.y = Math.max(water + .008 * step, y + .164 + .019 * step * step) - slap ** 3 * .46;
    this.at.heading = heading;
    this.at.pitch = slap * .43 + v * (.038 * Math.cos(time * 28) + Math.atan(
      (nearGroundAt(x, z + .33) - nearGroundAt(x, z - .33)) / .66) * (returning ? 1 : -1));
    this.at.roll = .064 * v * step;
    this.act.t = time;
    this.act.lift = v;
    this.act.gait = slap > 0 ? .3 : 1;
    this.act.feed = slap;
    this.act.extra = returning && slap < .6 ? 1 : 0;
    return true;
  }
}

/** A beaver on its line across the water: out at dusk and dawn, towing a branch home, slapping its tail at 20 m. */
class BeaverHabit extends Habit {
  private readonly swim = new Swimmer();
  private frightAt = -Infinity;

  private readonly from: { x: number; z: number };
  private readonly to: { x: number; z: number };
  constructor(id: string, from: { x: number; z: number }, to: { x: number; z: number }, seed: number) {
    super(id, 'beaver', 'beaver', { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }, Math.hypot(to.x - from.x, to.z - from.z) / 2 + 3, 170, seed);
    this.from = from;
    this.to = to;
  }

  update(world: World): boolean {
    const { time, hour } = world;
    // Dusk and dawn (LORE.md): from 18:30 to 22:00 and 4:00 to 7:00.
    if (!withinHours(hour, 18.5, 22) && !withinHours(hour, 4, 7)) return false;
    const t = this.own(world);
    this.act.t = t;
    const length = Math.hypot(this.to.x - this.from.x, this.to.z - this.from.z);
    const swim = length / 0.55;
    const rest = 25;
    const round = (swim + rest) * 2;
    const into = t % round;
    // Out from the lodge without a branch, a rest ashore cutting one, back with it, a rest in the lodge.
    let share: number;
    let home: boolean;
    if (into < swim) { share = into / swim; home = false; }
    else if (into < swim + rest) return false;
    else if (into < swim * 2 + rest) { share = 1 - (into - swim - rest) / swim; home = true; }
    else return false;
    const x = this.from.x + (this.to.x - this.from.x) * share;
    const z = this.from.z + (this.to.z - this.from.z) * share;
    // Someone within 20 m: the slap, and it is gone under for 40 s.
    const threat = nearest(world, x, z);
    if (threat.distance < 20 && time - this.frightAt > 60) this.frightAt = time;
    const since = time - this.frightAt;
    if (since >= 1.2 && since < 40) return false;
    const slap = since < 1.2 ? since / 1.2 : 0;
    this.at.x = x;
    this.at.z = z;
    this.at.heading = home ? bearing(this.to.x, this.to.z, this.from.x, this.from.z) : bearing(this.from.x, this.from.z, this.to.x, this.to.z);
    this.swim.advance(world.state, time, this.at, .55, 1.5);
    this.at.x = this.swim.x;
    this.at.z = this.swim.z;
    this.at.heading = this.swim.heading;
    this.at.y = this.swim.surface + Math.sin(t * 2.2) * 0.01 - slap * slap * 0.3;
    this.at.pitch = slap * 0.5;
    this.at.roll = 0;
    this.act.gait = slap > 0 ? 0.3 : 1;
    this.act.feed = slap;
    this.act.extra = home ? 1 : 0;
    this.act.look = 0;
    return true;
  }
}

// --- The otter -------------------------------------------------------------------------------------------------------

/** One of a family of otters by its rock: playing in the water in the morning, two dozing on the rock after. */
class OtterHabit extends Habit {
  private readonly swim = new Swimmer();
  private frightAt = -Infinity;

  private readonly water: { x: number; z: number };
  private readonly rock: { x: number; y: number; z: number } | null;
  private readonly index: number;
  constructor(id: string, water: { x: number; z: number }, rock: { x: number; y: number; z: number } | null, index: number, seed: number) {
    super(id, 'otter', 'otter', water, 14, 150, seed);
    this.water = water;
    this.rock = rock;
    this.index = index;
  }

  update(world: World): boolean {
    const { time, hour } = world;
    const t = this.own(world);
    this.act.t = t;
    this.act.fly = 0;
    this.act.flap = 0;
    // After the morning two of them doze on the rock, flat out, till late in the afternoon.
    if (!withinHours(hour, 5, 19)) return false;
    if (this.rock && this.index < 2 && withinHours(hour, 11.5, 17)) {
      this.at.x = this.rock.x + (this.index ? 0.7 : -0.5);
      this.at.z = this.rock.z + (this.index ? 0.3 : -0.4);
      const alert = smooth(14, 4, nearest(world, this.at.x, this.at.z).distance);
      const stretch = smooth(.48, .94, Math.sin(t * .79));
      this.at.y = nearGroundAt(this.at.x, this.at.z) - .054 + .012 * Math.sin(t * 2.7);
      this.at.heading = this.seed % 6 + this.index * 2.4 + .16 * Math.sin(t * .93);
      this.at.pitch = -.14 * stretch;
      this.at.roll = (this.index ? .52 : -.44) * (1 - .7 * stretch) + .1 * Math.sin(t * 1.13);
      this.act.gait = 0;
      this.act.feed = 0;
      this.act.lift = .46 * alert + .44 * stretch;
      this.act.extra = 1;
      this.act.look = Math.sin(t * 1.18) * (.42 + .21 * alert);
      return true;
    }
    // In the water: round and round in loops of their own, under every few seconds, up to stare at whoever comes.
    const radius = 4 + this.index * 1.6;
    const turn = t * (0.42 - this.index * 0.05) * (this.index % 2 ? -1 : 1);
    const x = this.water.x + Math.cos(turn) * radius + Math.sin(t * 0.07 + this.index) * 3;
    const z = this.water.z + Math.sin(turn) * radius;
    const threat = nearest(world, x, z);
    if (threat.distance < 12 && time - this.frightAt > 40) this.frightAt = time;
    if (time - this.frightAt < 12) return false;
    // Pause to look, then keep paddling. A constant full stare used to
    // stop both their motion and all the joints of the swimming pose.
    const stare = threat.person ? smooth(45, 25, threat.distance) * (.32 + .42 * smooth(.1, .91, Math.sin(t * 1.25))) : 0;
    // Porpoising: a short arc under every 7 to 11 s, unless it is up staring.
    const period = 7 + hash01(this.index, this.seed) * 4;
    const phase = (t % period) / 2.2;
    const arcing = phase < 1 && stare < 0.5 ? Math.sin(phase * Math.PI) : 0;
    if (phase > 0.35 && phase < 0.75 && stare < 0.5) return false;
    this.at.x = x;
    this.at.z = z;
    this.at.heading = Math.atan2(-Math.sin(turn) * (this.index % 2 ? -1 : 1), -Math.cos(turn) * (this.index % 2 ? -1 : 1));
    this.swim.advance(world.state, time, this.at, radius * (.42 - this.index * .05) * (1 - stare), 4);
    this.at.x = this.swim.x;
    this.at.z = this.swim.z;
    this.at.heading = this.swim.heading;
    this.at.y = this.swim.surface - 0.16 + stare * 0.12 - arcing * 0.25;
    this.at.pitch = arcing * 0.8 - stare * 0.5;
    this.at.roll = 0;
    if (stare > 0.05 && threat.person) this.at.heading = turnToward(this.at.heading, bearing(x, z, threat.person.x, threat.person.z), stare * Math.PI);
    this.act.gait = 1 - stare;
    this.act.feed = arcing;
    this.act.lift = stare;
    this.act.extra = 0;
    this.act.look = Math.sin(t * 0.8 + this.index) * 0.3 * (1 - stare);
    return true;
  }
}

// --- The moose -------------------------------------------------------------------------------------------------------

/** A moose in its marsh: in at first light (and at dusk where the lore says), belly-deep, head under, off into the bush if you land. */
class MooseHabit extends Habit {
  /** The day it was driven off: it does not come back till the next. */
  private fledDay = -1;
  private frightAt = -Infinity;

  private readonly water: { x: number; z: number };
  private readonly bush: { x: number; z: number };
  private readonly hours: readonly [number, number][];
  constructor(id: string, water: { x: number; z: number }, bush: { x: number; z: number }, hours: readonly [number, number][], seed: number) {
    super(id, 'moose', 'moose', water, Math.hypot(bush.x - water.x, bush.z - water.z) + 4, 260, seed);
    this.water = water;
    this.bush = bush;
    this.hours = hours;
  }

  update(world: World): boolean {
    const { time, hour } = world;
    const t = this.own(world);
    this.act.t = t;
    const day = Math.floor(time / TUNING.time.daySeconds);
    let span = -1;
    for (const [from, to] of this.hours) span = Math.max(span, shareOfHours(hour, from, to));
    if (span < 0 || this.fledDay === day && time - this.frightAt > 30) return false;
    const spanSeconds = 4.5 * HOUR;
    const walk = 30;
    // It walks in out of the bush at the start, out again at the end, and off at once if someone lands near it.
    const fromStart = span * spanSeconds;
    const toEnd = (1 - span) * spanSeconds;
    const walker = nearest(world, this.water.x, this.water.z, true);
    const boat = nearest(world, this.water.x, this.water.z);
    if (this.fledDay !== day && (walker.distance < 45 || boat.distance < 22)) {
      this.fledDay = day;
      this.frightAt = time;
    }
    const fled = this.fledDay === day ? time - this.frightAt : -1;
    let share = 1;
    let out = false;
    if (fled >= 0) {
      // Head up and a long look first, then the long walk off.
      if (fled < 3) share = 1;
      else { share = 1 - Math.min(1, (fled - 3) / walk); out = true; }
    } else if (fromStart < walk) share = fromStart / walk;
    else if (toEnd < walk) { share = toEnd / walk; out = true; }
    const x = this.bush.x + (this.water.x - this.bush.x) * share;
    const z = this.bush.z + (this.water.z - this.bush.z) * share;
    const moving = share < 1 && share > 0;
    this.at.x = x;
    this.at.z = z;
    this.at.y = Math.max(ground(x, z), -1.05);
    const inbound = bearing(this.bush.x, this.bush.z, this.water.x, this.water.z);
    this.at.heading = out ? inbound + Math.PI : moving ? inbound : inbound + Math.sin(t * 0.03) * 0.5 + 0.4;
    this.at.pitch = 0;
    this.at.roll = 0;
    this.act.gait = moving ? 1 : 0;
    // Feeding: head under for 8 to 14 s, up streaming and chewing for 6 to 10.
    const period = 16 + hash01(9, this.seed) * 8;
    const into = t % period;
    const under = 8 + hash01(10, this.seed) * 6;
    const feeding = !moving && fled < 0;
    this.act.feed = feeding ? smooth(0, 1.5, into) * (1 - smooth(under, under + 1.5, into)) : 0;
    this.act.extra = feeding && into > under ? 1 - smooth(under + 1, under + 5, into) : 0;
    this.act.lift = fled >= 0 && fled < 3 ? 1 : 0;
    this.act.look = fled >= 0 && fled < 3 && walker.person ? Math.max(-1, Math.min(1, Math.sin(bearing(x, z, walker.person.x, walker.person.z) - this.at.heading))) : Math.sin(t * 0.11) * 0.3;
    return share > 0.02;
  }
}

// --- The gulls -------------------------------------------------------------------------------------------------------

/** A startled bird joins its usual flight path, then glides back once
 * the landing is clear. A second approach can interrupt the descent. */
class Flush {
  private launch = Infinity;
  private until = -Infinity;

  flight(time: number, near: boolean, rise: number, hold: number, settle: number): number {
    if (time < this.launch) this.until = -Infinity;
    if (near) {
      if (time > this.until) {
        const remaining = Math.max(0, 1 - (time - this.until) / settle);
        this.launch = time - rise * remaining;
      }
      this.until = time + hold;
    }
    return Math.max(0, Math.min(1, (time - this.launch) / rise, 1 - (time - this.until) / settle));
  }
}

type Colony = { x: number; z: number; radius: number; flush: Flush };

/** One gull of a colony on its rock: standing or wheeling over it, all of them up and screaming when you land. */
class GullHabit extends Habit {
  private readonly colony: Colony;
  private readonly perch: { x: number; y: number; z: number };
  private readonly wheeler: boolean;
  private readonly index: number;
  constructor(id: string, model: ModelName, colony: Colony, perch: { x: number; y: number; z: number }, wheeler: boolean, index: number, seed: number) {
    super(id, 'gull', model, colony, 30, 280, seed);
    this.colony = colony;
    this.perch = perch;
    this.wheeler = wheeler;
    this.index = index;
  }

  update(world: World): boolean {
    const { time, hour } = world;
    const t = this.own(world);
    this.act.t = t;
    const day = withinHours(hour, 5, 21);
    // The colony is up while anyone is within 25 m of it (ashore) or 16 m (afloat), and for 25 s after.
    if (this.wheeler && !day) return false;
    const colony = this.colony;
    const disturbed = world.people.some(p => Math.hypot(p.x - colony.x, p.z - colony.z) < colony.radius + (p.afloat ? 16 : 25));
    // Even at night the birds roosting on the rock give way.
    const share = this.wheeler ? 1 : colony.flush.flight(time, disturbed, 1.5, 25, 3);
    const radius = 12 + (this.index % 4) * 4;
    const height = 7 + (this.index % 3) * 3 + Math.sin(t * 0.3) * 1.5;
    const turn = t * (0.35 + (this.index % 3) * 0.05) * (this.index % 2 ? -1 : 1) + this.index;
    const wheelX = this.colony.x + Math.cos(turn) * radius;
    const wheelZ = this.colony.z + Math.sin(turn) * radius;
    this.at.roll = 0;
    if (share > 0) {
      this.at.x = this.perch.x + (wheelX - this.perch.x) * share;
      this.at.z = this.perch.z + (wheelZ - this.perch.z) * share;
      this.at.y = this.perch.y + height * share;
      const direction = this.index % 2 ? -1 : 1;
      this.at.heading = bearing(0, 0, -Math.sin(turn) * direction, Math.cos(turn) * direction);
      this.at.pitch = 0;
      this.at.roll = direction * -0.35 * share;
      this.act.fly = Math.min(1, share * 1.5);
      this.act.flap = disturbed || share < 0.9 ? 0.6 + 0.4 * Math.max(0, Math.sin(t * 0.7)) : Math.max(0, Math.sin(t * 0.4 + this.index)) > 0.8 ? 1 : 0;
      this.act.lift = disturbed ? Math.max(0, Math.sin(t * 2.3 + this.index)) : 0;
      this.act.feed = 0;
      this.act.look = 0;
      return true;
    }
    // On the rock: standing into the wind, a turn of the head, a call; the young begging from the nearest old one.
    this.at.x = this.perch.x;
    this.at.z = this.perch.z;
    this.at.y = this.perch.y;
    this.at.heading = (this.seed % 628) / 100 + Math.sin(t * 0.02) * 0.3;
    this.at.pitch = 0;
    this.act.fly = 0;
    this.act.flap = 0;
    this.act.look = Math.sin(t * 0.31) * 0.6;
    this.act.lift = this.model === 'gull' ? Math.max(0, Math.sin(t * 0.21) * 4 - 3) : 0;
    this.act.feed = this.model === 'gullYoung' ? 0.6 + 0.4 * Math.sin(t * 6) * Math.max(0, Math.sin(t * 0.4)) : 0;
    return true;
  }
}

// --- The whisky jack -------------------------------------------------------------------------------------------------

/** A whisky jack at a camp: hopping round the fire, flitting from perch to perch, in close to anyone sitting there. */
class JayHabit extends Habit {
  private readonly flush = new Flush();
  private readonly camp: { x: number; z: number };
  private readonly perches: { x: number; y: number; z: number }[];
  constructor(id: string, camp: { x: number; z: number }, perches: { x: number; y: number; z: number }[], seed: number) {
    super(id, 'jay', 'jay', camp, 8, 70, seed);
    this.camp = camp;
    this.perches = perches;
  }

  update(world: World): boolean {
    if (!withinHours(world.hour, 6, 20.5)) return false;
    const t = this.own(world);
    this.act.t = t;
    const stay = 5 + hash01(11, this.seed) * 4;
    const flit = 1.1;
    const leg = stay + flit;
    const step = Math.floor(t / leg);
    const into = t - step * leg;
    // Both ends of a flit belong to the ground, even if a visitor moves.
    const pick = (index: number) => this.perches[Math.floor(hash01(index, this.seed) * this.perches.length) % this.perches.length];
    const here = pick(step);
    const next = pick(step + 1);
    this.at.roll = 0;
    this.at.pitch = 0;
    const hop = Math.max(0, Math.sin(into * 4.5)) * (into < 2 ? 1 : 0);
    if (into > stay) {
      arc(this.at, here, next, (into - stay) / flit, 1.2);
    } else {
      // Two hops, a peck, a look round. Settle back on the perch before flitting.
      const shift = .15 * Math.sin(Math.PI * into / stay);
      this.at.x = here.x + Math.sin(into * .9) * shift;
      this.at.z = here.z + Math.cos(into * .7) * shift;
      this.at.y = nearGroundAt(this.at.x, this.at.z) + hop * .06;
      this.at.heading = hash01(step, this.seed + 1) * TAU + Math.floor(into / 1.6) * .8;
    }
    // Check the destination before committing to a landing. Climb first,
    // then bank around camp, keeping clear of a runner crossing underneath.
    // A clear perch can be on the far side of someone's head. Check
    // the whole low flight path in time to gain height before crossing it.
    const close = nearest(world, this.at.x, this.at.z).distance < 2.7
      || (into > stay - .55 && world.people.some(person => {
        const dx = next.x - here.x, dz = next.z - here.z;
        const u = (person.x - here.x) * dx + (person.z - here.z) * dz;
        const along = Math.max(0, Math.min(1, u / Math.max(.001, dx * dx + dz * dz)));
        return Math.hypot(person.x - here.x - along * dx, person.z - here.z - along * dz) < 2.7;
      }));
    const flight = this.flush.flight(world.time, close, 1.45, 2.1, 1.65);
    if (flight > 0) {
      const direction = this.seed % 2 ? 1 : -1;
      const angle = direction * t * 1.04;
      const x = this.camp.x + Math.cos(angle) * 4;
      const z = this.camp.z + Math.sin(angle) * 4;
      const turn = bearing(0, 0, -Math.sin(angle) * direction, Math.cos(angle) * direction);
      const across = smooth(.15, 1, flight);
      const climb = 1 - (1 - flight) ** 3;
      this.at.heading = turnToward(bearing(this.at.x, this.at.z, x, z), turn, across * Math.PI);
      this.at.x += (x - this.at.x) * across;
      this.at.z += (z - this.at.z) * across;
      this.at.y += (this.perches[0].y + 3.65 + .35 * Math.sin(t * 2) - this.at.y) * climb;
      this.at.roll = -.35 * direction * across;
    }
    if (into > stay || flight > 0) {
      this.act.fly = 1;
      this.act.flap = 1;
      this.act.gait = 0;
      this.act.feed = 0;
      this.act.look = 0;
      return true;
    }
    this.act.fly = 0;
    this.act.flap = 0;
    this.act.gait = hop;
    this.act.feed = into > 2.5 && into < 3.2 ? 1 : 0;
    this.act.look = Math.sin(into * 1.7) * 0.6;
    this.act.lift = 0;
    return true;
  }
}

// --- The raven -------------------------------------------------------------------------------------------------------

/** A raven: on the ground by a camp, walking and talking, or riding the air in wide circles over a lake. */
class RavenHabit extends Habit {
  private readonly flush = new Flush();

  private readonly centre: { x: number; z: number };
  private readonly ground: { x: number; y: number; z: number } | null;
  private readonly circle: { radius: number; height: number };
  constructor(id: string, centre: { x: number; z: number }, ground: { x: number; y: number; z: number } | null, circle: { radius: number; height: number }, seed: number) {
    super(id, 'raven', 'raven', centre, ground ? 30 : circle.radius + 6, ground ? 160 : 420, seed);
    this.centre = centre;
    this.ground = ground;
    this.circle = circle;
  }

  update(world: World): boolean {
    const { time, hour } = world;
    if (!withinHours(hour, 5.5, 20.5)) return false;
    const t = this.own(world);
    this.act.t = t;
    // Aloft: a slow circle, the wings held flat, a few beats now and then.
    const aloftPeriod = 90 + hash01(13, this.seed) * 60;
    const groundTime = this.ground ? 50 + hash01(14, this.seed) * 30 : 0;
    const into = t % aloftPeriod;
    const direction = this.seed % 2 ? 1 : -1;
    const turn = (t * 0.12 + (this.seed % 100) / 15) * direction;
    const height = this.circle.height + Math.sin(t * 0.05) * 5;
    const circleX = this.centre.x + Math.cos(turn) * this.circle.radius;
    const circleZ = this.centre.z + Math.sin(turn) * this.circle.radius;
    const circleY = (this.ground ? this.ground.y : 0) + height;
    // Lift from the actual step of the strut. Continue the walk up to
    // departure and back from the same footfall at the turn of the cycle.
    const stride = into > aloftPeriod - 6 ? 0 : Math.min(into, groundTime);
    const x = this.ground ? this.ground.x + Math.sin(stride * .13) * 2 : circleX;
    const z = this.ground ? this.ground.z + Math.cos(stride * .11) * 2 : circleZ;
    const threat = this.ground && nearest(world, x, z).distance < 7;
    const flight = this.flush.flight(time, !!threat, 4, 30, 6);
    const scheduled = Math.max(smooth(groundTime + 6, groundTime, into), smooth(aloftPeriod - 6, aloftPeriod, into));
    const landing = this.ground ? scheduled * (1 - flight) : 0;
    const y = landing > 0 ? nearGroundAt(x, z) : circleY;
    this.at.roll = 0;
    this.at.pitch = 0;
    if (landing < 1) {
      this.at.x = circleX + (x - circleX) * landing;
      this.at.z = circleZ + (z - circleZ) * landing;
      this.at.y = circleY + (y - circleY) * landing;
      this.at.heading = bearing(0, 0, -Math.sin(turn) * direction, Math.cos(turn) * direction);
      this.at.roll = direction * -0.3 * (1 - landing);
      this.act.fly = 1;
      this.act.flap = landing > 0 ? 0.8 : Math.max(0, Math.sin(t * 0.23)) > 0.85 ? 1 : 0;
      this.act.gait = 0;
      this.act.look = 0;
      this.act.extra = Math.max(0, Math.sin(t * 0.17) * 6 - 5);
      this.act.feed = 0;
      return true;
    }
    // On the ground: a strut, a pick at something, a croak with a bow.
    const walk = Math.sin(into * 0.25);
    this.at.x = x;
    this.at.z = z;
    this.at.y = y;
    this.at.heading = into * 0.13 + this.seed;
    this.act.fly = 0;
    this.act.flap = 0;
    this.act.gait = Math.abs(walk) > 0.6 ? 1 : 0;
    this.act.feed = Math.max(0, Math.sin(into * 0.9) * 3 - 2);
    this.act.extra = Math.max(0, Math.sin(into * 0.31) * 4 - 3);
    this.act.look = Math.sin(into * 0.6) * 0.7;
    return true;
  }
}

// --- Sign -----------------------------------------------------------------------------------------------------------

/** The sign an animal leaves: still, always there, lying on the ground and turned down the bank. */
class SignHabit extends Habit {
  constructor(id: string, kind: AnimalKind, model: ModelName, x: number, z: number, heading: number) {
    super(id, kind, model, { x, z }, 3, 90, seedOf(id));
    const height = ground(x, z);
    // Down the bank: the ground's fall along the heading, a metre each way.
    const ahead = ground(x + Math.sin(heading), z - Math.cos(heading));
    const behind = ground(x - Math.sin(heading), z + Math.cos(heading));
    Object.assign(this.at, { x, y: Math.max(height, -0.05) + 0.01, z, heading, pitch: Math.atan2(behind - ahead, 2), roll: 0, scale: 1 });
  }

  override get sign(): boolean {
    return true;
  }

  update(): boolean {
    return true;
  }
}

/** The bearing from a point on land down to the nearest water. */
function downToWater(x: number, z: number): number {
  const water = findGround(x, z, -30, -0.05, 1, 30, 1);
  return water ? bearing(x, z, water.x, water.z) : 0;
}

// --- The country's animals -------------------------------------------------------------------------------------------

const place = (id: string): IslandDefinition | null => (ISLANDS_BY_ID as Record<string, IslandDefinition | undefined>)[id] ?? null;

const lakeOf = (id: string) => COUNTRY.waters.find((water) => water.id === id) ?? null;

/** The deepest open middle of a lake: the piece end with the most room, nudged to where the water is. */
function lakeMiddle(id: string): { x: number; z: number; radius: number } | null {
  const lake = lakeOf(id);
  if (!lake) return null;
  let best: { x: number; z: number; radius: number } | null = null;
  for (const [ax, az, ar, bx, bz, br] of lake.pieces) {
    for (const [x, z, radius] of [[ax, az, ar], [bx, bz, br], [(ax + bx) / 2, (az + bz) / 2, (ar + br) / 2]] as const) {
      if (ground(x, z) > -2.5) continue;
      if (!best || radius > best.radius) best = { x, z, radius };
    }
  }
  return best;
}

/**
 * Every animal of the country, in a fixed order: the same list on every machine. Built once, when the look mounts.
 * Each is placed from the lake data and the places, never from a written-down point.
 */
export function populate(): Habit[] {
  const animals: Habit[] = [];
  // Loons: a pair on every main lake, a pair with this summer's chick on Kettle Lake (the nest on c-i3), a pair on
  // Button Lake (the nest on c-i6), one alone at Whistle Rock.
  const pair = (water: string, chick: boolean): void => {
    const middle = lakeMiddle(water);
    if (!middle) return;
    const loop = waterLoop(middle.x, middle.z, Math.min(55, middle.radius * 0.45), 1.5);
    if (!loop) return;
    const seed = seedOf(`loon.${water}`);
    const lead = new LoonHabit(`loon.${water}.a`, 'loon', loop, 0, seed, null);
    animals.push(lead, new LoonHabit(`loon.${water}.b`, 'loon', loop, 1, seed + 1, null));
    if (chick) animals.push(new LoonHabit(`loon.${water}.chick`, 'loonChick', loop, 0, seed + 2, lead));
  };
  for (const water of COUNTRY.mainLine) pair(water, water === 'c-foot');
  pair('c-s2', false);
  for (const islet of ['c-i3', 'c-i6']) {
    const shape = COUNTRY.islands.find((island) => island.id === islet);
    if (!shape) continue;
    const [x, z] = shape.pieces[0];
    // On the islet's south shore, at the waterline.
    const edge = findGround(x, z, -0.1, 0.45, Math.round(shape.pieces[0][2] * 0.4), Math.round(shape.pieces[0][2] * 1.8), 1);
    if (edge) animals.push(new SignHabit(`sign.nest.${islet}`, 'loon', 'loonNest', edge.x, edge.z, downToWater(edge.x, edge.z)));
  }
  const whistle = place('whistle_rock');
  if (whistle) {
    const water = roomyWater(whistle.center.x, whistle.center.z, 16, 90);
    const loop = water && waterLoop(water.x, water.z, 14, 1.0);
    if (loop) animals.push(new LoonHabit('loon.whistle_rock', 'loon', loop, 0, seedOf('loon.whistle_rock'), null));
  }
  // Herons: one at every fishing spot, standing in the shallows nearest its rings, facing them.
  for (const node of NODES) {
    if (node.typeId !== 'fishing_spot') continue;
    const { x, z } = node.position;
    const wade = findGround(x, z, -0.4, -0.08, 6, 34, 2) ?? findGround(x, z, -0.08, 0.35, 4, 40, 2);
    if (!wade) continue;
    animals.push(new HeronHabit(node, { x: wade.x, y: ground(wade.x, wade.z), z: wade.z }));
  }
  // Beavers: Trout Dam's pond (from its lodge), the coves of Kettle Lake, Fogbound.
  const beaver = (id: string, x: number, z: number, length: number): void => {
    const start = findGround(x, z, -30, -0.6, 0, 40, 2);
    const end = start && waterRun(start.x, start.z, length, 0.6, 14);
    if (start && end) {
      animals.push(new BeaverHabit(id, start, end, seedOf(id)));
      const bank = findGround(end.x, end.z, 0.2, 4, 2, 45, 1);
      if (bank) animals.push(new SignHabit(`sign.stumps.${id}`, 'beaver', 'beaverStumps', bank.x, bank.z, downToWater(bank.x, bank.z)));
    }
  };
  if (place('heron_marsh')) {
    animals.push(new LodgeBeaver(), new TroutLoon());
    const cut = lodgeRun(4 * HOUR)!;
    const bank = findGround(cut.x, cut.z, .24, 1, 2, 18, 1);
    if (bank) animals.push(new SignHabit('sign.stumps.beaver.heron_marsh', 'beaver', 'beaverStumps', bank.x, bank.z, downToWater(bank.x, bank.z)));
  }
  const kettle = lakeOf('c-foot');
  if (kettle) {
    // The ends of its two short arms are its coves.
    const [, , , bx, bz] = kettle.pieces[1];
    const [, , , cx, cz] = kettle.pieces[2];
    beaver('beaver.kettle.east', bx, bz, 40);
    beaver('beaver.kettle.west', cx, cz, 40);
  }
  const fog = place('fogbound');
  if (fog) beaver('beaver.fogbound', fog.center.x, fog.center.z, 40);
  // Otters: a family of four at Otter Rock, three at Drying Rocks, and at Boom Bay once it is in the game.
  const otters = (placeId: string, count: number): void => {
    const home = place(placeId);
    if (!home) return;
    const landing = spotPosition(home, home.landing);
    const water = roomyWater(landing.x, landing.z, 13, 60);
    if (!water) return;
    const rockPoint = findGround(landing.x, landing.z, 0.15, 1.2, 0, 16, 1);
    const rock = rockPoint ? { x: rockPoint.x, y: ground(rockPoint.x, rockPoint.z), z: rockPoint.z } : null;
    const bank = findGround(water.x, water.z, 0.1, 1.5, 2, 30, 1);
    if (bank) animals.push(new SignHabit(`sign.slide.${placeId}`, 'otter', 'otterSlide', bank.x, bank.z, downToWater(bank.x, bank.z)));
    for (let index = 0; index < count; index += 1) animals.push(new OtterHabit(`otter.${placeId}.${index}`, water, rock, index, seedOf(`otter.${placeId}`) + index * 101));
  };
  otters('otter_rock', 4);
  otters('dam_crest', 3);
  otters('boom_bay', 3);
  // Moose: the Hourglass marsh (Trout Dam's water), Plane Bay (and at dusk there), Wolf Sand. First light.
  const moose = (placeId: string, hours: readonly [number, number][]): void => {
    const home = place(placeId);
    if (!home) return;
    const water = findGround(home.center.x, home.center.z, -1.0, -0.55, 6, 90, 2);
    if (!water) return;
    const shore = findGround(water.x, water.z, 0.6, 40, 2, 60, 2);
    if (!shore) return;
    const away = Math.atan2(shore.z - water.z, shore.x - water.x);
    const bush = { x: shore.x + Math.cos(away) * 14, z: shore.z + Math.sin(away) * 14 };
    animals.push(new MooseHabit(`moose.${placeId}`, water, bush, hours, seedOf(`moose.${placeId}`)));
    animals.push(new SignHabit(`sign.tracks.${placeId}`, 'moose', 'mooseTracks', shore.x, shore.z, bearing(shore.x, shore.z, water.x, water.z)));
  };
  moose('heron_marsh', [[4.5, 9]]);
  moose('plane_bay', [[4.5, 9], [18, 21]]);
  moose('wolf_sand', [[4.5, 9]]);
  // Gulls: the colonies on Gull Rock and Whistle Rock, nine standing (two of them this year's young) and three aloft.
  const colony = (placeId: string): void => {
    const home = place(placeId);
    if (!home) return;
    const shared = { x: home.center.x, z: home.center.z, radius: Math.max(home.radiusX, home.radiusZ), flush: new Flush() };
    const perches: { x: number; y: number; z: number }[] = [];
    for (let index = 0; perches.length < 9 && index < 400; index += 1) {
      const angle = hash01(index, seedOf(placeId)) * TAU;
      const radius = 3 + hash01(index + 200, seedOf(placeId)) * Math.max(home.radiusX, home.radiusZ) * 1.3;
      const x = home.center.x + Math.cos(angle) * radius;
      const z = home.center.z + Math.sin(angle) * radius;
      const height = ground(x, z);
      // On the bare rock by the water, where they are seen: water within 5 m.
      const byWater = [0, 1, 2, 3, 4, 5, 6, 7].some((side) => ground(x + Math.cos(side * 0.785) * 5, z + Math.sin(side * 0.785) * 5) < -0.1);
      if (height > 0.25 && height < 1.8 && byWater && perches.every((perch) => Math.hypot(perch.x - x, perch.z - z) > 1.4)) perches.push({ x, y: height, z });
    }
    perches.forEach((perch, index) => {
      animals.push(new GullHabit(`gull.${placeId}.${index}`, index >= 7 ? 'gullYoung' : 'gull', shared, perch, false, index, seedOf(`gull.${placeId}`) + index * 31));
    });
    for (let index = 0; index < 3; index += 1) {
      animals.push(new GullHabit(`gull.${placeId}.air${index}`, 'gull', shared, { x: shared.x, y: 0, z: shared.z }, true, 10 + index, seedOf(`gull.${placeId}`) + 500 + index));
    }
    for (const perch of perches.slice(0, 3)) animals.push(new SignHabit(`sign.white.${placeId}.${perches.indexOf(perch)}`, 'gull', 'whiteRock', perch.x, perch.z, hash01(perches.indexOf(perch), 17) * TAU));
  };
  colony('silo_twins');
  colony('whistle_rock');
  // Whisky jacks and ravens: every camp. Two jacks a camp; a raven on the ground at every other one.
  let camps = 0;
  for (const definition of Object.values(ISLANDS_BY_ID) as IslandDefinition[]) {
    if (!definition.camp) continue;
    const fire = spotPosition(definition, definition.camp.spot);
    const perches: { x: number; y: number; z: number }[] = [];
    for (let index = 0; perches.length < 5 && index < 40; index += 1) {
      const angle = hash01(index, seedOf(definition.id)) * TAU;
      const radius = 1.8 + hash01(index + 50, seedOf(definition.id)) * 4;
      const x = fire.x + Math.cos(angle) * radius;
      const z = fire.z + Math.sin(angle) * radius;
      const height = nearGroundAt(x, z);
      if (height > 0.2) perches.push({ x, y: height, z });
    }
    if (perches.length >= 2) {
      for (let index = 0; index < 2; index += 1) animals.push(new JayHabit(`jay.${definition.id}.${index}`, fire, perches, seedOf(`jay.${definition.id}`) + index * 7));
    }
    if (camps % 2 === 0) {
      const spot = findGround(fire.x + 9, fire.z + 4, 0.3, 30, 0, 12, 1);
      if (spot) animals.push(new RavenHabit(`raven.${definition.id}`, fire, { x: spot.x, y: ground(spot.x, spot.z), z: spot.z }, { radius: 26, height: 22 }, seedOf(`raven.${definition.id}`)));
    }
    camps += 1;
  }
  // And a pair riding the air over every main lake by day.
  for (const water of COUNTRY.mainLine) {
    const middle = lakeMiddle(water);
    if (!middle) continue;
    for (let index = 0; index < 2; index += 1) {
      animals.push(new RavenHabit(`raven.${water}.${index}`, { x: middle.x, z: middle.z }, null, { radius: 45 + index * 9, height: 38 + index * 6 }, seedOf(`raven.${water}`) + index));
    }
  }
  // Keep the gull islets and deep marsh to their water birds. Woody
  // yards invite squirrels, hares prefer the burn and the old gardens.
  for (const path of CLEARINGS) {
    if (path.preset === 'marsh' || path.length < 30) continue;
    const woods = path.habitat === 'knoll' || path.habitat === 'birch';
    const forage = path.habitat === 'burn' || path.habitat === 'orchard';
    const kind = !forage && (path.id === 'home_knoll' || hash01(54, seedOf(path.id)) < (woods ? .68 : .32)) ? 'squirrel' : 'hare';
    const id = kind + '.' + path.id;
    const seed = seedOf(id);
    const run = crossing(path, seed);
    if (run) animals.push(new Forager(id, kind, run, seed));
  }
  return animals;
}

/** Kinds by place, for the notes and the sounds part: who is where. */
export function census(animals: readonly Habit[]): Record<AnimalKind, number> {
  const counts = Object.fromEntries(ANIMAL_KINDS.map((kind) => [kind, 0])) as Record<AnimalKind, number>;
  for (const animal of animals) if (!animal.sign) counts[animal.kind] += 1;
  return counts;
}

export type { IslandId };
