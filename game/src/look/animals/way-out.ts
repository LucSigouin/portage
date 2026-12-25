/**
 * The way to cover from anywhere round a bull's water: how many metres are left by the best road there is, round the lake and well clear of
 * whoever is about. Downhill on it is the way off. It is the same land for everybody, so two players' bulls that set off a little apart
 * come together again on the way.
 */
import { bushEdge } from '../../sim/country.ts';
import { bodyBlocked } from '../../sim/solids.ts';
import { nearGroundAt } from '../ground.ts';
import { shoreTrunks } from './deep-woods.ts';
import type { Trunk } from './deep-woods.ts';
import { smooth } from './rig.ts';

/** Metres a square, and squares along a side. */
const SQUARE = 4;
const ACROSS = 72;
/** So many metres into the thick bush it could stop, and so many it is as good as gone. */
const HIDDEN = 6;
const DEEP = 60;

/** Metres it wants to have on somebody who comes after it, and what a metre costs where they could cut it off. */
const LEAD = 14;
const CUT = 16;
/** Metres a second at which they are only shifting about. */
const STANDING = 0.4;

/** The least cost to every square from those that have one already, by sweeps across from each corner in turn. `toll`: what a metre costs in each. */
function spread(toll: Float32Array, left: Float32Array): void {
  for (let sweep = 0; sweep < 12; sweep += 1) {
    const down = sweep % 4 < 2, right = sweep % 4 === 0 || sweep % 4 === 3;
    let changed = false;
    for (let i = 0; i < ACROSS; i += 1) {
      const row = down ? i : ACROSS - 1 - i;
      for (let j = 0; j < ACROSS; j += 1) {
        const column = right ? j : ACROSS - 1 - j, k = row * ACROSS + column, cost = toll[k] * SQUARE;
        if (cost === Infinity) continue;
        const a = Math.min(column ? left[k - 1] : Infinity, column < ACROSS - 1 ? left[k + 1] : Infinity);
        const b = Math.min(row ? left[k - ACROSS] : Infinity, row < ACROSS - 1 ? left[k + ACROSS] : Infinity);
        if (a === Infinity && b === Infinity) continue;
        const metres = Math.abs(a - b) >= cost ? Math.min(a, b) + cost : (a + b + Math.sqrt(2 * cost * cost - (a - b) * (a - b))) / 2;
        if (metres < left[k] - 0.01) {
          left[k] = metres;
          changed = true;
        }
      }
    }
    if (!changed && sweep > 3) break;
  }
}

export class WayOut {
  private readonly west: number;
  private readonly north: number;
  private readonly deepest: number;
  private readonly shut: (x: number, z: number) => boolean;
  /** What a metre costs in each square, and what is still to do for a bull that stays in it. Rows of them gone over so far. */
  private readonly toll = new Float32Array(ACROSS * ACROSS);
  private readonly stay = new Float32Array(ACROSS * ACROSS);
  private rows = 0;
  private readonly paid = new Float32Array(ACROSS * ACROSS);
  private readonly left = new Float32Array(ACROSS * ACROSS);
  /** Metres to every square from where it is itself, a wade counted for as many as it costs. */
  private readonly hence = new Float32Array(ACROSS * ACROSS);
  /** The single trees along the shore, and the squares with one in them or by them. */
  private readonly trees: Trunk[] = [];
  private readonly wooded = new Uint8Array(ACROSS * ACROSS);
  /** What is left of the search for them. */
  private search: ReturnType<typeof shoreTrunks> | undefined;

  constructor(x: number, z: number, deepest: number, shut: (x: number, z: number) => boolean) {
    this.west = x - (SQUARE * ACROSS) / 2;
    this.north = z - (SQUARE * ACROSS) / 2;
    this.deepest = deepest;
    this.shut = shut;
    this.search = shoreTrunks(x, z, (SQUARE * ACROSS) / 2);
  }

  /** Go over some more of the land, a part at a time, so that no picture has to wait for all of it: the trees first, then a row of squares after another. */
  survey(parts: number): void {
    for (let part = 0; part < parts && !this.known; part += 1) {
      const more = this.search?.next();
      if (!more) this.chart(this.rows++);
      else if (more.done) this.search = undefined;
      else more.value.forEach((tree) => this.plant(tree));
    }
  }

  /** Whether it has been over all of it. */
  get known(): boolean {
    return !this.search && this.rows === ACROSS;
  }

