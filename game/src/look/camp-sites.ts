/** A broken chalk circle at every proposed station's actual footprint.
 * The map and the world always consult the same all-or-nothing planner. */
import * as THREE from 'three';
import { CAMP_STATIONS } from '../data/camp.ts';
import type { CampStation } from '../data/camp.ts';
import type { FrameInfo } from '../client/contracts.ts';
import { approachingDepot, benchStep } from '../client/camp-guide.ts';
import { landingSites, plannedSites, selectCamp } from '../sim/camp.ts';
import type { GameState, PlayerState } from '../sim/types.ts';
import { CENTRE, RIM, TILES, chalkMaterial } from './camp-chalk.ts';
import { campFloor } from './ground.ts';

type Point = { x: number; z: number };
type Sketch = { position: Point; station: CampStation | 'site'; heading: number };

function sketches(state: GameState, player: PlayerState, frame: FrameInfo): Sketch[] {
  if (!frame.shoreCampOpen && (frame.hints === false || frame.panelOpen)) return [];
  const sites = frame.shoreCampOpen
    ? frame.campFootprints ?? plannedSites(selectCamp(state, player.id))
    : approachingDepot(state, player) ? landingSites(state, player, 'the_boathouse') : null;
  if (sites) {
    return sites.map(({ x, z, station, heading }) => ({
      position: { x, z }, station: station ?? 'site', heading: heading ?? player.heading,
    }));
  }
  const step = benchStep(state, player);
  if (step !== 'build' && !(step === 'unpack' && frame.offerUnpack)) return [];
  const plan = selectCamp(state, player.id);
  if (plan.packed) return plan.preview;
  const bench = plan.options.find(o => o.station === 'bench')?.preview;
  return bench ? [bench] : [];
}

export function campSites(state: GameState, player: PlayerState, frame: FrameInfo): Point[] {
  return sketches(state, player, frame).map(p => p.position);
}

// Three concentric strips drape over the ground. The two copies of the
// middle edge let the emblem and the rim have independent texture axes.
// Ten sides keep all five footprints within the 256-triangle ring budget.
const SIDES = 10;
const RADII = [0, CENTRE / 2, CENTRE, CENTRE, RIM];
const STRIDE = 1 + (RADII.length - 1) * SIDES;
const TRIANGLES = SIDES * 5;
function paper(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const count = CAMP_STATIONS.length * STRIDE;
  for (const [name, size] of [['position', 3], ['uv', 2], ['tile', 1]] as const) {
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage));
  }
  const indices: number[] = [];
  for (let start = 0; start < count; start += STRIDE) {
    for (let i = 0; i < SIDES; i++) {
      const a = start + 1 + i, b = start + 1 + (i + 1) % SIDES;
      indices.push(start, a, b);
      for (const edge of [0, 2 * SIDES]) {
        const u = a + edge, v = b + edge;
        indices.push(u, u + SIDES, v, v, u + SIDES, v + SIDES);
      }
    }
  }
  g.setIndex(indices);
  return g;
}

export class CampSites {
  readonly mesh = new THREE.Mesh(paper(), chalkMaterial());
  private sites: Sketch[] = [];
  marker: Point | null = null;

  constructor() {
    this.mesh.name = 'Camp footprints';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.geometry.addEventListener('dispose', () => this.mesh.material.dispose());
  }

  sync(state: GameState, player: PlayerState, frame: FrameInfo): void {
    const sites = sketches(state, player, frame);
    this.mesh.visible = sites.length > 0;
    this.marker = player.mode === 'canoe' && sites.length ? sites[0].position : null;
    const { geometry } = this.mesh;
    if (sites.length === this.sites.length && sites.every(({ position, station, heading }, i) => {
      const previous = this.sites[i];
      return station === previous.station && heading === previous.heading
        && position.x === previous.position.x && position.z === previous.position.z;
    })) return;
    this.sites = sites;
    geometry.setDrawRange(0, sites.length * TRIANGLES * 3);
    const { position, uv, tile } = geometry.attributes;
    for (const [i, site] of sites.entries()) {
      const c = Math.cos(site.heading), s = Math.sin(site.heading);
      const symbol = TILES.indexOf(site.station);
      for (let j = 0; j < STRIDE; j++) {
        const band = Math.ceil(j / SIDES);
        const a = (j - 1) * Math.PI * 2 / SIDES;
        const dx = RADII[band] * Math.sin(a), dz = RADII[band] * Math.cos(a);
        const x = site.position.x + dx, z = site.position.z + dz;
        const at = i * STRIDE + j;
        position.setXYZ(at, x, campFloor(x, z) + .043, z);
        // Inverse of the placed mesh's Y rotation. +Z is its working side.
        const rim = band >= 3;
        if (rim) uv.setXY(at, (dx * c + dz * s) / RIM, (dz * c - dx * s) / RIM);
        else uv.setXY(at, dx / CENTRE, dz / CENTRE);
        tile.setX(at, rim ? 0 : symbol);
      }
    }
    position.needsUpdate = uv.needsUpdate = tile.needsUpdate = true;
  }
}
