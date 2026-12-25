/**
 * The bull with somebody close on it. It no longer walks a measured line: it picks its own way to the woods, round whoever stands in it, at a
 * walk, or at a trot if they press it, and it goes on until the trees hide it. Each hoof still comes down on one spot and stays there
 * (`moose-walk.ts`): a turn, a start or a change of gait only changes where the next ones go.
 */
import * as THREE from 'three';
import { bushEdge } from '../../sim/country.ts';
import { bodyBlocked } from '../../sim/solids.ts';
import { nearGroundAt } from '../ground.ts';
import { trunkNear } from './deep-woods.ts';
import type { Person } from './habits.ts';
import { GROUNDED, LEGS, TROTTED, hoofOn, pathOf } from './moose-walk.ts';
import type { WayOut } from './way-out.ts';
import { placement, placementMatrix, smooth, strolled } from './rig.ts';
import type { Act, Hoof, Placement, Stepping, Stroll } from './rig.ts';

/** Metres a second: off at its leisure, at a trot, and as fast as it goes with somebody at its heels. */
const AMBLE = 1.05;
const TROT = 4.9;
const RACE = 6.4;
/** The most it makes with the water at its belly and somebody after it. */
const PLUNGE = 3;
/** Somebody nearer than this puts it to a trot, and it slows down again once they are farther than that. */
const PRESSED = 15;
const LET_BE = 36;
/** Metres a second at which it takes anybody to be running as fast as they can: two players' bulls make the same of a hair more or less. */
const FLAT_OUT = 4.2;
/** Metres farther off that somebody in a canoe seems, who cannot follow it ashore. */
const AFLOAT = 5;
/** Ways it looks at, all round, and seconds between two looks. */
const WAYS = 36;
const LOOK = 0.3;
/** Metres it thinks each way through. */
const AHEAD = 14;
/** How much it is for the way it has already chosen. */
const KEEP = 0.3;
/** Metres it leaves to a canoe that is pulled up, or a piece of camp. */
export const GEAR_ROOM = 1.2;
/** It wades no deeper than its belly. */
export const DEEPEST = -1.05;

type Leg = (typeof LEGS)[number];

/** The drawn ground, or as deep as it wades. */
export const treads = (x: number, z: number): number => Math.max(DEEPEST, nearGroundAt(x, z));

/** How hard it is going for a moose: up a bank so steep, and with so much water about its legs. */
export const climbing = (pitch: number, ground: number): number => clamp(smooth(0.04, 0.24, pitch) + 0.45 * smooth(0.1, 0.6, -ground) * smooth(-0.03, 0.06, pitch), 0, 1);

const lay = new THREE.Matrix4();
const spot = new THREE.Vector3();

/** Something that stands in the way for now. */
export interface Disc {
  x: number;
  z: number;
  radius: number;
}

