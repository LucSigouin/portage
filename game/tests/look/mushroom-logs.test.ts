import { Group, Matrix4, Mesh, Raycaster, Vector3 } from 'three';
import type { InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { findFootPath } from '../../src/bot/navigation.ts';
import { ISLANDS, ISLANDS_BY_ID, NODES, NODES_BY_ID, spotPosition } from '../../src/data/index.ts';
import { closeNode, floraDetail } from '../../src/look/close-art.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { nodeGeometry } from '../../src/look/nodes.ts';
import { floraFor } from '../../src/look/presets.ts';
import { finePropLibrary, instancedMesh } from '../../src/look/props.ts';
import { placeLanding, walkable } from '../../src/sim/country.ts';
import { canWalk } from '../../src/sim/foot.ts';
import { trailDistance } from '../../src/sim/footways.ts';
import { bodyBlocked, dispatch, nodeSolids, nodeYaw, selectInteractable, terrainHeight } from '../../src/sim/index.ts';
import { keepOutCircles, scatterIsland } from '../../src/sim/scatter.ts';
import { countIn, newGame, standOn, teleport } from '../support.ts';

const logs = NODES.filter(n => n.typeId === 'mushroom_log');

// Probe the actual underside of the timber along its length. The far drawing
// uses the same timber for both states, hiding the caps after picking.
const supports = [closeNode('mushroom_log', false), closeNode('mushroom_log', true), nodeGeometry('mushroom_log')].map(geometry => {
  const mesh = new Mesh(geometry);
  return [-.77, -.5, -.25, 0, .25, .5, .77].map(u => {
    const ray = new Raycaster(new Vector3(u, -1, 0), new Vector3(0, 1, 0));
    return { u, bottom: ray.intersectObject(mesh)[0]?.point.y ?? Infinity };
  });
});

describe('mushroom logs', () => {
  it.each(logs)('beds both ends of $id and keeps the whole drawing clear of cliffs', node => {
    const { x, z } = node.position;
    const y = terrainHeight(x, z), c = Math.cos(nodeYaw(node.id)), s = Math.sin(nodeYaw(node.id));
    for (const drawing of supports) {
      for (const { u, bottom } of drawing) {
        const contact = y + bottom - nearGroundAt(x + u * c, z - u * s);
        expect(contact).toBeLessThan(.01);
        expect(contact).toBeGreaterThan(-.24);
      }
    }
    // Include the grass and the low caps on the side. A centre sample can
    // miss a steep face, particularly where a switchback changes direction.
    for (let u = -1; u <= 1; u += .25) {
      for (let v = -.5; v <= .5; v += .25) {
        const a = x + u * c + v * s, b = z - u * s + v * c;
        expect(Math.abs(terrainHeight(a, b) - y)).toBeLessThan(.18);
        expect(Math.abs(nearGroundAt(a, b) - y)).toBeLessThan(.18);
      }
    }
    for (const p of nodeSolids(node)) expect(trailDistance(node.islandId, p.x, p.z) - p.radius).toBeGreaterThan(3);
  });

  it.each(logs)('has a dry, reversible approach and a working Pick at $id', node => {
    const { islandId, position: { x, z } } = node;
    const state = newGame();
    standOn(state, islandId);
    const { shore } = placeLanding(islandId);
    const accessible = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8).some(angle => {
      const at = (r: number) => ({ x: x + r * Math.cos(angle), z: z + r * Math.sin(angle) });
      const start = at(2.5), pick = at(1.7);
      for (const p of [start, at(2.1), pick]) {
        if (bodyBlocked(p.x, p.z) || !walkable(p.x, p.z)) return false;
        if (Math.min(terrainHeight(p.x, p.z), nearGroundAt(p.x, p.z)) < .3) return false;
      }
      if (!canWalk(start.x, start.z, pick.x, pick.z) || !canWalk(pick.x, pick.z, start.x, start.z)) return false;
      teleport(state, islandId, pick.x, pick.z);
      const action = selectInteractable(state);
      return action?.kind === 'node' && action.nodeId === node.id && action.available && findFootPath(islandId, shore, start) !== null;
    });
    expect(accessible).toBe(true);
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect([2, 3]).toContain(countIn(state.players[0].backpack, 'mushroom'));
    expect(state.nodes[node.id].readyAt[0]).toBeGreaterThan(state.time);
  });

  it('keeps the old rejection circles for saved wild resources on both ridges', () => {
    expect(logs).toHaveLength(12);
    for (const [id, along, across] of [['fire_tower_ridge', -.7, -.15], ['dads_lean_to', .35, .35]] as const) {
      const island = ISLANDS_BY_ID[id];
      const circles = keepOutCircles(island);
      const moved = NODES_BY_ID[`${id}.mushroom_log.1`];
      expect(circles).toContainEqual({ ...spotPosition(island, { along, across }), radius: 2.4 });
      expect(circles).not.toContainEqual({ ...moved.position, radius: 2.4 });
    }
  });
});

describe('moss patches on wild stones and scrub', () => {
  function instanceAt(batches: InstancedMesh[], site: { x: number; z: number }) {
    const matrix = new Matrix4();
    for (const mesh of batches) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        if (Math.hypot(matrix.elements[12] - site.x, matrix.elements[14] - site.z) < .001) return { mesh, matrix };
      }
    }
    throw new Error(`Missing instance at ${site.x}, ${site.z}`);
  }

  it.each(['boulder', 'scrub'] as const)('keeps every %s and roots its close drawing only on gentle ground', kind => {
    // The four stems on the small stone in art/floor.js are decorative.
    const roots = kind === 'scrub' ? [[0, 0, 0]] : [
      [.226, .014, -.104], [.406, .014, .136], [-.01, .014, .196], [-.231, .014, .242],
    ];
    const point = new Vector3();
    let plain = 0, detailed = 0;
    for (const island of ISLANDS) {
      const scatter = scatterIsland(island, floraFor(island));
      for (const variant of kind === 'scrub' ? [0, 1] : [0]) {
        const sites = scatter.filter(p => p.kind === kind && p.variant === variant);
        if (!sites.length) continue;
        const base = instancedMesh(finePropLibrary()[kind][variant], sites, 1);
        const group = new Group().add(base);
        const drawing = floraDetail(base, kind, variant)!;
        const batches = group.children as InstancedMesh[];
        for (const site of sites) {
          drawing.update(new Vector3(site.x, site.y + 1, site.z));
          expect(batches.reduce((sum, mesh) => sum + mesh.count, 0)).toBe(sites.length);
          const { mesh, matrix } = instanceAt(batches, site);
          if (mesh === base) {
            plain++;
            expect(matrix.elements[13]).toBeCloseTo(nearGroundAt(site.x, site.z), 3);
            continue;
          }
          detailed++;
          for (const [x, y, z] of roots) {
            point.set(x, y, z).applyMatrix4(matrix);
            const ground = nearGroundAt(point.x, point.z);
            expect(ground).toBeGreaterThan(0);
            expect(point.y - ground).toBeLessThan(.005);
            expect(point.y - ground).toBeGreaterThan(-.08);
          }
        }
      }
    }
    expect(plain).toBeGreaterThan(0);
    expect(detailed).toBeGreaterThan(0);
  });
});
