import { describe, expect, it } from 'vitest';
import { findFootPath } from '../../src/bot/navigation.ts';
import { ISLANDS_BY_ID, NODES, NODES_BY_ID, TUNING, spotPosition } from '../../src/data/index.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { placeAt, placeLanding, walkable } from '../../src/sim/country.ts';
import { canWalk } from '../../src/sim/foot.ts';
import { footway, onWay } from '../../src/sim/footways.ts';
import { bodyBlocked, dispatch, selectInteractable, terrainHeight } from '../../src/sim/index.ts';
import { CAMP_CLEARING, keepOutCircles } from '../../src/sim/scatter.ts';
import { newGame, standOn, teleport } from '../support.ts';

const jars = NODES.filter((node) => node.typeId === 'message_bottle');
const tower = ISLANDS_BY_ID.fire_tower_ridge;
const jar = NODES_BY_ID['fire_tower_ridge.bottle'];
const path = footway(tower);

describe('Tom’s jars', () => {
  it.each(jars)('leaves $bottleId on dry ground with room to walk around it', (node) => {
    const { x, z } = node.position;
    expect(placeAt(x, z)).toBe(node.islandId);
    expect(walkable(x, z)).toBe(true);
    expect(bodyBlocked(x, z, 1)).toBe(false);
    expect(findFootPath(node.islandId, placeLanding(node.islandId).shore, node.position)).not.toBeNull();

    // The jar stands at the rules height. The hillside is drawn with coarser triangles.
    const y = terrainHeight(x, z);
    const ground = nearGroundAt(x, z);
    expect(Math.min(y, ground)).toBeGreaterThan(.3);
    expect(Math.abs(y - ground)).toBeLessThan(.15);
    for (let i = 0; i < 16; i++) {
      const a = x + Math.cos(i * Math.PI / 8), b = z + Math.sin(i * Math.PI / 8);
      expect(Math.abs(terrainHeight(a, b) - y)).toBeLessThan(.3);
      expect(Math.abs(nearGroundAt(a, b) - ground)).toBeLessThan(.3);
      // A walker can descend a cliff they cannot climb back up.
      expect(canWalk(x, z, a, b) && canWalk(a, b, x, z)).toBe(true);
    }
  });

  it('sets the base of jar 19 level with the Tower campfire', () => {
    const { x, z } = jar.position;
    const fire = terrainHeight(path.end.x, path.end.z);
    // Check the footprint of the glass too. A point on the lip can match the crest.
    for (let i = 0; i < 8; i++) {
      const a = x + .2 * Math.cos(i * Math.PI / 4), b = z + .2 * Math.sin(i * Math.PI / 4);
      expect(Math.abs(terrainHeight(a, b) - fire)).toBeLessThan(.05);
      expect(Math.abs(nearGroundAt(a, b) - fire)).toBeLessThan(.05);
    }
  });

  it('offers jar 19 for two metres along the centre of the trail before the fire', () => {
    const { x, z } = jar.position;
    const state = newGame();
    standOn(state, tower.id);
    for (const remaining of [6, 5.5, 5, 4.5, 4]) {
      const p = onWay(path, path.trackLength - remaining);
      expect(bodyBlocked(p.x, p.z)).toBe(false);
      expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(TUNING.foot.nodeRange);
      teleport(state, tower.id, p.x, p.z);
      expect(selectInteractable(state)).toMatchObject({ kind: 'node', nodeId: jar.id, available: true });
    }
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect(state.bottlesFound).toContain('bottle_19');
  });

  it('keeps both Tower jar clearings inside the fire clearing so wild IDs stay stable', () => {
    const old = spotPosition(tower, { along: -.66, across: -.01 });
    const circles = keepOutCircles(tower);
    expect(circles).toContainEqual({ ...path.end, radius: CAMP_CLEARING });
    const circle = circles.find((c) => c.x === jar.position.x && c.z === jar.position.z)!;
    for (const { x, z } of [old, jar.position]) {
      expect(Math.hypot(x - path.end.x, z - path.end.z) + circle.radius).toBeLessThan(CAMP_CLEARING);
    }
  });
});
