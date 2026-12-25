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
import { ISLANDS_BY_ID, NODES, NODES_BY_ISLAND, TUNING, spotPosition } from '../../data/index.ts';
import type { IslandDefinition, IslandId, NodeDefinition } from '../../data/index.ts';
import { CAMP_RADIUS } from '../../data/camp.ts';
import { HULL_TIERS } from '../../data/canoe.ts';
import { onBridge } from '../../data/road.ts';
import { COUNTRY } from '../../data/country.ts';
import { bushEdge, walkable } from '../../sim/country.ts';
import { bodyBlocked, solidIndex } from '../../sim/solids.ts';
import { nearGroundAt } from '../ground.ts';
import { GULL_LEDGES } from '../world/landings.ts';
import { CLEARINGS, onWay } from '../world/clearings.ts';
import type { Clearing } from '../world/clearings.ts';
import { LODGE_DOOR, lodgeRun, returningLoon, terrainHeight, waterRoughnessAt, waveGradient, waveHeight } from '../../sim/index.ts';
import type { GameState } from '../../sim/index.ts';
import { Swimmer } from './swimming.ts';
import { leapHeight } from './foragers.ts';
import { Past } from './surface.ts';
import { DEEPEST, Flight, GEAR_ROOM, SET_BACK, Watch, climbing, treads } from './moose-flight.ts';
import type { Disc } from './moose-flight.ts';
import { WayOut } from './way-out.ts';
import { GRAZE, LEGS, STRIDE, footing } from './moose-walk.ts';
import { OTTER_STRIDE } from './otter-run.ts';
import { RAVEN_STRIDE } from './birds.ts';
import type { Lope } from './otter-run.ts';
import { act, hash01, placement, seedOf, smooth, strolled } from './rig.ts';
import type { Act, Placement, Stroll } from './rig.ts';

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

/**
 * How far a bird turns its head to watch something `aside` of where its body points (radians, right is more than 0). Its eyes are in the
 * sides of its head, so the bill points well off whatever it watches: it puts the nearer eye on it, swings through a straight stare as that
 * changes, and gives up on what is right behind it.
 */
function eyeOn(aside: number, reach: number): number {
  const off = turnToward(0, aside, Math.PI);
  const turn = off - 1.12 * Math.tanh(off / .24);
  return Math.max(-reach, Math.min(reach, turn)) * (1 - smooth(2.6, 3.1, Math.abs(off)));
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
  return groundPoints(x, z, low, high, from, to, step).next().value ?? null;
}

