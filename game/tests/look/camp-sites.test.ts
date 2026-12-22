import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { FrameInfo } from '../../src/client/contracts.ts';
import { buildCanoeBuilderPanel } from '../../src/client/viewmodels/index.ts';
import { CAMP_COSTS, CAMP_PACK_RANGE, CAMP_RADIUS, CAMP_STATIONS } from '../../src/data/camp.ts';
import { CAMP_ART } from '../../src/look/camp-pieces.ts';
import { CENTRE, RIM, TILES } from '../../src/look/camp-chalk.ts';
import { CampSites, campSites } from '../../src/look/camp-sites.ts';
import { CampView } from '../../src/look/camp.ts';
import { Builder } from '../../src/look/b2/geo.js';
import { ISLAND_BUDGET } from '../../src/look/budget.ts';
import { landingSites, plannedSites } from '../../src/sim/camp.ts';
import { addPlayer, bearingVector, dispatch, islandLanding, landingBerth, selectCamp, terrainHeight } from '../../src/sim/index.ts';
import { floatCanoeAt, newGame, run } from '../support.ts';

const frame: FrameInfo = {
  frameSeconds: 0, elapsedSeconds: 0, simulatedSeconds: 0, paused: true,
  shoreCampOpen: true, panelOpen: true, hints: false, trackedQuestTarget: null,
};

function landed() {
  const state = newGame();
  const { x, z, heading } = landingBerth('cabin_roofs', 0);
  const player = state.players[0];
  state.canoe.position = { x, y: 0, z };
  player.position = { ...state.canoe.position };
  state.canoe.heading = player.heading = heading;
  expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
  return state;
}

function mixedPack() {
  const state = landed();
  for (const station of CAMP_STATIONS) {
    state.canoe.cargo = structuredClone(CAMP_COSTS[station]);
    expect(dispatch(state, { type: 'build_camp', station }).ok).toBe(true);
  }
  state.camp[2].heading += Math.PI - .31;
  expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
  return state;
}

// Reconstruct the direction of the red tip (+v on the rim) from the
// actual texture coordinates, without running a renderer.
function front(mesh: CampSites['mesh'], slot: number): THREE.Vector3 {
  const { position, uv, tile } = mesh.geometry.attributes;
  const stride = position.count / CAMP_STATIONS.length, start = stride * slot;
  const result = new THREE.Vector3();
  for (let i = start; i < start + stride; i++) {
    if (tile.getX(i) !== 0) continue;
    const dx = position.getX(i) - position.getX(start), dz = position.getZ(i) - position.getZ(start);
    result.x += dx * uv.getY(i);
    result.z += dz * uv.getY(i);
  }
  return result.normalize();
}

