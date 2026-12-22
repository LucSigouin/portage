/** The little flights live on real plants. A butterfly pauses on a spike,
 * a darner hovers above the reeds and fireflies blink in the grass after
 * dusk. No particles facing the lens, and no animation while paused. */
import * as THREE from 'three';
import { THIN } from '../b2/geo.js';
import { inkMaterial } from '../b2/palette.js';
import { ISLAND_BUDGET } from '../budget.ts';
import { nearGroundAt } from '../ground.ts';
import type { Root } from './understory.ts';
import type { GameState } from '../../sim/index.ts';
import { LEAF_TRIANGLES, Leaves } from './leaves.ts';

type Flight = 'butterfly' | 'darner' | 'firefly';
type Point = { x: number; z: number };
type Vertex = [x: number, y: number, z: number];
type Drawing = { vertex: Vertex; colour: number; glow: number }[];

const REACH = 22;
const MAX_FLIGHTS = ISLAND_BUDGET.wings;
const ink = 0x322a33;
const smooth = (lo: number, hi: number, n: number) => THREE.MathUtils.smoothstep(n, lo, hi);

function insect(kind: Flight, colour: number): Drawing {
  const drawing: Drawing = [];
  function patch(colour: number, glow: number, first: Vertex, ...edge: Vertex[]): void {
    for (let i = 1; i < edge.length; i++) {
      for (const vertex of [first, edge[i - 1], edge[i]]) drawing.push({ vertex, colour, glow });
    }
  }
  if (kind === 'firefly') {
    for (const s of [-1, 1]) {
      patch(s === 1 ? 0xfffc9a : 0xffc85e, 1, [0, s * .041, 0],
        [0,0,.037], [.037,0,0], [0,0,-.037], [-.037,0,0], [0,0,.037]);
    }
  } else {
    const blue = kind === 'darner';
    for (const side of [-1, 1]) {
      const at = (x: number, z: number): Vertex => [x * side, 0, z];
      const top = at(.01,-.034), foot = at(.01,.045);
      if (blue) {
        for (const s of [-1, 1]) {
          const tip = at(.169,s * .045);
          patch(0xb1edf1, .41, at(0,0), at(.11,0), tip, at(.13,s * .057), at(.058,s * .043));
          patch(0x29444b, .25, at(.11,0), tip, at(.159,s * .023));
        }
      } else {
        const a = at(.126,-.091), b = at(.108,.006), c = at(.071,.081);
        patch(colour, .34, top, a, b, c, foot);
        patch(ink, .06, top, at(.119,-.116), at(.142,-.089), a);
        patch(ink, .06, a, at(.142,-.089), at(.134,-.013), b);
        patch(ink, .06, b, at(.095,.066), at(.071,.093), c);
        patch(0xfff2bc, .58, at(.112,-.077), at(.128,-.079), at(.12,-.061));
        patch(ink, .06, at(.01,0), b, at(.09,.013));
      }
    }
    patch(blue ? 0x238f9d : ink, .3, [0,.008,-.071], [-.018,.008,-.025], [0,.008,blue ? .171 : .074], [.018,.008,-.025]);
  }
  return drawing;
}

const orange = insect('butterfly', 0xfa802b);
const ivory = insect('butterfly', 0xffed9e);
const darner = insect('darner', 0x409585);
const firefly = insect('firefly', 0xffe76a);
export const WING_DRAWINGS = { orange, ivory, darner, firefly };
const CAPACITY = MAX_FLIGHTS * Math.max(orange.length, darner.length, firefly.length) + LEAF_TRIANGLES * 3;
const pool = (width: number) => new THREE.BufferAttribute(new Float32Array(CAPACITY * width), width);

export function visitor(root: Root): Flight | null {
  if (root.bush || root.height < .34) return null;
  switch (root.front) {
    case 'goldenrod': case 'bell': case 'fireweed': case 'daisy': case 'trillium': return root.tint < .18 ? 'butterfly' : null;
    case 'cattail': return root.tint < .28 ? 'darner' : null;
    case 'sedge': case 'rush': case 'iris': return root.tint < .14 ? 'darner' : null;
    case 'willow': case 'fern': case 'grass': case 'dogwood': return root.tint < .19 ? 'firefly' : null;
    default: return null;
  }
}