const TAU = Math.PI * 2;
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const near = (from: number, to: number, most: number): number => from + clamp(to - from, -most, most);
/** The turn from one bearing to another, the short way: more than 0 to the right. */
const round = (from: number, to: number): number => ((((to - from + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

/** Metres in a stride at a speed, walking and at a trot. */
const strideAt = (speed: number, trot: number): number => mix(clamp(1.16 + 0.38 * speed, 1.2, 1.8), clamp(1.4 + 0.3 * speed, 1.9, 3.1), trot);

/** A hoof out in the world. */
interface Foot extends Hoof {
  yaw: number;
  /** Where it left the ground. */
  from: { x: number; z: number };
  /** 0 to 0.5 through its stance, then to 1 through its swing. */
  cycle: number;
  /** Where in the cycle it began to go by these rules, and how far through its swing it was then. */
  begun: number;
  ahead: number;
  /** It stood when it should have been in the air, and waits for its next turn. */
  held: boolean;
  /** Where it was bound when the bull broke off its walk, and how far it keeps to that: nearly there, it goes on and comes down there. */
  bound: { x: number; z: number; yaw: number };
  kept: number;
  /** Metres it had sunk into the bottom where the bull stood: it draws it out as it lifts it. */
  sunk: number;
}

/** Metres a second, or radians, that a stroll covers now. */
const paceOf = ({ amount, total, start, stop, ...rest }: Stroll): number =>
  (amount / (total - (start + stop) / 2)) * strolled({ amount, total, start, stop, ...rest }).pace;

/** Metres to the nearest of them, as the bull sees it. */
function nearest(x: number, z: number, people: readonly Person[]): { distance: number; person?: Person } {
  let distance = Infinity;
  let closest: Person | undefined;
  for (const person of people) {
    const metres = Math.hypot(person.x - x, person.z - z) + (person.afloat ? AFLOAT : 0);
    if (metres < distance) {
      distance = metres;
      closest = person;
    }
  }
  return { distance, person: closest };
}

/** The bull's eye on whoever is nearest. */
export class Watch {
  distance = Infinity;
  person: Person | undefined;
  /** Metres a second they come nearer. */
  coming = 0;
  /** Where each of them was, and metres a second they go. */
  readonly each: { x: number; z: number; speed: number }[] = [];
  private time = -Infinity;

  look(time: number, x: number, z: number, people: readonly Person[]): void {
    const { distance, person } = nearest(x, z, people), passed = time - this.time;
    const come = passed > 0 && passed < 0.5 ? (this.distance - distance) / passed : NaN;
    if (Number.isFinite(come)) this.coming += (clamp(come, -9, 9) - this.coming) * Math.min(1, 5 * passed);
    else if (passed) this.coming = 0;
    this.each.length = people.length;
    people.forEach((p, k) => {
      const old = this.each[k], pace = old && passed > 0 && passed < 0.5 ? Math.hypot(p.x - old.x, p.z - old.z) / passed : NaN;
      this.each[k] = { x: p.x, z: p.z, speed: !old || pace > 9 ? 0 : Number.isFinite(pace) ? old.speed + (pace - old.speed) * Math.min(1, 5 * passed) : old.speed };
    });
    Object.assign(this, { time, distance, person });
  }

  /** Too close for a stately walk: farther off if they come straight for it, and a good deal farther off at a run. */
  get pressed(): boolean {
    const come = Math.min(FLAT_OUT, this.coming);
    return this.distance < PRESSED + 3.5 * Math.max(0, come - 1.5) + 9 * Math.max(0, come - 3);
  }
}

/** Seconds a guest's clock may be put back when the line stalls. Farther back is another time altogether. */
export const SET_BACK = 2;

/** Where it is, how it moves, and the turn it has left to make. */
interface Course {
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Radians a second, to its right more than 0. */
  turn: number;
}

export class Flight {
  /** Where it is, and its hooves. */
  readonly at: Placement = placement();
  readonly stepping: Stepping;
  speed = 0;
  turn = 0;
  /** Metres a second it still swings to its right, out of a turn over its haunches that it broke off. */
  private swing = 0;
  /** 0 at its leisure, 1 with somebody close behind. */
  alarm = 0;
  /** The bearing it makes for. None if there is no way past them: then it stands and faces them. */
  goal: number | null;
  /** How far round that is from the way it points, to its right more than 0. */
  aside = 0;
  /** Seconds since it broke away. */
  since = 0;

  private time: number;
  /** Times it has looked round. */
  private looked = 0;
  private phase: number;
  private readonly feet: Foot[];
  /** The ground under each hoof (`Act.footing`). */
  private readonly soles = [0, 0, 0, 0];
  /** How far the walk it broke off had it from the lie of the ground: it settles on to that over a stride. */
  private readonly eased: { y: number; pitch: number; roll: number };
  private readonly watch: Watch;
  private readonly way: WayOut;
  private readonly shut: (x: number, z: number) => boolean;
  private readonly gear: () => readonly Disc[];

  /**
   * From where a bull stands or walks at some moment. `way`: the lie of the land. `shut`: where it does not go, besides into solid things.
   * `gear`: what the crew has standing about.
   */
  constructor(time: number, at: Placement, act: Act, watch: Watch, way: WayOut, shut: (x: number, z: number) => boolean, gear: () => readonly Disc[]) {
    this.time = time;
    this.watch = watch;
    this.way = way;
    this.shut = shut;
    this.gear = gear;
    this.goal = at.heading;
    Object.assign(this.at, at);
    this.speed = act.walk ? paceOf(act.walk) : 0;
    this.turn = act.turn && !act.walk ? paceOf(act.turn) : 0;
    this.swing = this.turn * (act.pivot ?? 0);
    placementMatrix(at, lay);
    const out = (right: number, behind: number, k: number): { x: number; z: number; sunk: number } => {
      const { x, y, z } = spot.set(right, act.footing?.[k] ?? 0, behind).applyMatrix4(lay);
      return { x, z, sunk: Math.min(0, y - treads(x, z)) };
    };
    const path = pathOf(act), hooves = LEGS.map((leg) => hoofOn(path, leg)), landed = ({ swing }: Hoof): boolean => !swing || swing > 0.97;
    // At the end of a step round it is as good as standing, too.
    const standing = (!act.walk && !act.turn) || (Math.hypot(this.speed, this.turn) < 0.05 && hooves.every(landed));
    // From a stand the hind leg that lifts first is just about to.
    this.phase = standing ? GROUNDED : path.at - Math.floor(path.at);
    this.feet = LEGS.map((leg, k) => {
      const { left, ...hoof } = hooves[k], cycle = this.cycleOf(leg, 0), down = !standing && hoof.swing > 0.97;
      if (standing || down) hoof.swing = 0;
      // One in the air goes on from where it is, and one as good as down is down. One that lagged behind sets off now, unless it is too late for this turn.
      const spot = out(hoof.x, hoof.z, k), from = out(left[0], left[1], k), come = Math.max(0.5, smooth(0, 1, hoof.swing));
      return {
        ...hoof, ...spot, yaw: at.heading + hoof.swivel, from,
        cycle, begun: Math.max(0.5, cycle), ahead: hoof.swing, held: down || (cycle > 0.92 && !hoof.swing),
        bound: { x: mix(from.x, spot.x, 1 / come), z: mix(from.z, spot.z, 1 / come), yaw: at.heading + mix(left[2], hoof.swivel, 1 / come) },
        kept: smooth(0.7, 0.92, hoof.swing),
      };
    });
    this.stepping = { at: this.phase, trot: 0, lean: 0, hooves };
    const lie = this.lie();
    this.eased = { y: at.y - lie.y, pitch: at.pitch - lie.pitch, roll: at.roll - lie.roll };
  }

  /** On to this moment, and set where it is and how it carries itself. False once nobody can make it out any more. */
  run(time: number, people: readonly Person[], into: Placement, act: Act): boolean {
    const gone = time - this.time, passed = Math.max(0, gone);
    if (gone < -SET_BACK || gone > 4) return false;
    this.time = time;
    this.watch.look(time, this.at.x, this.at.z, people);
    const steps = Math.ceil(passed * 60 - 1e-3);
    for (let k = 1; k <= steps; k++) if (!this.advance(passed / steps, people, time - passed + (k * passed) / steps)) return false;
    const { at, stepping, feet, eased } = this, lie = this.lie(), left = 1 - smooth(0, 0.9, this.since);
    at.y = lie.y + eased.y * left;
    at.pitch = lie.pitch + eased.pitch * left;
    at.roll = lie.roll + eased.roll * left;
    stepping.at = this.phase;
    placementMatrix(at, lay).invert();
    feet.forEach((foot, k) => {
      spot.set(foot.x, treads(foot.x, foot.z) + foot.sunk * (1 - smooth(0, 0.4, foot.swing)), foot.z).applyMatrix4(lay);
      this.soles[k] = spot.y;
      Object.assign(stepping.hooves[k], { x: spot.x, z: spot.z, swivel: round(at.heading, foot.yaw), swing: foot.swing, spent: foot.spent, length: foot.length });
    });
    Object.assign(into, at);
    // Head up, and round to where it is going. The last of the water runs off its chin.
    act.stepping = stepping;
    act.footing = this.soles;
    act.bank = near(act.bank ?? 0, 0, 0.3 * passed);
    act.walk = act.turn = undefined;
    act.gait = smooth(0, 0.8, Math.hypot(this.speed, 0.7 * this.turn));
    act.climb = near(act.climb ?? 0, climbing(at.pitch, treads(at.x, at.z)) * smooth(0, 0.4, act.gait), 1.4 * passed);
    act.raised = near(act.raised ?? 0, 0, 3 * passed);
    act.feed = near(act.feed, 0, 1.6 * passed);
    act.extra = near(act.extra, 0, 0.4 * passed);
    act.lift = near(act.lift, this.goal === null ? 1 : mix(0, mix(0.9, 0.62, stepping.trot), this.alarm), (this.alarm ? 1.4 : 0.3) * passed);
    act.look = near(act.look, clamp(-0.7 * this.aside, -0.85, 0.85), 2.2 * passed);
    return true;
  }

  /** From its own frame to the world. */
  private out(right: number, behind: number, { x, z, heading } = this.at): { x: number; z: number } {
    const sn = Math.sin(heading), cs = Math.cos(heading);
    return { x: x + right * cs - behind * sn, z: z + right * sn + behind * cs };
  }

  /** The ground under it. */
  private lie(): { y: number; pitch: number; roll: number } {
    const ground = (right: number, behind: number): number => {
      const { x, z } = this.out(right, behind);
      return treads(x, z);
    };
    const front = ground(0, -0.7), rear = ground(0, 0.7), pitch = Math.atan((front - rear) / 1.4);
    return { y: (front + rear) / 2, pitch, roll: Math.atan((ground(0.25, 0) - ground(-0.25, 0)) * 2 * Math.cos(pitch)) };
  }

  /** Share of a stride a leg spends on the ground. At a trot the forefoot is off a little sooner, out of the way of the hind one coming down in its track. */
  private duty({ front }: Leg): number {
    return mix(GROUNDED, TROTTED - (front ? 0.04 : 0), this.stepping?.trot ?? 0);
  }

  /** How far through its stance and swing a leg is. At a trot the forelegs come down a quarter of a stride later, each with the hind leg across. */
  private cycleOf(leg: Leg, trot: number): number {
    const at = this.phase - leg.beat - (leg.front ? 0.23 * trot : 0), share = at - Math.floor(at), duty = this.duty(leg);
    return share < duty ? share / duty / 2 : 0.5 + (share - duty) / (1 - duty) / 2;
  }

  private advance(dt: number, people: readonly Person[], time: number): boolean {
    const { at, stepping } = this;
    this.since += dt;
    const { distance, person } = this.watch;
    if (this.watch.pressed) this.alarm = Math.min(1, this.alarm + dt / 0.25);
    else if (distance > LET_BE) this.alarm = Math.max(0, this.alarm - dt / 2.5);
    // By the clock everybody shares, so that two players' bulls look round at the same moments.
    if (!this.looked || Math.floor(time / LOOK + 1e-6) > Math.floor((time - dt) / LOOK + 1e-6)) {
      this.looked += 1;
      if (this.lost(people)) return false;
      this.plan(people, distance);
    }

    const to = this.goal ?? (person ? Math.atan2(person.x - at.x, at.z - person.z) : at.heading);
    this.aside = round(at.heading, to);
    const course = { x: at.x, z: at.z, heading: at.heading, speed: this.speed, turn: this.turn };
    const { want, gain } = this.steer(course, to, this.goal === null ? 0 : this.dash, this.alarm, dt);
    at.x = course.x + Math.cos(course.heading) * this.swing * dt;
    at.z = course.z + Math.sin(course.heading) * this.swing * dt;
    this.swing = near(this.swing, 0, 2 * dt);
    at.heading = course.heading;
    this.speed = course.speed;
    this.turn = course.turn;
    /** Metres it will have gone some seconds from now. */
    const onward = (seconds: number): number => {
      const takes = (want - this.speed) / gain;
      return this.speed * seconds + (seconds < takes ? (gain * seconds * seconds) / 2 : (want - this.speed) * (seconds - takes / 2));
    };

    stepping.trot = near(stepping.trot, Number(this.speed > (stepping.trot > 0.5 ? 1.8 : 2.2)), dt / 0.65);
    stepping.lean = near(stepping.lean, clamp(-0.035 * this.speed * this.turn, -0.13, 0.13), 0.5 * dt);
    // Strides a second. It goes on stepping until every hoof is where it likes to stand.
    const restless = this.feet.some((foot, k) => {
      const spot = this.home(LEGS[k], 0, 0);
      return foot.swing > 0 || Math.hypot(foot.x - spot.x, foot.z - spot.z) > 0.09;
    });
    const beat = Math.min(2.1, Math.max(restless ? 0.7 : 0, Math.hypot(this.speed / strideAt(this.speed, stepping.trot), this.turn / 0.7)));
    this.phase += beat * dt;
    if (beat > 0) this.feet.forEach((foot, k) => this.step(foot, LEGS[k], beat, dt, onward));
    return true;
  }

  /** How fast it would go on open ground. */
  private get dash(): number {
    return mix(AMBLE, mix(TROT, RACE, smooth(16, 8, this.watch.distance)), this.alarm);
  }

  /** On by a moment toward a bearing: slower through deep water, and slower the sharper it has to come round. The speed it is after, and how it gets there. */
  private steer(course: Course, to: number, dash: number, alarm: number, dt: number, ground = nearGroundAt(course.x, course.z)): { want: number; gain: number } {
    const { speed } = course, off = round(course.heading, to), deep = smooth(0.15, 0.85, -ground);
    const want = Math.min(dash, mix(RACE, mix(1.75, PLUNGE, alarm), deep)) * (1 - 0.86 * smooth(0.45, 1.7, Math.abs(off)));
    const gain = want < speed ? -3.2 : mix(0.8, 3.4, alarm);
    const most = Math.min(mix(0.85, 2.1, alarm), 3.2 / Math.max(0.5, speed));
    course.turn = near(course.turn, clamp(off * 2.6, -most, most), mix(2.5, 7, alarm) * dt);
    course.speed = want < speed ? Math.max(want, speed + gain * dt) : Math.min(want, speed + gain * dt);
    course.heading += course.turn * dt;
    course.x += Math.sin(course.heading) * course.speed * dt;
    course.z -= Math.cos(course.heading) * course.speed * dt;
    return { want, gain };
  }

  /** Where a leg would stand some seconds and metres from now. */
  private home(leg: Leg, seconds: number, metres: number): { x: number; z: number; yaw: number } {
    const { at, turn } = this;
    const way = at.heading + (turn * seconds) / 2, yaw = at.heading + turn * seconds;
    const x = at.x + Math.sin(way) * metres, z = at.z - Math.cos(way) * metres;
    const pace = seconds ? metres / seconds : this.speed;
    // Fast, the hind hooves come down a little outside the tracks of the fore ones, and short of them.
    const fast = this.stepping.trot * smooth(3, 6, pace);
    const right = leg.x * (leg.front ? 1 - 0.1 * fast : 1 + 0.12 * fast), behind = leg.z - leg.stance * (1 - smooth(0.1, 0.7, pace)) + (leg.front ? -0.03 : 0.03) * fast;
    return { ...this.out(right, behind, { ...at, x, z, heading: yaw }), yaw };
  }

  private step(foot: Foot, leg: Leg, beat: number, dt: number, onward: (seconds: number) => number): void {
    const was = foot.cycle, duty = this.duty(leg);
    foot.cycle = this.cycleOf(leg, this.stepping.trot);
    const landed = foot.cycle < was - 0.5;
    if (landed) {
      foot.held = false;
      foot.swing = foot.length = foot.spent = foot.kept = foot.sunk = 0;
    } else if (was < 0.5 && foot.cycle >= 0.5 && !foot.held) {
      foot.from = { x: foot.x, z: foot.z };
      foot.begun = 0.5;
      foot.ahead = 0;
    }
    if (foot.cycle < 0.5 || foot.held) {
      foot.spent = foot.held ? 1 : 2 * foot.cycle;
      return;
    }
    // Down where the body will be half a stance after it lands. If that changes on the way, so does the rest of the way.
    const seconds = Math.min(1.3, (2 * (1 - foot.cycle) * (1 - duty) + duty / 2) / beat), to = this.home(leg, seconds, onward(seconds)), { bound, kept } = foot;
    to.x = mix(to.x, bound.x, kept);
    to.z = mix(to.z, bound.z, kept);
    to.yaw += round(to.yaw, bound.yaw) * kept;
    const old = smooth(0, 1, foot.swing), length = Math.hypot(to.x - foot.from.x, to.z - foot.from.z);
    foot.length = foot.swing ? near(foot.length, length, 2.5 * dt) : length;
    foot.swing = clamp(foot.ahead + ((1 - foot.ahead) * (foot.cycle - foot.begun)) / (1 - foot.begun), 1e-3, 1);
    foot.spent = 1;
    const share = old < 1 ? (smooth(0, 1, foot.swing) - old) / (1 - old) : 1;
    foot.x += (to.x - foot.x) * share;
    foot.z += (to.z - foot.z) * share;
    foot.yaw += round(foot.yaw, to.yaw) * share;
  }

  /**
   * Look all round for the best way off: on toward cover by the lie of the land, away from people, and past none of them who could cut it
   * off. A little more or less of anything turns it only a little, so that two players' bulls go the same way.
   */
  private plan(people: readonly Person[], distance: number): void {
    const { at, way, watch: { each, coming }, goal: held } = this, moving = each.some((p) => p.speed > 0.5);
    // If they run at it, it reckons on running too.
    const alarm = coming > 3 ? 1 : this.alarm, dash = alarm ? Math.max(TROT, this.dash) : AMBLE;
    const berth = clamp(distance, 4, 11), edge = bushEdge(at.x, at.z), here = nearGroundAt(at.x, at.z);
    // Room to turn round where it is: less than it likes, if it has been pushed in among the trunks.
    const tight = (x: number, z: number, radius: number, deep: number): boolean => bodyBlocked(x, z, radius) || way.tree(x, z, radius) || (deep > -2 && trunkNear(x, z, radius));
    const room = [1.15, 0.85, 0.6, 0.35].find((radius) => !tight(at.x, at.z, radius, edge)) ?? 0;
    const gear = this.gear(), shut = (x: number, z: number): boolean => this.shut(x, z) || gear.some((disc) => Math.hypot(disc.x - x, disc.z - z) < disc.radius + GEAR_ROOM);
    way.look([...people.map(({ x, z, afloat }, i) => ({ x, z, room: (afloat ? 9 : 13) + 2 * each[i].speed })), ...gear.map(({ x, z, radius }) => ({ x, z, room: radius + 3.5 }))],
      { x: at.x, z: at.z, pace: TROT }, people.flatMap(({ x, z, afloat }, i) => (afloat ? [] : [{ x, z, speed: each[i].speed }])));
    const left = way.from(at.x, at.z);
    /** How good a way is, and how many metres of it are open. */
    const rate = (goal: number): { score: number; far: number } => {
      const course = { x: at.x, z: at.z, heading: at.heading, speed: this.speed, turn: this.turn };
      let far = 0, seconds = 0, closest = Infinity, ground = here, deep = edge;
      while (far < AHEAD) {
        // Once it is round and up to its speed the rest is a straight line.
        const straight = Math.abs(round(course.heading, goal)) < 0.05 && course.speed > 0.8, dt = straight ? (far < 9 ? 0.6 : 1.7) / course.speed : 0.12;
        this.steer(course, goal, dash, alarm, dt, ground);
        const { x, z } = course, step = course.speed * dt;
        ground = nearGroundAt(x, z);
        deep = bushEdge(x, z);
        if (ground < DEEPEST || tight(x, z, Math.min(1.15, room + far * 0.2), deep) || (shut(x, z) && !shut(at.x, at.z))) break;
        far += step;
        seconds += dt;
        // By the time it is there, whoever is on the move could be nearer.
        people.forEach((p, i) => {
          const gap = Math.hypot(p.x - x, p.z - z) + (p.afloat ? AFLOAT : 0);
          closest = Math.min(closest, gap - each[i].speed * Math.min(4, seconds));
        });
      }
      const gained = clamp((left - way.from(course.x, course.z)) / AHEAD, -1.5, 1.5) || 0;
      const kept = this.looked > 1 && held !== null ? KEEP * smooth(1.4, 0.35, Math.abs(round(held, goal))) : 0;
      return { far, score: gained + kept - 3 * clamp(1 - closest / berth, 0, 1) + 0.1 * clamp(closest, -20, 0) - 2.5 * smooth(9, 2, far) - 0.12 * Math.abs(round(at.heading, goal)) };
    };
    const ways = Array.from({ length: WAYS }, (_, k) => rate((TAU * k) / WAYS));
    const best = ways.reduce((top, { score }, k) => (score > ways[top].score ? k : top), 0), { score: top, far } = ways[best];
    // It would sooner stand its ground than walk up to somebody who stands still.
    if (top < -1.2 && !moving && distance >= 6) {
      this.goal = null;
      return;
    }
    // The very best is a little to one side of it, unless there is a tree in between.
    const before = ways[(best + WAYS - 1) % WAYS].score, after = ways[(best + 1) % WAYS].score, bend = before + after - 2 * top;
    const aim = (TAU * (best + (bend < -1e-6 ? clamp((before - after) / (2 * bend), -0.5, 0.5) : 0))) / WAYS;
    this.goal = rate(aim).far > Math.min(far, AHEAD) - 0.7 ? aim : (TAU * best) / WAYS;
  }

  /** Out of everybody's sight: a long way into the thick bush, or too far off to be drawn. */
  private lost(people: readonly Person[]): boolean {
    const { x, z } = this.at, far = nearest(x, z, people).distance;
    return (people.length > 0 && far > 260) || (far > 60 && bushEdge(x, z) > 9);
  }
}
