import { Matrix4, Sphere, Vector3 } from 'three';
import type { Vector4 } from 'three';
import { WAVE_TABLE, waveHeight, waterRoughnessAt } from '../../sim/index.ts';
import type { AnimalKind, Habit, World } from './habits.ts';
import { PAINTED, ease } from './sculpt.ts';
import { placement, placementMatrix, strolled } from './rig.ts';
import type { Act, Model, Placement, Pose } from './rig.ts';
import { GROUNDED, LEGS, TROTTED, hoofOn, pathOf } from './moose-walk.ts';
import type { Path } from './moose-walk.ts';
import { legAt } from './moose.ts';
import { leave, lay, mirrorSelf, soak, trail, tread } from './ripples.ts';
import { treads } from './moose-flight.ts';
import { STRUCK } from './ripples.ts';
import type { Ring, Rise, Stir } from './ripples.ts';

// Each contact is an ellipse on the lake. The direction and length of
// its long axis distinguish a passing swimmer from a foot or muzzle.
const lower = new Vector3(), upper = new Vector3(), hoof = new Vector3(), knee = new Vector3(), hip = new Vector3();
/** How far ahead of where it stands a heron's bill goes into the water, metres: farther out where it is deeper and the bird stoops less. */
const bill = (depth: number): number => .57 + .13 * ease(.13, .36, depth);
/** How far each goes round its middle and up from its feet, wings and antlers included, metres. */
const SEEN_AGAIN: Partial<Record<AnimalKind, [reach: number, tall: number]>> = { moose: [2.7, 3], heron: [1.3, 2], otter: [.9, .9], beaver: [.9, .6], gull: [.9, .8] };
const shins = ['FL', 'FR', 'RL', 'RR'];
const paces = shins.map((name) => LEGS.find((leg) => leg.name === name)!);
const left = new Vector3(), frame = new Matrix4(), upright = new Vector3(), ahead = new Vector3();
/** Metres from the middle of a hoof to the end of the dark it stands in on land, and to the side of it. */
const TRODDEN = [.4, .31] as const;

/** Metres a second the wet edge comes down a coat, from the top, and seconds till all of it is dry. Water streams off it for the first third of those. */
const DRYING = .014, DRY = 27;
/** Seconds a ring runs on after the hoof that made it. */
const RUNS_ON = 7;
const then = placement(), stood = new Matrix4(), print = new Vector3();

type Tread = ReturnType<typeof hoofOn>;
const STANDS = { hit: 0, now: 0, since: Infinity };
/**
 * How hard a hoof goes into the lake or is drawn out of it, 0 to 1, by how fast it is carried: `now` on the step it is on, and `hit` as it came
 * down where it stands or last stood. `since`: seconds since then, and no more than it stands there on this step. `on`: where it is on that step;
 * `within`: `hit` is worked out up to so many seconds after it came down, and is 0 later on.
 */
function strides(act: Act, path: Path, leg: (typeof LEGS)[number], { swing, spent, length }: Tread, within = Infinity): { hit: number; now: number; since: number } {
  // One that stands still has its legs' clock running on, and stirs nothing.
  if (act.gait < .002) return STANDS;
  const heavy = (leg.front ? 1 : .72) * ease(0, .35, act.gait);
  if (path.hooves) {
    const hard = heavy * Math.max(ease(.3, 1.5, Math.abs(length)) * .8, ease(0, .5, path.trot)), stands = .85 * GROUNDED + path.trot * (.75 * TROTTED - .85 * GROUNDED);
    return { hit: hard, now: hard, since: swing ? stands : stands * spent };
  }
  const beat = (act.walk ?? act.turn)?.beat ?? 1.85, hard = (metres: number): number => {
    // However slow the step, a hoof that is set down or drawn out stirs the lake so that it shows.
    const speed = Math.abs(metres) / ((1 - GROUNDED) * beat);
    return Math.max(heavy * ease(.3, 2.9, speed), .5 * ease(.1, .5, speed) * ease(0, .12, act.gait));
  };
  const share = path.at - leg.beat - Math.floor(path.at - leg.beat), since = beat * Math.min(share, GROUNDED);
  // The step before this one, as it was nearly over.
  const before = since < within && Number.isFinite(path.at) ? hoofOn({ ...path, at: path.at - share - .1 }, leg).length : 0;
  return { hit: hard(before), now: hard(length), since };
}