/** A single draw for all the wings. Different beds share neither a phase
 * nor a period. A rising storm gradually stills them. */
export class Pollinators {
  private readonly position = pool(3);
  private readonly colour = pool(3);
  private readonly info = pool(4);
  private readonly leaves = new Leaves(this.position, this.info, this.colour);
  private readonly geometry = new THREE.BufferGeometry();
  private readonly beds: { root: Root; kind: Flight; distance: number }[] = [];
  readonly mesh = new THREE.Mesh(this.geometry, inkMaterial);

  constructor() {
    const normal = pool(3);
    for (let i = 0; i < CAPACITY; i++) normal.setY(i, 1);
    this.geometry.setAttribute('position', this.position.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('normal', normal);
    this.geometry.setAttribute('aInfo', this.info.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aColor', this.colour.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aTex', pool(4));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'Butterflies, darners and fireflies';
  }

  settle(roots: readonly Root[], origin: Point): void {
    this.beds.length = 0;
    for (const root of roots) {
      const kind = visitor(root);
      if (!kind) continue;
      const distance = (root.x - origin.x) ** 2 + (root.z - origin.z) ** 2;
      if (distance < (REACH + 3) ** 2) this.beds.push({ root, kind, distance });
    }
    this.beds.sort((a,b) => a.distance - b.distance);
  }

  update(centre: Point, time: number, dark: number, rain: number, light: boolean, state?: GameState): void {
    const calm = 1 - smooth(.05, .54, rain);
    const budget = light ? 12 : MAX_FLIGHTS;
    let n = 0, drawn = 0;
    for (const { root, kind } of this.beds) {
      if (!calm || drawn === budget) break;
      const glow = kind === 'firefly', blue = kind === 'darner';
      const phase = root.turn + 91 * root.tint;
      const t = time * (.76 + .44 * Math.sin(phase) ** 2) + phase;
      const distance = Math.hypot(root.x - centre.x, root.z - centre.z);
      const active = glow ? smooth(.28,.78,dark) : 1 - smooth(.04,.58,dark);
      const strength = calm * active * (1 - smooth(light ? 9 : 16, light ? 15 : REACH, distance));
      const size = strength * (glow ? smooth(-.23,.9, Math.sin(t * 2.3)) : .76 + .18 * Math.cos(phase));
      if (size < .08) continue;
      const lift = glow || blue ? 1 : smooth(-.77, .3, Math.sin(t * .81));
      const range = blue ? 1.7 : .95;
      const a = t * (blue ? 1.61 : glow ? .53 : 1.21);
      const x = root.x + Math.sin(a) * range * lift;
      const z = root.z + Math.cos(a * .81 + phase) * .69 * range * lift;
      const h = .73 * root.height + .095 + lift * (.48 + .21 * Math.sin(t * 3.3) + .084 * Math.sin(a * 8));
      const y = Math.max(nearGroundAt(x, z) + .23, root.y + h);
      const flap = glow ? 0 : blue ? .17 * Math.sin(t * 61) : .67 + (.14 + .52 * lift) * Math.sin(t * 29);
      const fold = Math.cos(flap), up = Math.sin(flap);
      const c = Math.cos(a + phase) * size, s = Math.sin(a + phase) * size;
      const drawing = glow ? firefly : blue ? darner : phase % 2 < 1 ? orange : ivory;
      for (const { vertex, colour, glow: emission } of drawing) {
        const dx = vertex[0] * fold, dz = vertex[2];
        this.position.setXYZ(n, x + c * dx + s * dz, y + (vertex[1] + Math.abs(vertex[0]) * up) * size, z + c * dz - s * dx);
        this.info.setXYZW(n, THIN, emission, 0, 0);
        this.colour.setXYZ(n, (colour >> 16) / 255, (colour >> 8 & 255) / 255, (colour & 255) / 255);
        n++;
      }
      drawn++;
    }
    if (state) n = this.leaves.draw(n, centre, state, time);
    this.mesh.visible = n !== 0;
    this.geometry.setDrawRange(0, n);
    if (!n) return;
    for (const attr of [this.position, this.info, this.colour]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, n * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
  }
}
