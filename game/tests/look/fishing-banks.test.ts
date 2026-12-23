import { describe, expect, it } from 'vitest';
import { findFootPath } from '../../src/bot/navigation.ts';
import { NODES } from '../../src/data/index.ts';
import type { NodeDefinition } from '../../src/data/index.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { placeAt, placeLanding, shoreGap, walkable } from '../../src/sim/country.ts';
import { onBoardwalk } from '../../src/sim/dock.ts';
import { canWalk } from '../../src/sim/foot.ts';
import { findWildNode } from '../../src/sim/gathering.ts';
import { dispatch, selectInteractable, terrainHeight } from '../../src/sim/index.ts';
import { bodyBlocked, nodeYaw } from '../../src/sim/solids.ts';
import { reelCatch } from '../fishing-support.ts';
import { countIn, give, newGame, standOn } from '../support.ts';

const banks = NODES.filter((node) => node.typeId === 'fishing_spot');

function atRod(node: NodeDefinition, side: number, forward: number) {
  const yaw = nodeYaw(node.id), c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    x: node.position.x + side * c - forward * s,
    z: node.position.z - side * s - forward * c,
  };
}

describe('bank fishing', () => {
  it.each(banks)('keeps the stakes on dry land and the float over water at $id', (node) => {
    const { x, z } = node.position;
    const shore = placeLanding(node.islandId).shore;
    expect(Math.hypot(x - shore.x, z - shore.z)).toBeGreaterThan(7);
    expect(onBoardwalk(x, z, 2)).toBe(false);
    expect(walkable(x, z)).toBe(true);
    expect(terrainHeight(x, z)).toBeGreaterThan(.2);
    expect(nearGroundAt(x, z)).toBeGreaterThan(.1);
    for (const [side, forward] of [[-.6, -.3], [.6, -.3], [-.2, .7], [.15, .8]]) {
      const p = atRod(node, side, forward);
      expect(Math.min(terrainHeight(p.x, p.z), nearGroundAt(p.x, p.z))).toBeGreaterThan(0);
    }
    // Check the actual float centre against both the rules and the drawn triangles.
    const float = atRod(node, .57, 2.628);
    expect(shoreGap(float.x, float.z)).toBeLessThan(0);
    expect(terrainHeight(float.x, float.z)).toBeLessThan(-.05);
    expect(nearGroundAt(float.x, float.z)).toBeLessThan(-.05);
  });

  it.each(banks)('can fish from a clear dry approach behind $id', (node) => {
    const state = newGame();
    standOn(state, node.islandId);
    give(state, 'fishing_rod');
    const player = state.players[0];
    player.selectedTool = 'fishing_rod';
    const start = atRod(node, 0, -2.4);
    expect(findFootPath(node.islandId, placeLanding(node.islandId).shore, start)).not.toBeNull();
    for (const back of [2.4, 2, 1.6]) {
      const { x, z } = atRod(node, 0, -back);
      expect(placeAt(x, z)).toBe(node.islandId);
      expect(walkable(x, z) && !bodyBlocked(x, z)).toBe(true);
      expect(Math.min(terrainHeight(x, z), nearGroundAt(x, z))).toBeGreaterThan(.2);
      if (back < 2.4) expect(canWalk(player.position.x, player.position.z, x, z)).toBe(true);
      player.position = { x, z, y: terrainHeight(x, z) };
    }
    expect(selectInteractable(state)).toMatchObject({ kind: 'node', nodeId: node.id, available: true });
    const before = countIn(player.backpack, 'raw_fish');
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect(countIn(player.backpack, 'raw_fish')).toBe(before);
    expect(player.fishing?.phase).toBe('ready');
    reelCatch(state);
    expect(player.fishing?.phase).toBe('caught');
    expect(countIn(player.backpack, 'raw_fish')).toBe(before + 3);
    expect(state.nodes[node.id].readyAt[0]).toBeGreaterThan(state.time);
  });

  it('keeps existing saves tied to the same wild trees and stones', () => {
    // First affected resource on each island if the rejection circles follow the rods.
    for (const [id, x, z] of [
      ['the_boathouse.scatter.7', -15.388193, 579.818437],
      ['heron_marsh.scatter.2', -616.976337, 639.346756],
      ['pylon_line.scatter.41', -458.605533, 194.518689],
      ['otter_rock.scatter.4', 14.967912, -392.445572],
      ['quarry_face.scatter.49', -168.078041, -307.592612],
    ] as const) {
      const spot = findWildNode(id)!.definition.position;
      expect(spot.x, id).toBeCloseTo(x, 5);
      expect(spot.z, id).toBeCloseTo(z, 5);
    }
  });
});
