/**
 * What ties an animal to the page of the field guide (the viewer has no ground, and its light throws no shadow): the shade
 * it would cast there, laid in as a wash. Each leg's shade starts dark under its own foot, runs out away from the light
 * along the shank and the thigh, and goes into the shade of the trunk. Under a foot that is off the page it starts where
 * the light puts it, and faint. The light is taken higher than it stands, so all of it stays close under the animal.
 * The game does this with the ground itself (`uSoles`, the shadow map), so nothing here is drawn there.
 */
import * as THREE from 'three';
import { THIN } from '../b2/geo.js';
import { GU } from '../b2/palette.js';
import { PAINTED } from './sculpt.ts';
import type { Model } from './rig.ts';

/** What a wash is to the shader (`aTex.z`): the trunk's shade, or a leg's laid over it. */
const TRUNK = 6;
const LIMB = 7;
/** Metres the shade falls to the side for each metre up the animal. */
const FALL = 0.21;
/** Corners round the trunk's shade. */
const SIDES = 28;

const FOOT = /^(foot|toes|paw)/;
const LEG = /^(foot|toes|paw|shin|knee|thigh|leg|shank)/;

export interface Wash {
  position: number[];
  normal: number[];
  colour: number[];
  info: number[];
  tex: number[];
}

type Flat = readonly [x: number, z: number];

/** A place along the stroke a leg's shade is laid in with: its middle, half its breadth, and how far along it is (-1 behind the foot, 0 under it, 1 at the end). */
interface Step { at: Flat; half: number; u: number }
/** Pieces a stretch of it is laid in, along and across. */
const PIECES = 4;

/** The least and the most of some places, one way and the other. */
class Bounds {
  low = [Infinity, Infinity];
  high = [-Infinity, -Infinity];
  hold([x, z]: Flat): void {
    this.low = [Math.min(this.low[0], x), Math.min(this.low[1], z)];
    this.high = [Math.max(this.high[0], x), Math.max(this.high[1], z)];
  }
  get middle(): Flat {
    return [(this.low[0] + this.high[0]) / 2, (this.low[1] + this.high[1]) / 2];
  }
}

/**
 * The washes for an animal in this pose. `position`: its corners as posed, `info`: what each is to the shader, `parts`: the part it goes
 * with, `joint`: where a part's own joint is now.
 */