/**
 * What a bull has just done in the lake: the rings its last steps left there, how far up its coat is wet and how much still runs off it. It is
 * noted as the bull is worked out, whether anybody looks or not, and by the game's clock alone: two players see the same. Where the clock
 * leaps, or the bull is met for the first time, it is worked out again from the way it has just come.
 */
export class Past {
  /** Metres up from the sole, fore and hind. And how wet it is all in all: 1 in the lake, 0 when it has dried. */
  readonly wet: [number, number] = [0, 0];
  run = 0;
  /** The newest first. */
  readonly rings: Ring[] = [];
  private time = NaN;
  private readonly up = [false, false, false, false];
  /** Whether the ring of the hoof that stands there already runs on by itself. */
  private readonly rang = [true, true, true, true];

  note(time: number, at: Placement, act: Act): void {
    const gone = time - this.time;
    if (gone === 0) return;
    if (gone > 0 && gone < .4) this.step(time, gone, at, act);
    else {
      this.rings.length = 0;
      this.wet.fill(0);
      this.run = 0;
      this.up.fill(false);
      this.rang.fill(true);
      const stroll = act.walk ?? act.turn, pivot = act.pivot ?? 0;
      for (let ago = stroll ? 24 : 0; ago >= 0; ago -= .25) {
        Object.assign(then, at);
        let before = act, wheeled = false;
        if (stroll) {
          const earlier = { ...stroll, seconds: stroll.seconds - ago }, back = strolled(stroll).far - strolled(earlier).far;
          if (act.walk) {
            then.x -= Math.sin(at.heading) * back;
            then.z += Math.cos(at.heading) * back;
            before = { ...act, walk: earlier };
            wheeled = earlier.seconds < 0;
          } else {
            then.heading -= back;
            then.x += pivot * (Math.sin(then.heading) - Math.sin(at.heading));
            then.z -= pivot * (Math.cos(then.heading) - Math.cos(at.heading));
            before = { ...act, turn: earlier };
          }
        }
        this.step(time - ago, .25, then, before, wheeled);
      }
    }
    this.time = time;
  }

  /** `wheeled`: it has yet to set off from here, and came round over its haunches to do so: its forelegs stood on the far side of them. */
  private step(time: number, seconds: number, at: Placement, act: Act, wheeled = false): void {
    const { wet, rings, up } = this, [dx, dz] = [Math.sin(at.heading), -Math.cos(at.heading)];
    let deepest = 0;
    [.7, -.7].forEach((ahead, k) => {
      const deep = Math.max(-treads(at.x + dx * ahead, at.z + dz * ahead), wheeled && !k ? -treads(at.x - 1.9 * dx, at.z - 1.9 * dz) : -Infinity);
      deepest = Math.max(deepest, deep);
      // The lake laps a little higher than it stands.
      wet[k] = Math.max(0, wet[k] - DRYING * seconds, deep > 0 ? deep + .14 * ease(0, .1, deep) : 0);
    });
    this.run = Math.max(ease(.05, .25, deepest), this.run - seconds / DRY);
    while (rings.length && (time - rings[rings.length - 1].born > RUNS_ON || rings.length > 12)) rings.pop();
    const path = pathOf(act);
    placementMatrix(at, stood);
    LEGS.forEach((leg, k) => {
      const on = hoofOn(path, leg), { swing, left } = on, off = swing > 0 && act.gait > .02, lifts = off && !up[k];
      // It has come down: a ring opens there, with the leg for as long as `STRUCK`, or until the hoof is up again.
      if (!off && up[k]) this.rang[k] = false;
      // One that stands still has its legs' clock running on, and lifts none.
      up[k] = off;
      if (this.rang[k] && !lifts) return;
      const { hit, now, since } = strides(act, path, leg, on), fresh = !this.rang[k];
      if (!lifts && since < STRUCK) return;
      this.rang[k] = true;
      print.set(left[0], 0, left[1]).applyMatrix4(stood);
      // Drawn out where it has stood for long it leaves a ring of its own, a weaker one.
      const full = (fresh ? hit : .7 * now) * ease(.02, .14, -treads(print.x, print.z));
      if (full > .04) rings.unshift({ x: print.x, z: print.z, born: time, full, stood: fresh ? since : 0, off: lifts });
    });
  }
}

