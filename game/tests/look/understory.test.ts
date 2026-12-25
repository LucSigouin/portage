import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { COUNTRY } from '../../src/data/country.ts';
import { PUT_IN } from '../../src/data/putin.ts';
import { ISLANDS, NODES_BY_ID, TUNING } from '../../src/data/index.ts';
import { populate } from '../../src/look/animals/habits.ts';
import type { World } from '../../src/look/animals/habits.ts';
import * as sprays from '../../src/look/art/sprays.ts';
import { GU } from '../../src/look/b2/palette.js';
import { ISLAND_BUDGET } from '../../src/look/budget.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { acrossWay, alongWay, CLEARINGS } from '../../src/look/world/clearings.ts';
import { Pollinators, visitor } from '../../src/look/world/pollinators.ts';
import { frontDrawing, plantPlot, SAPLING_FADE, SAPLING_ROWS, Understory } from '../../src/look/world/understory.ts';
import type { Root } from '../../src/look/world/understory.ts';
import { bushEdge, COUNTRY_CELL, walkable } from '../../src/sim/country.ts';
import { onBoardwalk } from '../../src/sim/dock.ts';
import { footway, onWay, trailSigns } from '../../src/sim/footways.ts';
import { trailDistance } from '../../src/sim/lakes.ts';
import { inTroutPond } from '../../src/sim/marsh.ts';
import { bodyBlocked } from '../../src/sim/solids.ts';
import { newGame } from '../support.ts';

const { SPRAY } = sprays;
const sheetHeight = (sprays.BARK / 4 + 1) * 256;

function bed(x: number, z: number, radius: number): Root[] {
  const roots: Root[] = [];
  for (let col = Math.floor((x - radius - 3) / 20); col <= Math.floor((x + radius + 3) / 20); col++) {
    for (let row = Math.floor((z - radius - 3) / 20); row <= Math.floor((z + radius + 3) / 20); row++) {
      for (const root of plantPlot(col, row)) {
        if (Math.hypot(root.x - x, root.z - z) <= radius) roots.push(root);
      }
    }
  }
  return roots;
}