  private plant(tree: Trunk): void {
    this.trees.push(tree);
    const column = Math.floor((tree.x - this.west) / SQUARE), row = Math.floor((tree.z - this.north) / SQUARE);
    for (let r = Math.max(0, row - 1); r <= Math.min(ACROSS - 1, row + 1); r += 1) {
      this.wooded.fill(1, r * ACROSS + Math.max(0, column - 1), r * ACROSS + Math.min(ACROSS, column + 2));
    }
  }

  private chart(row: number): void {
    const z = this.north + (row + 0.5) * SQUARE;
    for (let column = 0; column < ACROSS; column += 1) {
      const x = this.west + (column + 0.5) * SQUARE, k = row * ACROSS + column, ground = nearGroundAt(x, z), bush = bushEdge(x, z);
      this.toll[k] = ground < this.deepest ? Infinity : 1 + 2 * smooth(0.15, 0.85, -ground) + (this.shut(x, z) || bodyBlocked(x, z, 1.2) ? 2 : 0);
      this.stay[k] = bush > HIDDEN ? 1.3 * Math.max(0, DEEP - bush) : Infinity;
    }
  }

  /** Whether one of the shore's trees stands within so many metres, 1.5 at most. */
  tree(x: number, z: number, room: number): boolean {
    const column = Math.floor((x - this.west) / SQUARE), row = Math.floor((z - this.north) / SQUARE);
    if (column < 0 || row < 0 || column >= ACROSS || row >= ACROSS || !this.wooded[row * ACROSS + column]) return false;
    return this.trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < room + tree.radius);
  }

  /**
   * Work it out round where they are now. `room`: metres it would keep from each. `bull`: where it is itself, and metres a second it makes on
   * open ground. `after`: whoever is about on foot, and metres a second they make. It does not care to come by where one of them could be first.
   */
  look(people: readonly { x: number; z: number; room: number }[], bull: { x: number; z: number; pace: number }, after: readonly { x: number; z: number; speed: number }[]): void {
    this.survey(Infinity);
    const { toll, stay, paid, left, hence } = this, moving = after.filter(({ speed }) => speed > STANDING);
    paid.set(toll);
    left.set(stay);
    if (moving.length) {
      hence.fill(Infinity);
      const column = this.at(bull.x - this.west), row = this.at(bull.z - this.north);
      for (const r of [Math.floor(row), Math.ceil(row)]) for (const c of [Math.floor(column), Math.ceil(column)]) hence[r * ACROSS + c] = SQUARE * Math.hypot(c - column, r - row);
      spread(toll, hence);
    }
    for (const { x, z, speed } of moving) {
      const column = (x - this.west) / SQUARE - 0.5, row = (z - this.north) / SQUARE - 0.5, cut = CUT * smooth(STANDING, 1.2, speed);
      for (let r = 0, k = 0; r < ACROSS; r += 1) {
        for (let c = 0; c < ACROSS; c += 1, k += 1) {
          if (hence[k] === Infinity) continue;
          // How near they could be by the time it is there.
          const gap = SQUARE * Math.hypot(c - column, r - row) - (speed * hence[k]) / bull.pace;
          if (gap < LEAD) paid[k] += cut * smooth(LEAD, 0, gap);
        }
      }
    }
    for (const { x, z, room } of people) {
      const column = (x - this.west) / SQUARE - 0.5, row = (z - this.north) / SQUARE - 0.5, reach = Math.ceil(room / SQUARE);
      for (let r = Math.max(0, Math.floor(row) - reach); r <= Math.min(ACROSS - 1, Math.ceil(row) + reach); r += 1) {
        for (let c = Math.max(0, Math.floor(column) - reach); c <= Math.min(ACROSS - 1, Math.ceil(column) + reach); c += 1) {
          paid[r * ACROSS + c] += 9 * smooth(room, 2, SQUARE * Math.hypot(c - column, r - row));
        }
      }
    }
    spread(paid, left);
  }

  /** How many squares in from the edge so many metres are, on the map at all events. */
  private at(metres: number): number {
    return Math.min(ACROSS - 1.001, Math.max(0, metres / SQUARE - 0.5));
  }

  /** What is left to go from a point: a blend of the squares round it that are open. */
  from(x: number, z: number): number {
    const column = this.at(x - this.west), row = this.at(z - this.north);
    const c = Math.floor(column), r = Math.floor(row), u = column - c, v = row - r, k = r * ACROSS + c;
    let sum = 0, weight = 0;
    for (const [index, share] of [[k, (1 - u) * (1 - v)], [k + 1, u * (1 - v)], [k + ACROSS, (1 - u) * v], [k + ACROSS + 1, u * v]]) {
      if (this.left[index] === Infinity) continue;
      sum += this.left[index] * share;
      weight += share;
    }
    return weight > 0 ? sum / weight : Infinity;
  }
}