// The drinking pose turns the muzzle almost vertical. The line from the
// chin to the shoulder misses the waterline by the width of the nose.
// Keep only the rigid, furred triangles on the head (lip, bridge and jaw),
// then intersect their unique edges with the same wave as the renderer.
/** The piece with the most points: the head itself, lips and all. The nostrils, the ears and the throat are smaller ones. */
function skullOf(piece: number[]): number {
  const count = piece.map(() => 0);
  for (const k of piece) count[k]++;
  return count.indexOf(Math.max(...count));
}
function lipEdges(model: Model, head: number) {
  const indices = new Map<string, number>();
  const points: Vector3[] = [];
  const edges: number[] = [];
  const seen = new Set<number>();
  const joint = (k: number) => model.skin?.[3 * k] ?? model.part[k];
  const index = (i: number) => {
    const { position } = model;
    const key = position[i] + ',' + position[i + 1] + ',' + position[i + 2];
    const old = indices.get(key);
    if (old !== undefined) return old;
    indices.set(key, points.length);
    return points.push(new Vector3().fromArray(position, i)) - 1;
  };
  for (let i = 0; i < model.vertices; i += 3) {
    if (model.info[4 * i + 2] !== PAINTED.FUR) continue;
    for (let v = 0; v < 3; v++) {
      const a = i + v, b = i + (v + 1) % 3;
      if (joint(a) !== head || joint(b) !== head) continue;
      const u = index(a * 3), w = index(b * 3);
      const key = Math.min(u, w) * model.vertices + Math.max(u, w);
      if (u === w || seen.has(key)) continue;
      edges.push(u, w);
      seen.add(key);
    }
  }
  // Which points hang together: lip, jaw and bridge are pieces of their own.
  const piece = points.map((_, i) => i);
  const root = (i: number): number => (piece[i] === i ? i : (piece[i] = root(piece[i])));
  for (let i = 0; i < edges.length; i += 2) piece[root(edges[i])] = root(edges[i + 1]);
  return { points, edges, posed: points.map(() => new Vector3()), piece: piece.map((_, i) => root(i)), sunk: points.map(() => 0), skull: skullOf(piece.map((_, i) => root(i))), reach: new Sphere().setFromPoints(points) };
}
/** All the waves there are, one crest on another, metres. */
const TALLEST = WAVE_TABLE.reduce((sum, { amplitude }) => sum + Math.abs(amplitude), 0);
const lips = new WeakMap<Model, ReturnType<typeof lipEdges>>();
function mouth(out: Vector4, wet: Vector4 | undefined, pose: Pose, matrices: Matrix4[], scale: number, world?: World) {
  const head = pose.index('head');
  let lip = lips.get(pose.model);
  if (!lip) {
    lip = lipEdges(pose.model, head);
    lips.set(pose.model, lip);
  }
  const { points, posed, edges, piece, sunk, skull, reach } = lip;
  // No wave stands higher here than this: what is over it is dry, and need not be asked about the lake at all.
  const { elements: e } = matrices[head], storm = world ? world.state.weather.stormLevel : 0;
  const crest = world ? 1.2 * (waterRoughnessAt(e[12], e[14], storm) + .02) * TALLEST : 0;
  const { center, radius: around } = reach;
  if (e[1] * center.x + e[5] * center.y + e[9] * center.z + e[13] - around * Math.hypot(e[1], e[5], e[9]) > crest) return false;
  /** Over the lake there, metres. */
  const settle = (p: Vector3): void => { if (world) p.y -= waveHeight(p.x, p.z, world.time, waterRoughnessAt(p.x, p.z, storm)); };
  sunk.fill(0);
  let depth = 0;
  for (let i = 0; i < points.length; i++) {
    const { x, y, z } = points[i], up = e[1] * x + e[5] * y + e[9] * z + e[13];
    // Its place in full only where it may be wet. The dry end of an edge that goes in is worked out below.
    if (up > crest) {
      posed[i].set(NaN, up, NaN);
      continue;
    }
    const p = posed[i].set(e[0] * x + e[4] * y + e[8] * z + e[12], up, e[2] * x + e[6] * y + e[10] * z + e[14]);
    settle(p);
    depth = Math.max(depth, -p.y);
    sunk[piece[i]] = Math.max(sunk[piece[i]], -p.y);
  }
  if (!depth) return false;
  const cut: number[] = [];
  for (let i = 0; i < edges.length; i += 2) {
    const a = posed[edges[i]], b = posed[edges[i + 1]];
    if ((a.y < 0) === (b.y < 0)) continue;
    cut.push(i);
    for (const k of [edges[i], edges[i + 1]]) {
      const p = posed[k];
      if (p.x === p.x) continue;
      const { x, y, z } = points[k], up = p.y;
      p.set(e[0] * x + e[4] * y + e[8] * z + e[12], up, e[2] * x + e[6] * y + e[10] * z + e[14]);
      settle(p);
    }
  }
  // First round the head itself. Then the pieces that hang on it: one that has only just gone under counts for little yet, or the ring would leap out to it.
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const rest of [false, true]) {
    const [west, east, north, south] = [minX, maxX, minZ, maxZ];
    for (const i of cut) {
      const own = piece[edges[i]];
      if ((own !== skull) !== rest) continue;
      const a = posed[edges[i]], b = posed[edges[i + 1]];
      const f = a.y / (a.y - b.y);
      let x = a.x + f * (b.x - a.x);
      let z = a.z + f * (b.z - a.z);
      if (rest && west <= east) {
        const part = ease(0, .12, sunk[own]);
        x += (1 - part) * (Math.max(west, Math.min(east, x)) - x);
        z += (1 - part) * (Math.max(north, Math.min(south, z)) - z);
      }
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
  }
  if (maxX < minX) return false;
  // The skull pitches almost vertically while feeding. Its transverse
  // axis stays level and gives a stable bearing for the elliptical wake.
  const m = matrices[head].elements;
  const scaleXZ = Math.hypot(m[0], m[2]);
  const radius = .032 * scale + .5 * Math.max(maxX - minX, maxZ - minZ);
  out.set((minX + maxX) / 2, (minZ + maxZ) / 2, radius * m[2] / scaleXZ, -radius * m[0] / scaleXZ);
  // A negative width distinguishes the drinking wake from submerged legs.
  wet?.set(0, 0, depth, -.81 * radius);
  return true;
}