describe('the field sketches of portable stations', () => {
  it('shows the inland plan as the canoe approaches Pointer Landing, including mixed turns and a refit', () => {
    const state = newGame(3), player = state.players[0];
    const island = 'the_boathouse';
    const { shore, bearing } = islandLanding(island);
    const forward = bearingVector(bearing);
    const coast = { ...frame, panelOpen: false, shoreCampOpen: false, hints: true };
    const view = new CampSites();
    state.canoe.hullTier = 1;
    state.quests.ribs_and_rails.status = 'active';
    floatCanoeAt(state, shore.x - forward.x * 86, shore.z - forward.z * 86, bearing);
    view.sync(state, player, coast);
    expect(view.mesh.visible).toBe(false);
    expect(view.marker).toBeNull();
    run(state, { paddle: 1 }, 2);
    const [bench] = landingSites(state, player, island);
    expect(bench).toMatchObject({ station: 'bench', heading: bearing });
    expect(campSites(state, player, coast)).toStrictEqual([{ x: bench.x, z: bench.z }]);
    expect(campSites(state, player, { ...coast, hints: false })).toEqual([]);
    expect(campSites(state, player, { ...coast, panelOpen: true })).toEqual([]);

    // This landing preserves the mixed turns of the original four workshops.
    // A fifth piece can force a refit even without the deliberately bad offset.
    state.camp = mixedPack().camp.filter(p => p.station !== 'bed');
    for (const refit of [false, true]) {
      if (refit) state.camp[2].offset!.x += 20;
      // At Pointer the first trial spot, two metres inland, has room.
      const ashore = structuredClone(state);
      const x = shore.x + forward.x * 2, z = shore.z + forward.z * 2;
      ashore.players[0] = { ...player, mode: 'foot', islandId: island, heading: bearing,
        position: { x, y: terrainHeight(x, z), z } };
      const preview = selectCamp(ashore).preview;
      expect(preview).toHaveLength(4);
      expect(landingSites(state, player, island)).toStrictEqual(preview.map(p => ({
        ...p.position, station: p.station, heading: p.heading,
      })));
      expect(campSites(state, player, coast)).toStrictEqual(preview.map(p => p.position));
      view.sync(state, player, coast);
      expect(view.marker).toStrictEqual(preview[0].position);
      const { tile } = view.mesh.geometry.attributes;
      for (const [i, piece] of preview.entries()) {
        expect(TILES[tile.getX(i * tile.count / CAMP_STATIONS.length)]).toBe(piece.station);
        expect(front(view.mesh, i).x).toBeCloseTo(-Math.sin(piece.heading), 4);
        expect(front(view.mesh, i).z).toBeCloseTo(Math.cos(piece.heading), 4);
      }
      const alignment = front(view.mesh, 0).dot(front(view.mesh, 2));
      if (refit) expect(alignment).toBeCloseTo(1, 5);
      else expect(alignment).toBeLessThan(-.9);
    }
    view.mesh.geometry.dispose();
  });

  it('puts five distinct centres and front points over one indexed, upward-facing ground mesh', () => {
    const state = mixedPack(), player = state.players[0];
    const view = new CampSites();
    const { geometry } = view.mesh;
    const plan = selectCamp(state);
    expect(plan.preview).toHaveLength(CAMP_STATIONS.length);
    const open = { ...frame, campFootprints: plannedSites(plan) };
    view.sync(state, player, open);
    const { position, tile, uv } = geometry.attributes;
    const stride = position.count / CAMP_STATIONS.length;
    expect(geometry.groups).toHaveLength(0);
    expect(geometry.drawRange.count / 3).toBeLessThanOrEqual(ISLAND_BUDGET.ringTriangles);
    for (let i = 0; i < geometry.index!.count; i += 3) {
      const a = geometry.index!.getX(i), b = geometry.index!.getX(i + 1), c = geometry.index!.getX(i + 2);
      expect(tile.getX(a)).toBe(tile.getX(b));
      expect(tile.getX(b)).toBe(tile.getX(c));
      const cross = (position.getZ(b) - position.getZ(a)) * (position.getX(c) - position.getX(a))
        - (position.getX(b) - position.getX(a)) * (position.getZ(c) - position.getZ(a));
      expect(cross).toBeGreaterThan(0);
    }
    for (const [slot, p] of plan.preview.entries()) {
      const start = slot * stride;
      expect(TILES[tile.getX(start)]).toBe(p.station);
      expect(Math.hypot(uv.getX(start), uv.getY(start))).toBe(0);
      let inner = Infinity, outer = 0;
      for (let i = start; i < start + stride; i++) {
        const radius = Math.hypot(position.getX(i) - p.position.x, position.getZ(i) - p.position.z);
        const ring = tile.getX(i) === 0;
        expect(radius).toBeCloseTo(Math.hypot(uv.getX(i), uv.getY(i)) * (ring ? RIM : CENTRE), 3);
        if (ring) {
          inner = Math.min(inner, radius);
          outer = Math.max(outer, radius);
        }
      }
      expect(inner).toBeLessThan(CAMP_RADIUS);
      expect(outer).toBeGreaterThan(CAMP_RADIUS);
      expect(RIM * 70 / 96).toBeCloseTo(CAMP_RADIUS);
    }
    const version = geometry.getAttribute('uv') as THREE.BufferAttribute;
    const before = version.version;
    view.sync(state, player, open);
    expect(version.version).toBe(before);
    state.camp[2].heading += .5;
    // A frame owns its chalk and camera points together, even if the pack
    // has since turned. The following frame carries the new heading.
    view.sync(state, player, open);
    expect(version.version).toBe(before);
    const turned = plannedSites(selectCamp(state));
    expect(turned[2].heading).not.toBe(open.campFootprints[2].heading);
    expect(turned[2]).toMatchObject({ ...plan.preview[2].position, station: 'smoker' });
    view.sync(state, player, { ...frame, campFootprints: turned });
    expect(version.version).toBeGreaterThan(before);
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(true);
    const placed = new CampView();
    placed.sync(state, null, 1);
    for (const [slot, piece] of state.camp.entries()) {
      const station = placed.group.getObjectByName('camp:' + piece.station)!;
      const workingSide = new THREE.Vector3(0, 0, 1).applyQuaternion(station.quaternion);
      workingSide.y = 0;
      expect(front(view.mesh, slot).dot(workingSide.normalize())).toBeCloseTo(1, 5);
    }
    expect(front(view.mesh, 0).dot(front(view.mesh, 2))).toBeLessThan(-.9);
    view.sync(state, player, { ...frame, campFootprints: [] });
    expect(view.mesh.visible).toBe(false);
    placed.dispose();
    geometry.dispose();
  });

  it('uses the working side of the smoker, where the fish hang', () => {
    const b = new Builder(2901);
    CAMP_ART.smoker(b);
    const geometry = b.geometry();
    const { position, aColor } = geometry.attributes;
    const salmon = new THREE.Color('#e6975e');
    let fish = 0;
    for (let i = 0; i < position.count; i++) {
      const colour = new THREE.Color().fromBufferAttribute(aColor as THREE.BufferAttribute, i);
      if (Math.abs(colour.r - salmon.r) + Math.abs(colour.g - salmon.g) + Math.abs(colour.b - salmon.b) > .07) continue;
      expect(position.getZ(i)).toBeGreaterThan(.18);
      fish++;
    }
    expect(fish).toBeGreaterThan(20);
    geometry.dispose();
  });

  it('follows the refit when the packed shape will not fit and never leaks a partial layout', () => {
    const state = mixedPack(), player = state.players[0];
    state.camp[2].offset!.x += 20;
    const view = new CampSites();
    view.sync(state, player, { ...frame, campFootprints: plannedSites(selectCamp(state)) });
    expect(view.mesh.visible).toBe(true);
    expect(front(view.mesh, 0).dot(front(view.mesh, 2))).toBeCloseTo(1, 5);
    player.mode = 'canoe';
    view.sync(state, player, { ...frame, campFootprints: plannedSites(selectCamp(state)) });
    expect(view.mesh.visible).toBe(false);
    expect(view.mesh.geometry.drawRange.count).toBe(0);
    view.mesh.geometry.dispose();
  });

  it('changes the emblem at the same point as different build options become available', () => {
    const state = landed(), player = state.players[0];
    const view = new CampSites();
    const { geometry } = view.mesh;
    // No station chosen. The plan marks an open site with a plus.
    view.sync(state, player, frame);
    expect(TILES[geometry.attributes.tile.getX(0)]).toBe('site');
    for (const station of ['bench', 'smoker', 'forge', 'fire'] as const) {
      state.canoe.cargo = structuredClone(CAMP_COSTS[station]);
      view.sync(state, player, frame);
      expect(TILES[geometry.attributes.tile.getX(0)]).toBe(station);
    }
    geometry.dispose();
  });

  it('matches the panel plan and the local pack order, including a guest and a mixed heading', () => {
    const state = mixedPack(), player = state.players[0];
    state.camp.reverse();
    const guest = addPlayer(state)!;
    state.camp.unshift({ owner: guest.id, station: 'smoker', position: null, islandId: null, heading: 0 });
    const plan = selectCamp(state);
    const camp = buildCanoeBuilderPanel(state, player.id, 'camp').camp!;
    expect(camp.unpack.enabled).toBe(true);
    expect(camp.marks).toHaveLength(CAMP_STATIONS.length);
    const view = new CampSites();
    view.sync(state, player, { ...frame, campFootprints: plannedSites(plan) });
    const { position, tile } = view.mesh.geometry.attributes;
    for (const [slot, piece] of plan.preview.entries()) {
      const i = slot * position.count / CAMP_STATIONS.length;
      const mark = camp.marks[slot];
      expect(mark.planned).toBe(true);
      expect(mark.station).toBe(TILES[tile.getX(i)]);
      const x = mark.x * CAMP_PACK_RANGE, z = mark.y * CAMP_PACK_RANGE;
      const c = Math.cos(player.heading), s = Math.sin(player.heading);
      expect(player.position.x + x * c - z * s).toBeCloseTo(position.getX(i), 3);
      expect(player.position.z + x * s + z * c).toBeCloseTo(position.getZ(i), 3);
      expect(front(view.mesh, slot).z).toBeCloseTo(Math.cos(piece.heading), 4);
      expect(front(view.mesh, slot).x).toBeCloseTo(-Math.sin(piece.heading), 4);
    }
    view.mesh.geometry.dispose();
  });
});