describe('plants follow the geography of the lake', () => {
  it('keeps the first jar beside the walker and within reach from the middle of the track', () => {
    const path = CLEARINGS.find((p) => p.id === 'home_knoll')!;
    const { x, z } = NODES_BY_ID['home_knoll.bottle']!.position;
    const side = Math.abs(acrossWay(path, x, z));
    expect(side).toBeGreaterThan(1.2);
    expect(Math.hypot(side, 1.8)).toBeLessThan(TUNING.foot.nodeRange);
    const along = alongWay(path, x, z);
    expect(along).toBeGreaterThan(0);
    expect(along).toBeLessThan(path.length - 4);
  });

  it('varies each stand without moving the butterflies to closed flowers', () => {
    const path = CLEARINGS.find(c => c.id === 'blue_burn')!;
    const roots = bed(path.from.x, path.from.z, 62);
    const flowers = roots.filter(p => p.front === 'fireweed');
    const drawings = new Set(flowers.map(frontDrawing));
    expect(drawings).toEqual(new Set([SPRAY.fireweed, sprays.SPRAY_INK.fireweedSeed, sprays.SPRAY_INK.fireweedBud]));
    const feeding = flowers.filter(p => visitor(p) === 'butterfly');
    expect(feeding.length).toBeGreaterThan(0);
    expect(feeding.every(p => frontDrawing(p) === SPRAY.fireweed)).toBe(true);
    expect(new Set(Object.values(sprays.SPRAY_INK)).size).toBe(Object.keys(sprays.SPRAY_INK).length);
    expect(Math.max(...Object.values(sprays.SPRAY_INK))).toBeLessThan(sprays.BARK);
  });

  it('replaces inland reed beds on the flat orchard landing and keeps the lane open', () => {
    const orchard = CLEARINGS.find(c => c.id === 'orchard_hill')!;
    const { x, z } = onWay(orchard, 12);
    const low = bed(x, z, 6).filter(p => !p.bush && p.y > .19 && p.y < .35);
    const kinds = new Set(low.map(p => p.front));
    expect(kinds.has('cattail')).toBe(false);
    expect(kinds.has('oats')).toBe(true);
    expect(kinds.has('grass')).toBe(true);
    expect(kinds.size).toBeGreaterThanOrEqual(4);
    for (const p of low) expect(Math.abs(acrossWay(orchard, p.x, p.z))).toBeGreaterThanOrEqual(1.84);
  });

  it('roots small shoots on the climb and spreads fronds across the contour', () => {
    const path = CLEARINGS.find(c => c.id === 'dads_lean_to')!;
    const { x, z } = onWay(path, 32);
    const plants = bed(x, z, 15).filter(p => !p.bush);
    const grasses = plants.filter(p => p.front === 'grass' && p.height < .36);
    expect(grasses.length).toBeGreaterThan(4);
    const fronds = plants.filter(p => (p.matSlope || p.bank) && ['bracken', 'sweetfern', 'fern'].includes(p.front));
    expect(fronds.length).toBeGreaterThan(1);
    for (const p of [...grasses, ...fronds]) {
      expect(p.y).toBeCloseTo(nearGroundAt(p.x, p.z), 5);
      expect(Math.abs(acrossWay(path, p.x, p.z))).toBeGreaterThanOrEqual(1.84);
    }
    for (const p of fronds) {
      const g = (p.bank ?? p.matSlope)!;
      const rise = g.x * Math.cos(p.turn) - g.z * Math.sin(p.turn);
      expect(Math.abs(rise)).toBeLessThan(.36 * Math.hypot(g.x, g.z));
    }
  });

  it('grows the same plants on a return visit, including at negative world coordinates', () => {
    const { x, z } = CLEARINGS[0].end;
    const first = bed(x, z, 13);
    expect(first.length).toBeGreaterThan(30);
    bed(CLEARINGS[1].end.x, CLEARINGS[1].end.z, 12);
    expect(bed(x, z, 13)).toEqual(first);
  });

  it('keeps all 25 landings, gathering sites, portages and the hand-placed put-in open', () => {
    expect(CLEARINGS).toHaveLength(ISLANDS.length);
    const palette = new Set<string>();
    const forestOnly = new Set(['jackpine', 'tamarack', 'hazel', 'rowan']);
    let edges = 0;
    for (const p of CLEARINGS) {
      const x = (p.end.x + p.from.x) / 2, z = (p.end.z + p.from.z) / 2;
      const roots = bed(x, z, 84);
      expect(roots.filter((r) => !r.bush && Math.hypot(r.x - x, r.z - z) <= 22).length, p.id).toBeGreaterThan(30);
      if (roots.some((r) => r.bush)) edges++;
      const firstFault = roots.find((r) => {
        palette.add(r.front);
        const along = alongWay(p, r.x, r.z), across = acrossWay(p, r.x, r.z);
        // Allow for the outer fan's half-width and lean, even when it points across the track.
        const berth = TUNING.foot.bodyRadius + Math.hypot(.56, .34) * r.width;
        return !(r.front in SPRAY) || !(r.back in SPRAY)
          || r.y !== nearGroundAt(r.x, r.z) || r.y < -.21
          || r.bush !== (bushEdge(r.x, r.z) > 0)
          || (!r.bush && (forestOnly.has(r.front) || forestOnly.has(r.back)))
          || (r.bush && r.y <= 0) || inTroutPond(r.x, r.z) || onBoardwalk(r.x, r.z, TUNING.foot.bodyRadius)
          || trailDistance(COUNTRY, r.x, r.z) <= Math.max(2.6, berth)
          || Math.hypot(r.x - PUT_IN.edge.x, r.z - PUT_IN.edge.z) < 13
          || Math.hypot(r.x - p.from.x, r.z - p.from.z) < 4.4
          || Math.hypot(across, Math.max(0, -along, along - p.length)) < Math.max(1.84, berth)
          || p.gaps.some((gap) => Math.hypot(r.x - gap.x, r.z - gap.z) < gap.radius);
      });
      expect(firstFault, p.id).toBeUndefined();
    }
    expect(edges).toBeGreaterThanOrEqual(20);
    expect([...palette].sort()).toEqual(Object.keys(SPRAY).sort());
  });

  it('marks dry walking limits with tall cover even where the forest narrows', () => {
    // Start from the walking grid so a missing stand still counts as an exposed edge.
    // Leave enough room beyond each corner of the sample square to find nearby roots.
    const step = COUNTRY_CELL, halfSide = 52;
    let sampled = 0, covered = 0;
    for (const path of CLEARINGS) {
      const cx = Math.round((path.from.x + path.end.x) / (2 * step)) * step;
      const cz = Math.round((path.from.z + path.end.z) / (2 * step)) * step;
      const forest = bed(cx, cz, halfSide * Math.SQRT2 + 3).filter((r) => r.bush && r.height >= 1.8);
      let edge = 0, marked = 0;
      for (let x = cx - halfSide; x <= cx + halfSide; x += step) {
        for (let z = cz - halfSide; z <= cz + halfSide; z += step) {
          if (walkable(x, z) || nearGroundAt(x, z) < .2) continue;
          if (!walkable(x - step, z) && !walkable(x + step, z) && !walkable(x, z - step) && !walkable(x, z + step)) continue;
          edge++;
          if (forest.some((r) => Math.hypot(r.x - x, r.z - z) < 3)) marked++;
        }
      }
      expect(marked, path.id).toBe(edge);
      sampled += edge;
      covered += marked;
    }
    expect(sampled).toBeGreaterThan(400);
    expect(covered).toBe(sampled);
  });

  it('keeps cover on the narrow side of a bend between bush grid points', () => {
    for (const [x, z] of [[970.27, -336.11], [543.57, -440.5], [-221.4, 108.03], [584.58, -487.5]]) {
      expect(Math.abs(bushEdge(x, z))).toBeLessThan(.05);
      expect(bed(x, z, 3).some((p) => p.bush && p.height >= 1.8), `${x}, ${z}`).toBe(true);
    }
  });

  it('spreads varied low growth along the walking limit southeast of First Fire', () => {
    const x = -226.75, z = 1388.2, dx = Math.sin(2.19), dz = -Math.cos(2.19);
    const roots = bed(x, z, 10).filter((p) => p.slope);
    expect(new Set(roots.map((p) => p.front)).size).toBeGreaterThanOrEqual(3);
    // Follow the curved edge either side of the reported stop.
    for (let side = -6; side <= 6; side += .25) {
      const a = x - side * dz, b = z + side * dx;
      let lo = -6, hi = 6;
      expect(walkable(a + lo * dx, b + lo * dz)).toBe(true);
      expect(walkable(a + hi * dx, b + hi * dz)).toBe(false);
      for (let i = 0; i < 12; i++) {
        const t = (lo + hi) / 2;
        if (walkable(a + t * dx, b + t * dz)) lo = t;
        else hi = t;
      }
      const distance = Math.min(...roots.map((p) => Math.hypot(p.x - a - lo * dx, p.z - b - lo * dz)));
      expect(distance, `side ${side}`).toBeLessThan(1.9);
    }
  });

  it('fills the blocked openings at Truss Bridge and the Beacon and leaves the nearby paths clear', () => {
    for (const [x, z] of [[-217.8, 121.6], [-368.6, -1354]]) {
      expect(bushEdge(x, z)).toBeGreaterThan(0);
      expect(bed(x, z, .7).some(p => p.bush && !p.slope && p.height >= 1.8 && p.width >= 1.8)).toBe(true);
    }
    // The right-hand gaps at First Fire and Birch Islet really are open.
    for (const [x, z] of [[-230.45, 1349.26], [239.15, 1188.07]]) {
      expect(walkable(x, z)).toBe(true);
      // The shader caps each fan at .65 of its planted width.
      for (const p of bed(x, z, 4)) {
        if (p.bush) expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThan(.65 * p.width + TUNING.foot.bodyRadius);
      }
    }
  });

  it('breaks up repeated shrub profiles on an orbit without splitting the trunks of the conifers', () => {
    const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height: sheetHeight } as HTMLCanvasElement));
    const stand = new Understory(false);
    try {
      const shrubs = new Set<number>([SPRAY.hazel, SPRAY.alder, SPRAY.osier, SPRAY.sweetfern, SPRAY.hobblebush,
        SPRAY.witchhazel, SPRAY.rowan, SPRAY.thorn, SPRAY.willow]);
      for (const stop of [{ x: -227.9, z: 1350.4 }, { x: 999.33, z: 639.88 }]) {
        stand.update(stop, [], false);
        const base = stand.mesh.geometry.getAttribute('aInst');
        const companion = stand.mesh.geometry.getAttribute('aCompanion');
        const species = new Set<number>();
        let duplicates = 0, splitTrunks = 0;
        for (let i = 0; i < stand.mesh.count; i++) {
          if (!base.getW(i)) continue;
          const front = base.getX(i), low = base.getY(i), other = companion.getX(i);
          if (shrubs.has(front)) {
            species.add(front);
            if (front === other || front === low || low === other) duplicates++;
          } else if (front !== other) splitTrunks++;
        }
        expect(species.size).toBeGreaterThanOrEqual(6);
        expect(duplicates).toBe(0);
        expect(splitTrunks).toBe(0);
      }
    } finally {
      stand.dispose();
      atlas.mockRestore();
    }
  });

  it('replaces the low juniper with complete rooted shoots and keeps the instance budget', () => {
    const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height: sheetHeight } as HTMLCanvasElement));
    const stand = new Understory(false);
    const { mesh } = stand;
    const ink = mesh.geometry.getAttribute('aInst');
    const root = new THREE.Matrix4();
    const tip = new THREE.Matrix4();
    try {
      for (const light of [false, true]) {
        let plants = 0;
        for (const [x, z] of [[-368.53, -1352.12], [284.81, -333.78]]) {
          stand.update({ x, z }, [], light);
          expect(mesh.count).toBeLessThanOrEqual(ISLAND_BUDGET.roots);
          const originals = new Map<number, number>();
          for (let i = 0; i < mesh.count; i++) {
            if (ink.getX(i) !== SPRAY.juniper) continue;
            if (ink.getW(i) === 0 && ink.getY(i) < 0) originals.set(ink.getZ(i), i);
            if (ink.getW(i) < 5) continue;
            const tint = ink.getZ(i);
            expect(originals.has(tint)).toBe(true);
            mesh.getMatrixAt(originals.get(tint)!, root);
            expect(Math.hypot(root.elements[12] - x, root.elements[14] - z)).toBeLessThan(13.001);
            for (let j = 0; j < 72; j++) {
              mesh.getMatrixAt(i + j, tip);
              expect(tip.equals(root)).toBe(true);
              expect(ink.getW(i + j)).toBe(5 + j);
            }
            originals.delete(tint);
            plants++;
            i += 71;
          }
          expect(originals.size).toBe(0);
        }
        expect(plants).toBeGreaterThan(0);
      }
    } finally {
      stand.dispose();
      atlas.mockRestore();
    }
  });

  it('hands trees between the painted and branched crowns without dropping a visible trunk', () => {
    const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height: sheetHeight } as HTMLCanvasElement));
    const stand = new Understory(false);
    const clock = GU.uTime.value;
    const { mesh } = stand;
    const data = mesh.geometry.getAttribute('aInst');
    const phase = mesh.geometry.getAttribute('aTransition');
    const pose = new THREE.Matrix4();
    try {
      let previous = new Set<string>();
      let arrivals = 0, departures = 0;
      for (let k = 0; k < 8; k++) {
        GU.uTime.value = 80 + k;
        const x = -242.09 + 3.1 * k, z = 1345.65 - .1 * k;
        stand.update({ x, z }, [], false);
        expect(mesh.count).toBeLessThanOrEqual(ISLAND_BUDGET.roots);
        const current = new Set<string>();
        for (let i = 0; i < mesh.count; i++) {
          if (data.getW(i) >= 0) continue;
          const start = phase.getX(i);
          mesh.getMatrixAt(i, pose);
          const key = pose.elements[12] + ',' + pose.elements[14];
          expect(current.has(key)).toBe(false);
          for (let part = 0; part < SAPLING_ROWS; part++) {
            expect(data.getW(i + part)).toBe(-1 - part);
            expect(phase.getX(i + part)).toBe(start);
          }
          i += SAPLING_ROWS - 1;
          if (start < 0) {
            departures++;
            expect(previous.has(key)).toBe(true);
            expect(-start).toBe(GU.uTime.value + 1);
          } else {
            current.add(key);
            if (k && !previous.has(key)) {
              arrivals++;
              expect(start).toBe(GU.uTime.value + 1);
            }
          }
        }
        previous = current;
      }
      expect(arrivals).toBeGreaterThan(0);
      expect(departures).toBeGreaterThan(0);
      // A landing replay can rewind the paint clock without moving.
      GU.uTime.value = 0;
      stand.update({ x: -242.09 + 3.1 * 7, z: 1345.65 - .1 * 7 }, [], false);
      let settled = 0;
      for (let i = 0; i < mesh.count; i++) {
        if (data.getW(i) >= 0) continue;
        expect(phase.getX(i)).toBe(0);
        settled++;
      }
      expect(settled).toBeGreaterThan(0);
      for (const pass of [mesh.material, mesh.material.userData.mirror]) {
        expect(pass.defines.SAPLING_FADE).toBe(SAPLING_FADE);
        expect(pass.defines.SAPLING_TIPS).toBe(SAPLING_ROWS - 2);
      }
    } finally {
      GU.uTime.value = clock;
      stand.dispose();
      atlas.mockRestore();
    }
  });

  it('joins three boughs to a single painted stem at Supper Rock and Pointer Landing', () => {
    const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height: sheetHeight } as HTMLCanvasElement));
    const stand = new Understory(false);
    try {
      const { geometry, material } = stand.mesh;
      expect(geometry.index!.count).toBe(18);
      const limbs = geometry.getAttribute('aBough');
      const offsets = [0, 4, 8];
      for (const i of offsets) {
        // Both ends of the join share position and atlas coordinates.
        for (const j of [i, i + 2]) {
          expect(Math.hypot(limbs.getX(j), limbs.getZ(j), limbs.getW(j))).toBe(0);
          expect(limbs.getY(j)).toBe(limbs.getY(j - i));
        }
        expect(limbs.getY(i)).toBeLessThan(0);
        expect(limbs.getY(i + 2)).toBeGreaterThan(.8);
        expect(Math.abs(limbs.getW(i + 1))).toBe(.5);
        expect(Math.hypot(limbs.getX(i + 1), limbs.getZ(i + 1))).toBeLessThan(.6);
      }
      // The crown reaches on both sides, even looking straight along one limb.
      for (let bearing = 0; bearing < Math.PI * 2; bearing += .05) {
        const widths = offsets.map(i => Math.cos(bearing) * limbs.getX(i + 1) + Math.sin(bearing) * limbs.getZ(i + 1));
        expect(Math.min(...widths)).toBeLessThan(-.19);
        expect(Math.max(...widths)).toBeGreaterThan(.19);
      }
      for (const pass of [material, material.userData.mirror]) {
        expect(pass.defines.CEDAR_CELL).toBe(SPRAY.cedar);
        expect(pass.defines.SPRUCE_CELL).toBe(SPRAY.spruce);
        expect(pass.defines.TAMARACK_CELL).toBe(SPRAY.tamarack);
        expect(pass.defines.BARK_CELL).toBe(sprays.BARK);
      }
      for (const [x, z, crown] of [[117.53, 721.09, 'cedar'], [-81.38, 578.28, 'spruce']] as const) {
        const stop = bed(x, z, 2);
        expect(stop.some(p => p.bush && p.front === crown)).toBe(true);
        expect(stop.some(p => p.slope)).toBe(true);
      }
    } finally {
      stand.dispose();
      atlas.mockRestore();
    }
  });

  it('leaves low, rooted patches on the open knolls beside the two approaches', () => {
    for (const [x, z, radius] of [[-76, 582, 5], [84, 726, 7], [-12, 618, 7]]) {
      const plants = bed(x, z, radius).filter(p => !p.bush && ['sweetfern', 'bracken', 'oats'].includes(p.front));
      expect(plants.some(p => p.height > .5 && p.height < .9 && p.y === nearGroundAt(p.x, p.z))).toBe(true);
    }
  });

  it('layers grounded roots behind the two stops and different low plants out on the open slopes', () => {
    for (const [x, z, bank] of [[-201.099, 1332.827, true], [-177.782, 779.467, false]] as const) {
      const plants = bed(x, z, 9);
      const rim = plants.filter(p => p.slope && Math.hypot(p.x - x, p.z - z) < 3);
      expect(rim.length).toBeGreaterThanOrEqual(2);
      expect(rim.every(p => p.height <= 1.74 && p.y === nearGroundAt(p.x, p.z))).toBe(true);
      expect(rim.every(p => ['bracken', 'sedge', 'fern', 'sweetfern'].includes(p.back))).toBe(true);
      const kinds = bank ? ['sedge', 'iris'] : ['bracken', 'sweetfern', 'goldenrod'];
      const drift = plants.filter(p => !p.bush && p.height > .65 && kinds.includes(p.front));
      expect(new Set(drift.map(p => p.front)).size).toBeGreaterThanOrEqual(2);
      expect(drift.every(p => p.height < 1.3 && p.y === nearGroundAt(p.x, p.z))).toBe(true);
    }
  });

  it('anchors damp soil to the wet plants when the ground texture recentres', () => {
    const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(
      new THREE.CanvasTexture({ height: sheetHeight } as HTMLCanvasElement),
    );
    const plants = new Understory(false);
    const marsh = CLEARINGS.find(c => c.id === 'heron_marsh')!;
    const sample = bed(marsh.from.x, marsh.from.z, 18).find(p => p.front === 'cattail' && !p.bush)!;
    expect(sample).toBeDefined();
    function soil(x: number, z: number) {
      plants.update({ x, z }, [], false);
      const map = GU.tLitter.value!;
      expect(map.format).toBe(THREE.RGFormat);
      const { width, height, data } = map.image;
      const centre = GU.uLitter.value;
      const col = Math.floor((.5 + (sample.x - centre.x) * centre.z) * width);
      const row = Math.floor((.5 + (sample.z - centre.y) * centre.z) * height);
      const at = 2 * (row * width + col);
      return [data![at], data![at + 1]];
    }
    try {
      const [contact, moisture] = soil(sample.x, sample.z);
      expect(contact).toBeGreaterThan(40);
      expect(moisture).toBeGreaterThan(180);
      expect(soil(sample.x + 5.1, sample.z - 3.6)).toEqual([contact, moisture]);
    } finally {
      plants.dispose();
      atlas.mockRestore();
    }
  });

  it('keeps low roots against the drawn bank in the same six-triangle plant batch', () => {
    // Only the atlas needs a DOM. Exercise real instance matrices and
    // the litter map on the CPU, including a plot seam at Plane Bay.
    const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height: sheetHeight } as HTMLCanvasElement));
    const stand = new Understory(false);
    const m = new THREE.Matrix4(), v = new THREE.Vector3();
    const floor = new Set<number>([SPRAY.buttress, SPRAY.windfall, SPRAY.rootwood, SPRAY.briar]);
    const stop = { x: -226.75, z: 1388.2 };
    function shadeAtStop(): number {
      const { width, height, data } = GU.tLitter.value!.image;
      const centre = GU.uLitter.value;
      const col = Math.floor((.5 + (stop.x - centre.x) * centre.z) * width);
      const row = Math.floor((.5 + (stop.z - centre.y) * centre.z) * height);
      return data![2 * (row * width + col)];
    }
    try {
      for (const pass of [stand.mesh.material, stand.mesh.material.userData.mirror]) {
        expect(pass.defines.FIRST_ROOT).toBe(Math.min(...floor));
        expect(pass.defines.LAST_ROOT).toBe(Math.max(...floor));
        expect(pass.defines.LAST_ROOT - pass.defines.FIRST_ROOT + 1).toBe(floor.size);
      }
      expect(stand.mesh.geometry.index!.count).toBe(18);
      stand.update(stop, [], false);
      const shade = shadeAtStop();
      expect(shade).toBeGreaterThan(100);
      stand.update({ x: stop.x - 4, z: stop.z }, [], false);
      expect(shadeAtStop()).toBe(shade);
      for (const point of [stop, { x: 920, z: -408.13 }, CLEARINGS.find((p) => p.id === 'quarry_face')!.end]) {
        stand.update(point, [], false);
        expect(stand.mesh.count).toBeLessThanOrEqual(ISLAND_BUDGET.roots);
        const ink = stand.mesh.geometry.getAttribute('aInst');
        let count = 0, air = 0, buried = 0;
        for (let i = 0; i < stand.mesh.count; i++) {
          if (!floor.has(ink.getX(i))) continue;
          count++;
          stand.mesh.getMatrixAt(i, m);
          for (const t of [-.44, -.22, 0, .22, .44]) {
            v.set(t, 0, 0).applyMatrix4(m);
            const gap = v.y - nearGroundAt(v.x, v.z);
            air = Math.max(air, gap);
            buried = Math.max(buried, -gap);
          }
        }
        expect(count).toBeGreaterThan(10);
        expect(air).toBeLessThan(.08);
        expect(buried).toBeLessThan(.18);
      }
    } finally {
      stand.dispose();
      atlas.mockRestore();
    }
  });

  it('keeps the bends of a fallen branch together and its ends under the soil through a walk and return', () => {
    const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height: sheetHeight } as HTMLCanvasElement));
    const stand = new Understory(false);
    const { mesh } = stand;
    const ink = mesh.geometry.getAttribute('aInst');
    const matrix = new THREE.Matrix4();
    // The three corners of a ring in the branch vertex shader.
    function ring(i: number, t: number): THREE.Vector3[] {
      mesh.getMatrixAt(i, matrix);
      const scale = t ? -1 - ink.getX(i) : 1;
      return [[.53, -.9], [.53, .9], [-1, 0]].map(([up, side]) =>
        new THREE.Vector3(t, scale * up, scale * side).applyMatrix4(matrix));
    }
    function visit(x: number, z: number, light: boolean): THREE.Vector3[] {
      stand.update({ x, z }, [], light);
      expect(mesh.count).toBeLessThanOrEqual(ISLAND_BUDGET.roots);
      expect(mesh.geometry.index!.count).toBe(18);
      const arms: THREE.Vector3[] = [];
      let seam = 0, air = -Infinity, outside = 0;
      for (let i = 0; i < mesh.count; i++) {
        if (ink.getX(i) >= 0 || Math.hypot(x - ink.getY(i), z - ink.getZ(i)) > 5) continue;
        const tip = ink.getX(i) === -1;
        const first = ring(i, 0), last = ring(i, 1);
        if (tip) {
          arms.push(...first, ...last);
        } else if (i > 0 && ink.getX(i - 1) < -1) {
          const before = ring(i - 1, 1);
          for (let j = 0; j < 3; j++) seam = Math.max(seam, first[j].distanceTo(before[j]));
        } else {
          for (const v of first) air = Math.max(air, v.y - nearGroundAt(v.x, v.z));
        }
        if (ink.getX(i + 1) === -1) {
          for (const v of last) air = Math.max(air, v.y - nearGroundAt(v.x, v.z));
        }
        for (const v of [...first, ...last]) {
          outside = Math.max(outside, -bushEdge(v.x, v.z));
          expect(Math.hypot(v.x - ink.getY(i), v.z - ink.getZ(i))).toBeLessThan(1.4);
        }
      }
      expect(arms.length).toBeGreaterThan(0);
      expect(air).toBeGreaterThan(-.15);
      expect(air).toBeLessThan(0);
      expect(seam).toBeLessThan(.0003);
      expect(outside).toBe(0);
      return arms;
    }
    try {
      const first = visit(-236.38, 1340.025, false);
      visit(-236.84, 1333.59, true);
      visit(117.53, 721.09, false);
      visit(-81.38, 578.28, false);
      expect(visit(-236.38, 1340.025, true)).toEqual(first);
    } finally {
      stand.dispose();
      atlas.mockRestore();
    }
  });

  it('keeps rendered forks outside raised rock footprints across plot seams', () => {
    const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height: sheetHeight } as HTMLCanvasElement));
    const stand = new Understory(false);
    const { mesh } = stand, ink = mesh.geometry.getAttribute('aInst');
    const matrix = new THREE.Matrix4(), vertex = new THREE.Vector3();
    try {
      let nearPairs = 0;
      for (const [x, z] of [[-236.38, 1340.025], [-81.38, 578.28], [284.81, -333.78], [-218.8, 121.74]]) {
        stand.update({ x, z }, [], false);
        const rocks: THREE.Matrix4[] = [];
        for (let i = 0; i < mesh.count; i++) {
          if (ink.getW(i) !== 2) continue;
          mesh.getMatrixAt(i, matrix);
          if (matrix.elements[5] <= .03) continue;
          if (Math.hypot(x - matrix.elements[12], z - matrix.elements[14]) < 17) rocks.push(matrix.clone().invert());
        }
        for (let i = 0; i < mesh.count; i++) {
          if (ink.getX(i) >= 0) continue;
          mesh.getMatrixAt(i, matrix);
          for (const rock of rocks) {
            // A ledge's inverse transform maps its footprint to the
            // unit disk. Include the outer corners of each taper.
            for (const t of [0, .5, 1]) for (const side of [-.9, 0, .9]) {
              vertex.set(t, 0, side * (1 - t * (2 + ink.getX(i)))).applyMatrix4(matrix).applyMatrix4(rock);
              const r = vertex.x ** 2 + vertex.z ** 2;
              if (r < 4) nearPairs++;
              if (r < 1) throw new Error(`Buried fork at ${ink.getY(i)}, ${ink.getZ(i)}`);
            }
          }
        }
      }
      expect(nearPairs).toBeGreaterThan(0);
    } finally {
      stand.dispose();
      atlas.mockRestore();
    }
  });

  it('carries a few low-bank colours across the first crossing without extending the grass', () => {
    const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height: sheetHeight } as HTMLCanvasElement));
    const stand = new Understory(false);
    const { mesh } = stand;
    const ink = mesh.geometry.getAttribute('aInst'), companion = mesh.geometry.getAttribute('aCompanion');
    const point = { x: -325.249, z: 1248.134 };
    const matrix = new THREE.Matrix4();
    try {
      stand.update(point, [], false);
      const distant = new Set<number>();
      for (let i = 0; i < mesh.count; i++) {
        if (ink.getX(i) < 0 || ink.getW(i)) continue;
        mesh.getMatrixAt(i, matrix);
        const d = Math.hypot(matrix.elements[12] - point.x, matrix.elements[14] - point.z);
        if (d < 55 || d > 76) continue;
        expect(companion.getX(i)).toBeGreaterThan(d + 2);
        distant.add(ink.getX(i));
      }
      expect(distant.size).toBeGreaterThan(2);
      expect(distant.has(SPRAY.willow)).toBe(true);
      expect(distant.has(SPRAY.grass)).toBe(false);
    } finally {
      stand.dispose();
      atlas.mockRestore();
    }
  });

  it('breaks up the first few metres of woods with low clumps and taller crowns', () => {
    for (const id of ['blue_burn', 'heron_marsh', 'quarry_face', 'dads_lean_to']) {
      const { from, end } = CLEARINGS.find((p) => p.id === id)!;
      const rim = bed((from.x + end.x) / 2, (from.z + end.z) / 2, 84)
        .filter((p) => p.bush && bushEdge(p.x, p.z) < 3);
      expect(new Set(rim.map((p) => p.back)).size, id).toBeGreaterThanOrEqual(3);
      expect(rim.filter((p) => p.height < 2.5).length, id).toBeGreaterThan(rim.length * .12);
      expect(rim.filter((p) => p.height > 5.5).length, id).toBeGreaterThan(rim.length * .05);
    }
  });

  it('keeps the wide fans clear of the view to a sign on the way up', () => {
    for (const island of ISLANDS) {
      for (const sign of trailSigns(island)) {
        const path = footway(island);
        const shrubs = bed(sign.x, sign.z, 16).filter((p) => p.bush);
        for (let at = Math.max(0, sign.at - 9); at < sign.at; at += .5) {
          const from = onWay(path, at);
          const dx = sign.x - from.x, dz = sign.z - from.z;
          for (const p of shrubs) {
            const x = p.x - from.x, z = p.z - from.z;
            const t = Math.min(1, Math.max(0, (x * dx + z * dz) / (dx * dx + dz * dz)));
            const clearance = Math.hypot(x - t * dx, z - t * dz) - .66 * p.width;
            expect(clearance, island.id).toBeGreaterThan(TUNING.foot.bodyRadius);
          }
        }
      }
    }
  });

  it('mixes local shrubs and crowns at the forest edge', () => {
    for (const [id, accent] of [
      ['heron_marsh', 'dogwood'], ['birch_islet', 'coppice'], ['orchard_hill', 'coppice'],
      ['blue_burn', 'snag'], ['dads_lean_to', 'rowan'],
    ]) {
      const p = CLEARINGS.find((path) => path.id === id)!;
      const forest = bed((p.from.x + p.end.x) / 2, (p.from.z + p.end.z) / 2, 84).filter((r) => r.bush);
      const count = (kind: string) => forest.filter((r) => r.front === kind).length;
      expect(count(accent), id).toBeGreaterThan(0);
      expect(count('hazel'), id).toBeGreaterThan(0);
      if (id === 'heron_marsh') expect(count('tamarack')).toBeGreaterThan(count('jackpine'));
      if (id === 'dads_lean_to') expect(count('jackpine')).toBeGreaterThan(count('tamarack'));
    }
  });

  it('marks isolated bush and narrow ends once, including on a plot seam', () => {
    // Dad’s Lean-to, Fire Tower Ridge and a narrow break in the shore band.
    for (const [x, z] of [[-548, -1200], [548, -464], [-76, -848], [544, -444]]) {
      const at = `${x}, ${z}`;
      expect(walkable(x, z), at).toBe(false);
      const sides = [walkable(x - COUNTRY_CELL, z), walkable(x + COUNTRY_CELL, z),
        walkable(x, z - COUNTRY_CELL), walkable(x, z + COUNTRY_CELL)];
      expect(sides.filter(Boolean).length, at).toBeGreaterThanOrEqual(3);
      const markers = bed(x, z, 1).filter((r) => r.bush);
      expect(markers, at).toHaveLength(1);
      const shrub = markers[0];
      expect(shrub.height, at).toBeGreaterThanOrEqual(1.8);
      expect(shrub.y, at).toBeCloseTo(nearGroundAt(shrub.x, shrub.z));
      expect(walkable(shrub.x, shrub.z), at).toBe(false);
    }
  });

  it('gives each habitat its own cover and leaves exposed rock free of saplings', () => {
    for (const [id, kind] of [
      ['heron_marsh', 'cattail'], ['birch_islet', 'coppice'], ['blue_burn', 'snag'], ['orchard_hill', 'daisy'],
    ]) {
      const path = CLEARINGS.find((p) => p.id === id)!;
      const plants = bed(path.end.x, path.end.z, 42);
      expect(plants.some((r) => r.front === kind && !r.bush), id).toBe(true);
    }
    for (const path of CLEARINGS.filter((p) => p.habitat === 'bare')) {
      const plants = bed(path.end.x, path.end.z, 27);
      expect(plants.filter((r) => !r.bush && ['spruce','cedar','coppice','snag'].includes(r.front)), path.id).toEqual([]);
    }
  });

  it('puts wings over their host plants, holds a paused frame still and shelters in a storm', () => {
    const flights = new Pollinators();
    const { geometry } = flights.mesh;
    const positions = () => Array.from(geometry.getAttribute('position').array.slice(0, geometry.drawRange.count * 3));
    for (const [id, kind] of [['home_knoll', 'butterfly'], ['heron_marsh', 'darner'], ['the_boathouse','firefly']]) {
      const path = CLEARINGS.find((p) => p.id === id)!;
      const centre = { x: (path.from.x + path.end.x) / 2, z: (path.from.z + path.end.z) / 2 };
      const roots = bed(centre.x, centre.z, 16).filter((p) => visitor(p) === kind);
      expect(roots.length, id).toBeGreaterThan(0);
      const dark = +(kind === 'firefly');
      flights.settle(roots, centre);
      flights.update(centre, 3, dark, 0, false);
      const one = positions();
      expect(one.length, id).toBeGreaterThan(0);
      expect(one.every(Number.isFinite)).toBe(true);
      flights.update(centre, 3, dark, 0, false);
      expect(positions()).toEqual(one);
      flights.update(centre, 3.2, dark, 0, false);
      expect(positions()).not.toEqual(one);
      flights.update(centre, 3, 1 - dark, 0, false);
      expect(geometry.drawRange.count).toBe(0);
      flights.update(centre, 3, dark, 1, false);
      expect(flights.mesh.visible).toBe(false);
      flights.update({ x: centre.x + 54, z: centre.z }, 3, dark, 0, true);
      expect(flights.mesh.visible).toBe(false);
    }
    flights.dispose();
  });
});