function* groundPoints(x: number, z: number, low: number, high: number, from: number, to: number, step: number) {
  for (let radius = from; radius <= to; radius += step) {
    const around = radius === 0 ? 1 : Math.max(8, Math.round((radius * TAU) / step));
    for (let index = 0; index < around; index += 1) {
      const angle = (index / around) * TAU + radius * 0.37;
      const px = x + Math.cos(angle) * radius;
      const pz = z + Math.sin(angle) * radius;
      const height = ground(px, pz);
      if (height >= low && height <= high) yield { x: px, z: pz };
    }
  }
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

/** What an animal does by degrees, each from 0 to 1. */
const DEGREES = ['gait', 'feed', 'lift'] as const;
const JAY_DEGREES = ['feed', 'lift', 'flap'] as const;
const GULL_DEGREES = [...DEGREES, 'flap'] as const;
const RAVEN_DEGREES = [...DEGREES, 'flap', 'extra'] as const;

/**
 * How a small animal last held itself, so that it comes round, sits up, and opens or folds its wings, in the time that takes instead of
 * between two pictures. It has a hand only in what would have been a jump: everything else stays on the clock every screen shares. One that
 * has not been drawn for a moment is simply where it is.
 */
class Poise {
  private when = -Infinity;
  private turning = false;
  private readonly at = placement();
  private readonly act = act();

  /** `quick`: how fast it can come round, radians a second. It slows as it gets there. */
  hold(time: number, at: Placement, act: Act, quick: number, degrees: readonly ('extra' | 'flap' | typeof DEGREES[number])[] = DEGREES): void {
    const passed = time - this.when;
    if (passed >= 0 && passed < .25) {
      const most = quick * passed;
      const ease = (from: number, to: number, reach: number): number => (Math.abs(to - from) > reach ? from + Math.sign(to - from) * reach : to);
      const left = turnToward(0, at.heading - this.at.heading, Math.PI);
      this.turning = Math.abs(left) > most || (this.turning && Math.abs(left) > .02);
      if (this.turning) at.heading = this.at.heading + Math.max(-most, Math.min(most, left * (1 - Math.exp(-1.6 * most))));
      at.pitch = ease(this.at.pitch, at.pitch, .5 * most);
      at.roll = ease(this.at.roll, at.roll, .5 * most);
      act.look = ease(this.act.look, act.look, most);
      act.fly = ease(this.act.fly, act.fly, .6 * most);
      if (act.trail !== undefined) act.trail = ease(this.act.trail ?? 0, act.trail, .6 * most);
      const weight = act as HeronWeight;
      if (weight.hunt !== undefined) weight.hunt = ease((this.act as HeronWeight).hunt ?? 0, weight.hunt, .6 * most);
      for (const degree of degrees) act[degree] = ease(this.act[degree], act[degree], .8 * most);
    } else this.turning = false;
    this.when = time;
    Object.assign(this.at, at);
    Object.assign(this.act, act);
  }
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
function crossing(path: Clearing, seed: number, bull?: MooseHabit): Run | undefined {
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
      if (!walkable(x, z) || nearGroundAt(x, z) < .18 || bodyBlocked(x, z, .32) || bull?.onRun(x, z)) {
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

/** The share of a run covered at a share of its time: up to an even pace, and down from it. The legs go at that pace, so its best is only a quarter over the mean. */
function paced(share: number): number {
  const ramp = .22;
  const covered = (t: number): number => (t < ramp ? ramp * (t / ramp) ** 3 * (1 - t / ramp / 2) : t - ramp / 2) / (1 - ramp);
  return share <= 0 ? 0 : share >= 1 ? 1 : share < .5 ? covered(share) : 1 - covered(1 - share);
}

/** A trunk or a boulder near one end of a run that a small animal can get behind. `berth`: how far from its middle it goes round it. */
interface Den {
  x: number;
  z: number;
  berth: number;
}

/** From the end of a run straight to the edge of a den, then round it (`sense`, 0 for not at all) to where nobody sees. */
interface Way {
  x: number;
  z: number;
  dx: number;
  dz: number;
  straight: number;
  den: Den;
  angle: number;
  sense: number;
  length: number;
}

/** The way from a point to the side of a den that `hidden` names, an angle about its middle. */
function wayRound(x: number, z: number, den: Den, hidden: number): Way {
  const facing = Math.atan2(z - den.z, x - den.x), off = turnToward(0, hidden - facing, Math.PI);
  const open = Math.acos(Math.min(1, den.berth / Math.hypot(x - den.x, z - den.z)));
  const sense = Math.abs(off) <= open ? 0 : Math.sign(off), angle = sense ? facing + sense * open : hidden;
  const dx = den.x + Math.cos(angle) * den.berth - x, dz = den.z + Math.sin(angle) * den.berth - z;
  const straight = Math.hypot(dx, dz);
  return { x, z, dx: dx / straight, dz: dz / straight, straight, den, angle, sense, length: straight + (sense && (Math.abs(off) - open) * den.berth) };
}

/** What is wide enough to hide a squirrel or a hare. */
const HIDES = new Set(['spruce', 'pine', 'birch', 'snag', 'boulder', 'spot:crate']);

/** The nearest den to one end of a run, with a clear way to it and all round it. On open rock a hare makes for the thick bush, or runs clean away. */
function denNear(run: Run, end: number, hare: boolean, bull?: MooseHabit): Den | null {
  const from = { x: 0, z: 0 }, body = hare ? .3 : .2;
  alongRun(from, run, end * run.length);
  const clear = (x: number, z: number): boolean => nearGroundAt(x, z) > .15 && !bodyBlocked(x, z, body - .04) && !bull?.onRun(x, z);
  let best: Den | null = null, least = hare ? 23 : 14;
  for (const { x, z, radius, kind } of solidIndex().circles) {
    const far = Math.hypot(x - from.x, z - from.z), den = { x, z, berth: radius + body };
    if (far >= least || far < den.berth + .5 || radius < (hare ? .42 : .3) || !HIDES.has(kind)) continue;
    const facing = Math.atan2(from.z - z, from.x - x);
    let fits = true;
    for (let i = 0; i < 16 && fits; i++) fits = clear(x + Math.cos(i * TAU / 16) * den.berth, z + Math.sin(i * TAU / 16) * den.berth);
    for (const aside of [-3, 0, 3]) {
      const way = wayRound(from.x, from.z, den, facing + aside);
      for (let s = 0; s < way.straight && fits; s += .2) fits = clear(way.x + way.dx * s, way.z + way.dz * s);
    }
    if (!fits) continue;
    best = den;
    least = far;
  }
  if (best || !hare) return best;
  for (let i = -12, most = 42; i <= 12; i++) {
    const angle = Math.atan2(run.dz * end, run.dx * end) + i * .14, dx = Math.cos(angle), dz = Math.sin(angle);
    for (let s = 0; s <= most && clear(from.x + dx * s, from.z + dz * s); s += .4) {
      const x = from.x + dx * s, z = from.z + dz * s;
      if (s < 41.9 && bushEdge(x, z) < 1.2) continue;
      best = { x, z, berth: .02 };
      most = s - .4;
    }
  }
  return best;
}

/** Seconds a forager takes to hop round on the spot. */
const TURN = .46;
/** Seconds after dawn until the last of them is about its day. */
const DAWN = 16;

/** How far along it is on a leg of its circuit. */
const reached = ({ from, to, progress }: Leg): number => from + (to - from) * paced(progress);

/** One run of a forager and the stop after it. */
interface Leg {
  from: number;
  to: number;
  /** The share of the run's time gone by, seconds since it came to rest (less than 0 on the run), and seconds till it is off again. */
  progress: number;
  rested: number;
  wait: number;
  /** Where it goes from this stop. */
  next: number;
}

/** The way back out of cover: when it sets off and how long it takes, where on its circuit it ends, and whether it has to hop round there. */
interface WayBack {
  off: number;
  takes: number;
  goal: number;
  flip: boolean;
}
/** Seconds from the end of the way back until it sits as its circuit has it. */
const roundOff = (flip: boolean): number => (flip ? .1 + TURN : 0);

/** A short foraging circuit between two patches of cover. A footstep
 * interrupts the circuit. Bound away from the nearest person, wait in
 * cover, then venture out again. Only the fright lives between frames.
 * For the night, and when a storm breaks, it runs to its den and is gone. */
class Forager extends Habit {
  private readonly poise = new Poise();
  private readonly run: Run;
  private readonly dens: readonly (Den | null)[];
  /** Seconds it may take it to get home from anywhere on its run. */
  private readonly journey: number;
  private start = -Infinity;
  private leave = -Infinity;
  private from = 0;
  private cover = 0;
  private back: WayBack | null = null;
  /** The way to the den it makes for, is in or comes from, and which end of the run that is at. */
  private way: Way | null = null;
  private end = 1;
  private readonly alarm = { x: 0, z: 0 };
  private when = -Infinity;
  private shown = false;

  constructor(id: string, kind: 'squirrel' | 'hare', run: Run, seed: number, bull?: MooseHabit) {
    super(id, kind, kind, { x: run.x, z: run.z }, run.length + 1, 50, seed);
    this.run = run;
    this.dens = [-1, 1].map((end) => denNear(run, end, kind === 'hare', bull));
    this.journey = .3 + (2 * run.length + Math.max(...this.dens.map((den, i) => {
      const at = { x: 0, z: 0 };
      alongRun(at, run, (2 * i - 1) * run.length);
      return den ? Math.hypot(den.x - at.x, den.z - at.z) + 3 * den.berth : 0;
    }))) / this.flight;
  }

  /** Seconds from one stop of its circuit to the next. */
  private get beat(): number {
    return (this.kind === 'hare' ? 5 : 3.7) + hash01(81, this.seed) * 3;
  }

  /** Its circuit at `t` of its own seconds, with nobody about. */
  private leg(t: number, lo: number, hi: number): Leg {
    const duration = this.beat;
    const step = Math.floor(t / duration);
    const clock = t - step * duration;
    const [from, to, next] = [step - 1, step, step + 1].map((k) => forageStop(k, this.seed, lo, hi));
    const pace = (this.kind === 'hare' ? 3.37 : 2.9) + hash01(step + 421, this.seed) * 1.23;
    const travel = Math.min(.76 * duration, Math.max(.39, Math.abs(to - from) / pace));
    return { from, to, next, progress: clock / travel, rested: clock - travel, wait: duration - clock };
  }

  /** Metres a second to cover. */
  private get flight(): number {
    return this.kind === 'hare' ? 5.2 : 4.4;
  }

  /** Seconds it takes to reach cover. */
  private dash(): number {
    return Math.max(.3, Math.abs(this.cover - this.from) / this.flight);
  }

  /** How many bounds a run takes. In a fright each is longer. */
  private bounds(leg: Leg, stretch = 1): number {
    return Math.max(1, Math.round(Math.abs(leg.to - leg.from) / (stretch * (this.kind === 'hare' ? 1.53 : .87))));
  }

  /**
   * It comes out of cover to a stop of its circuit, to be there while the circuit rests there, and sets off as near as it can to `leave`.
   * Three and a half seconds after that it is where it would have been had nobody come, so that every screen shows the same animal again.
   * Out of its den it has further to go, and is given longer. `ahead`: its own seconds less the world's.
   */
  private wayBack(ahead: number, lo: number, hi: number): WayBack {
    const cruise = this.kind === 'hare' ? 3.7 : 3.2;
    // Not before it has caught its breath, gathered itself and hopped round.
    const early = Math.max(this.leave - (this.way ? 0 : 1.5), this.start + this.dash() + .8), late = this.leave + (this.way ? 12 : 3);
    const trip = (leg: Leg, haste: number) => ({
      goal: leg.to,
      takes: Math.max(.6, Math.abs(leg.to - this.cover) / (haste * cruise)),
      flip: (leg.to - this.cover) * (leg.to - leg.from) < 0,
    });
    let best: WayBack | null = null;
    // In good time if it can, and at a run only if it must.
    for (const haste of [1, 1.2, 1.4]) {
      for (let time = early; time < late; ) {
        const leg = this.leg(time + ahead, lo, hi), { goal, takes, flip } = trip(leg, haste), round = roundOff(flip);
        const soonest = Math.max(time - leg.rested, early + takes), latest = Math.min(time + leg.wait - .4, late) - round;
        const off = Math.min(latest, Math.max(soonest, this.leave + takes)) - takes;
        if (soonest <= latest && (!best || Math.abs(off - this.leave) < Math.abs(best.off - this.leave))) best = { off, takes, goal, flip };
        time += leg.wait + .001;
      }
      if (best) return best;
    }
    // Its circuit is out on a long run all that while. It waits for the end of it.
    const leg = this.leg(late + ahead, lo, hi), way = trip(leg, 1);
    return { ...way, off: Math.max(this.leave, late - leg.rested - way.takes) };
  }

  /** In the last half second of a stop it hops round on the spot, if it goes back the way it came. */
  private turning({ from, to, next, progress, wait }: Leg): boolean {
    return progress >= 1 && wait < TURN && (next - to) * (to - from) < 0;
  }

  /** Breaks off its circuit to run for cover. Caught in mid bound, or as it hops round, it lands first. */
  private bolt(time: number, ahead: number, lo: number, hi: number): void {
    const then = (landing: number): Leg => this.leg(time + ahead + landing, lo, hi), leg = then(0);
    let landing = this.turning(leg) ? leg.wait : 0;
    if (leg.progress < 1) {
      const airborne = (leg: Leg): number => this.bounds(leg) * paced(leg.progress);
      const next = Math.floor(airborne(leg)) + 1;
      while (landing < .5 && then(landing).progress < 1 && airborne(then(landing)) < next) landing += .01;
    }
    this.start = time + landing;
    this.back = null;
    this.from = reached(then(landing));
  }

  /** Makes for the nearer of its dens from `from`, the far one if someone stands in the way. False when it can get to neither. */
  private homeward(world: World, lo: number, hi: number, from: number): boolean {
    const r = this.run, at = { x: 0, z: 0 };
    let least = Infinity;
    for (const [i, den] of this.dens.entries()) {
      const end = 2 * i - 1;
      if (!den || (end > 0 ? hi < r.length : lo > -r.length)) continue;
      alongRun(at, r, end * r.length);
      // Behind it from whoever is nearest, or from its own run when there is nobody about.
      const { person, distance } = nearest(world, den.x, den.z), eye = person && distance < 60 ? person : r;
      const way = wayRound(at.x, at.z, den, Math.atan2(den.z - eye.z, den.x - eye.x));
      let room = Infinity;
      for (let s = Math.min(0, end * from - r.length); s <= way.length; s += .5) {
        this.put(at, way, end, end * (r.length + s));
        room = Math.min(room, nearest(world, at.x, at.z, true).distance);
        for (const { position: p } of s > 0 ? world.state.camp : []) if (p && Math.hypot(p.x - at.x, p.z - at.z) < 1.55) room = 0;
      }
      const cost = room < 2.2 ? Infinity : r.length - end * from + way.length + (room < 6 ? 30 : 0);
      if (cost >= least) continue;
      least = cost;
      this.way = way;
      this.end = end;
      this.cover = end * (r.length + way.length);
      this.leave = Infinity;
      Object.assign(this.alarm, { x: den.x, z: den.z });
    }
    return least < Infinity;
  }

  /** Puts `at` as far along its run as `distance` says, or past the end of it on the way to a den, and gives the way the distance grows there. */
  private put(at: { x: number; z: number }, way: Way | null, end: number, distance: number): [number, number] {
    const r = this.run, over = end * distance - r.length;
    if (!way || over <= 0) {
      alongRun(at, r, distance);
      const tangent = r.bow * Math.PI / r.length * Math.cos(Math.PI * distance / r.length);
      return [r.dx - r.dz * tangent, r.dz + r.dx * tangent];
    }
    if (over <= way.straight) {
      at.x = way.x + way.dx * over;
      at.z = way.z + way.dz * over;
      return [end * way.dx, end * way.dz];
    }
    const { den, sense } = way, angle = way.angle + sense * (over - way.straight) / den.berth;
    at.x = den.x + Math.cos(angle) * den.berth;
    at.z = den.z + Math.sin(angle) * den.berth;
    return [-end * sense * Math.sin(angle), end * sense * Math.cos(angle)];
  }

  update(world: World): boolean {
    const kept = world.time >= this.when && world.time - this.when < .25;
    this.when = world.time;
    this.shown = this.forage(world, kept);
    return this.shown;
  }

  /** `kept`: it was looked at a moment ago too, so it cannot be somewhere else all at once. */
  private forage(world: World, kept: boolean): boolean {
    const hare = this.kind === 'hare';
    const { time, hour } = world, [dawn, dusk] = hare ? [5, 21.5] : [6, 19.5];
    if (!withinHours(hour, dawn, dusk)) return false;
    const r = this.run, t = this.own(world), ahead = t - time, a = this.act;
    const [lo, hi] = freeRun(r, world);
    if (hi - lo < 1.4) return false;
    const strays = (at: number): boolean => at !== this.cover && (at < lo || at > hi);
    if (time < this.start - 1 || strays(this.from) || strays(this.back?.goal ?? this.from)
      || (this.way ? this.end > 0 ? hi < r.length : lo > -r.length : this.cover < lo || this.cover > hi)) this.settle();
    // It lies up through a storm. One that is out when it breaks runs for it.
    const storm = world.state.weather.kind === 'storm';
    if (storm && this.leave < Infinity && !(kept && this.shown)) {
      this.from = 0;
      this.start = this.homeward(world, lo, hi, 0) ? time - 100 : -Infinity;
      return false;
    }
    // It goes home for the night after the last stop that leaves it the time.
    const last = Math.floor((t + (dusk - hour) * HOUR - this.journey) / this.beat), bed = last * this.beat - ahead;
    const risen = time - (hour - dawn) * HOUR + 3 * hash01(12, this.seed);
    if (time < risen + DAWN && this.start < risen - 101 && !storm && this.homeward(world, lo, hi, 0)) {
      // Up at dawn, the same on every screen.
      this.start = risen - 100;
      this.from = this.cover;
      this.leave = risen;
      this.back = null;
    } else if (this.leave === Infinity && !storm && time < bed) {
      // The storm is over.
      if (kept) this.leave = time + .5 + 2 * hash01(Math.floor(time), this.seed);
      else this.settle();
    }
    let leg = this.leg(t, lo, hi), stretch = 1;
    if (this.leave > 0 && time < (this.back?.off ?? Infinity)) {
      // A paddler lingering at the far verge is outside the middle of
      // the run. Do not keep returning to their feet and alarming again.
      if (nearest(world, this.alarm.x, this.alarm.z, true).distance < 7
        || nearest(world, r.x, r.z, true).distance < 7) {
        this.leave = Math.max(this.leave, time + 2.5);
        this.back = null;
      }
      if (time > this.leave - (this.way ? 0 : 2.3)) this.back ??= this.wayBack(ahead, lo, hi);
    }
    // Seconds since it was back on its circuit, for good.
    let since = this.leave > 0 ? this.back ? time - this.back.off - this.back.takes - roundOff(this.back.flip) : -Infinity : Infinity;
    if (this.leave < Infinity && (storm || time >= bed)) {
      const sitting = since < 0 && time > this.start + this.dash() + .3 && time < (this.back?.off ?? Infinity);
      const from = since < 0 ? this.cover : reached(leg);
      if ((since >= 0 || sitting) && !strays(from) && this.homeward(world, lo, hi, from)) {
        if (sitting) {
          this.start = time;
          this.from = from;
          this.back = null;
        } else if (!storm && since >= time - bed && (!kept || time < bed + .1)) {
          this.start = bed;
          this.from = forageStop(last - 1, this.seed, lo, hi);
          this.back = null;
        } else this.bolt(time, ahead, lo, hi);
        since = -Infinity;
      } else if (storm && since >= 0) return false;
    }
    if (since >= 0) {
      const at = reached(leg);
      this.put(this.at, null, 1, at);
      const visitor = nearest(world, this.at.x, this.at.z, true);
      if (visitor.person && visitor.distance < (hare ? 6 : 4.8)) {
        const side = (visitor.person.x - this.at.x) * r.dx + (visitor.person.z - this.at.z) * r.dz;
        this.bolt(time, ahead, lo, hi);
        this.leave = this.start + 4;
        this.way = null;
        since = -Infinity;
        this.alarm.x = this.at.x;
        this.alarm.z = this.at.z;
        // At arm's length, or if the visitor is already on the verge,
        // do not bolt a few centimetres and freeze beside their boots.
        const towardStart = Math.abs(side) < .5 ? at > (lo + hi) * .5 : side > 0;
        this.cover = towardStart ? lo : hi;
        if (Math.abs(this.cover - at) > .6) world.onStartle?.(hare ? 'hare' : 'squirrel', this.at.x, this.at.z);
      }
    }
    const hiding = since < 0 && time >= this.start && time < (this.back?.off ?? Infinity);
    /** The share of the hop round at the end of the way back. */
    let round = 1;
    if (hiding) {
      const dash = this.dash(), gone = time - this.start;
      // Out of sight.
      if (this.way && gone >= dash) return false;
      leg = { from: this.from, to: this.cover, next: (lo + hi) / 2, progress: gone / dash, rested: gone - dash, wait: (this.back?.off ?? Infinity) - time };
      stretch = 1.32;
    } else if (this.back && time >= this.start) {
      const { off, takes, goal } = this.back, gone = time - off - takes;
      if (gone < 0) leg = { from: this.cover, to: goal, next: leg.next, progress: 1 + gone / takes, rested: gone, wait: Infinity };
      else {
        leg.rested = Math.min(leg.rested, since);
        if (since < 0) round = Math.max(0, 1 + since / TURN);
      }
    }
    const { from, to, next, progress, rested, wait } = leg;
    const [aheadX, aheadZ] = this.put(this.at, this.way, this.end, reached(leg));
    const direction = to < from ? -1 : 1;
    let walking = progress < 1 && Math.abs(to - from) > .02;
    const bounds = this.bounds(leg, stretch);
    let foot = bounds * paced(progress), turned = 0;
    a.stride = Math.abs(to - from) / bounds;
    const hopping = this.turning(leg) ? 1 - wait / TURN : round < 1 ? round : 0;
    if (hopping || round < 1) {
      walking = hopping > 0;
      foot = hopping;
      turned = Math.PI * (smooth(.16, .9, foot) - +(round < 1));
      a.stride = 0;
    }
    const hop = walking ? Math.sin(foot * Math.PI) ** 2 : 0;
    this.at.y = nearGroundAt(this.at.x, this.at.z) + hop * leapHeight(hare ? 'hare' : 'squirrel', a.stride);
    const look = Math.sin(t * .95 + .59 * Math.sin(t * 1.43));
    // It sits up by degrees after a run, and gathers itself in the third of a second before the next.
    const settled = walking ? 0 : smooth(0, .5, rested) * smooth(0, .3, (next - to) * direction < 0 ? wait - TURN : wait);
    this.at.heading = bearing(0, 0, aheadX * direction, aheadZ * direction) + turned + .18 * look * settled;
    a.gait = walking ? .38 + .62 * hop : 0;
    a.t = walking ? foot : t;
    // Hares listen for longer. A squirrel will sit up briefly between
    // mouthfuls. Ease both motions so the head never snaps into place.
    a.lift = settled * (hiding ? .89 : smooth(.26, .83, Math.cos(t * (hare ? 1.59 : 2.13) + look)));
    a.feed = hiding ? 0 : settled * (1 - a.lift) * smooth(-.47, .46, Math.sin(t * 2.51 + .84 * look));
    a.look = settled * Math.sin(t * (hare ? 2.38 : 3.2)) * (.21 + .23 * a.lift);
    a.extra = 1 - settled;
    this.poise.hold(time, this.at, a, hare ? 14 : 17, [...DEGREES, 'extra']);
    return true;
  }

  /** Whatever it was at is over: it is where its circuit has it. */
  private settle(): void {
    this.start = this.leave = -Infinity;
    this.cover = this.from = 0;
    this.back = this.way = null;
  }
}

// --- The loon --------------------------------------------------------------------------------------------------------

/** A loon of a pair (or the chick): out on open water all day and all night, round a slow loop of its lake. */
class LoonHabit extends Habit {
  private readonly swim = new Swimmer();
  private readonly poise = new Poise();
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
    // Either bird can surface .03 of a lap off its mark. Leave .02 of
    // a lap between them even when they both surface toward one another.
    return time * this.pace + this.slot * .08 + this.fled;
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
      // The chick rides its own wave, nearly a metre astern. Borrow
      // only the parent's dive, never the height of its wing stretch.
      const { x, z } = this.at;
      const roughness = waterRoughnessAt(x, z, world.state.weather.stormLevel);
      const slope = waveGradient(x, z, time, roughness);
      const dive = this.lead.act.feed;
      this.at.heading = parent.heading + Math.sin(t * 0.21) * 0.3;
      const dx = Math.sin(this.at.heading), dz = -Math.cos(this.at.heading);
      this.at.y = waveHeight(x, z, time, roughness) - .012 + .004 * Math.sin(t * 12.4) - .34 * dive;
      this.at.pitch = .8 * Math.atan(slope.x * dx + slope.z * dz) + (dive ? parent.pitch : 0);
      this.at.roll = .8 * Math.atan(slope.z * dx - slope.x * dz);
      this.act.gait = this.lead.act.gait;
      this.act.look = Math.sin(t * 0.37) * .7 * (1 - dive);
      this.act.feed = dive;
      this.act.lift = 0;
      return true;
    }
    // Its own dives: one in every 50 to 80 seconds, under for 12 to 25.
    const period = 50 + hash01(1, this.seed) * 30;
    const dive = (when: number): { cycle: number; into: number; under: number } => {
      const shifted = when + hash01(2, this.seed) * period;
      const cycle = Math.floor(shifted / period);
      return { cycle, into: shifted - cycle * period, under: 12 + hash01(cycle, this.seed) * 13 };
    };
    // Down: a second's tilt and sink, unseen, then a second's rise. Its place round the loop jumps while it is under.
    const depth = (into: number, under: number): number => (into < under ? Math.min(1, into) - Math.max(0, into - under + 1) : 0);
    const own = dive(time);
    const { cycle } = own;
    let { into, under } = own;
    // Someone comes within 28 m: it goes down at once, from as deep as it already was, and comes up 70 m on round its lake.
    const threat = nearest(world, this.at.x, this.at.z);
    if (threat.distance < 28 && time - this.frightAt > 30) {
      this.frightAt = time - depth(into, under);
      this.pendingFlight = true;
    }
    // Keep the visible dive at the point of alarm. Change the surfacing
    // location only once the last tail feathers are below the waves.
    if (this.pendingFlight && time - this.frightAt >= 1) {
      this.pendingFlight = false;
      this.fled += 70 / (TAU * Math.max(this.loop.rx, this.loop.rz));
    }
    // It stays down 24 seconds, and on to the end of any dive of its own that it would have come up in the middle of.
    const fright = time - this.frightAt;
    if (fright >= 0 && fright < 50) {
      const next = dive(this.frightAt + 24);
      const down = 24 + Math.max(0, next.under - next.into);
      if (fright < down) [into, under] = [fright, down];
    }
    const diving = into < under;
    const sink = depth(into, under);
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
    const watch = threat.person ? smooth(60, 45, threat.distance) : 0;
    this.act.look = (1 - sink) * (Math.sin(t * 0.23) * 0.6 * (1 - .8 * watch)
      - (threat.person && watch ? watch * eyeOn(bearing(this.at.x, this.at.z, threat.person.x, threat.person.z) - this.at.heading, .95) : 0));
    // Now and then it rears up and beats its wings: the loon's stretch, three seconds in every four minutes or so.
    const stretchPeriod = 200 + hash01(5, this.seed) * 80;
    const stretch = (t % stretchPeriod) / 3;
    this.act.lift = !diving && stretch < 1 ? Math.sin(stretch * Math.PI) : 0;
    this.at.pitch = loonPitch(this.act.lift, sink, into < 1);
    this.at.y += this.act.lift * 0.08;
    this.poise.hold(time, this.at, this.act, 9);
    return true;
  }
}

// --- The heron -------------------------------------------------------------------------------------------------------

/** How long a heron takes to fly in to a spot that is ready again, or off one that is fished out, seconds. */
export const HERON_FLIGHT_SECONDS = 6;
/** So long it leans out and waits before it stabs, seconds. */
const HERON_STABS = 2.7;
/** It takes fright within this many metres (LORE.md: "when you come within 10 m"). */
export const HERON_FRIGHT_METRES = 10;
/** It is well up and away before a running bull that far off comes by. */
const HERON_MAKES_WAY = 17;
/** It knows of somebody this near, metres, and takes so long to change its feet over, seconds. */
const HERON_SEES = 70;
const HERON_SHIFTS = 1.7;
/** Seconds to a beat of its wings, and how far it lays itself over for each radian it has to turn. */
const HERON_BEAT = .95;
const HERON_BANK = .3;
/** Leaving, it comes round on its feet by this share of the way it has to turn, and no farther than so many radians. The rest is one bank in the air. */
const HERON_STEPS_ROUND = .42;
const HERON_STEPS_MOST = 1.2;
/** Seconds after it takes fright that its turn is done, that it begins to be drawn into its straight road, and that it is on it. */
const HERON_ROUND = 2;
const HERON_DRAWN = .75;
const HERON_JOINS = 2.5;
/** It flies the first of its road at this pace, metres a second. */
const HERON_PACE = 1.9;
/** It never lays itself over farther than this, radians. */
const HERON_STEEPEST = .72;
/** Seconds after it takes fright that it leaves the bottom, and before it stands that it comes down on it. */
const HERON_SPRINGS = .6;
const HERON_LANDS = .85;
/** Seconds after it takes fright that its straight road is timed from. */
const HERON_ROAD = .5;
/** Metres its hips are over where they rest with its legs out straight. */
const HERON_TALL = .045;
/**
 * How it carries its weight, by the second: when, how much, and how fast that changes then (a second). As it springs, from the start.
 * As it comes down, from when its feet are on the bottom: it goes on until it has shaken itself out and stands.
 */
type HeronKeys = readonly (readonly [when: number, value: number, pace: number])[];
const HERON_SPRING: Record<'back' | 'rear' | 'tuck' | 'crane', HeronKeys> = {
  back: [[0, 0, 0], [.27, .04, 0], [.6, -.36, -1.7], [.94, -.6, 0], [1.9, 0, 0]],
  rear: [[0, 0, 0], [.27, -.42, 0], [.6, .02, 1.3], [.92, .24, 0], [1.7, -.02, -.2], [2.5, -.15, 0]],
  tuck: [[0, 0, 0], [.27, .34, 0], [.6, -.15, 0], [1.05, 0, .4], [2.1, 1, 0]],
  crane: [[0, 0, 0], [.2, 0, 0], [.56, 1, 0], [.84, .9, -.5], [1.7, 0, 0]],
};
/**
 * Its legs off the bottom, by the second since each foot left it. The front foot is drawn up off a bent hock while the back one still
 * drives, and that one leaves last, straight out behind the push. Off the bottom neither is let hang: the thigh swings back at once and the
 * foot is drawn after it, in one sweep, the back leg a short beat behind the front one. It goes on more and more gently until both lie straight
 * out behind, a hand's breadth of air under the tail, the feet well past the end of it.
 */
const HERON_LIFTS = { front: .42, back: .585 } as const;
const HERON_LEGS: Record<'front' | 'back', Record<'shank' | 'tarsus', HeronKeys>> = {
  front: {
    shank: [[0, -.62, 0], [.18, -.96, -.9], [.48, -1.1, -.3], [.88, -1.21, -.22], [1.28, -1.305, 0]],
    tarsus: [[0, .74, 0], [.13, .84, 0], [.42, -.44, -3.4], [.88, -1.17, -.6], [1.28, -1.36, 0]],
  },
  back: {
    shank: [[0, -.6, -.8], [.32, -.98, -.85], [.72, -1.2, -.28], [1.12, -1.305, 0]],
    tarsus: [[0, -.6, 0], [.1, -.5, 0], [.32, -.72, -1.7], [.72, -1.17, -.6], [1.12, -1.36, 0]],
  },
};
/** Seconds its legs are behind its body as it comes round, and its toes behind its shins, as the air draws them along. */
const HERON_DRAGS = .07;
const HERON_ALIGHT: Record<'sink' | 'back' | 'rear' | 'tuck' | 'reach' | 'poise' | 'right' | 'left', HeronKeys> = {
  sink: [[0, .015, .8], [.3, .215, 0], [.5, .19, -.15], [1.2, -.022, 0], [1.6, 0, 0]],
  back: [[-.7, 0, 0], [-.16, .12, 0], [0, .1, -.4], [.34, -.05, 0], [1, .012, 0], [1.6, 0, 0]],
  rear: [[-1.7, -.15, 0], [-.4, .66, 0], [0, .46, -1.5], [.33, -.24, 0], [.55, -.22, .1], [1.2, .05, 0], [1.7, 0, 0]],
  tuck: [[-1.35, 1, 0], [-.4, 0, 0], [.05, .02, .2], [.4, .52, 0], [.6, .46, -.5], [1.25, -.05, 0], [1.7, 0, 0]],
  reach: [[-.75, 0, 0], [-.28, 1, 0], [-.01, 0, 0]],
  poise: [[-.65, 0, 0], [-.1, 1, 0], [.26, -.9, 0], [.8, 0, 0]],
  // How far open each wing is. They are wide and high as it feels the bottom and go up over its back, half shut and the hand still spread, while
  // the legs give. As it stops sinking the hands slide home, one after the other, and are shaken into place as it begins to stand up.
  right: [[.03, 1, 0], [.38, .78, -1.05], [.65, .5, -1.0], [.88, .27, -.9], [1.2, 0, 0]],
  left: [[.07, 1, 0], [.42, .78, -1.05], [.7, .5, -1.0], [.93, .27, -.9], [1.26, 0, 0]],
};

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

type HeronWeight = import('./birds.ts').HeronAct;

/** The heron at one fishing spot: there while it is ready, gone while it rests. */
export class HeronHabit extends Habit {
  private readonly poise = new Poise();
  private frightAt = -Infinity;
  private clearSince = -Infinity;
  /** When it last came down: it settles before it wades or strikes again. */
  private landed = -Infinity;
  private away: { x: number; y: number; z: number };
  /** Which foot it stands on in front (`Act.stance`), which it would rather, and when it began to change them over. */
  private stance = -1;
  private wanted = 0;
  private shifting = -Infinity;
  /** The bull that feeds in its marsh, if one does. */
  bull: MooseHabit | undefined;

  readonly node: NodeDefinition;
  private readonly stand: { x: number; y: number; z: number };
  constructor(node: NodeDefinition, stand: { x: number; y: number; z: number }) {
    super(`heron.${node.id}`, 'heron', 'heron', { x: stand.x, z: stand.z }, 70, 210, seedOf(node.id));
    this.node = node;
    this.stand = stand;
    // Where it flies to and from: 70 m along the shore, low over the water. Its own way if that is open, or the
    // nearest way round from it that keeps its wings clear of the woods.
    const own = hash01(3, this.seed) * TAU;
    const road = (turn: number): { x: number; y: number; z: number } =>
      ({ x: stand.x + Math.cos(own + turn) * 70, y: stand.y + 9, z: stand.z + Math.sin(own + turn) * 70 });
    const shut = (to: { x: number; z: number }): number => {
      let land = 0;
      for (let far = 10; far <= 70; far += 5) {
        for (const aside of [-4, 0, 4]) {
          const x = stand.x + ((to.x - stand.x) * far - (to.z - stand.z) * aside) / 70;
          const z = stand.z + ((to.z - stand.z) * far + (to.x - stand.x) * aside) / 70;
          if (ground(x, z) > 0) land += 1;
        }
      }
      return land;
    };
    this.away = road(0);
    let least = shut(this.away);
    for (let step = 1; step <= 12 && least > 0; step += 1) {
      for (const side of [1, -1]) {
        const other = road((side * step * Math.PI) / 12);
        const land = shut(other);
        if (land < least) [this.away, least] = [other, land];
      }
    }
  }

  /** A curve through its keys, that goes on at the pace each one names. Still before the first and after the last. */
  private keyed(keys: HeronKeys, when: number): number {
    const k = keys.findIndex(([at]) => at > when);
    if (k <= 0) return keys[k < 0 ? keys.length - 1 : 0][1];
    const [from, a, out] = keys[k - 1], [to, b, into] = keys[k], long = to - from, u = (when - from) / long;
    return a + (b - a) * u * u * (3 - 2 * u) + long * u * (1 - u) * (out * (1 - u) - into * u);
  }

  /** Its weight and its wings so many seconds after its feet came down on the bottom (less than 0: before), by a share. */
  private alight(when: number, share = 1): void {
    const act = this.act as HeronWeight, { sink, back, rear, tuck, reach, right, left } = HERON_ALIGHT;
    act.sink = share * this.keyed(sink, when);
    act.back = share * this.keyed(back, when);
    act.rear = share * this.keyed(rear, when);
    act.tuck = share * this.keyed(tuck, when);
    act.reach = share * this.keyed(reach, when);
    act.right = share * this.keyed(right, when);
    act.left = share * this.keyed(left, when);
    // One wing is home a little before the other, and it shakes the two into place.
    act.shake = when < 1.62 ? share * .1 * Math.sin((when - 1.2) * TAU * 3.3) * smooth(1.2, 1.29, when) * smooth(1.62, 1.36, when) : 0;
  }

  /**
   * Its way off, so many seconds after it took fright: how far round it has come of `turn`, from where it stood, where it is and how fast it
   * goes. It comes part of the way round on its feet, springs the way it then faces, and flies the rest as one bend. The bend is let run
   * into its straight road, and it points along whatever comes of the two.
   */
  private leave(stood: number, turn: number, seconds: number): { heading: number; x: number; z: number; pace: number } {
    const share = 6 * (HERON_JOINS - HERON_ROAD) / (HERON_FLIGHT_SECONDS - HERON_ROAD) / (HERON_FLIGHT_SECONDS - HERON_ROAD);
    const far = Math.hypot(this.away.x - this.stand.x, this.away.z - this.stand.z), joined = (HERON_JOINS - HERON_ROAD) / (HERON_FLIGHT_SECONDS - HERON_ROAD);
    const top = far * share * (1 - joined);
    const steps = HERON_STEPS_MOST * Math.tanh(HERON_STEPS_ROUND * turn / HERON_STEPS_MOST);
    const rounds: HeronKeys = [[.03, 0, 0], [HERON_SPRINGS, steps, .8 * turn], [HERON_ROUND, turn, 0]];
    const paces: HeronKeys = [[.34, 0, 0], [HERON_SPRINGS, HERON_PACE, 6], [HERON_JOINS, top, 6.3]];
    const heading = this.keyed(rounds, seconds), pace = this.keyed(paces, seconds);
    let { x, z } = this.stand;
    if (seconds <= HERON_SPRINGS) return { heading, x, z, pace };
    if (seconds >= HERON_JOINS) return { heading: turn, x, z, pace: top };
    // The bend flown to here, and on to where it should have run into the road.
    let [ex, ez] = [x, z];
    for (const [from, to] of [[HERON_SPRINGS, seconds], [seconds, HERON_JOINS]]) {
      const step = (to - from) / 16;
      for (let i = 0; i < 16; i += 1) {
        const when = from + (i + .5) * step, way = stood + this.keyed(rounds, when), long = step * this.keyed(paces, when);
        ex += long * Math.sin(way);
        ez -= long * Math.cos(way);
      }
      if (to === seconds) [x, z] = [ex, ez];
    }
    const along = far * joined * joined * (3 - 2 * joined), road = stood + turn;
    const [mx, mz] = [this.stand.x + along * Math.sin(road) - ex, this.stand.z - along * Math.cos(road) - ez];
    const long = HERON_JOINS - HERON_DRAWN, u = Math.max(0, seconds - HERON_DRAWN) / long, drawn = u * u * (3 - 2 * u), pulls = 6 * u * (1 - u) / long;
    const vx = pace * Math.sin(stood + heading) + mx * pulls, vz = -pace * Math.cos(stood + heading) + mz * pulls;
    const way = Math.atan2(vx, -vz), near = stood + heading;
    return { heading: heading + Math.atan2(Math.sin(way - near), Math.cos(way - near)), x: x + mx * drawn, z: z + mz * drawn, pace: Math.hypot(vx, vz) };
  }

  /**
   * How its feet follow as it comes round by `heading`. The foot on the side it turns to steps out first and then the other, unless it has so
   * little to turn that it can do it over both. Off the bottom the legs hang back after the body, which was at `behind` a moment ago.
   */
  private stepRound(act: HeronWeight, turn: number, heading: number, behind: number, seconds: number): void {
    const steps = HERON_STEPS_MOST * Math.tanh(HERON_STEPS_ROUND * turn / HERON_STEPS_MOST), stepped = Math.abs(steps) > .3 ? steps : 0;
    const off = smooth(HERON_SPRINGS - .02, HERON_SPRINGS + .5, seconds);
    for (const side of ['R', 'L'] as const) {
      const from = (side === 'R') === turn > 0 ? .07 : .25, share = Math.max(0, Math.min(1, (seconds - from) / .18));
      const stood = stepped * smooth(.14, .86, share) - heading;
      act[`twist${side}`] = stood + (behind - heading - stood) * off;
      act[`step${side}`] = stepped ? Math.sin(Math.PI * share) ** 2 : 0;
    }
  }

  /** Its two legs so many seconds after it took fright: which is in front goes by `stance`, and each leaves the bottom on its own time. */
  private legs(act: HeronWeight, seconds: number): void {
    for (const side of ['R', 'L'] as const) {
      const front = side === 'R' ? smooth(0, .5, act.stance ?? 0) : 1 - smooth(.5, 1, act.stance ?? 0);
      const since = seconds - HERON_LIFTS.back - (HERON_LIFTS.front - HERON_LIFTS.back) * front;
      act[`swung${side}`] = smooth(0, .15, since);
      for (const bone of ['shank', 'tarsus'] as const) {
        const behind = this.keyed(HERON_LEGS.back[bone], since);
        act[`${bone}${side}`] = behind + (this.keyed(HERON_LEGS.front[bone], since) - behind) * front;
      }
      const late = since - HERON_DRAGS, behind = this.keyed(HERON_LEGS.back.tarsus, late);
      act[`toe${side}`] = behind + (this.keyed(HERON_LEGS.front.tarsus, late) - behind) * front;
    }
  }

  /** How far spent the splash is, 0 to 1, so many seconds after its feet left the water or came down on it. 0: there is none. */
  private rocking(seconds: number): number {
    return seconds > 0 && seconds < 1.8 && this.stand.y < -.03 ? seconds / 1.8 : 0;
  }

  /**
   * One foot stands before the other, and which one matters to whoever looks on: from ahead of it and to its left, a left foot in front
   * hides the right leg behind it, and the two look like one crooked one. So it changes them over as somebody comes round it. In the air
   * and on first sight it has only to choose. `calm`: it stands on both feet and has nothing else to do.
   */
  private feet(time: number, facing: number, threat: { person: Person | null; distance: number }, calm: boolean): number {
    if (threat.person && threat.distance < HERON_SEES) {
      const from = Math.sin(2 * (bearing(this.stand.x, this.stand.z, threat.person.x, threat.person.z) - facing));
      if (Math.abs(from) > .2) this.wanted = from < 0 ? 1 : 0;
    }
    if (this.stance < 0 || this.act.trail === 1) this.stance = this.wanted;
    const gone = (time - this.shifting) / HERON_SHIFTS;
    if (gone >= 0 && gone < 1) return this.stance ? gone : 1 - gone;
    if (calm && this.stance !== this.wanted) [this.stance, this.shifting] = [this.wanted, time];
    return this.shifting === time ? 1 - this.stance : this.stance;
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
    // Fright: someone within 10 m, or a bull coming by at a trot, and it is standing. It comes back once nobody has been within 25 m for 20 s.
    const threat = nearest(world, this.stand.x, this.stand.z);
    // Finish a previous return before testing a new approach. A visitor
    // waiting at the rings must not keep re-launching an absent heron.
    const returnAt = Math.max(this.clearSince, this.frightAt + HERON_FLIGHT_SECONDS) + 20;
    if (time >= returnAt + HERON_FLIGHT_SECONDS) this.frightAt = -Infinity;
    const homing = this.frightAt > -Infinity && time >= returnAt;
    if (threat.distance < 25 && !homing) this.clearSince = time;
    const crowded = threat.distance < HERON_FRIGHT_METRES || (this.bull?.coming(this.stand.x, this.stand.z) ?? Infinity) < HERON_MAKES_WAY;
    if (crowded && !resting && this.frightAt === -Infinity) {
      // Someone already at the rings as they come right again keeps it away. It takes no fright in the air: it lands first.
      const since = times ? time - times.ready : -1;
      if (since < 0 || since >= HERON_FLIGHT_SECONDS) this.frightAt = time;
      else if (since < .25) this.frightAt = time - HERON_FLIGHT_SECONDS;
    }
    const sinceFright = time - this.frightAt;
    let flight = -1;
    let leaving = false;
    if (resting) {
      // Fished out: it lifts off as the spot is, unless the angler had already put it up, and is gone till it is ready.
      const since = sinceFright < Infinity ? sinceFright : times ? time - times.spent : Infinity;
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
    const strikePeriod = 22 + hash01(7, this.seed) * 20;
    // It leans out over the water, waits without a stir, stabs, and draws the bill up again to swallow. In deeper water the bill has less far to go.
    const stoop = .6 - .21 * smooth(.13, .36, -this.stand.y);
    const strikeAt = (when: number): number => {
      const into = when % strikePeriod;
      return (.4 * smooth(0, 1.6, into) + stoop * smooth(HERON_STABS, HERON_STABS + .16, into)) * smooth(HERON_STABS + 1.7, HERON_STABS + .5, into);
    };
    const swallow = (when: number): number => {
      const since = when % strikePeriod - HERON_STABS;
      return .45 * smooth(1.6, 2.1, since) * smooth(3.4, 2.6, since);
    };
    // Between two hunts, after every other strike, it stands easy and rests one leg and then the other: draws it up out of the water, holds
    // it, and sets it down where it was, before it leans out again.
    const rests = (when: number): number => [0, 1, 0, -1][((Math.floor(when / strikePeriod) % 4) + 4) % 4];
    const restAt = (when: number): number => {
      const since = when % strikePeriod - HERON_STABS;
      return rests(when) * smooth(3.4, 5.1, since) * smooth(13, 11.4, since);
    };
    const perch = (when: number): number => facing + Math.sin(when * 0.05) * 0.15;
    const alarm = threat.distance < 25 ? smooth(25, 14, threat.distance) : 0;
    // It hunts leant out low over the water on both feet, its neck reaching. With the strike that ends: it stands up to swallow, or to rest,
    // and then leans out again. Nor does it hunt with somebody coming.
    const hunting = (when: number): number => {
      const since = when % strikePeriod - HERON_STABS, again = rests(when) ? 13 : 3.2;
      return (1 - alarm) * (1 - smooth(.16, .5, since) * smooth(again + 2.6, again, since));
    };
    // It has both feet down before anyone is near enough to put it up.
    const footed = smooth(17, 23, threat.distance);
    const settled = (when: number): number => smooth(.6, 2, Math.abs(when - this.landed));
    const watch = threat.person ? smooth(40, 28, threat.distance) : 0;
    const gaze = Math.sin(t * 0.17) * 0.25 * (1 - .8 * watch)
      - (threat.person && watch ? watch * eyeOn(bearing(this.stand.x, this.stand.z, threat.person.x, threat.person.z) - perch(t), 1.05) : 0);
    const still = (when: number): boolean => restAt(when) * footed === 0 && strikeAt(when) === 0;
    this.act.stance = this.feet(time, facing, threat, flight < 0 && settled(time) === 1 && still(t) && still(t + HERON_SHIFTS));
    if (flight >= 0) {
      // Off low over the water with a croak, the neck drawn in, the legs trailing; in, the same road the other way.
      // `seconds` since it took fright, or until it stands. Leaving, it gathers itself under opening wings, throws its weight up off both
      // feet with the first downstroke, and banks round to its road. Coming in it swings round to face the water, rears up and stalls on wide
      // wings with its feet put out, comes down on them, sinks, and folds its wings as it rises again.
      const act = this.act as HeronWeight, seconds = flight * HERON_FLIGHT_SECONDS, spread = leaving ? HERON_SPRINGS : HERON_LANDS;
      arc(this.at, this.stand, this.away, Math.max(0, seconds - (leaving ? HERON_ROAD : spread)) / (HERON_FLIGHT_SECONDS - (leaving ? HERON_ROAD : spread)), 3);
      const road = this.at.heading + (leaving ? 0 : Math.PI);
      // The heading it left, or the one it will stand at.
      const stood = perch(leaving ? t - seconds : t + seconds);
      const turn = turnToward(stood, road, Math.PI) - stood;
      // Coming in, it turns only while its feet are off the bottom.
      const round = leaving ? 0 : smooth(HERON_LANDS + .06, 2.1, seconds);
      this.at.heading = stood + turn * round;
      this.at.pitch = 0;
      // It lays itself over into the turn, the steeper the farther round it has to go, on wings held out, and rocks a little on its way after.
      const rocks = .16 * Math.sin(1.9 * seconds + 1.4 * Math.sign(turn));
      let ahead = -turn * round * smooth(2.7, 1.5, seconds);
      if (leaving) {
        // Its body goes the way it points, all along the bend, and is laid over as far as the bend asks at that pace.
        const rounding = (when: number): number => this.leave(stood, turn, when).heading;
        const now = this.leave(stood, turn, seconds), pull = now.pace * (rounding(seconds + .05) - rounding(seconds - .05)) / .1 / 9.8;
        if (seconds < HERON_JOINS) [this.at.x, this.at.z] = [now.x, now.z];
        this.at.heading = stood + now.heading;
        this.at.roll = -HERON_STEEPEST * Math.tanh(pull / HERON_STEEPEST) * smooth(HERON_SPRINGS - .02, HERON_SPRINGS + .3, seconds) * (1 - .65 * smooth(1.5, 2.1, seconds)) + rocks * smooth(1.6, 2.6, seconds);
        // The head goes first, to where the body will be.
        ahead = 1.35 * (rounding(seconds + .4) - now.heading) * smooth(0, .15, seconds);
        this.stepRound(act, turn, now.heading, rounding(seconds - HERON_DRAGS), seconds);
      } else this.at.roll = Math.max(-HERON_STEEPEST, Math.min(HERON_STEEPEST, -HERON_BANK * turn)) * Math.sin(Math.PI * round) + rocks * smooth(1.2, 2.2, seconds);
      act.poise = 0;
      if (leaving) {
        // Its hips go down and up again faster and faster: as far as its legs reach they take it, and from there it is in the air.
        const low = -.22, bottom = .27, push = seconds - bottom, long = HERON_SPRINGS - bottom, spent = (HERON_TALL - low) / long ** 2;
        const gone = Math.max(0, seconds - HERON_SPRINGS), pace = 2 * spent * long;
        const hips = push < 0 ? low * smooth(0, bottom, seconds) : gone > 0 ? HERON_TALL + .34 * pace * (1 - Math.exp(-gone / .34)) : low + spent * push * push;
        const feet = Math.max(0, hips - HERON_TALL), leaves = 1 - smooth(1.1, 2.6, seconds);
        this.at.y += feet * leaves;
        const { back, rear, tuck, crane } = HERON_SPRING;
        // Put up again before it has settled, it goes on from there.
        this.alight(HERON_LANDS + time - this.landed, 1 - smooth(0, .24, seconds));
        act.sink = (act.sink ?? 0) - Math.min(HERON_TALL, hips) * leaves;
        act.back = (act.back ?? 0) + this.keyed(back, seconds);
        act.rear = (act.rear ?? 0) + this.keyed(rear, seconds);
        act.tuck = (act.tuck ?? 0) + this.keyed(tuck, seconds);
        act.crane = this.keyed(crane, seconds);
        act.fly = .5 * smooth(0, .3, seconds) + .5 * smooth(HERON_SPRINGS, 1.2, seconds);
        act.trail = smooth(HERON_SPRINGS + .02, 1.3, seconds);
        this.legs(act, seconds);
        // Open from wherever they were: shut, or on their way there.
        const flung = smooth(0, .3, seconds);
        act.right = (act.right ?? 0) + (1 - (act.right ?? 0)) * flung;
        act.left = (act.left ?? 0) + (1 - (act.left ?? 0)) * flung;
        // The first downstroke goes with the spring. The first beats are the deepest, and quick.
        const beaten = Math.sqrt(Math.max(0, seconds - .34) ** 2 + .0036) - .06;
        act.stroke = seconds < .34 ? 0 : beaten / HERON_BEAT + .16 * (1 - Math.exp(-beaten / .8));
        act.broad = smooth(0, .3, seconds) * smooth(3, 1.7, seconds);
        act.flap = (1.32 - .32 * smooth(.8, 2.4, seconds)) * (1 - .6 * smooth(.8, .92, flight));
      } else {
        const down = HERON_LANDS - seconds;
        this.alight(down);
        // It keeps its balance with its wings: one up and the other down as the first foot takes it, and then the other way about.
        const poised = (turn < 0 ? -1 : 1) * this.keyed(HERON_ALIGHT.poise, down);
        this.at.roll += .06 * poised;
        act.poise = .35 * poised;
        act.crane = act.twistR = act.twistL = act.stepR = act.stepL = act.swungR = act.swungL = 0;
        act.broad = smooth(-2.2, -.7, down);
        // It drops the last of the way, no faster than its legs can take.
        if (down < 0) this.at.y += .8 * .5 * (1 - Math.exp(down / .5)) * smooth(-2.2, -.9, down);
        act.trail = smooth(-.14, -1.3, down);
        act.fly = .5 * smooth(0, .5, seconds) + .5 * smooth(-.2, -1.3, down);
        // The last beat brakes it, and its wings come up wide as it sinks between them.
        const beats = Math.max(0, seconds - .7);
        act.stroke = -(Math.sqrt(beats * beats + .0144) - .12) / HERON_BEAT;
        act.flap = .72 + .28 * smooth(.1, -.5, down) + .22 * smooth(-2.4, -1.2, down) * smooth(0, -.5, down);
        this.landed = time + seconds;
      }
      act.lean = this.at.roll;
      // The body rises on the downstroke and sinks between.
      this.at.y -= .045 * act.flap * Math.sin(act.stroke * TAU) * (leaving ? smooth(.7, 1.5, seconds) : smooth(1.1, 2, seconds));
      const startled = leaving ? settled(time - seconds) * (1 - smooth(0, .4, seconds)) : 0;
      this.act.feed = strikeAt(t - seconds) * (1 - alarm) * startled;
      this.act.lift = Math.max(alarm, swallow(t - seconds)) * startled;
      this.act.leg = restAt(t - seconds) * startled * footed;
      act.hunt = hunting(t - seconds) * startled;
      // The head goes first: round to the road as it springs, and on to the water it will stand facing as it comes down.
      this.act.look = gaze * startled - .95 * Math.tanh(ahead / .95);
      // Leaning, it stands on the outer foot, and that one goes last.
      this.at.y += .11 * Math.abs(Math.sin(this.at.roll));
      act.clear = this.at.y - this.stand.y;
      this.act.extra = this.rocking(leaving ? seconds - HERON_SPRINGS + .02 : HERON_LANDS - seconds);
      this.poise.hold(time, this.at, this.act, 9);
      return true;
    }
    // Standing at the rings: still, on one leg or on both, a strike every half minute or so.
    this.at.x = this.stand.x;
    this.at.z = this.stand.z;
    this.at.y = this.stand.y;
    this.at.pitch = 0;
    this.act.fly = 0;
    this.act.trail = 0;
    this.act.flap = 0;
    Object.assign(this.act, { lean: 0, poise: 0, clear: 0, crane: 0, broad: 0, twistR: 0, twistL: 0, stepR: 0, stepL: 0, swungR: 0, swungL: 0 } satisfies Partial<HeronWeight>);
    // A clock set back, by an older save, leaves a landing that has yet to come: it has long since stood here.
    if (this.landed > time + .1) this.landed = -Infinity;
    // It has only just come down, and is still shaking itself out.
    this.alight(time - this.landed + HERON_LANDS);
    const calm = settled(time);
    // Nobody fishes with somebody coming: the neck goes up instead.
    this.act.feed = strikeAt(t) * (1 - alarm) * calm;
    this.act.leg = restAt(t) * calm * footed;
    (this.act as HeronWeight).hunt = hunting(t) * calm;
    this.act.lift = Math.max(alarm, swallow(t)) * calm;
    this.act.look = gaze * calm * (1 - smooth(.2, .5, this.act.feed));
    // Under nought: how far spent the ring is where the bill went in.
    const since = t % strikePeriod - HERON_STABS - .1;
    const ring = since > 0 && this.stand.y < -.03 ? Math.max(0, 1 - since / 1.3) * smooth(.25, 0, alarm) * calm : 0;
    this.act.extra = this.rocking(time - this.landed + HERON_LANDS) || (ring && ring - 1);
    this.at.heading = perch(t);
    this.poise.hold(time, this.at, this.act, 9);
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

// The nose goes in while the paddle rises. Keep the rump near the
// surface until the blade strikes, then let both sink below the splash.
function beaverDive(slap: number): number {
  return -.16 * smooth(.1, .54, slap) - .16 * smooth(.54, .94, slap);
}

/** The lodge is well up the bank. The animal comes out of the shallows
 * on its feet, leaving the wake on the lake. Both rigs share the stride. */
class LodgeBeaver extends Habit {
  /** Where it cuts its branches: the first step of its day. */
  private readonly cut = lodgeRun(4 * HOUR)!;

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
    // It comes up out of the shallows where it cuts its branches, and goes under in the pool at the door of the lodge. Out, the other way round.
    const cutting = 1 - smooth(0, 2.2, Math.hypot(x - this.cut.x, z - this.cut.z));
    const home = Math.hypot(x - LODGE_DOOR.x, z - LODGE_DOOR.z), door = 1 - smooth(.1, 1.5, home);
    const under = Math.max(cutting, door), up = (cutting - door) * (returning ? .4 : -.4);
    const water = waveHeight(x, z, time, waterRoughnessAt(x, z, state.weather.stormLevel));
    this.at.x = x;
    this.at.z = z;
    this.at.y = Math.max(water + .008 * step, y + .164 + .019 * step * step)
      - Math.max(.46 * Math.max(smooth(.5, 1, slap), under), .07 * (1 - smooth(1.9, 2.8, home)));
    this.at.heading = heading;
    this.at.pitch = beaverDive(slap) + up + v * (.038 * Math.cos(time * 28) + Math.atan(
      (nearGroundAt(x, z + .33) - nearGroundAt(x, z - .33)) / .66) * (returning ? 1 : -1));
    this.at.roll = .064 * v * step;
    this.act.t = time;
    this.act.lift = v;
    this.act.gait = (1 - smooth(0, .26, slap)) * (1 - under);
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
    // Its doors are under water, at the lodge and at the bank: it comes up at one end, goes down at the other, and comes up after a fright.
    // It comes out at dusk and dawn, and goes in for the day, the same way.
    const along = home ? into - swim - rest : into;
    const [come, left] = hour > 12 ? [hour - 18.5, 22 - hour] : [hour - 4, 7 - hour];
    const rising = Math.min(smooth(0, 1, Math.min(along, come * HOUR)), since < 40 ? 1 : smooth(40, 41, since));
    const sinking = smooth(0, 1, Math.min(swim - along, left * HOUR));
    this.at.x = x;
    this.at.z = z;
    this.at.heading = home ? bearing(this.to.x, this.to.z, this.from.x, this.from.z) : bearing(this.from.x, this.from.z, this.to.x, this.to.z);
    this.swim.advance(world.state, time, this.at, .55, 1.5);
    this.at.x = this.swim.x;
    this.at.z = this.swim.z;
    this.at.heading = this.swim.heading;
    this.at.y = this.swim.surface + Math.sin(t * 2.2) * 0.01 - .46 * smooth(.5, 1, slap) - .46 * (1 - Math.min(rising, sinking));
    this.at.pitch = beaverDive(slap) + .4 * (sinking - rising);
    this.at.roll = 0;
    this.act.gait = (1 - smooth(0, .26, slap)) * Math.min(rising, sinking);
    this.act.feed = slap;
    this.act.extra = home ? 1 : 0;
    this.act.look = 0;
    return true;
  }
}

// --- The otter -------------------------------------------------------------------------------------------------------

/** One of a family of otters by its rock: playing in the water in the morning, two dozing on the rock after. */
/** An otter's run from its rock to the lake. */
interface Bolt {
  /** When it wakes, the way it goes, and how many metres of that are dry. */
  at: number;
  way: number;
  dry: number;
  /** How it lay as it woke: its heading, and the spot its hind feet turn on. */
  lay?: { heading: number; x: number; z: number };
  /** When the water took its weight, and when it went under. */
  wade: number;
  under: number;
}
/** From the middle of an otter back to its hind toes. */
const OTTER_HAUNCH = .145;
/** Seconds it takes to wheel round, and to be off after waking. */
const wheeling = (turn: number): number => .3 + .16 * Math.abs(turn);
const leaving = (turn: number): number => .1 + .9 * wheeling(turn);

class OtterHabit extends Habit {
  private readonly swim = new Swimmer();
  private readonly poise = new Poise();
  private lastStroke = -Infinity;
  private frightAt = -Infinity;
  /** The turn under it is on, and whether it took it: one it has begun it finishes, whoever comes. */
  private roll = -1;
  private rolling = false;
  /** Whether it is dozing on the rock, and when it was last asked. */
  private dozing = false;
  private asked = -Infinity;
  private bolt: Bolt | null = null;
  /** When it last looked for a way down to the water. */
  private sought = -Infinity;
  private readonly lope: Lope = { share: 0, rear: 0, bed: () => 0 };
  private readonly familyOffset: number;

  private readonly water: { x: number; z: number };
  private readonly rock: { x: number; y: number; z: number } | null;
  private readonly index: number;
  constructor(id: string, water: { x: number; z: number }, rock: { x: number; y: number; z: number } | null, index: number, seed: number) {
    super(id, 'otter', 'otter', water, 14, 150, seed + index * 101);
    this.familyOffset = seed % 997;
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
    this.act.lope = undefined;
    // After the morning two of them doze on the rock, flat out, till late in the afternoon.
    if (!withinHours(hour, 5, 19)) return false;
    // It hauls out and slips back in while nobody is near enough to have it drawn. In view it stays where it is.
    if (Math.abs(time - this.asked) > 1) {
      this.dozing = this.rock !== null && this.index < 2 && withinHours(hour, 11.5, 17);
      this.bolt = null;
      this.sought = -Infinity;
    }
    this.asked = time;
    if (this.rock && this.dozing) {
      const lair = this.lair(this.rock, this.index);
      this.at.x = lair.x;
      this.at.z = lair.z;
      const visitor = nearest(world, this.at.x, this.at.z);
      const alert = smooth(14, 4, visitor.distance);
      const stretch = smooth(.48, .94, Math.sin(t * .79));
      this.at.heading = lair.heading + .104 * Math.sin(t * .93);
      // Follow the rock under the length of the belly and between the
      // two forefeet. A stretch lifts the chin rather than pitching the
      // whole otter nose-first into the bank.
      const { x, z, heading } = this.at;
      const sn = Math.sin(heading), cs = Math.cos(heading);
      const front = nearGroundAt(x + .32 * sn, z - .32 * cs);
      const back = nearGroundAt(x - .32 * sn, z + .32 * cs);
      const right = nearGroundAt(x + .15 * cs, z + .15 * sn);
      const left = nearGroundAt(x - .15 * cs, z - .15 * sn);
      this.at.y = .5 * (front + back) - .068 + .002 * Math.sin(t * 2.7);
      this.at.pitch = Math.atan((front - back) / .64);
      this.at.roll = Math.atan((right - left) / .3) + (this.index ? .041 : -.041) * (1 - stretch);
      this.act.gait = 0;
      this.act.feed = 0;
      this.act.lift = .46 * alert + .44 * stretch;
      this.act.extra = 1;
      this.act.look = Math.sin(t * 1.18) * (.42 + .21 * alert);
      // Someone too near the rock, or the afternoon over: up, both of them, and down to the water.
      const intruder = nearest(world, this.rock.x, this.rock.z);
      const roused = intruder.distance < (intruder.person?.afloat ? 9 : 7.5) || !withinHours(hour, 11.5, 17);
      if (!this.bolt && roused && time - this.sought > 1) {
        this.sought = time;
        this.bolt = this.wayDown(world, this.rock);
      }
      if (!this.bolt || time < this.bolt.at || this.slipAway(world, this.bolt)) return true;
      // Under. It comes up with the others twelve seconds on, as after any fright.
      this.dozing = false;
      this.bolt = null;
      this.frightAt = time - .85;
      return false;
    }
    // In the water: round and round in loops of their own, under every few seconds, up to stare at whoever comes.
    // The whole family follows the same drifting centre. Separate drifts
    // used to swing two opposite swimmers straight through each other.
    const centreX = this.water.x + Math.sin((time + this.familyOffset) * .07) * 3;
    const radius = 4 + this.index * 1.75;
    const speed = .42 - this.index * .05;
    const direction = this.index % 2 ? -1 : 1;
    // Enter on the clock. After slowing to look, keep going from the
    // actual stroke instead of cutting across the family to catch up.
    const elapsed = time - this.lastStroke;
    const turn = elapsed >= 0 && elapsed < 10
      ? Math.atan2(this.swim.z - this.water.z, this.swim.x - centreX)
      : t * speed * direction;
    const x = centreX + Math.cos(turn) * radius;
    const z = this.water.z + Math.sin(turn) * radius;
    const threat = nearest(world, x, z);
    if (threat.distance < 12 && time - this.frightAt > 40) this.frightAt = time;
    // Someone too near: it rolls under, and comes up twelve seconds later somewhere else on its round.
    const fright = time - this.frightAt;
    // It comes for the day, and goes, the same way.
    const [come, left] = [(hour - 5) * HOUR, (19 - hour) * HOUR];
    const fled = Math.max(fright < 13 ? smooth(0, .8, fright) * (1 - smooth(12.2, 13, fright)) : 0, 1 - smooth(0, .8, Math.min(come, left)));
    // Pause to look, then keep paddling. A constant full stare used to
    // stop both their motion and all the joints of the swimming pose.
    const watching = threat.person ? smooth(45, 25, threat.distance) * (.32 + .42 * smooth(.1, .91, Math.sin(t * 1.25))) : 0;
    // Porpoising: a short arc under every 7 to 11 s, unless it is up staring as the time comes.
    const period = 7 + hash01(this.index, this.seed) * 4;
    const phase = (t % period) / 2.2;
    if (Math.floor(t / period) !== this.roll) {
      this.roll = Math.floor(t / period);
      this.rolling = phase < .1 && watching < .5;
    }
    const arc = this.rolling && phase < 1 ? Math.sin(phase * Math.PI) : 0;
    // The nose goes in first, the back rolls over after it and the tail slips in last. It comes up nose first too.
    const arcing = Math.max(arc, fled);
    if (arcing > .885) return false;
    const downward = fled > arc ? fright < 6 || left < 1 : phase < .5;
    const stare = watching * (1 - smooth(0, .3, arcing));
    this.at.x = x;
    this.at.z = z;
    this.at.heading = Math.atan2(-Math.sin(turn) * direction, -Math.cos(turn) * direction);
    this.swim.advance(world.state, time, this.at, radius * speed * (1 - stare), 4);
    this.lastStroke = time;
    // Keep room for a full tail length even when one slows to look.
    const dx = this.swim.x - centreX, dz = this.swim.z - this.water.z;
    const distance = Math.hypot(dx, dz);
    const drift = distance - radius;
    if (Math.abs(drift) > .18 && distance > 0) {
      const scale = (radius + Math.sign(drift) * .18) / distance;
      this.swim.x = centreX + dx * scale;
      this.swim.z = this.water.z + dz * scale;
      this.swim.surface = waveHeight(this.swim.x, this.swim.z, time, waterRoughnessAt(this.swim.x, this.swim.z, world.state.weather.stormLevel));
    }
    this.at.x = this.swim.x;
    this.at.z = this.swim.z;
    this.at.heading = this.swim.heading;
    // Float at the ribs. The haunch trails below the surface on a
    // glide, rising towards it as the hind paws finish a power stroke.
    const glide = (1 - arcing) * (1 - stare);
    const trim = glide * (.135 + .042 * Math.sin(t * 5.5) + .025 * Math.sin(t * .73));
    this.at.y = this.swim.surface - .193 - .4 * trim + stare * .12 - arcing * arcing * .55;
    this.at.pitch = (downward ? -.75 : .75) * smooth(0, .6, arcing) - stare * .2 + trim;
    this.at.roll = 0;
    const look = threat.person ? bearing(this.at.x, this.at.z, threat.person.x, threat.person.z) : this.at.heading;
    this.at.heading = turnToward(this.at.heading, look, stare * 1.2);
    this.act.gait = 1 - stare;
    this.act.feed = arcing;
    this.act.lift = stare;
    this.act.extra = 0;
    this.act.look = Math.sin(t * 0.8 + this.index) * 0.3 * (1 - stare)
      + turnToward(this.at.heading, look, stare * .85) - this.at.heading;
    this.poise.hold(time, this.at, this.act, 9);
    return true;
  }

  /** Where the one or the other of the two lies on the rock. */
  private lair(rock: { x: number; z: number }, index: number): { x: number; z: number; heading: number } {
    return { x: rock.x + (index ? .7 : -.5), z: rock.z + (index ? .3 : -.4), heading: (this.seed + (index - this.index) * 101) % 6 + index * 2.4 };
  }

  /**
   * The shortest way to water deep enough to go under in, free for both of them and past nobody's feet. They take it
   * side by side, and the one behind lets the other get off first. None: they stay where they are.
   */
  private wayDown(world: World, rock: { x: number; z: number }): Bolt | null {
    const pair = [0, 1].map((index) => {
      const { x, z, heading: lay } = this.lair(rock, index);
      return { lay, x: x - OTTER_HAUNCH * Math.sin(lay), z: z + OTTER_HAUNCH * Math.cos(lay) };
    });
    const { index } = this;
    let best: Bolt | null = null, least = Infinity;
    for (let k = 0; k < 40; k++) {
      const way = (k / 40) * TAU, dx = Math.sin(way), dz = -Math.cos(way);
      const paths = pair.map(({ lay, x, z }) => {
        let dry = 0, room = Infinity;
        for (let far = .4; far < 34; far += .4) {
          const px = x + far * dx, pz = z + far * dz, height = nearGroundAt(px, pz);
          if (bodyBlocked(px, pz, .3) || world.state.camp.some(({ position: p }) => p && Math.hypot(p.x - px, p.z - pz) < 1.3)) break;
          if (height > 0) dry = far;
          room = Math.min(room, nearest(world, px, pz).distance);
          if (room < 1.4) break;
          if (height < -.5) return { dry, turn: turnToward(0, way - lay, Math.PI), cost: far + 5 * Math.max(0, 3.5 - room) };
        }
        return { dry, turn: 0, cost: Infinity };
      });
      const cost = paths.reduce((sum, path) => sum + path.cost + .8 * Math.abs(path.turn), 0);
      if (cost >= least) continue;
      least = cost;
      const first = (pair[1].x - pair[0].x) * dx + (pair[1].z - pair[0].z) * dz > 0 ? 1 : 0;
      const wait = index === first ? 0 : Math.max(0, leaving(paths[first].turn) + .5 - leaving(paths[index].turn));
      best = { at: world.time + wait, way, dry: paths[index].dry, wade: Infinity, under: Infinity };
    }
    return best;
  }

  /** Its place on the way down: up on its haunches, round toward the water, away at a lope, and under. False once it is gone. */
  private slipAway(world: World, bolt: Bolt): boolean {
    const { at, act, lope } = this, { dry } = bolt;
    bolt.lay ??= { heading: at.heading, x: at.x - OTTER_HAUNCH * Math.sin(at.heading), z: at.z + OTTER_HAUNCH * Math.cos(at.heading) };
    const { heading: lay, x, z } = bolt.lay, way = turnToward(lay, bolt.way, Math.PI);
    const since = world.time - bolt.at, away = since - leaving(way - lay);
    at.heading = lay + (way - lay) * smooth(0, 1, (since - .1) / wheeling(way - lay));
    // Half a second to get into its stride. The water takes its pace away again.
    const pace = 3.6, start = .45, slow = 1.7, drag = .35;
    const run = (t: number): number => (t <= 0 ? 0 : t < start ? pace * t * t / (2 * start) : pace * (t - start / 2));
    const wet = away - (dry / pace + start / 2);
    const far = wet < 0 ? run(away) : dry + slow * wet + (pace - slow) * drag * (1 - Math.exp(-wet / drag));
    // It springs from the feet it turned on.
    lope.share = (.12 + far / OTTER_STRIDE) % 1;
    lope.rear = smooth(.04, .24, since) * (1 - smooth(-.06, .12, away));
    at.x = x + OTTER_HAUNCH * Math.sin(at.heading) + far * Math.sin(way);
    at.z = z - OTTER_HAUNCH * Math.cos(at.heading) - far * Math.cos(way);
    const sn = Math.sin(at.heading), cs = Math.cos(at.heading);
    const front = nearGroundAt(at.x + .32 * sn, at.z - .32 * cs), back = nearGroundAt(at.x - .32 * sn, at.z + .32 * cs);
    const right = nearGroundAt(at.x + .15 * cs, at.z + .15 * sn), left = nearGroundAt(at.x - .15 * cs, at.z - .15 * sn);
    const surface = waveHeight(at.x, at.z, world.time, waterRoughnessAt(at.x, at.z, world.state.weather.stormLevel));
    const bank = (front + back) / 2, depth = surface - bank, lying = 1 - smooth(0, .36, since);
    if (depth > .1) bolt.wade = Math.min(bolt.wade, world.time);
    if (depth > .42) bolt.under = Math.min(bolt.under, world.time);
    const afloat = smooth(0, .36, world.time - bolt.wade), arcing = smooth(0, .8, world.time - bolt.under), ashore = 1 - afloat;
    at.y = bank + Math.max(0, depth - .2) * afloat - .068 * lying - .55 * arcing * arcing;
    at.pitch = Math.atan((front - back) / .64) * ashore - .75 * smooth(0, .6, arcing);
    at.roll = Math.atan((right - left) / .3) * ashore;
    // Every foot goes to the ground that is there, on the bank and in the shallows.
    const { x: px, y: py, z: pz } = at, tilt = Math.sin(at.pitch), lean = Math.sin(at.roll);
    lope.bed = (side, behind) => nearGroundAt(px + side * cs - behind * sn, pz + side * sn + behind * cs) - (py - behind * tilt + side * lean);
    act.lope = lope;
    act.gait = afloat;
    act.feed = arcing;
    act.extra = lying;
    act.lift *= lying;
    act.look *= lying;
    return arcing < .885;
  }
}

// --- The moose -------------------------------------------------------------------------------------------------------

/**
 * Whether a canoe anywhere off the front of the marsh has the bull in plain sight, from its meal till it is up the shore:
 * no rock, wreck, post or stand of cattails is on the line from a paddler fifteen metres out. A bull likes to see who is coming, too.
 */
function inView(water: { x: number; z: number }, shore: { x: number; z: number }, span: number, reeds: readonly NodeDefinition[]): boolean {
  const away = bearing(shore.x, shore.z, water.x, water.z);
  for (let turn = -1.05; turn <= 1.06; turn += .2625) {
    const x = water.x + 15 * Math.sin(away + turn), z = water.z - 15 * Math.cos(away + turn);
    if (ground(x, z) > -.45 || bodyBlocked(x, z, 1)) continue;
    for (let gone = 0; gone <= span; gone += 2) {
      const u = water.x + (shore.x - water.x) * gone / span - x, v = water.z + (shore.z - water.z) * gone / span - z;
      const far = Math.hypot(u, v);
      for (let d = 1; d < far - 1.5; d += .4) if (bodyBlocked(x + u * d / far, z + v * d / far, .25)) return false;
      for (const { position: p } of reeds) {
        const by = Math.max(0, Math.min(far, ((p.x - x) * u + (p.z - z) * v) / far));
        if (Math.hypot(x + u * by / far - p.x, z + v * by / far - p.z) < .9) return false;
      }
    }
  }
  return true;
}

/** The most a bull wades to get out, metres. A shy one feeds two strides from firm ground, where the bank is steep enough to be up and away. */
const WADE = 3.5;
/** The farthest it feeds from dry ground, metres: off a wide open beach it would be a long time in plain sight. */
const BANK = 8;
/** Its way up keeps so far from the place where canoes land, metres. */
const LANDING_ROOM = 4;
/** Metres that the lowest troughs lie under the still lake, on water no rougher than most (`waterRoughnessAt`). */
const TROUGH = -.16;
/** Where the bank is steep it wades so much farther out, metres, till its hind hooves have water over them in a trough too: but no farther than this under its forefeet. */
const FARTHER = 1.6;
const BELLY = -.68;
/** It feeds facing a little to the right of the way it came in, and swings so far from that to either side (`MooseHabit.graze`), radians. */
const GRAZES = { aside: .4, swing: .5 };

/** Look near the preferred feeding spot for an unbroken walk up the bank.
 * Reserve the antler span and the head beyond both ends of the walk, since
 * the bull turns around here. The tracks stay on the same line. */
function mooseRun(home: IslandDefinition, others: readonly Habit[]) {
  const start = findGround(home.center.x, home.center.z, -1, -.55, 6, 90, 2);
  if (!start) return null;
  // A player pushes through the rushes. Give the bull a clear opening.
  const reeds = NODES_BY_ISLAND[home.id].filter(n => n.typeId === 'cattail_stand');
  // The wingtip clears a walker's head but catches raised antlers.
  const plane = home.landmarks.find(l => l.kind === 'bush_plane');
  const wing = plane && spotPosition(home, plane.spot);
  // It leaves room for whoever is there already: somebody with a rod, a heron that has to get its wings open, and a beaver
  // swimming in and out where it is cutting.
  const taken = [
    ...NODES_BY_ISLAND[home.id].filter(n => n.typeId === 'fishing_spot').map(n => ({ ...n.position, room: 8 })),
    ...others.filter(({ model }) => model === 'heron' || model === 'beaverStumps').map(({ model, home: { x, z } }) => ({ x, z, room: model === 'heron' ? 8 : 9 })),
  ];
  const shut = (x: number, z: number): boolean => (!!wing && (x - wing.x) ** 2 + (z - wing.z) ** 2 < 9.5 ** 2)
    || reeds.some(({ position: p }) => (x - p.x) ** 2 + (z - p.z) ** 2 < 1.7 ** 2);
  const landing = spotPosition(home, home.landing);
  for (const water of groundPoints(start.x, start.z, -.68, -.56, 0, 18, .8)) {
    if (bodyBlocked(water.x, water.z, 1.2)) continue;
    if (taken.some(({ x, z, room }) => Math.hypot(water.x - x, water.z - z) < room)) continue;
    const nearest = findGround(water.x, water.z, .6, 40, 2, BANK, 2);
    if (!nearest) continue;
    const span = Math.hypot(nearest.x - water.x, nearest.z - water.z), length = span + 14;
    way: for (const shore of groundPoints(water.x, water.z, .6, 40, Math.round(span), Math.round(span), 2)) {
      const dx = (shore.x - water.x) / span, dz = (shore.z - water.z) / span;
      const open = (d: number): boolean => {
        const x = water.x + dx * d, z = water.z + dz * d;
        return !bodyBlocked(x, z, 1.2) && (d <= span + 2 || ground(x, z) >= .4) && !shut(x, z);
      };
      for (let d = WADE; d < span; d += .25) if (ground(water.x + dx * d, water.z + dz * d) < 0) continue way;
      const by = Math.max(0, Math.min(length, (landing.x - water.x) * dx + (landing.z - water.z) * dz));
      if (Math.hypot(water.x + dx * by - landing.x, water.z + dz * by - landing.z) < LANDING_ROOM) continue;
      for (let d = -2; d <= length + 2; d += .25) if (!open(d)) continue way;
      const inbound = bearing(shore.x, shore.z, water.x, water.z), trough = TROUGH * waterRoughnessAt(water.x, water.z, 0);
      const bed = (out: number, fore: boolean): number[] => LEGS.filter(({ front }) => front === fore).flatMap(({ x, z, stance }) => [-1, 0, 1].map((turn) => {
        const way = inbound + GRAZES.aside + turn * GRAZES.swing, back = z - stance;
        return nearGroundAt(water.x - dx * out + x * Math.cos(way) - back * Math.sin(way), water.z - dz * out + x * Math.sin(way) + back * Math.cos(way));
      }));
      let out = 0;
      while (out < FARTHER && open(-out - 2.2) && Math.max(...bed(out, false)) > trough && Math.min(...bed(out + .2, true)) > BELLY) out += .2;
      const deep = { x: water.x - dx * out, z: water.z - dz * out };
      if (!inView(deep, shore, span + out, reeds)) continue;
      // On past the first bushes, till the woods have hidden it from the lake.
      let woods = 0;
      while (woods < 24 && open(length + woods + 2.25)) woods += .25;
      const far = length + woods;
      return { water: deep, shore, woods, shut, bush: { x: water.x + dx * far, z: water.z + dz * far } };
    }
  }
  return null;
}

/** Seconds the bull takes to walk in from the first bushes, to turn right round, and for the long look before it goes. */
const MOOSE_WALK = 24;
const MOOSE_TURN = 5;
const MOOSE_STARE = 3;
/** Seconds of the short step round between mouthfuls: no longer than the look, so it is always done before the bull goes. */
const SHUFFLE = 2.6;
/** Making off it wheels over its haunches, so many metres behind its middle, and comes out of the turn that much nearer to the bank. */
const HAUNCHES = .7;

/** Half a tonne takes a stride to get under way and another to stop. */
function mooseWalk(metres: number, cruise: number, start: number, stop: number, seconds: number): Stroll {
  return { amount: metres, total: metres / cruise + (start + stop) / 2, start, stop, beat: STRIDE / cruise, seconds };
}

/** Round in short steps, more of them the farther it goes, so one hoof never treads on the other. `step`: about so many radians each. */
function mooseTurn(radians: number, total: number, seconds: number, step = .56): Stroll {
  const beat = Math.min(1.12, step * total / Math.max(.01, Math.abs(radians)));
  return { amount: radians, total, start: total * .24, stop: total * .24, beat, seconds };
}

/** Seconds until a step under way is done. */
const rest = ({ seconds, total }: Stroll): number => seconds > 0 && seconds < total ? total - seconds : 0;

/** What the crew has standing about, as discs: every piece of camp, and their canoe if it is pulled up. */
function gearOf({ canoe, camp }: GameState): Disc[] {
  const gear: Disc[] = [];
  for (const { position: p } of camp) if (p) gear.push({ x: p.x, z: p.z, radius: CAMP_RADIUS });
  if (canoe.beached) {
    const { length, beam } = HULL_TIERS[canoe.hullTier].dimensions, half = (length - beam) / 2;
    const radius = beam / 2 + (canoe.attachments.some((id) => id.startsWith('outrigger')) ? 1.5 : 0);
    for (const share of [-1, -0.5, 0, 0.5, 1]) {
      gear.push({ x: canoe.position.x + Math.sin(canoe.heading) * half * share, z: canoe.position.z - Math.cos(canoe.heading) * half * share, radius });
    }
  }
  return gear;
}

/** A moose in its marsh: in at first light (and at dusk where the lore says), belly-deep, head under, off into the bush if you land. */
class MooseHabit extends Habit {
  /** The day it was driven off: it does not come back till the next. */
  private fledDay = -1;
  private frightAt = -Infinity;
  /** With somebody close on it, or in the way it means to go, it finds a way of its own: until then its walk is a measured one. */
  private flight: Flight | undefined;
  /** Having broken off an outing it is not seen again till this moment. */
  private back = -Infinity;
  /** What it has just done in the lake, for the marks on it and for its wet coat (`surface.ts`). */
  readonly past = new Past();
  private readonly watch = new Watch();
  private way: WayOut | undefined;
  private state: GameState | undefined;
  /** The ground under each hoof (`Act.footing`). */
  private readonly soles = [0, 0, 0, 0];

  private readonly shut: (x: number, z: number) => boolean;
  private readonly water: { x: number; z: number };
  private readonly bush: { x: number; z: number };
  /** From setting out deep in the woods till it is back there. */
  private readonly hours: readonly [number, number][];
  /** Metres from the bush to the water, how fast it covers them, and the way it faces walking in. */
  private readonly run: number;
  private readonly cruise: number;
  private readonly inbound: number;
  /** Seconds from one mouthful to the next, and its head under for how many of them. */
  private readonly course: { period: number; under: number };
  /** `hours` it is out in the open. The last `woods` metres of its way to the bush are among the trees. */
  constructor(id: string, water: { x: number; z: number }, bush: { x: number; z: number }, woods: number, shut: (x: number, z: number) => boolean, hours: readonly [number, number][], seed: number) {
    super(id, 'moose', 'moose', water, Math.hypot(bush.x - water.x, bush.z - water.z) + 4, 260, seed);
    this.shut = shut;
    this.water = water;
    this.bush = bush;
    this.run = Math.hypot(bush.x - water.x, bush.z - water.z);
    this.cruise = (this.run - woods) / (MOOSE_WALK - 1);
    const unseen = woods / this.cruise / HOUR;
    this.hours = hours.map(([from, to]) => [from - unseen, to + unseen]);
    this.course = { period: 16 + hash01(9, seed) * 8, under: 8 + hash01(10, seed) * 6 };
    this.inbound = bearing(bush.x, bush.z, water.x, water.z);
  }

  /** Metres from a spot to a bull that is off its usual way. At a walk it seems three times as far. */
  coming(x: number, z: number): number {
    return this.flight ? Math.hypot(this.at.x - x, this.at.z - z) * (this.flight.speed > 1.5 ? 1 : 3) : Infinity;
  }

  /** A forager can cross at any hour. Leave room for the full stride
   * even if a startled bull comes ashore early. */
  onRun(x: number, z: number): boolean {
    const dx = this.bush.x - this.water.x, dz = this.bush.z - this.water.z;
    const u = x - this.water.x, v = z - this.water.z;
    const t = Math.max(0, Math.min(1, (u * dx + v * dz) / (dx * dx + dz * dz)));
    return (u - t * dx) ** 2 + (v - t * dz) ** 2 < 2.4 ** 2;
  }

  /** Head under for 8 to 14 s, up streaming and chewing for 6 to 10. */
  private meal(t: number): { feed: number; wet: number } {
    const { period, under } = this.course;
    const into = t % period;
    return {
      feed: smooth(0, 1.5, into) * (1 - smooth(under, under + 1.5, into)),
      wet: into > under ? 1 - smooth(under + 1, under + 5, into) : 0,
    };
  }

  /** Which way it faces while it feeds: across the shore. Between mouthfuls it steps round to a fresh patch. */
  private graze(t: number): { heading: number; turn: Stroll } {
    const { period, under } = this.course;
    const bite = Math.floor(t / period);
    const face = (n: number): number => this.inbound + Math.sin(n * period * .03) * GRAZES.swing + GRAZES.aside;
    const turn = mooseTurn(face(bite + 1) - face(bite), SHUFFLE, t - bite * period - Math.min(under + 1.4, period - SHUFFLE));
    return { heading: face(bite) + strolled(turn).far, turn };
  }

  /** How far round it looks: at whoever is nearest, to the end of its neck's reach. It loses sight of them behind it. */
  private gaze(people: readonly Person[], idle: number): number {
    const { at } = this;
    let look = 0;
    let weight = 0;
    for (const { x, z } of people) {
      const aside = turnToward(0, bearing(at.x, at.z, x, z) - at.heading, Math.PI);
      // The nearest holds its eye, and it changes from one to another without a jerk.
      const hold = (1 + (x - at.x) ** 2 + (z - at.z) ** 2) ** -4;
      look -= hold * Math.max(-1.05, Math.min(1.05, aside)) * (1 - smooth(2.2, 3, Math.abs(aside)));
      weight += hold;
    }
    return weight ? look / weight : idle;
  }

  update(world: World): boolean {
    const { time, hour } = world;
    const t = this.own(world);
    const { act: pose, at, water, bush, run, cruise } = this;
    pose.t = t;
    this.state = world.state;
    const day = Math.floor(time / TUNING.time.daySeconds);
    if (time < this.frightAt - SET_BACK) {
      this.fledDay = -1;
      this.back = -Infinity;
      this.flight = undefined;
    }
    // Seconds since it set out from the bush, and until it must be back there.
    let since = -1;
    let until = 0;
    for (const [from, to] of this.hours) {
      const span = shareOfHours(hour, from, to);
      if (span < 0) continue;
      since = span * (to - from) * HOUR;
      until = (1 - span) * (to - from) * HOUR;
    }
    if (this.flight) {
      if (this.flight.run(time, world.people, at, pose)) {
        // Off its usual ground: it is still worked out for anybody who follows it there.
        Object.assign(this, { roam: Math.max(this.roam, Math.hypot(at.x - water.x, at.z - water.z) + 4) });
        this.past.note(time, at, pose);
        return true;
      }
      this.flight = undefined;
    }
    if (since < 0 || time < this.back) return false;
    // It walks in at the start, out again at the end, and off at once if someone comes near it.
    // On the point of going it takes no fright: it has had its look round.
    const due = MOOSE_TURN + mooseWalk(run, cruise, 1.6, 0, 0).total - until;
    let leaving = due;
    let inward = mooseWalk(run, cruise, 0, 2, since);
    // Nor does it come in with a canoe or a camp across its way. If that is there before it sets out, it stays in the woods.
    const barred = since < inward.total && this.strewn(world.state, run);
    if (barred && since * cruise < .02 * run) {
      this.frightAt = time;
      this.back = time + until;
      return false;
    }
    if (this.fledDay !== day && due <= -MOOSE_STARE && (barred || nearest(world, water.x, water.z).distance < 22 || nearest(world, water.x, water.z, true).distance < 45)) {
      this.fledDay = day;
      this.frightAt = time;
    }
    const fled = this.fledDay === day ? Math.max(0, time - this.frightAt) : -1;
    const arrived = fled < 0 || since - fled >= inward.total;
    if (fled >= 0) {
      // Caught on its way in, it takes a stride to pull up and goes back from there, facing the water. The steps it
      // has begun are finished first.
      const caught = since - fled;
      if (caught < inward.total - 3) inward = mooseWalk(cruise * (caught + 1.9), cruise, 0, 1.6, since);
      leaving = fled - Math.max(MOOSE_STARE, inward.total - caught + (arrived ? MOOSE_TURN : .3));
    }

    // Three stretches: the walk (in, or out), a turn at the water's end of it, and the meal between.
    const out = leaving > 0;
    const reached = inward.amount;
    const stood = since - inward.total;
    // It holds its ground from the moment it means to go, once any step it has begun is done.
    const settle = t - leaving - MOOSE_STARE;
    const step = this.graze(settle).turn;
    const hold = settle + rest(step);
    // Nor does it begin its meal in the middle of a step.
    const begin = t - stood + MOOSE_TURN;
    const first = begin + rest(this.graze(begin).turn);
    const graze = (when: number) => this.graze(Math.max(first, Math.min(when, hold)));
    const facing = (when: number): number => arrived ? graze(when).heading : this.inbound;
    const from = out ? facing(t - leaving) : this.inbound;
    // On its way out it wheels over its haunches, and goes straight back to the bush from where that leaves it. The walk is so much shorter:
    // it takes that much longer to get into its stride.
    const end = { x: bush.x + (water.x - bush.x) * reached / run, z: bush.z + (water.z - bush.z) * reached / run };
    const wheeled = (heading: number): { x: number; z: number } =>
      ({ x: end.x + HAUNCHES * (Math.sin(heading) - Math.sin(from)), z: end.z - HAUNCHES * (Math.cos(heading) - Math.cos(from)) });
    let homeward = this.inbound + Math.PI, length = reached;
    for (let k = 0; out && k < 3; k++) {
      const { x, z } = wheeled(homeward);
      length = Math.hypot(bush.x - x, bush.z - z);
      homeward += turnToward(0, bearing(x, z, bush.x, bush.z) - homeward, Math.PI);
    }
    const stroll = out ? mooseWalk(length, cruise, 1.6 + 2 * (reached - length) / cruise, 0, leaving - MOOSE_TURN) : inward;
    const walked = strolled(stroll);
    if (out && walked.far > length - .02 * run) return false;
    const moving = out ? leaving >= MOOSE_TURN : stood < 0;
    const turning = out ? leaving : stood;
    const wheeling = !moving && (out || arrived && turning < MOOSE_TURN);
    const round = (out ? homeward : facing(t - turning + MOOSE_TURN)) - from;
    const wheel = wheeling ? mooseTurn(round, MOOSE_TURN, turning, out ? .48 : undefined) : arrived ? graze(t).turn : undefined;
    at.heading = moving ? out ? homeward : this.inbound : wheeling ? from + strolled(wheel!).far : facing(t);
    const start = out ? wheeled(at.heading) : bush, gone = out ? moving ? walked.far / length : 0 : walked.far / run, goal = out ? bush : water;
    const x = start.x + (goal.x - start.x) * gone;
    const z = start.z + (goal.z - start.z) * gone;
    const along = out ? Math.hypot(bush.x - x, bush.z - z) : walked.far;
    at.x = x;
    at.z = z;
    // On the move it goes with the lie of the drawn bank. Over its last step it settles down more level, on its fore hooves: then the hind legs
    // fold, and the uphill ones, by what is left of the slope.
    const level = 1 - smooth(0, 1.2, run - along);
    const dx = Math.sin(at.heading), dz = -Math.cos(at.heading);
    const front = treads(x + dx * .7, z + dz * .7);
    const rear = treads(x - dx * .7, z - dz * .7);
    const right = treads(x - dz * .25, z + dx * .25);
    const left = treads(x + dz * .25, z - dx * .25);
    at.pitch = Math.atan((front - rear) / 1.4) * (1 - .6 * level);
    const lean = Math.atan((right - left) * 2 * Math.cos(at.pitch));
    at.roll = lean * (1 - .55 * level);
    at.y = front - .7 * Math.tan(at.pitch);
    // The hooves go by the ground covered, so they stay where they are set down (`moose-walk.ts`).
    const spin = !moving && wheel && wheel.seconds > 0 && wheel.seconds < wheel.total ? wheel : undefined;
    const busy = spin ? strolled(spin).pace * Math.min(1, Math.abs(spin.amount)) : 0;
    pose.walk = moving ? stroll : undefined;
    pose.turn = spin;
    pose.pivot = spin && out ? HAUNCHES : 0;
    pose.stepping = undefined;
    pose.gait = moving ? Math.max(.01, walked.pace) : busy;
    // It gathers itself over its hocks as it comes round to the bank, before the first stride.
    pose.climb = out ? climbing(at.pitch, treads(x, z)) * smooth(MOOSE_TURN - 1.3, MOOSE_TURN + .3, leaving) : 0;

    const meal = this.meal(t);
    // The head goes under once it has settled, and is up again before it goes.
    const appetite = (after: number, going: number): number => smooth(MOOSE_TURN, MOOSE_TURN + 1.5, after) * smooth(0, 1.5, -going);
    const settled = fled >= 0 ? 0 : appetite(stood, leaving);
    pose.feed = meal.feed * settled;
    pose.extra = settled > .5 ? meal.wet : 0;
    pose.lift = pose.raised = 0;
    const idle = Math.sin(t * .11) * .3;
    pose.look = idle * (1 - pose.gait) - (spin ? Math.sign(spin.amount) * .75 * busy : 0);
    if (fled >= 0) {
      // Up comes the head, streaming if it was under. A long look, held while the hooves come round, then the walk off.
      const last = this.meal(t - fled);
      const under = appetite(stood - fled, due - fled);
      pose.feed = last.feed * under * (1 - smooth(0, 1.15, fled));
      pose.extra = Math.max(last.feed * smooth(.5, .9, fled), last.wet) * under * (1 - smooth(2.4, 6, fled));
      pose.lift = smooth(.35, 1.25, fled) * (1 - smooth(MOOSE_TURN, MOOSE_TURN + 4, leaving));
      // It was about to take a step, and holds that hoof up streaming while it looks. It is down again before it comes round.
      const wait = rest(this.graze(t - fled).turn);
      if (arrived && stood >= fled) pose.raised = smooth(.45, 1.3, fled - wait) * (1 - smooth(MOOSE_STARE - 1, MOOSE_STARE - .15, fled)) * (1 - smooth(.5, 1, wait));
      pose.look += (this.gaze(world.people, idle) - pose.look) * smooth(.35, 1.25, fled) * (1 - smooth(.8, 2.4, leaving));
    }
    // On a bank it stands as tall as its forelegs reach, till it goes. To feed it comes down on them as far as the water there asks, and the
    // neck does the rest, besides making up for the tilt: the nose goes as deep wherever the bull stands.
    const tall = Math.max(0, .055 - .22 * Math.abs(Math.sin(lean - at.roll))) * (out ? 1 - smooth(0, 1.4, leaving) : 1);
    at.y += level * Math.max(tall * (1 - pose.feed), ground(x, z) - .04 - at.y);
    const short = (): number => at.y + GRAZE.high + GRAZE.ahead * at.pitch + GRAZE.under;
    const bow = pose.feed * level * Math.max(0, Math.min(.08, short()));
    at.pitch -= bow / 1.4;
    at.y -= bow / 2;
    pose.bank = level * (at.pitch + pose.feed * short() / GRAZE.reach);
    pose.astern = level * Math.max(0, Math.min(.14, .5 * (rear - front)));
    pose.apart = level * smooth(-.2, -.45, front);
    // Standing, its hooves sink into the bottom as deep as the waves there go down.
    const trough = TROUGH * waterRoughnessAt(x, z, 0);
    pose.footing = footing(at, pose, (px, pz) => {
      const bed = treads(px, pz);
      return bed + level * Math.min(0, trough - bed);
    }, this.soles);
    this.past.note(time, at, pose);
    // Too close for a stately walk, or somebody stands where it leads, or watches where it ends.
    this.watch.look(time, at.x, at.z, world.people);
    const strewn = out && this.strewn(world.state, along);
    // It gets to know the land while they are still far off, a little more in every picture.
    if (this.watch.distance < 120 || strewn) {
      this.way ??= new WayOut(water.x, water.z, DEEPEST, this.shut);
      this.way.survey(4);
    }
    const close = this.watch.pressed;
    if (close && fled < 0) {
      this.fledDay = day;
      this.frightAt = time;
    }
    if (close ? fled > (this.watch.distance < 14 ? .3 : .8) || out : out && (this.met(world.people, along) || (strewn && this.way!.known))) {
      this.flight = new Flight(time, at, pose, this.watch, this.way!, this.shut, () => gearOf(this.state!));
      // Driven off it is gone for the day, else only till it goes out again.
      this.back = time + until;
      if (this.fledDay === day) this.back = (day + 1) * TUNING.time.daySeconds;
      else this.frightAt = time;
    }
    return along > .02 * run;
  }

  /** Whether something of the crew's stands across so many metres of its way, from the bush on. */
  private strewn(state: GameState, metres: number): boolean {
    const { water, bush, run } = this, dx = (water.x - bush.x) / run, dz = (water.z - bush.z) / run;
    return gearOf(state).some(({ x, z, radius }) => {
      const along = Math.max(0, Math.min(metres, (x - bush.x) * dx + (z - bush.z) * dz));
      return Math.hypot(bush.x + dx * along - x, bush.z + dz * along - z) < radius + GEAR_ROOM;
    });
  }

  /** Whether the rest of its way to the bush leads past somebody ashore, or comes to an end in their sight. */
  private met(people: readonly Person[], along: number): boolean {
    const { water, bush, run } = this, dx = (water.x - bush.x) / run, dz = (water.z - bush.z) / run;
    return people.some(({ x, z, afloat }) => {
      const u = (x - bush.x) * dx + (z - bush.z) * dz, v = (x - bush.x) * dz - (z - bush.z) * dx;
      const short = Math.max(0, Math.min(along, u)) - u;
      return !afloat && (Math.hypot(short, v) < 13 || (along < 7 && Math.hypot(u, v) < 60));
    });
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
    return this.share(time, rise, settle);
  }

  /** How far up it is at some moment, if nobody else comes. */
  share(time: number, rise: number, settle: number): number {
    return Math.max(0, Math.min(1, (time - this.launch) / rise, 1 - (time - this.until) / settle));
  }
}

/**
 * A bird at the ends of its day: seconds to the nearer end, seconds since it set off for its roost (or until it is back from it), metres out,
 * and metres a second (less than 0 on the way back).
 */
interface Roosting {
  left: number;
  gone: number;
  out: number;
  speed: number;
}

/**
 * The birds of the day go off to roost at the end of it and come in from there in the morning: they take the last and the first `seconds` of
 * their hours over it, at `pace` metres a second once they are up to it.
 */
function roosting(hour: number, from: number, to: number, seconds: number, pace: number): Roosting {
  const left = Math.min(hour - from, to - hour) * HOUR, gone = Math.max(0, seconds - left), up = seconds / 5;
  const speed = pace * Math.min(1, gone / up) * (hour - from < to - hour ? -1 : 1);
  return { left, gone, speed, out: pace * (gone < up ? gone * gone / (2 * up) : gone - up / 2) };
}

/** Which way that is, the same for all that live at one place. */
function roostward(home: { x: number; z: number }): { dx: number; dz: number } {
  const angle = hash01(29, seedOf(`${home.x.toFixed(1)},${home.z.toFixed(1)}`)) * TAU;
  return { dx: Math.cos(angle), dz: Math.sin(angle) };
}

/** From one bearing toward another by a share of the way, the short way round. */
const between = (from: number, to: number, share: number): number => from + turnToward(0, to - from, Math.PI) * share;

type Colony = { x: number; z: number; radius: number; flush: Flush };
const GULL_CIRCUIT = 5.6;
const GULL_SPAN = 1.7;
// On a granite ridge the inner toes take the weight. Sample the
// slope at their knuckles, about 3 cm either side of the centreline.
const GULL_FOOTING = .03;

/** One gull of a colony on its rock: standing or wheeling over it, all of them up and screaming when you land. */
class GullHabit extends Habit {
  private readonly poise = new Poise();
  private readonly colony: Colony;
  private readonly perch: { x: number; y: number; z: number };
  private readonly wheeler: boolean;
  private readonly index: number;
  private readonly swing: number;
  private readonly roostHeading: number;
  private readonly east: number;
  private readonly south: number;
  private readonly roost: { dx: number; dz: number };
  constructor(id: string, model: ModelName, colony: Colony, perch: { x: number; y: number; z: number }, wheeler: boolean, index: number, seed: number, gap = GULL_SPAN, neighbour?: { x: number; z: number }) {
    super(id, 'gull', model, colony, 30, 280, seed);
    this.colony = colony;
    this.perch = perch;
    this.wheeler = wheeler;
    this.roost = roostward(colony);
    const { x, z } = perch;
    // A pair watches one another. Solitary birds face out on their own.
    this.roostHeading = neighbour && gap < 4 ? bearing(x, z, neighbour.x, neighbour.z) : (seed % 628) / 100;
    const r = GULL_FOOTING;
    this.east = wheeler ? 0 : (nearGroundAt(x + r, z) - nearGroundAt(x - r, z)) / (2 * r);
    this.south = wheeler ? 0 : (nearGroundAt(x, z + r) - nearGroundAt(x, z - r)) / (2 * r);
    // A fixed difference in head proportions and carriage for each bird.
    this.act.extra = hash01(index, seed) * 2 - 1;
    this.index = index;
    // A flushed pair wheels together. Each may break formation by half
    // the spare distance to its nearest neighbour, including on descent.
    this.swing = (gap - GULL_SPAN) / (2 * GULL_CIRCUIT);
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
    // The three high gliders range over the whole islet. Flushed birds
    // make lower turns over their own rocks, including on the way down.
    const radius = this.wheeler ? 12 + (this.index % 4) * 4 : GULL_CIRCUIT;
    const height = this.wheeler
      ? 14 + (this.index % 3) * 2 + Math.sin(t * .3) * 1.5
      : 6.8 + (this.index % 3) * 1.1 + Math.sin(t * .42) * .8;
    const direction = this.wheeler && this.index % 2 ? -1 : 1;
    this.at.roll = 0;
    if (share > 0) {
      // Off the rock from a standstill, and on to it the same way. The wings are open before it is a foot up, and until it is as low again.
      const place = (ahead: number) => {
        const gain = this.wheeler ? 1 : smooth(0, 1, colony.flush.share(time + ahead, 1.5, 3));
        const turn = this.wheeler
          ? (t + ahead) * (.35 + (this.index % 3) * .05) * direction + this.index
          : (time + ahead) * .83 + this.swing * Math.sin((t + ahead) * .27);
        // The high ones drift away over the lake together at dusk.
        const { out, speed } = this.wheeler ? roosting(hour + ahead / HOUR, 5, 21, 24, 11) : { out: 0, speed: 0 };
        const x = this.perch.x + Math.cos(turn) * radius * gain + this.roost.dx * out, z = this.perch.z + Math.sin(turn) * radius * gain + this.roost.dz * out;
        const y = this.perch.y + height * gain;
        return { x, z, y: out ? Math.max(y, nearGroundAt(x, z) + 9) : y, gain, speed };
      };
      const here = place(0), soon = place(.05), { speed } = here;
      this.at.x = here.x;
      this.at.y = here.y;
      this.at.z = here.z;
      // It flies the way it points, and hangs in the wind to touch down facing as it stood.
      this.at.heading = between(bearing(here.x, here.z, soon.x, soon.z), this.roostHeading + Math.sin(t * .02) * .3, smooth(.16, .02, here.gain));
      this.at.pitch = 0;
      this.at.roll = direction * -0.35 * share / (1 + Math.abs(speed) / 6);
      this.act.fly = Math.min(1, share * 3);
      this.act.flap = disturbed || share < 0.9 ? 0.6 + 0.4 * Math.max(0, Math.sin(t * 0.7)) : smooth(.76, .84, Math.sin(t * 0.4 + this.index));
      this.act.lift = disturbed ? Math.max(0, Math.sin(t * 2.3 + this.index)) : 0;
      this.act.feed = 0;
      // The head leads the turn and holds nearer the horizon.
      this.act.look = direction * .247 * share;
      this.poise.hold(time, this.at, this.act, 5, GULL_DEGREES);
      return true;
    }
    // On the rock: standing into the wind, a turn of the head, a call; the young begging from the nearest old one.
    this.at.x = this.perch.x;
    this.at.z = this.perch.z;
    this.at.y = this.perch.y;
    this.at.heading = this.roostHeading + Math.sin(t * 0.02) * 0.3;
    const sn = Math.sin(this.at.heading), cs = Math.cos(this.at.heading);
    this.at.pitch = Math.atan(this.east * sn - this.south * cs);
    this.at.roll = Math.atan((this.east * cs + this.south * sn) * Math.cos(this.at.pitch));
    this.act.fly = 0;
    this.act.flap = 0;
    // Listen, call, then inspect the ledge. Vary the wait between
    // glances independently of the slower turn of the body.
    const adult = this.model === 'gull';
    const glance = Math.sin(t * (.69 + .13 * this.act.extra) + .65 * Math.sin(t * .53));
    this.act.look = .43 * Math.sin(t * .31) + .34 * Math.tanh(2.8 * glance);
    this.act.lift = adult ? smooth(.78, 1, Math.sin(t * .21)) : 0;
    this.act.feed = adult
      ? (1 - this.act.lift) * smooth(.19, .94, Math.cos(t * .89 + .49 * glance))
      : .6 + .4 * Math.sin(t * 6) * Math.max(0, Math.sin(t * .4));
    this.poise.hold(time, this.at, this.act, 5, GULL_DEGREES);
    return true;
  }
}

// --- The whisky jack -------------------------------------------------------------------------------------------------

/** A quick dip and up again: a pick at the ground, a call. */
const dip = (seconds: number, held: number): number => smooth(0, .2, seconds) * smooth(held + .46, held + .2, seconds);

/** Seconds a hop lasts, and metres from its perch a whisky jack looks for crumbs. */
const HOP = .21;
const CRUMBS = .16;

/** A hop, both feet together: from one spot to the next, coming round in the air. */
interface Hop {
  from: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
  heading: number;
  turn: number;
}

/** What a whisky jack does between two flights: from crumb to crumb about its perch, with a peck and a look round at each. */
interface Stay {
  step: number;
  hops: Hop[];
  picks: number[];
  /** Seconds until it is off to the next perch. */
  leaves: number;
  next: { x: number; y: number; z: number };
}

const TRUNKS = new Set(['spruce', 'pine', 'birch', 'snag']);

/**
 * The way a whisky jack goes to its roost: from none of its perches through a tent or a wood pile while it is low, nor through the trunks
 * at the edge of the camp.
 */
function wayOut(perches: { x: number; z: number }[], trunks: { x: number; z: number; radius: number }[], seed: number): { dx: number; dz: number } {
  let best = { dx: 1, dz: 0 }, least = Infinity;
  for (let k = 0; k < 24 && least; k++) {
    const angle = (hash01(29, seed) + k * .382) * TAU, dx = Math.cos(angle), dz = Math.sin(angle);
    let met = 0;
    for (const { x, z } of perches) {
      for (let out = .4; out < 5; out += .4) if (bodyBlocked(x + dx * out, z + dz * out, .3)) met++;
      for (const trunk of trunks) {
        const along = (trunk.x - x) * dx + (trunk.z - z) * dz;
        if (along > 0 && along < 28 && Math.abs((trunk.x - x) * dz - (trunk.z - z) * dx) < trunk.radius + .25) met++;
      }
    }
    if (met < least) {
      least = met;
      best = { dx, dz };
    }
  }
  return best;
}

/** A whisky jack at a camp: hopping round the fire, flitting from perch to perch, in close to anyone sitting there. */
class JayHabit extends Habit {
  private readonly flush = new Flush();
  private readonly poise = new Poise();
  private readonly centre: { x: number; z: number };
  private readonly perches: { x: number; y: number; z: number }[];
  private readonly roost: { dx: number; dz: number };
  private readonly direction: number;
  /** Seconds from one landing to the next. */
  private readonly leg: number;
  private stay: Stay | null = null;
  constructor(id: string, camp: { x: number; z: number }, centre: { x: number; z: number }, perches: { x: number; y: number; z: number }[], trunks: { x: number; z: number; radius: number }[], seed: number) {
    super(id, 'jay', 'jay', camp, 8, 70, seed);
    this.centre = centre;
    this.perches = perches;
    this.roost = wayOut(perches, trunks, seed);
    this.direction = seed % 2 ? 1 : -1;
    this.leg = 6.1 + hash01(11, seed) * 4;
  }

  /** The perch of each stay: another one every time. */
  private perch(step: number): { x: number; y: number; z: number } {
    const { perches: { length }, seed } = this;
    const drawn = (index: number): number => Math.floor(hash01(index, seed) * length) % length;
    const here = drawn(step);
    if (length === 2) return this.perches[Math.abs(step) % 2];
    let again = 0;
    while (again < 40 && drawn(step - again - 1) === here) again++;
    return this.perches[(here + (again % 2 ? drawn(step + 1) === (here + 1) % length ? 2 : 1 : 0)) % length];
  }

  /** The same on every screen. */
  private plan(step: number): Stay {
    if (this.stay?.step === step) return this.stay;
    const before = this.perch(step - 1), here = this.perch(step), next = this.perch(step + 1);
    const draw = (index: number): number => hash01(step * 40 + index, this.seed + 5);
    const leaves = this.leg - Math.max(.8, Math.min(1.7, .5 + Math.hypot(next.x - here.x, next.z - here.z) / 5.5));
    const hops: Hop[] = [], picks: number[] = [];
    let { x, z } = here, heading = bearing(before.x, before.z, x, z), now = .4 + .4 * draw(0);
    const hop = (dx: number, dz: number, turn: number): void => {
      hops.push({ from: now, x, z, dx, dz, heading, turn });
      x += dx;
      z += dz;
      heading += turn;
      now += HOP + .11;
    };
    // The farther round, the more hops on the spot before the one that takes it there.
    const face = (to: number): number => {
      const turn = turnToward(0, to - heading, Math.PI), count = Math.ceil(Math.abs(turn) / 1.15);
      for (let k = 1; k < count; k++) hop(0, 0, turn / count);
      return count ? turn / count : 0;
    };
    for (let index = 1; now < leaves - 2.9; index += 4) {
      const angle = TAU * draw(index), out = CRUMBS * Math.sqrt(draw(index + 1));
      const dx = here.x + Math.cos(angle) * out - x, dz = here.z + Math.sin(angle) * out - z, metres = Math.hypot(dx, dz);
      const turn = face(bearing(0, 0, dx, dz)), count = Math.max(1, Math.round(metres / .1));
      for (let k = 0; k < count; k++) hop(dx / count, dz / count, k ? 0 : turn);
      const rest = 1.1 + 1.5 * draw(index + 2);
      picks.push(now + .25);
      if (rest > 1.6 && draw(index + 3) < .6) picks.push(now + .8);
      now += rest;
    }
    const off = turnToward(0, bearing(x, z, next.x, next.z) - heading, Math.PI);
    now = leaves - .1 - Math.ceil(Math.abs(off) / 1.15) * (HOP + .11);
    const eaten = now - .4;
    if (Math.abs(off) > .05) hop(0, 0, face(heading + off));
    return (this.stay = { step, hops, picks: picks.filter((pick) => pick < eaten), leaves, next });
  }

  /** The first moment from `t` on when it stands on its feet. */
  private settled(t: number): number {
    const step = Math.floor(t / this.leg), into = t - step * this.leg, { hops, leaves } = this.plan(step);
    if (into >= leaves) return (step + 1) * this.leg;
    const hop = hops.find(({ from }) => into >= from && into < from + HOP);
    return hop ? step * this.leg + hop.from + HOP : t;
  }

  /** Where it is by its own clock with nobody near, and how it holds itself. */
  private about(t: number): { x: number; y: number; z: number; heading: number; flying: boolean; hop: number; walk?: Stroll; feed: number; look: number } {
    const step = Math.floor(t / this.leg), into = t - step * this.leg, { hops, picks, leaves, next } = this.plan(step);
    let last: Hop | null = null;
    for (const hop of hops) if (into >= hop.from - .1) last = hop;
    if (into >= leaves) {
      const end = hops.at(-1) ?? { ...this.perch(step), dx: 0, dz: 0 }, from = { x: end.x + end.dx, y: 0, z: end.z + end.dz };
      from.y = nearGroundAt(from.x, from.z);
      const at = placement();
      arc(at, from, next, (into - leaves) / (this.leg - leaves), .45 + .16 * Math.hypot(next.x - from.x, next.z - from.z));
      return { x: at.x, y: at.y, z: at.z, heading: at.heading, flying: true, hop: 0, feed: 0, look: 0 };
    }
    let feed = 0;
    for (const pick of picks) feed = Math.max(feed, dip(into - pick, .05));
    // A quick look one way and then another, the head still between them.
    const glance = (index: number): number => 1.6 * (hash01(step * 40 + index, this.seed + 9) - .5);
    const beat = Math.floor(into / .7), moved = smooth(0, .09, into - beat * .7);
    const look = (beat ? glance(beat - 1) : 0) * (1 - moved) + glance(beat) * moved;
    const { x, z } = last ?? this.perch(step);
    if (!last) {
      const before = this.perch(step - 1);
      return { x, y: nearGroundAt(x, z), z, heading: bearing(before.x, before.z, x, z), flying: false, hop: 0, feed, look };
    }
    const seconds = into - last.from, share = Math.max(0, Math.min(1, seconds / HOP)), far = Math.hypot(last.dx, last.dz);
    const at = { x: x + last.dx * share, z: z + last.dz * share };
    return {
      ...at, y: nearGroundAt(at.x, at.z) + (.1 + far) * share * (1 - share), heading: last.heading + last.turn * smooth(0, 1, share), flying: false,
      hop: Math.sin(Math.PI * share), walk: seconds < HOP + .2 ? { amount: far, total: HOP, start: 0, stop: 0, beat: HOP, seconds } : undefined, feed, look,
    };
  }

  update(world: World): boolean {
    const { time, hour } = world;
    if (!withinHours(hour, 6, 20.5)) return false;
    // Off to the woods for the night from the spot it is on, and back to one in the morning. One of the pair goes a moment after the other.
    const own = this.own(world), lasts = 13.5 - this.seed % 2 * 1.3, morning = hour < 13;
    let { left } = roosting(hour, 6, 20.5, lasts, 9.5), stands = morning ? -Infinity : Infinity, late = 0;
    if (morning && left < lasts + 2.5) stands = this.settled(own - left + lasts);
    else if (!morning && left < lasts) {
      stands = this.settled(own + left - lasts);
      late = stands - (own + left - lasts);
    }
    const place = (ahead: number) => {
      const t = own + ahead, bird = this.about(morning ? Math.max(t, stands) : Math.min(t, stands));
      const { out, speed } = roosting(hour + ahead / HOUR, 6, 20.5, lasts - late, 9.5), up = this.flush.share(time + ahead, 1.45, 1.65);
      if (up > 0) {
        // Climb first, then bank around camp, keeping clear of a runner crossing underneath.
        const angle = this.direction * t * 1.04, across = smooth(.28, 1, up), climb = smooth(0, .55, up);
        bird.x += (this.centre.x + Math.cos(angle) * 2.35 - bird.x) * across;
        bird.z += (this.centre.z + Math.sin(angle) * 2.35 - bird.z) * across;
        bird.y += (this.perches[0].y + 3.65 + .35 * Math.sin(t * 2) - bird.y) * climb;
      }
      if (out > 0) {
        bird.x += this.roost.dx * out;
        bird.z += this.roost.dz * out;
        bird.y = Math.max(bird.y + 13 * (1 - Math.exp(-out / 15)), nearGroundAt(bird.x, bird.z) + 3 * smooth(4, 16, out));
      }
      return { ...bird, up, out, speed };
    };
    // Check the destination before committing to a landing. A clear perch can be on the far side of someone's head. Check
    // the whole low flight path in time to gain height before crossing it.
    const spot = this.about(morning ? Math.max(own, stands) : Math.min(own, stands)), step = Math.floor(own / this.leg), { leaves, next } = this.plan(step);
    const close = nearest(world, spot.x, spot.z);
    const threat = close.distance < 2.7 || (own - step * this.leg > leaves - .55 && world.people.some(person => {
      const here = this.perch(step), dx = next.x - here.x, dz = next.z - here.z;
      const u = (person.x - here.x) * dx + (person.z - here.z) * dz;
      const along = Math.max(0, Math.min(1, u / Math.max(.001, dx * dx + dz * dz)));
      return Math.hypot(person.x - here.x - along * dx, person.z - here.z - along * dz) < 2.7;
    }));
    this.flush.flight(time, threat, 1.45, 2.1, 1.65);
    const bird = place(0), { x, y, z, up } = bird;
    this.at.x = x;
    this.at.y = y;
    this.at.z = z;
    this.at.heading = bird.heading;
    this.at.pitch = 0;
    this.at.roll = 0;
    this.act.t = own;
    this.act.gait = bird.hop * (1 - smooth(0, .1, up));
    this.act.walk = up || bird.out ? undefined : bird.walk;
    this.act.lift = 0;
    if (bird.flying || up > 0 || bird.out > 0) {
      const soon = place(.04), above = y - nearGroundAt(x, z);
      let east = (soon.x - x) / .04, south = (soon.z - z) / .04;
      if (!bird.flying && up > 0) {
        const angle = this.direction * own * 1.04, way = soon.up < up ? -.5 : .5;
        east += Math.sign(this.centre.x + Math.cos(angle) * 2.35 - spot.x) * way * Math.abs(Math.cos(angle));
        south += Math.sign(this.centre.z + Math.sin(angle) * 2.35 - spot.z) * way * Math.abs(Math.sin(angle));
      }
      const pace = Math.hypot(east, south);
      if (pace > .05) this.at.heading = between(bearing(0, 0, east, south), bird.heading, bird.flying || bird.out > 0 ? 0 : smooth(.12, .01, up));
      // Breast up to leave the ground and to brake over it.
      this.at.pitch = .45 * Math.atan2((soon.y - y) / .04, Math.max(2.5, pace)) * smooth(.1, .6, above) + .4 * smooth(0, .06, above) * smooth(.5, .12, above);
      this.at.roll = -.35 * this.direction * smooth(.28, 1, up);
      this.act.fly = Math.min(1, Math.max(0, above) / .1);
      this.act.flap = 1;
      this.act.feed = 0;
      this.act.look = 0;
      this.poise.hold(time, this.at, this.act, 11, JAY_DEGREES);
      return true;
    }
    // A bold one: it puts an eye on whoever is near, and then goes on with its crumbs.
    const watch = smooth(7, 4.5, close.distance) * smooth(-.2, .3, Math.sin(own * .9)) * (1 - bird.feed);
    this.act.fly = 0;
    this.act.flap = 0;
    this.act.feed = bird.feed * (1 - this.act.gait);
    this.act.look = bird.look * (1 - watch) - (close.person && watch ? watch * eyeOn(bearing(x, z, close.person.x, close.person.z) - bird.heading, .95) : 0);
    this.poise.hold(time, this.at, this.act, 14, JAY_DEGREES);
    return true;
  }
}

// --- The raven -------------------------------------------------------------------------------------------------------

/** Metres a raven's strip reaches either side of its middle, east and south. */
const STRIP = { east: 2, south: .6 };

/** The entire strut needs a clear strip beyond the jays' feeding ground. */
function ravenWalk(fire: { x: number; z: number }) {
  for (let i = 0; i < 24; i++) {
    const angle = .54 + i * 2.4;
    const x = fire.x + Math.cos(angle) * 10.5, z = fire.z + Math.sin(angle) * 10.5;
    let clear = true;
    for (let j = 0; j < 40; j++) {
      const phase = j * TAU / 40;
      const px = x + Math.sin(phase) * STRIP.east, pz = z + Math.cos(phase) * STRIP.south;
      if (nearGroundAt(px, pz) < .3 || bodyBlocked(px, pz, .68)) {
        clear = false;
        break;
      }
    }
    if (clear) return { x, y: nearGroundAt(x, z), z };
  }
  return null;
}

/** Seconds a raven takes from the ground up to its circle, and down again: by itself, and when someone walks up to it. */
const CLIMB = 9;
const STARTLED = 5;

/** One errand on the ground: from the spot where it stands and picks, round to face the next one, and over there on foot. */
interface Errand {
  from: number;
  x: number;
  z: number;
  heading: number;
  stand: number;
  turn: Stroll;
  walk: Stroll;
}

const strut = (metres: number): Stroll => ({ amount: metres, total: metres / .42 + .4, start: .4, stop: .4, beat: RAVEN_STRIDE / .42, seconds: 0 });
const stepRound = (radians: number): Stroll => ({ amount: radians, total: Math.abs(radians) / 1.5 + .3, start: .3, stop: .3, beat: .5, seconds: 0 });

/** A raven: on the ground by a camp, walking and talking, or riding the air in wide circles over a lake. */
class RavenHabit extends Habit {
  private readonly flush = new Flush();
  private readonly poise = new Poise();

  private readonly centre: { x: number; z: number };
  private readonly ground: { x: number; y: number; z: number } | null;
  private readonly circle: { radius: number; height: number };
  private readonly roost: { dx: number; dz: number };
  private readonly direction: number;
  /** Seconds it stays on the ground, and from one landing to the next. */
  private readonly spell: number;
  private readonly period: number;
  private errands: Errand[] = [];
  private landing = NaN;
  constructor(id: string, centre: { x: number; z: number }, ground: { x: number; y: number; z: number } | null, circle: { radius: number; height: number }, seed: number) {
    super(id, 'raven', 'raven', centre, ground ? 30 : circle.radius + 6, ground ? 160 : 420, seed);
    this.centre = centre;
    this.ground = ground;
    this.circle = circle;
    this.roost = roostward(centre);
    this.direction = seed % 2 ? 1 : -1;
    this.spell = ground ? 50 + hash01(14, seed) * 30 : 0;
    this.period = this.spell + 42 + hash01(13, seed) * 40;
  }

  /** Aloft: a slow circle, the wings held flat. */
  private wheel(t: number): { x: number; y: number; z: number } {
    const turn = (t * .12 + (this.seed % 100) / 15) * this.direction;
    return {
      x: this.centre.x + Math.cos(turn) * this.circle.radius,
      y: (this.ground ? this.ground.y : 0) + this.circle.height + Math.sin(t * .05) * 5,
      z: this.centre.z + Math.sin(turn) * this.circle.radius,
    };
  }

  /** What it does in one spell on the ground, from the landing to the moment it leaves: another round each time, the same on every screen. */
  private plan(landing: number): void {
    if (this.landing === landing) return;
    this.landing = landing;
    this.errands = [];
    const middle = this.ground!, seed = this.seed + landing * 97, start = landing * this.period;
    const from = this.wheel(start), to = this.wheel(start + this.spell);
    let { x, z } = middle, heading = bearing(from.x, from.z, x, z), now = 0;
    for (let index = 0; index < 40; index++) {
      const stand = 2.2 + 3.4 * hash01(index, seed);
      // Of a few spots, the one that asks it to turn the least.
      let next = { x, z, metres: 0, turn: Infinity };
      for (let k = 0; k < 5; k++) {
        const angle = TAU * hash01(index * 5 + k, seed + 1), far = .97 * Math.sqrt(hash01(index * 5 + k, seed + 2));
        const spot = { x: middle.x + STRIP.east * far * Math.cos(angle), z: middle.z + STRIP.south * far * Math.sin(angle) };
        const metres = Math.hypot(spot.x - x, spot.z - z), turn = turnToward(0, bearing(x, z, spot.x, spot.z) - heading, Math.PI);
        if (metres > .7 && Math.abs(turn) < Math.abs(next.turn)) next = { ...spot, metres, turn };
      }
      const turn = stepRound(next.turn), walk = strut(next.metres), end = now + stand + turn.total + walk.total;
      if (!next.metres || end + 5 > this.spell) break;
      this.errands.push({ from: now, x, z, heading, stand, turn, walk });
      ({ x, z } = next);
      heading += next.turn;
      now = end;
    }
    // The last one ends with a look up at the way it will go.
    const turn = stepRound(turnToward(0, bearing(x, z, to.x, to.z) - heading, Math.PI));
    this.errands.push({ from: now, x, z, heading, stand: this.spell - now - turn.total - .5, turn, walk: { ...strut(0), total: 0 } });
  }

  /** Where it is on its errands some seconds after it landed, and what it does there. */
  private afoot(landing: number, seconds: number): { x: number; z: number; heading: number; act: Partial<Act>; standing: boolean } {
    this.plan(landing);
    const { errands, seed } = this;
    let index = errands.length - 1;
    while (index > 0 && errands[index].from > seconds) index--;
    const errand = errands[index], into = Math.max(0, seconds - errand.from), { stand } = errand;
    let { x, z, heading } = errand;
    // The head goes round first, and the bird after it.
    const ahead = Math.max(-.8, Math.min(.8, errand.turn.amount));
    if (into < stand) {
      const glance = (k: number): number => (k < 0 ? 0 : 1.5 * (hash01(index * 20 + k, seed + landing) - .5));
      const beat = Math.floor(into / .95), moved = smooth(0, .13, into - beat * .95);
      const picks = 1 + Math.floor(3 * hash01(index, seed + landing * 3)), says = hash01(index, seed + landing * 5) < .45 ? .8 + picks * .85 : Infinity;
      let feed = 0, extra = 0;
      for (let k = 0; k < picks; k++) if (1.4 + k * .85 < stand) feed = Math.max(feed, dip(into - .6 - k * .85, .1));
      for (let k = 0; k < 2; k++) if (says + k * .9 + 1 < stand) extra = Math.max(extra, dip(into - says - k * .9, .22));
      const leaves = smooth(stand - .4, stand - .1, into);
      const look = (glance(beat - 1) + (glance(beat) - glance(beat - 1)) * moved) * (1 - feed) * (1 - leaves) - ahead * leaves;
      return { x, z, heading, act: { feed, extra, look }, standing: true };
    }
    const turning = into - stand, walking = turning - errand.turn.total;
    if (walking < 0) {
      const turn = { ...errand.turn, seconds: turning }, { far, pace } = strolled(turn);
      return { x, z, heading: heading + far, act: { turn, gait: .6 * pace, look: Math.max(-.8, Math.min(.8, far - turn.amount)) }, standing: false };
    }
    heading += errand.turn.amount;
    if (walking >= errand.walk.total) return { x, z, heading, act: {}, standing: true };
    const walk = { ...errand.walk, seconds: walking }, { far, pace } = strolled(walk);
    x += Math.sin(heading) * far;
    z -= Math.cos(heading) * far;
    return { x, z, heading, act: { walk, gait: pace }, standing: false };
  }

  update(world: World): boolean {
    const { time, hour } = world;
    if (!withinHours(hour, 5.5, 20.5)) return false;
    const t = this.own(world), round = Math.floor(t / this.period), into = t - round * this.period;
    this.act.t = t;
    // It comes down where its next walk begins.
    const spot = this.ground ? into > this.period - CLIMB ? this.afoot(round + 1, 0) : this.afoot(round, Math.min(into, this.spell)) : null;
    const threat = spot ? nearest(world, spot.x, spot.z) : null;
    this.flush.flight(time, !!threat && threat.distance < 7, STARTLED, 30, CLIMB);
    // Up from the camp at dusk, and once it is up, away over the woods. In from there in the morning.
    const [seconds, pace] = this.ground ? [21, 11] : [27, 12];
    const { gone, speed } = roosting(hour, 5.5, 20.5, seconds, pace);
    const { dx, dz } = this.roost;
    const place = (ahead: number) => {
      const wheel = this.wheel(t + ahead), { left, out } = roosting(hour + ahead / HOUR, 5.5, 20.5, seconds, pace);
      const landed = !spot ? 0 : Math.max(smooth(this.spell + CLIMB, this.spell, into + ahead), smooth(this.period - CLIMB, this.period, into + ahead))
        * (1 - smooth(0, 1, this.flush.share(time + ahead, STARTLED, CLIMB))) * smooth(seconds, seconds + CLIMB, left);
      if (spot && landed) {
        // Gain height over the strip before banking across the lower jays.
        const across = smooth(0, .97, landed);
        wheel.x += (spot.x - wheel.x) * across;
        wheel.z += (spot.z - wheel.z) * across;
        wheel.y += (nearGroundAt(spot.x, spot.z) - wheel.y) * landed;
      }
      wheel.x += dx * out;
      wheel.z += dz * out;
      if (out) wheel.y = Math.max(wheel.y, nearGroundAt(wheel.x, wheel.z) + 9);
      return { ...wheel, landed };
    };
    const here = place(0);
    this.at.x = here.x;
    this.at.y = here.y;
    this.at.z = here.z;
    if (here.landed < 1) {
      // It flies the way it goes. Just off the ground, that is up to its circle or down from it.
      const soon = place(.05), wheel = this.wheel(t);
      let east = (soon.x - here.x) / .05, south = (soon.z - here.z) / .05;
      const rise = (soon.y - here.y) / .05, up = here.y - Math.max(0, nearGroundAt(here.x, here.z));
      if (spot) {
        const far = Math.max(1, Math.hypot(wheel.x - spot.x, wheel.z - spot.z)) * (soon.landed < here.landed ? 2 : -2);
        east += (wheel.x - spot.x) / far;
        south += (wheel.z - spot.z) / far;
      }
      this.at.heading = between(bearing(0, 0, east, south), spot?.heading ?? 0, smooth(.93, .995, here.landed));
      // The breast comes up to push off and to brake.
      this.at.pitch = .5 * Math.atan2(rise, Math.max(3, Math.hypot(east, south))) * smooth(.3, 3, up) + .5 * smooth(0, .15, up) * smooth(1.8, .3, up);
      this.at.roll = this.direction * -.3 * (1 - here.landed) / (1 + Math.abs(speed) / 5);
      this.act.fly = spot ? Math.min(1, up / .25) : 1;
      this.act.flap = Math.max(soon.landed < here.landed ? smooth(0, .1, here.landed) : .7 * smooth(.5, .8, here.landed), .8 * smooth(0, 3, gone), smooth(.83, .88, Math.sin(t * .23)));
      this.act.gait = 0;
      this.act.look = 0;
      this.act.lift = 0;
      this.act.extra = Math.max(0, Math.sin(t * .17) * 6 - 5);
      this.act.feed = 0;
      this.poise.hold(time, this.at, this.act, up < 1.5 ? 5 : 3, RAVEN_DEGREES);
      if (this.act.fly >= 1) this.act.walk = this.act.turn = undefined;
      return true;
    }
    // On the ground: a strut, a pick at something, a croak with a bow. It keeps an eye on whoever comes near, and stops eating.
    const { act: doing, heading, standing } = spot!;
    const watch = threat && standing ? smooth(14, 10, threat.distance) : 0;
    this.at.heading = heading;
    const { x, z } = this.at, r = .05, sn = Math.sin(heading), cs = Math.cos(heading);
    const east = (nearGroundAt(x + r, z) - nearGroundAt(x - r, z)) / (2 * r), south = (nearGroundAt(x, z + r) - nearGroundAt(x, z - r)) / (2 * r);
    this.at.pitch = Math.atan(east * sn - south * cs);
    this.at.roll = Math.atan((east * cs + south * sn) * Math.cos(this.at.pitch));
    this.act.fly = 0;
    this.act.flap = 0;
    this.act.walk = doing.walk;
    this.act.turn = doing.turn;
    this.act.gait = doing.gait ?? 0;
    this.act.feed = (doing.feed ?? 0) * (1 - watch);
    this.act.extra = doing.extra ?? 0;
    this.act.lift = .7 * watch;
    this.act.look = (doing.look ?? 0) * (1 - watch) - (threat?.person && watch ? watch * eyeOn(bearing(x, z, threat.person.x, threat.person.z) - heading, .95) : 0);
    this.poise.hold(time, this.at, this.act, 8, RAVEN_DEGREES);
    return true;
  }
}

// --- Sign -----------------------------------------------------------------------------------------------------------

/** Keep the bowl just above the waves and the whole cutting clear of decks.
 * Use the bank the player sees, which can lie below the sampled shoreline. */
function bankSpot(x: number, z: number, nest: boolean) {
  for (let radius = 0; radius <= 5; radius += .25) {
    const count = Math.max(1, Math.ceil(radius * TAU / .25));
    for (let i = 0; i < count; i++) {
      const a = i * TAU / count;
      const u = x + radius * Math.cos(a), v = z + radius * Math.sin(a);
      if (onBridge(u, v) || onBridge(u - 1.5, v) || onBridge(u + 1.5, v)) continue;
      const y = nearGroundAt(u, v);
      if (y < (nest ? .065 : .16) || y > (nest ? .11 : .65) || bodyBlocked(u, v, nest ? .5 : 1.3)) continue;
      if (Math.abs(y - ground(u, v)) > .045) continue;
      if (!nest) {
        // Keep the whole metre of scatter on one slope, out of the waves.
        const east = nearGroundAt(u + 1, v), west = nearGroundAt(u - 1, v);
        const south = nearGroundAt(u, v + 1), north = nearGroundAt(u, v - 1);
        if (Math.min(east, west, south, north) < .08) continue;
        if (Math.abs(east + west - 2 * y) > .016 || Math.abs(south + north - 2 * y) > .016) continue;
      }
      return { x: u, z: v };
    }
  }
  return { x, z };
}

/** The sign an animal leaves: still, always there, lying on the ground and turned down the bank. */
class SignHabit extends Habit {
  constructor(id: string, kind: AnimalKind, model: ModelName, x: number, z: number, heading: number) {
    const nest = model === 'loonNest';
    const cut = model === 'beaverStumps';
    if (nest || cut) ({ x, z } = bankSpot(x, z, nest));
    super(id, kind, model, { x, z }, 3, 90, seedOf(id));
    if (nest || cut) {
      // A bowl sits level. The cut sticks and shavings need both slopes of the bank.
      const right = Math.cos(heading), forward = Math.sin(heading);
      const fall = (u: number, v: number) => nearGroundAt(x + u / 2, z + v / 2) - nearGroundAt(x - u / 2, z - v / 2);
      const pitch = nest ? 0 : Math.atan(fall(forward, -right));
      const roll = nest ? 0 : Math.atan(fall(right, forward) * Math.cos(pitch));
      Object.assign(this.at, { x, y: nearGroundAt(x, z), z, heading, pitch, roll, scale: 1 });
      return;
    }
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
    for (let index = 0; index < count; index += 1) animals.push(new OtterHabit(`otter.${placeId}.${index}`, water, rock, index, seedOf(`otter.${placeId}`)));
  };
  otters('otter_rock', 4);
  otters('dam_crest', 3);
  otters('boom_bay', 3);
  // Moose: the Hourglass marsh (Trout Dam's water), Plane Bay (and at dusk there), Wolf Sand. First light.
  const moose = (placeId: string, hours: readonly [number, number][]): void => {
    const home = place(placeId);
    if (!home) return;
    const near = animals.filter(({ home: { x, z } }) => Math.hypot(x - home.center.x, z - home.center.z) < 180);
    const stumps = near.filter(({ model }) => model === 'beaverStumps').map(({ home: spot }) => spot);
    const run = mooseRun(home, near);
    if (!run) return;
    const { water, shore, bush, woods, shut } = run;
    // Driven off its usual way, it goes round what a beaver has left standing. A heron makes way for it.
    const closed = (x: number, z: number): boolean => shut(x, z) || stumps.some((spot) => (x - spot.x) ** 2 + (z - spot.z) ** 2 < 1.8 ** 2);
    const bull = new MooseHabit(`moose.${placeId}`, water, bush, woods, closed, hours, seedOf(`moose.${placeId}`));
    animals.push(bull);
    for (const animal of near) if (animal instanceof HeronHabit) animal.bull = bull;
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
    // At Gull Rock, roost on the two washed ledges flanking the
    // canoe approach. Leave the centre clear. Use the ordinary
    // perch tests for the ledges and fill any gaps around the islet.
    const ledges = placeId === 'silo_twins' ? GULL_LEDGES : [];
    for (let index = -ledges.length; perches.length < 9 && index < 400; index += 1) {
      let x: number, z: number;
      if (index < 0) {
        ({ x, z } = ledges[index + ledges.length]);
      } else {
        const angle = hash01(index, seedOf(placeId)) * TAU;
        const radius = 3 + hash01(index + 200, seedOf(placeId)) * Math.max(home.radiusX, home.radiusZ) * 1.3;
        x = home.center.x + Math.cos(angle) * radius;
        z = home.center.z + Math.sin(angle) * radius;
      }
      // No late arrivals on the canoe line between the two ledges.
      if (index >= 0 && ledges.length && ledges.some(p => Math.hypot(x - p.x, z - p.z) < 6)) continue;
      const height = ground(x, z);
      if (height <= .25 || height >= 1.8 || bodyBlocked(x, z, .6)) continue;
      if (perches.some(p => Math.hypot(p.x - x, p.z - z) < GULL_SPAN)) continue;
      // On the bare rock by the water, where they are seen: water within 5 m.
      const byWater = [0, 1, 2, 3, 4, 5, 6, 7].some((side) => ground(x + Math.cos(side * 0.785) * 5, z + Math.sin(side * 0.785) * 5) < -0.1);
      // The adult and juvenile claws end 0.25 and 0.75 mm above the rig origin.
      if (byWater) perches.push({ x, y: nearGroundAt(x, z) - .00065, z });
    }
    perches.forEach((perch, index) => {
      let gap = 20;
      let neighbour;
      for (const other of perches) {
        if (other === perch) continue;
        const distance = Math.hypot(other.x - perch.x, other.z - perch.z);
        if (distance < gap) {
          gap = distance;
          neighbour = other;
        }
      }
      animals.push(new GullHabit(`gull.${placeId}.${index}`, index >= 7 ? 'gullYoung' : 'gull', shared, perch, false, index, seedOf(`gull.${placeId}`) + index * 31, gap, neighbour));
    });
    for (let index = 0; index < 3; index += 1) {
      animals.push(new GullHabit(`gull.${placeId}.air${index}`, 'gull', shared, { x: shared.x, y: 0, z: shared.z }, true, 10 + index, seedOf(`gull.${placeId}`) + 500 + index));
    }
    for (const [i, perch] of perches.slice(0, 3).entries()) {
      animals.push(new SignHabit(`sign.white.${placeId}.${i}`, 'gull', 'whiteRock', perch.x, perch.z, downToWater(perch.x, perch.z)));
    }
  };
  colony('silo_twins');
  colony('whistle_rock');
  // Whisky jacks and ravens: every camp. Two jacks a camp; a raven on the ground at every other one.
  let camps = 0;
  for (const definition of Object.values(ISLANDS_BY_ID) as IslandDefinition[]) {
    if (!definition.camp) continue;
    const fire = spotPosition(definition, definition.camp.spot);
    // Keep the pair on opposite sides of the fire. Each side holds the
    // whole wheel, so even interrupted flights and flits stay separated.
    const seed = seedOf(definition.id);
    const axis = hash01(0, seed) * TAU - Math.PI / 6;
    const trunks = solidIndex().circles.filter(({ x, z, kind }) => TRUNKS.has(kind) && Math.hypot(x - fire.x, z - fire.z) < 36);
    for (let side = 0; side < 2; side++) {
      const dx = Math.cos(axis + side * Math.PI), dz = Math.sin(axis + side * Math.PI);
      const centre = { x: fire.x + dx * 3, z: fire.z + dz * 3 };
      const perches: { x: number; y: number; z: number }[] = [];
      for (let index = 0; perches.length < 5 && index < 160; index++) {
        const angle = hash01(index, seed) * TAU;
        const radius = 1.8 + hash01(index + 50, seed) * 4;
        const x = fire.x + Math.cos(angle) * radius;
        const z = fire.z + Math.sin(angle) * radius;
        if ((x - fire.x) * dx + (z - fire.z) * dz < .85 || bodyBlocked(x, z, .46)) continue;
        const y = nearGroundAt(x, z);
        if (y <= .2 || perches.some(p => Math.hypot(x - p.x, z - p.z) < .8)) continue;
        // Check the low arc between every pair of perches for solids.
        if (perches.some(p => {
          const steps = Math.ceil(Math.hypot(x - p.x, z - p.z) / .4);
          for (let i = 1; i < steps; i++) {
            if (bodyBlocked(x + (p.x - x) * i / steps, z + (p.z - z) * i / steps, .33)) return true;
          }
          return false;
        })) continue;
        perches.push({ x, y, z });
      }
      if (perches.length >= 2) animals.push(new JayHabit(`jay.${definition.id}.${side}`, fire, centre, perches, trunks, seedOf(`jay.${definition.id}`) + side * 7));
    }
    if (camps % 2 === 0) {
      const spot = ravenWalk(fire);
      if (spot) animals.push(new RavenHabit(`raven.${definition.id}`, fire, spot, { radius: 26, height: 22 }, seedOf(`raven.${definition.id}`)));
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
    const bull = animals.find((a): a is MooseHabit => a instanceof MooseHabit && a.id === 'moose.' + path.id);
    const run = crossing(path, seed, bull);
    if (run) animals.push(new Forager(id, kind, run, seed, bull));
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