export function waterContacts(
  out: Vector4[], start: number, animal: Habit, pose: Pose, matrices: Matrix4[], world?: World,
  submerged?: Vector4[],
): number {
  const { x, y, z, heading, scale } = animal.at;
  if (animal.sign) return start;
  // Whatever wades, swims or stands by the lake is seen in it again, and so is a bird that flies low over it.
  const seen = SEEN_AGAIN[animal.kind];
  if (seen) mirrorSelf(pose, matrices, animal.at, ...seen);
  if (start >= out.length) return start;
  if (animal.kind !== 'moose' && animal.kind !== 'heron' && animal.kind !== 'beaver' && animal.kind !== 'otter' && animal.kind !== 'loon') return start;
  // The two sides of a large animal can meet different wave crests.
  const waterAt = (x: number, z: number) => world
    ? waveHeight(x, z, world.time, waterRoughnessAt(x, z, world.state.weather.stormLevel)) : 0;
  if (animal.kind === 'moose' || animal.kind === 'heron') {
    if (animal.kind === 'heron') {
      // The water its feet left, or have just come down on, rocks at the stand while the bird is already in the air.
      const spent = animal.act.extra;
      if (spent > 0) lay(pose, matrices, 'splash', animal.home.x, animal.home.z, 0, .3 + 1.15 * Math.sqrt(spent), 1 - spent);
      // A smaller one opens where the bill went in, and stays there when it is drawn up.
      else if (spent < 0) {
        const out = bill(-y / scale) * scale;
        lay(pose, matrices, 'splash', x + out * Math.sin(heading), z - out * Math.cos(heading), 0, .1 + .5 * Math.sqrt(-spent), 1 + spent);
      }
      if (y > waterAt(x, z) + .03) return start;
    }
    // Intersect the moving bones with the surface. A lifted hoof or
    // raised muzzle must not leave a ring in midair or on the bank.
    let met = 0;
    const crossing = (radius: number, end = lower) => {
      const span = upper.y - lower.y;
      const atLower = waterAt(lower.x, lower.z);
      if (start >= out.length || span <= 0 || lower.y > atLower || upper.y < waterAt(upper.x, upper.z)) return 0;
      // Refine the water height at the point where the bone crosses it.
      let fraction = (atLower - lower.y) / span;
      for (let i = 0; i < 2; i++) {
        const surface = waterAt(lower.x + fraction * (upper.x - lower.x), lower.z + fraction * (upper.z - lower.z));
        fraction = Math.min(1, Math.max(0, (surface - lower.y) / span));
      }
      const depth = Math.max(0, lower.y + fraction * span - end.y);
      if (submerged?.[start]) {
        // A deeper crossing catches the broader knee or hock.
        const width = animal.kind === 'heron' ? .012 : .048 + .034 * ease(.36, .72, depth / scale);
        submerged[start].set(end.x, end.z, depth, width * scale);
      }
      lower.lerp(upper, fraction);
      met = fraction;
      out[start++].set(lower.x, lower.z, 0, radius * scale);
      return depth / scale;
    };
    const joint = (name: string, point: Vector3) => {
      const i = pose.index(name);
      point.fromArray(pose.model.pivots, 3 * i).applyMatrix4(matrices[i]);
      return point;
    };
    // How the limb goes on up from where it was found to cross, by its first joint over the water to the next: what is seen of it in the lake bends the same way.
    const slant = (from: Vector3, to: Vector3): [number, number] => {
      const up = Math.max(.05, to.y - from.y);
      return [Math.max(-1.2, Math.min(1.2, (to.x - from.x) / up)), Math.max(-1.2, Math.min(1.2, (to.z - from.z) / up))];
    };
    const rising = (first: string, next = first): Rise => {
      joint(first, knee);
      const low = slant(lower, knee);
      return { joint: Math.max(.05, knee.y - lower.y), deep: 0, low, high: next === first ? low : slant(knee, joint(next, hip)) };
    };
    if (animal.kind === 'heron') {
      if (animal.act.fly > .55 || !pose.model.partNames.includes('footL')) return start;
      for (const left of [true, false]) {
        const side = left ? 'L' : 'R', foot = 'foot' + side, leg = 'leg' + side;
        joint(foot, upper);
        hoof.set(left ? -.057 : .057, .018, left ? -.174 : .074).applyMatrix4(matrices[pose.index(foot)]);
        lower.copy(hoof);
        // On the crest of a swell the lake stands over its hock.
        const high = upper.y < waterAt(upper.x, upper.z);
        if (high) {
          lower.copy(upper);
          joint(leg, upper);
        }
        const depth = crossing(.047, hoof);
        if (depth) {
          const push = .6 + .7 * animal.act.gait;
          const wide = scale * ease(0, .03, depth);
          lay(pose, matrices, 'ripple' + side, lower.x, lower.z, heading, wide, push, { ...(high ? rising(leg) : rising(foot, leg)), deep: depth * scale }, [.0145 * wide, .019 * wide]);
        }
      }
      // The lake closes round the bill as it does round a leg.
      if (animal.act.feed > .55) {
        joint('head', upper);
        lower.set(0, 1.144, -.611).applyMatrix4(matrices[pose.index('head')]);
        crossing(.03);
      }
      return start;
    }
    const path = pathOf(animal.act), past = (animal as Habit & { past?: Past }).past;
    if (past && world) {
      const { walk } = animal.act, speed = walk ? 10 * (strolled(walk).far - strolled({ ...walk, seconds: walk.seconds - .1 }).far) : 0;
      trail(pose, matrices, past.rings, world.time, 1 - ease(.1, .45, animal.act.feed), heading, speed);
      soak(pose, past.wet, past.run);
    }
    /** What still runs off the leg over a hoof on land: how much, and from how high. */
    const streams = past ? ease(.66, 1, past.run) * ease(0, .2, Math.max(...past.wet)) : 0;
    upright.setFromMatrixColumn(placementMatrix(animal.at, frame), 1).normalize();
    /** The dark under a hoof on land: close about it while it stands, and straight under it, wider and paler, while it is on its way. */
    const onLand = (leg: number, suffix: string) => {
      const lifted = ((hoof.x - x) * upright.x + (hoof.y - y) * upright.y + (hoof.z - z) * upright.z) / scale - (animal.act.footing?.[LEGS.indexOf(paces[leg])] ?? 0);
      const { swing, spent } = hoofOn(path, paces[leg]);
      const ground = lower.copy(hoof).addScaledVector(upright, -Math.max(0, lifted) * scale);
      // Over the lake it has rings, and no shade.
      const ashore = world ? ease(-.02, .03, ground.y - waterAt(ground.x, ground.z)) : 1;
      // It bears most in the middle of its stance.
      const weight = (1 - animal.act.gait * (swing ? 1 : 1 - ease(0, .16, spent) * (1 - ease(.8, 1, spent)))) * (1 - ease(.01, .05, lifted));
      ahead.setFromMatrixColumn(matrices[pose.index('foot' + suffix)], 2);
      const broad = scale * (1 + .55 * ease(.03, .28, lifted));
      ahead.addScaledVector(upright, -ahead.dot(upright)).setLength(-TRODDEN[0] * broad);
      tread(pose, matrices, 'ripple' + suffix, ground.addScaledVector(upright, .01), upright, ahead, TRODDEN[1] * broad, ashore, Math.max(0, lifted), weight, streams);
    };
    for (const [leg, suffix] of shins.entries()) {
      joint('shin' + suffix, lower);
      joint('foot' + suffix, hoof);
      // The pivot lies on the sole. Lowering it again leaves a floating
      // ring after the hoof has already lifted above the surface.
      const high = lower.y < waterAt(lower.x, lower.z);
      if (high) joint('thigh' + suffix, upper);
      else {
        upper.copy(lower);
        lower.copy(hoof);
      }
      const depth = crossing(.119, hoof);
      if (!depth) {
        if (hoof.y <= waterAt(hoof.x, hoof.z)) continue;
        const step = hoofOn(path, paces[leg]);
        if (step.swing && step.swing < .7) {
          // It has come up out of the lake and is on its way: the water rocks on where it stood.
          left.set(step.left[0], 0, step.left[1]).applyMatrix4(frame);
          const deep = waterAt(left.x, left.z) - treads(left.x, left.z);
          // Once it is over dry land again it has a shade there, and its rings run on by themselves (Past).
          const over = ease(-.01, .08, waterAt(hoof.x, hoof.z) - treads(hoof.x, hoof.z));
          if (deep <= 0 || over <= 0) {
            onLand(leg, suffix);
            continue;
          }
          leave(pose, matrices, 'ripple' + suffix, left.x, left.z);
        } else onLand(leg, suffix);
        continue;
      }
      // Where a wave comes up to the belly the leg no longer breaks the surface: its ring closes on the way there.
      const open = high ? ease(0, .13, (upper.y - lower.y) / scale) : 1;
      out[start - 1].w *= Math.max(.1, open);
      // The cannon is thin, the knee and hock are broad, and the thigh broader. A hoof on its way in or out opens its ring from nothing.
      const width = (.57 + .43 * ease(.4, .66, depth) + 1.07 * ease(.76, .99, depth)) * ease(0, .05, depth) * open;
      // The water climbs a leg that is pushed through it, and runs out farther from it, than one that stands. At a trot it is thrown up,
      // and once more where the hoof comes down.
      const step = hoofOn(path, paces[leg]), { swing, spent } = step, { hit, now, since } = strides(animal.act, path, paces[leg], step, swing ? 0 : STRUCK);
      const push = Math.sin(Math.PI * swing) * animal.act.gait;
      const thrown = open * path.trot * ease(0, .22, depth) * (swing ? push : ease(0, .2, spent) * (1 - ease(.2, .7, spent)));
      // A leg on its way heaps the lake up before it and draws it out behind.
      const way = swing ? ease(0, .25, swing) * (1 - ease(.7, 1, swing)) : 0;
      // How much of all that goes by how fast it is carried: a slow step hardly stirs the lake.
      const stirs = ease(0, .6, animal.act.gait), bow = open * stirs * (.36 + .64 * now) * ease(.02, .2, depth) * way;
      // A hoof that comes down pushes the water out from under it.
      const bed = Math.max(.02, -treads(hoof.x, hoof.z));
      const stir: Stir = { bow, hit: swing || since >= STRUCK ? 0 : hit * ease(.02, .14, bed), since, east: hoof.x, south: hoof.z };
      const rise = high ? rising('thigh' + suffix) : rising('shin' + suffix, 'thigh' + suffix);
      // Under the lake it goes on down as its cannon does. Where the lake stands over the knee that gives way to the slant of the thigh, little by little.
      joint('shin' + suffix, knee);
      const cannon = slant(hoof, knee), over = high ? ease(0, .2, waterAt(knee.x, knee.z) - knee.y) : 0;
      rise.low = [cannon[0] + (rise.low[0] - cannon[0]) * over, cannon[1] + (rise.low[1] - cannon[1]) * over];
      rise.deep = depth * scale;
      // Its hide does not lie evenly round the bone: broad behind the hock, and far back at the thigh.
      const { front, x: side } = paces[leg], bend = front ? .63 : .668;
      const [across, along, out_, behind] = legAt(front, high ? bend + met * (1.18 - bend) : met * bend);
      const [east, south] = [Math.sign(side) * out_ * scale, behind * scale], closing = scale * open * ease(0, .05, depth);
      const midX = lower.x + east * Math.cos(heading) - south * Math.sin(heading), midZ = lower.z + east * Math.sin(heading) + south * Math.cos(heading);
      if (stir.hit > 0) {
        stir.east -= midX;
        stir.south -= midZ;
      } else if (bow > 0) {
        // Which way it goes over the bottom: on a turn that is not where the bull points.
        left.set(step.left[0], 0, step.left[1]).applyMatrix4(frame);
        stir.east -= left.x;
        stir.south -= left.z;
      } else stir.east = stir.south = 0;
      lay(pose, matrices, 'ripple' + suffix, midX, midZ, heading, scale * width * (1 + .3 * push + .75 * thrown), .6 + .7 * animal.act.gait + .9 * push + 6 * thrown, rise, [across * closing, along * closing], stir);
    }
    if (start < out.length && mouth(out[start], submerged?.[start], pose, matrices, scale, world)) {
      const { x, y, z, w } = out[start++];
      lower.set(x, 0, y);
      const nose = Math.max(.02, Math.hypot(z, w) - .032 * scale);
      lay(pose, matrices, 'rippleHead', x, y, Math.atan2(z, -w), Math.hypot(z, w) / .078 * .92, .8, rising('head'), [nose, nose]);
    }
    return start;
  }
  const level = waterAt(x, z);
  if (y - level > .095 || y - level < -.47 || animal.act.fly > .1 || (animal.act.extra > .5 && animal.kind === 'otter')) return start;
  const length = scale * (animal.model === 'loonChick' ? .145 : animal.kind === 'loon' ? .32 : animal.kind === 'otter' ? .48 : .51);
  out[start++].set(x, z, Math.sin(heading) * length, -Math.cos(heading) * length);
  return start;
}