describe('red squirrels and snowshoe hares', () => {
  const runs = () => populate().filter((a) => a.kind === 'squirrel' || a.kind === 'hare');
  it('bounds along dry, unobstructed ground, stays out of placed stations and shelters in a storm', () => {
    const animals = runs();
    expect(animals.length).toBeGreaterThanOrEqual(18);
    const state = newGame();
    const world: World = { time: state.time, hour: 12, people: [], state };
    for (const animal of animals) {
      const { x,z } = animal.home;
      state.camp = [{ owner: 0, station: 'bench', position: { x,z }, islandId: 'home_knoll', heading: 0 }];
      let travelled = 0;
      for (let step = 0; step < 160; step++) {
        world.time = state.time + step / 6;
        if (!animal.update(world)) throw Error('Missing ' + animal.id);
        const at = animal.at;
        if (!walkable(at.x, at.z) || nearGroundAt(at.x, at.z) < .15 || bodyBlocked(at.x, at.z, .17)
          || Math.hypot(x - at.x, z - at.z) < 1.54) throw Error('Unsafe crossing for ' + animal.id);
        travelled = Math.max(travelled, Math.hypot(x - at.x, z - at.z));
      }
      expect(travelled, animal.id).toBeGreaterThan(4);
      expect(animal.update({ ...world, hour: 1 })).toBe(false);
    }
    state.weather.kind = 'storm';
    expect(animals.some((a) => a.update(world))).toBe(false);
  });

  it('leaves a feeding spot for a walker, waits, then rejoins the circuit', () => {
    const animals = runs(), undisturbed = runs(), state = newGame();
    for (const kind of ['squirrel','hare']) {
      const a = animals.find((p) => p.kind === kind)!, other = undisturbed.find((p) => p.id === a.id)!;
      const sounds: { kind: string; x: number; z: number }[] = [];
      const world: World = {
        time: state.time, hour: 12, people: [], state,
        onStartle: (kind, x, z) => sounds.push({ kind, x, z }),
      };
      for (let n = 0; n < 120; n++) {
        world.time += .15;
        a.update(world);
        if (Math.hypot(a.at.x - a.home.x, a.at.z - a.home.z) < 2 && !a.act.gait) break;
      }
      const visitor = { x: a.at.x, z: a.at.z, afloat: false };
      world.people = [visitor];
      a.update(world);
      world.time += 2.5;
      a.update(world);
      expect(Math.hypot(a.at.x - visitor.x, a.at.z - visitor.z)).toBeGreaterThan(3);
      const refuge = { ...a.at };
      world.time += 1.8;
      a.update(world);
      expect(a.at.x).toBeCloseTo(refuge.x);
      expect(a.at.z).toBeCloseTo(refuge.z);
      world.people = [];
      world.time += 6;
      a.update(world);
      other.update(world);
      expect(a.at).toEqual(other.at);
      expect(sounds).toEqual([{ kind, x: visitor.x, z: visitor.z }]);
    }
  });
});
