import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { COUNTRY } from '../../src/data/country.ts';
import { onRoad } from '../../src/data/road.ts';
import { fallsBlock } from '../../src/data/falls.ts';
import { PUT_IN } from '../../src/data/putin.ts';
import * as sprays from '../../src/look/art/sprays.ts';
import { ISLAND_BUDGET } from '../../src/look/budget.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { acrossWay, alongWay, CLEARINGS } from '../../src/look/world/clearings.ts';
import { bankPlot, JUNIPER_ROWS, Understory } from '../../src/look/world/understory.ts';
import { onBoardwalk } from '../../src/sim/dock.ts';
import { trailDistance } from '../../src/sim/lakes.ts';
import { inTroutPond } from '../../src/sim/marsh.ts';

it('frames each landing while keeping routes, structures, pickups and camp circles open', () => {
  for (const path of CLEARINGS) {
    const { from, id } = path;
    let count = 0, saplings = 0, stoneCount = 0;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const { plants, stones } = bankPlot(Math.floor(from.x / 20) + i, Math.floor(from.z / 20) + j);
      for (const p of [...plants, ...stones]) {
        const { x, z } = p;
        if (Math.hypot(x - from.x, z - from.z) > 45) continue;
        const room = 'radius' in p ? p.radius : .66 * p.width;
        const along = alongWay(path, x, z);
        const lane = Math.hypot(acrossWay(path, x, z), Math.max(0, -along, along - path.length));
        if (lane < 1.84 + room || Math.hypot(x - from.x, z - from.z) < 4.4 + room ||
          trailDistance(COUNTRY, x, z) < 2.6 + room || onBoardwalk(x, z, room) ||
          onRoad(x, z, room) || fallsBlock(x, z, room) || inTroutPond(x, z) ||
          Math.hypot(x - PUT_IN.edge.x, z - PUT_IN.edge.z) < 13 ||
          path.gaps.some(g => Math.hypot(x - g.x, z - g.z) < g.radius + room) ||
          nearGroundAt(x, z) !== p.y || p.y < -.18) {
          throw new Error(`Obstructed or ungrounded at ${id} (${x}, ${z})`);
        }
        count++;
        if ('radius' in p) stoneCount++;
        else if (p.sapling) saplings++;
      }
    }
    expect(count, id).toBeGreaterThan(20);
    if (path.habitat === 'bare') {
      expect(saplings, id).toBe(0);
      expect(stoneCount, id).toBeGreaterThan(0);
    } else if (path.habitat === 'marsh') {
      expect(stoneCount, id).toBe(0);
    } else if (path.habitat === 'knoll') expect(saplings, id).toBeGreaterThan(0);
  }
});

it('also dresses ordinary shores far from landings and repeats exactly on return', () => {
  for (const [x, z] of [[-482, 1210], [472, 891], [-378, 610], [426, -265], [108, -640], [-426, -870]]) {
    expect(CLEARINGS.every(p => Math.hypot(x - p.from.x, z - p.from.z) > 150)).toBe(true);
    const banks = () => Array.from({ length: 9 }, (_, i) =>
      bankPlot(Math.floor(x / 20) + i % 3 - 1, Math.floor(z / 20) + Math.floor(i / 3) - 1));
    const first = banks();
    expect(first.flatMap(b => b.plants).length, `${x}, ${z}`).toBeGreaterThan(0);
    expect(banks()).toEqual(first);
  }
});

it('packs complete stone meshes and saplings into the ground drawing at both detail levels', () => {
  const height = (sprays.BARK / 4 + 1) * 256;
  const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height } as HTMLCanvasElement));
  const ground = new Understory(false);
  const { mesh } = ground;
  try {
    const ink = mesh.geometry.getAttribute('aInst');
    for (const light of [true, false]) {
      let stoneCount = 0, trees = 0;
      for (const { from } of CLEARINGS) {
        ground.update(from, [], light);
        expect(mesh.count).toBeLessThanOrEqual(ISLAND_BUDGET.roots);
        for (let i = 0; i < mesh.count; i++) {
          if (ink.getW(i) === 0 && mesh.geometry.getAttribute('aCompanion').getX(i) > (light ? 51 : 84)) trees++;
          if (ink.getW(i) < 2) continue;
          // The same mesh carries juniper fans, fruit and the woody
          // fork after the three stone rows. Reject any partial plant.
          if (ink.getW(i) === 5) {
            const tint = ink.getZ(i);
            for (let j = 0; j < JUNIPER_ROWS; j++) {
              if (i + j >= mesh.count || ink.getW(i + j) !== 5 + j || ink.getX(i + j) !== sprays.SPRAY.juniper ||
                  ink.getZ(i + j) !== tint) throw new Error('Incomplete juniper');
            }
            i += JUNIPER_ROWS - 1;
            continue;
          }
          if (i + 2 >= mesh.count || ink.getW(i) !== 2 || ink.getW(i + 1) !== 3 || ink.getW(i + 2) !== 4)
            throw new Error('Incomplete granite shelf');
          stoneCount++;
          i += 2;
        }
      }
      expect(stoneCount).toBeGreaterThan(0);
      expect(trees).toBeGreaterThan(0);
    }
  } finally {
    ground.dispose();
    atlas.mockRestore();
  }
});