export function groundWash(model: Model, position: Float32Array, info: Float32Array, parts: readonly number[], joint: (part: number) => THREE.Vector3): Wash {
  const wash: Wash = { position: [], normal: [], colour: [], info: [], tex: [] };
  const sun = GU.uLightDir.value;
  const flat = Math.hypot(sun.x, sun.z) || 1;
  const away: Flat = [-sun.x / flat, -sun.z / flat];
  const shade = (p: THREE.Vector3): Flat => [p.x + FALL * p.y * away[0], p.z + FALL * p.y * away[1]];

  // The page is where its feet are: an animal that lives in the water is drawn with its middle at the waterline.
  const corners = parts.map((_, i) => new THREE.Vector3().fromArray(position, 3 * i));
  const kind = (i: number): number => info[4 * i + 2];
  const page = corners.reduce((low, p, i) => (FOOT.test(model.partNames[parts[i]]) && kind(i) !== PAINTED.BEAVER_WAKE ? Math.min(low, p.y) : low), Infinity);
  // A chick only ever swims, on feet that hang in the water.
  if (page === Infinity || model.name === 'loonChick') return wash;
  for (const p of corners) p.y -= page;
  if (corners.some((p, i) => p.y < -0.03 && kind(i) !== PAINTED.BEAVER_WAKE)) return wash;
  // The room the animal takes, the room it stands in, its trunk's shade, and the print of each foot that is down on the page.
  const [box, stand, trunk] = [new Bounds(), new Bounds(), new Bounds()];
  const prints = new Map<number, Bounds>();
  const feet = new Set<number>();
  const cast: Flat[] = [];
  corners.forEach((p, i) => {
    const name = model.partNames[parts[i]];
    if (kind(i) === PAINTED.BEAVER_WAKE) return;
    box.hold([p.x, p.z]);
    if (kind(i) !== PAINTED.ANTLER && !LEG.test(name)) {
      cast.push(shade(p));
      trunk.hold(shade(p));
    }
    if (!FOOT.test(name)) return;
    feet.add(parts[i]);
    stand.hold([p.x, p.z]);
    if (p.y > 0.016) return;
    if (!prints.has(parts[i])) prints.set(parts[i], new Bounds());
    prints.get(parts[i])!.hold([p.x, p.z]);
  });
  // One foot down in the water is not standing on it.
  if (prints.size < Math.min(2, feet.size) || !cast.length) return wash;

  // A wash's colour holds three numbers: how far inside the trunk's shade it lies (a half on the rim, 1 in the middle), so that a leg's is painted
  // over the trunk's and not in place of it, how full the brush is, and how dark another leg has it there already.
  let within = (_at: Flat): number => 1;
  const corner = (at: Flat, y: number, u: number, v: number, flag: number, grain: number, full = 1, under = 0): void => {
    wash.position.push(at[0], page + y, at[1]);
    wash.normal.push(0, 1, 0);
    wash.colour.push(0.5 + 0.5 * within(at), full, under);
    wash.info.push(THIN, 0, PAINTED.BEAVER_WAKE, 0);
    wash.tex.push(u, v, flag, grain);
  };

  // The trunk's shade: as far out each way as the animal reaches, drawn round with a loose hand. A long neck and a head held out
  // would trail it halfway over the page, so it ends a stride past the feet.
  const [cx, cz] = trunk.middle;
  const stride = 0.06 * (box.high[1] - box.low[1]);
  const low = [cx, cz].map((middle, k) => Math.min(middle, Math.max(box.low[k], stand.low[k] - stride)));
  const high = [cx, cz].map((middle, k) => Math.max(middle, Math.min(box.high[k], stand.high[k] + stride)));
  const bearing = ([x, z]: Flat): number => (Math.atan2(z - cz, x - cx) / (2 * Math.PI)) * SIDES + SIDES;
  const reach = new Array<number>(SIDES).fill(0);
  for (const at of cast) {
    const k = bearing(at);
    for (const side of [Math.floor(k) % SIDES, Math.ceil(k) % SIDES]) reach[side] = Math.max(reach[side], Math.hypot(at[0] - cx, at[1] - cz));
  }
  const bounded = reach.map((_, k) => {
    const turn = (2 * Math.PI * k) / SIDES;
    const [x, z] = [Math.cos(turn), Math.sin(turn)];
    const room = Math.min((x > 0 ? high[0] - cx : cx - low[0]) / Math.max(1e-6, Math.abs(x)), (z > 0 ? high[1] - cz : cz - low[1]) / Math.max(1e-6, Math.abs(z)));
    return Math.min(room, [-1, 0, 0, 1].reduce((sum, d) => sum + reach[(k + d + SIDES) % SIDES], 0) / 4);
  });
  // One sweep of the brush turns no corners.
  const outline = bounded.map((_, k) => [1, 3, 4, 3, 1].reduce((sum, much, i) => sum + much * bounded[(k + i - 2 + SIDES) % SIDES], 0) / 12);
  // The brush is as big as the animal: how many of its trunks go to a metre.
  const grain = SIDES / outline.reduce((sum, r) => sum + r, 0);
  const rim = (k: number): void => {
    const turn = (2 * Math.PI * k) / SIDES;
    const out = outline[k % SIDES];
    corner([cx + out * Math.cos(turn), cz + out * Math.sin(turn)], 0.001, Math.cos(turn), Math.sin(turn), TRUNK, grain);
  };
  for (let k = 0; k < SIDES; k++) {
    corner([cx, cz], 0.001, 0, 0, TRUNK, grain);
    rim(k + 1);
    rim(k);
  }
  within = (at) => {
    const k = bearing(at);
    const out = THREE.MathUtils.lerp(outline[Math.floor(k) % SIDES], outline[Math.ceil(k) % SIDES], k - Math.floor(k));
    return Math.max(-1, 1 - Math.hypot(at[0] - cx, at[1] - cz) / out);
  };

  const legs: { steps: Step[]; full: number }[] = [];
  model.partNames.forEach((name, foot) => {
    if (!FOOT.test(name)) return;
    // Up the leg from the middle of the foot, joint by joint, to where it goes into the trunk.
    const chain = [foot];
    for (let up = model.parents[foot]; up >= 0 && LEG.test(model.partNames[up]); up = model.parents[up]) chain.push(up);
    const own = corners.filter((_, i) => chain.includes(parts[i]));
    if (!own.length) return;
    const bottom = Math.min(...own.map((p) => p.y));
    const sole = new THREE.Vector3();
    const under = own.filter((p) => p.y < bottom + 0.016);
    for (const p of under) sole.addScaledVector(p, 1 / under.length);
    const joints = chain.map((part) => joint(part).setY(joint(part).y - page)).filter((p) => p.y > sole.y + 0.02);
    const hip = joints[joints.length - 1] ?? sole;
    const [knee] = joints;
    const [shank, thigh] = knee ? [thickness(sole, knee, own), thickness(knee, hip, own)] : [0, 0];
    // One bend from the foot by the knee to the hip, as a brush would take it.
    const print = prints.get(foot);
    const start = print?.middle ?? shade(sole);
    const [bend, end] = [[...shade(knee ?? sole)] as [number, number], [...shade(hip)] as [number, number]];
    // A leg stretched far back joins the trunk's shade where that is well laid, not where it runs out.
    for (let near = 0; print && near < 8 && within(end) < 0.4; near++) for (const k of [0, 1]) end[k] += 0.16 * ([cx, cz][k] - end[k]);
    // The point of a hock can stand behind its own hoof. A brush does not double back over wet paint: the bend is kept ahead of the start.
    const [far, off] = [[end[0] - start[0], end[1] - start[1]], [bend[0] - start[0], bend[1] - start[1]]];
    const ahead = (far[0] * off[0] + far[1] * off[1]) / Math.max(1e-6, far[0] ** 2 + far[1] ** 2);
    if (print && ahead < 0.35) for (const k of [0, 1]) bend[k] += (0.35 - ahead) * far[k];
    const curve = (t: number): Flat => [0, 1].map((k) => (1 - t) ** 2 * start[k] + 2 * t * (1 - t) * bend[k] + t * t * end[k]) as unknown as Flat;
    const leg = (t: number): number => 1.15 * THREE.MathUtils.lerp(shank, thigh, t * t);
    // Round and full under the foot, a finger wider than it all round, then as wide as the leg is thick, all the way into the shade of the trunk:
    // no foot stands by itself on the bare page. Under one that is off the page there is only the faint shade of the leg itself, let down from the trunk's.
    // Long toes let the light in between them: their shade is closer and lighter than a hoof's.
    const broad = print ? Math.max(print.high[0] - print.low[0], print.high[1] - print.low[1]) : 0;
    const toes = THREE.MathUtils.smoothstep(broad / Math.max(0.001, shank), 5, 10);
    const up = Math.min(0.8, (4 * bottom) / Math.max(...own.map((p) => p.y)));
    const heavy = grain < 2.2;
    const size = print ? Math.max(1.3 * shank, (0.86 - 0.34 * toes) * broad) : (heavy ? 1.5 + 1.8 * up : 1.9 + 3.2 * up) * shank;
    const full = print ? 1 - 0.3 * toes : 0.42 - 0.4 * up;
    const long = Math.hypot(bend[0] - start[0], bend[1] - start[1]);
    const way: Flat = long > 0.3 * size ? [(bend[0] - start[0]) / long, (bend[1] - start[1]) / long] : away;
    const by = (t: number): Flat => [start[0] + t * size * way[0], start[1] + t * size * way[1]];
    const steps: Step[] = [{ at: by(-0.88), half: 0.8 * size, u: -1 }, { at: by(0.12), half: size, u: 0 }];
    if ((print || heavy) && Math.hypot(end[0] - start[0], end[1] - start[1]) > (print ? 1.5 : 0.8) * size) for (const t of [0.3, 0.55, 0.8, 1]) steps.push({ at: curve(t), half: Math.max(print ? leg(t) : 1.7 * leg(t), 0.8 * size * (1 - t / 0.6)), u: t });
    else steps.push({ at: by(0.9), half: 0.8 * size, u: 0.4 }, { at: by(1.8), half: 0.5 * size, u: 1 });
    legs.push({ steps, full });
  });
  legs.forEach(({ steps, full }, own) => {
    const others = legs.filter((_, other) => other !== own);
    const under = (at: Flat): number => Math.max(0, ...others.map((other) => dark(other.steps, other.full, at)));
    const sides = steps.map(({ at, half }, k) => {
      const [a, b] = [steps[Math.max(0, k - 1)].at, steps[Math.min(steps.length - 1, k + 1)].at];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [x, z] = [(-half * (b[1] - a[1])) / long, (half * (b[0] - a[0])) / long];
      return [[at[0] - x, at[1] - z], [at[0] + x, at[1] + z]] as const;
    });
    // Laid in small pieces, so that where two legs' shades meet neither wipes out the other.
    for (let k = 0; k < steps.length - 1; k++) {
      const place = (along: number, over: number): Flat => [0, 1].map((axis) => {
        const [low, high] = [k, k + 1].map((i) => sides[i][0][axis] + ((over + 1) / 2) * (sides[i][1][axis] - sides[i][0][axis]));
        return low + along * (high - low);
      }) as unknown as Flat;
      for (let i = 0; i < PIECES; i++) for (let j = 0; j < PIECES; j++) {
        for (const [down, across] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
          const [along, over] = [(i + down) / PIECES, (2 * (j + across)) / PIECES - 1];
          const at = place(along, over);
          corner(at, 0.003, THREE.MathUtils.lerp(steps[k].u, steps[k + 1].u, along), over, LIMB, grain, full, under(at));
        }
      }
    }
  });
  return wash;
}

