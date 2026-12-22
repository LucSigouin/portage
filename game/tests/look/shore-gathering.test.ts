import { describe, expect, it } from 'vitest';
import { findFootPath } from '../../src/bot/navigation.ts';
import { NODES, TUNING } from '../../src/data/index.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { placeAt, placeLanding, shoreGap, walkable } from '../../src/sim/country.ts';
import { onBoardwalk } from '../../src/sim/dock.ts';
import { canWalk } from '../../src/sim/foot.ts';
import { findWildNode } from '../../src/sim/gathering.ts';
import { approachTo } from '../../src/sim/solids.ts';
import { bearingVector, bodyBlocked, dispatch, selectInteractable, terrainHeight } from '../../src/sim/index.ts';
import { countIn, newGame, standOn } from '../support.ts';

const reeds = NODES.filter((node) => node.typeId === 'cattail_stand');
const boats = NODES.filter((node) => node.typeId === 'boat_wreck');
// The first drift pile on each bank. The flooded flats at Boom Bay do
// not support a dry stack and the two piles there remain in the woods.
const logs = NODES.filter((node) => node.typeId === 'driftwood_pile' && node.id.endsWith('.1') && node.islandId !== 'boom_bay');
const directions = Array.from({ length: 24 }, (_, i) => bearingVector(i * Math.PI / 12));

describe('gathering on the shore', () => {
  it('keeps the whole usable bank on its island, including the far side of a rod or wreck', () => {
    for (const node of NODES.filter(n => n.reach === 'foot')) {
      const { x, z } = node.position;
      const reach = TUNING.foot.nodeRange + approachTo(x, z).depth;
      for (const d of directions) {
        for (const r of [reach * .5, reach - .01]) {
          const a = x + d.x * r, b = z + d.z * r;
          if (terrainHeight(a, b) < 0 || !walkable(a, b) || bodyBlocked(a, b)) continue;
          if (placeAt(a, b) !== node.islandId) throw new Error(`${node.id} loses its prompt at ${a},${b}`);
        }
      }
    }
  });

  it('puts a stand on each side of First Fire, outside the landing and close enough for both pulls', () => {
    const { shore, bearing } = placeLanding('home_knoll');
    const forward = bearingVector(bearing);
    const sides = reeds.filter((node) => node.islandId === 'home_knoll').map(({ position }) => {
      const x = position.x - shore.x, z = position.z - shore.z;
      const distance = Math.hypot(x, z);
      expect(distance).toBeGreaterThanOrEqual(9);
      expect(distance).toBeLessThanOrEqual(16);
      const side = x * forward.z - z * forward.x;
      expect(Math.abs(side)).toBeGreaterThan(8);
      return Math.sign(side);
    });
    expect(sides.sort()).toEqual([-1, 1]);
  });

  it.each([...reeds, ...boats, ...logs])('has real water nearby and a dry way to use $id', (node) => {
    const { x, z } = node.position;
    const reed = node.typeId === 'cattail_stand';
    const drift = node.typeId === 'driftwood_pile';
    const reach = reed ? 2.5 : drift ? 13 : 5;
    expect(shoreGap(x, z)).toBeGreaterThanOrEqual(reed ? .3 : 2);
    expect(shoreGap(x, z)).toBeLessThanOrEqual(reach);
    expect(onBoardwalk(x, z, 2)).toBe(false);
    expect(Math.min(terrainHeight(x, z), nearGroundAt(x, z))).toBeGreaterThan(reed ? .2 : .3);
    if (reed) expect(terrainHeight(x, z)).toBeLessThan(.45);
    // Check the outside of the clump or hull, where the slope can meet the water.
    const radius = reed ? .7 : drift ? 1.25 : 2;
    for (const d of directions) {
      const a = x + d.x * radius, b = z + d.z * radius;
      expect(Math.min(terrainHeight(a, b), nearGroundAt(a, b))).toBeGreaterThan(0);
    }
    // The shoreline field is interpolated. Check the lake bed itself too.
    expect(directions.some((d) => {
      const a = x + d.x * reach, b = z + d.z * reach;
      return terrainHeight(a, b) < 0 && nearGroundAt(a, b) < 0;
    })).toBe(true);

    const state = newGame();
    standOn(state, node.islandId);
    const player = state.players[0];
    const { shore } = placeLanding(node.islandId);
    if (drift) {
      const distance = Math.hypot(x - shore.x, z - shore.z);
      expect(distance).toBeGreaterThan(6);
      expect(distance).toBeLessThan(node.islandId === 'home_knoll' ? 12 : 22);
    }
    // Approach from open ground, including the last steps within arm's reach.
    const accessible = directions.some((d) => {
      const steps = [2.4, 2, 1.6].map((r) => ({ x: x + d.x * r, z: z + d.z * r }));
      for (const [i, p] of steps.entries()) {
        if (placeAt(p.x, p.z) !== node.islandId || !walkable(p.x, p.z) || bodyBlocked(p.x, p.z)) return false;
        if (Math.min(terrainHeight(p.x, p.z), nearGroundAt(p.x, p.z)) <= .3) return false;
        if (i && !canWalk(steps[i - 1].x, steps[i - 1].z, p.x, p.z)) return false;
      }
      player.position = { ...steps[2], y: terrainHeight(steps[2].x, steps[2].z) };
      const action = selectInteractable(state);
      return action?.kind === 'node' && action.nodeId === node.id && action.available
        && findFootPath(node.islandId, shore, steps[0]) !== null;
    });
    expect(accessible).toBe(true);
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    if (drift) {
      expect(countIn(player.backpack, 'driftwood')).toBeGreaterThanOrEqual(3);
    } else if (reed) {
      expect(countIn(player.backpack, 'fiber')).toBeGreaterThanOrEqual(3);
      expect(countIn(player.backpack, 'cattail_root')).toBeGreaterThanOrEqual(1);
    } else {
      expect(countIn(player.backpack, 'scrap_metal')).toBeGreaterThanOrEqual(1);
      expect(countIn(player.backpack, 'rope')).toBeGreaterThanOrEqual(1);
      expect(countIn(player.backpack, 'nails')).toBeGreaterThanOrEqual(2);
    }
  });

  it('preserves the saved birch and boulder IDs when gathering spots move', () => {
    expect(reeds).toHaveLength(17);
    expect(boats).toHaveLength(4);
    expect(logs).toHaveLength(19);
    // Sample the first displaced resource on each affected island if the
    // clearings follow these nodes and change the seeded rejection sequence.
    for (const [id, x, z] of [
      ['home_knoll.scatter.1', -300.724752, 1354.048418],
      ['cabin_roofs.scatter.45', -149.255439, 809.195297],
      ['orchard_hill.scatter.96', 493.347555, 533.249724],
      ['the_boathouse.scatter.44', 15.783521, 627.233432],
      ['heron_marsh.scatter.65', -487.288143, 615.483275],
      ['steeple_rock.scatter.64', -360.386182, 415.335147],
      ['fogbound.scatter.31', -144.747275, -1038.391613],
    ] as const) {
      const spot = findWildNode(id)!.definition.position;
      expect(spot.x, id).toBeCloseTo(x, 5);
      expect(spot.z, id).toBeCloseTo(z, 5);
    }
  });
});