// One short stroke under each sole. Measure the load-bearing edge once in
// bind space, then pose its two ends alongside the joints that carry it.
type Foot = { bone: number; a: Vector3; b: Vector3; width: number };
const footprints = new WeakMap<Pose['model'], Foot[]>();
function feetOf(model: Pose['model']): Foot[] {
  const known = footprints.get(model);
  if (known) return known;
  const feet: Foot[] = [];
  // The distance gulls carry both feet on the body bone. Measure the two
  // pads separately there, while the illustrated birds have toe joints.
  const rigid = (model.name === 'gullYoung' || model.name === 'gull') && !model.partNames.includes('toesL');
  const pads = rigid
    ? [-1, 1].map(side => ({ bone: model.partNames.indexOf('body'), side }))
    : model.partNames.flatMap((name, bone) => /^(toes[LR]|foot-?1|foot[FR][LR])$/.test(name) ? [{ bone, side: 0 }] : []);
  for (const { bone, side } of pads) {
    let left = Infinity, right = -Infinity, back = -Infinity, front = Infinity, bottom = Infinity;
    for (let i = 0; i < model.vertices; i++) {
      const k = 3 * i;
      if ((model.skin ? model.skin[k] : model.part[i]) !== bone) continue;
      const y = model.position[k+1];
      if (y > .025 || side * model.position[k] < 0) continue;
      bottom = Math.min(bottom,y);
      left = Math.min(left,model.position[k]);
      right = Math.max(right,model.position[k]);
      front = Math.min(front,model.position[k+2]);
      back = Math.max(back,model.position[k+2]);
    }
    if (!Number.isFinite(bottom)) continue;
    const mid = (left + right) * .5;
    const margin = (back - front) * .21;
    feet.push({ bone, a: new Vector3(mid,bottom,front + margin), b: new Vector3(mid,bottom,back - margin),
      width: Math.max(.014,(right-left)*.68) });
  }
  footprints.set(model, feet);
  return feet;
}

export function footContacts(out: Vector4[], start: number, animal: Habit, pose: Pose, matrices: Matrix4[]): number {
  if (animal.sign || animal.act.fly > .1 || start + 1 >= out.length) return start;
  if (!['jay','raven','gull','hare','squirrel','moose'].includes(animal.kind)) return start;
  for (const { bone, a, b, width } of feetOf(pose.model)) {
    if (start + 1 >= out.length) break;
    lower.copy(a).applyMatrix4(matrices[bone]);
    upper.copy(b).applyMatrix4(matrices[bone]);
    const radius = width * animal.at.scale;
    out[start++].set(lower.x, lower.y, lower.z, radius);
    out[start++].set(upper.x, upper.y, upper.z, radius);
  }
  return start;
}