/** About how dark a leg's shade is at a place, as the shader will have it (`material.ts`). */
function dark(steps: readonly Step[], full: number, [x, z]: Flat): number {
  const ease = THREE.MathUtils.smoothstep;
  let most = 0;
  for (let k = 0; k < steps.length - 1; k++) {
    const [a, b] = [steps[k], steps[k + 1]];
    const [dx, dz] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
    const t = Math.min(1, Math.max(0, ((x - a.at[0]) * dx + (z - a.at[1]) * dz) / Math.max(1e-9, dx * dx + dz * dz)));
    const off = Math.hypot(x - a.at[0] - t * dx, z - a.at[1] - t * dz) / Math.max(1e-6, a.half + t * (b.half - a.half));
    const u = a.u + t * (b.u - a.u);
    const held = full > 0.6 ? (1 - 0.56 * ease(u, 0.2, 0.6)) * (1 - ease(u, 0.86, 1)) : 1 - ease(u, 0.2, 1);
    most = Math.max(most, ease(1 - Math.hypot(Math.min(u, 0), off), 0.02, 0.62) * (0.88 - 0.38 * ease(u, 0, 0.3)) * held * full);
  }
  return most;
}

/** Half the thickness of a leg along one of its bones: most of its corners there lie within so far of it. */
function thickness(from: THREE.Vector3, to: THREE.Vector3, own: readonly THREE.Vector3[]): number {
  const bone = new THREE.Line3(from, to);
  const near = new THREE.Vector3();
  const off = own
    .map((p) => ({ t: bone.closestPointToPointParameter(p, false), p }))
    .filter(({ t }) => t > 0.25 && t < 0.75)
    .map(({ t, p }) => bone.at(t, near).distanceTo(p))
    .sort((a, b) => a - b);
  return off[Math.floor(0.6 * off.length)] ?? 0;
}
