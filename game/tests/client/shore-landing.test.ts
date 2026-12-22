import { describe, expect, it } from 'vitest';
import { buildCanoeBuilderPanel } from '../../src/client/viewmodels/index.ts';
import { DEFAULT_KEY_BINDINGS } from '../../src/settings/index.ts';
import { CAMP_PACK_RANGE, dispatch, groundHeight, islandAt, selectCamp, unpackStep } from '../../src/sim/index.ts';
import { startAtPutIn } from '../../src/sim/putin.ts';
import { give, newGame, standOn, teleport } from '../support.ts';

describe('camp advice outside a named landing', () => {
  it('explains the empty plan on a return to the put-in and leaves both stations packed for the crossing', () => {
    const state = newGame(3);
    const player = state.players[0];
    state.discoveredIslands = ['home_knoll'];
    state.camp = [
      { owner: 0, station: 'bench', position: null, islandId: null, heading: .002, offset: { x: 0, z: 0 } },
      { owner: 0, station: 'fire', position: null, islandId: null, heading: -.401, offset: { x: 2.492, z: 1.366 } },
    ];
    const packed = structuredClone(state.camp);
    const position = { x: -348.687, y: 0, z: 1201.175 };
    Object.assign(state.canoe, { position, heading: -.571, beached: true });
    Object.assign(player, { position: { ...position }, heading: -.571 });
    expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
    const beach = player.position;
    const panel = (map = ['KeyM']) => buildCanoeBuilderPanel(state, 0, 'camp', { ...DEFAULT_KEY_BINDINGS, map }).camp!;
    for (const [x, z, heading] of [[beach.x, beach.z, -.571], [-344.916, 1183.726, .399], [-348.128, 1178.468, -.551]]) {
      player.position = { x, y: groundHeight(x, z), z };
      player.heading = heading;
      expect(player.position.y).toBeGreaterThan(0);
      expect(islandAt(x, z)).toBeNull();
      expect(unpackStep(state, player)).toBeNull();
      expect(selectCamp(state)).toMatchObject({ needsLanding: true, preview: [], packed: 2 });
      const view = panel();
      expect(view.actionNote).toMatch(/map \(M\).*named landing/i);
      expect(view.unpack.enabled).toBe(false);
      expect(view.marks).toEqual([]);
      for (const row of view.rows.filter(row => row.action)) {
        expect(row.status).toMatch(/named landing/);
        expect(row.action!.enabled).toBe(false);
      }
      expect(dispatch(state, { type: 'unpack_camp' })).toMatchObject({ ok: false, reason: 'no_shore_in_reach' });
    }
    expect(panel(['KeyN']).actionNote).toContain('(N)');
    expect(panel([]).actionNote).not.toMatch(/map|unbound/i);
    player.connected = false;
    expect(panel().actionNote).toMatch(/rejoin/i);
    player.connected = true;
    player.position = beach;
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
    expect(panel().actionNote).toMatch(/ashore/);
    expect(state.camp).toEqual(packed);
  });

  it('explains where to build before the crew has any names on the map', () => {
    const state = newGame();
    startAtPutIn(state);
    const panel = buildCanoeBuilderPanel(state, 0, 'camp').camp!;
    expect(panel.actionNote).toContain('place name');
    expect(panel.actionNote).not.toMatch(/map|First Fire|walk/i);
    expect(panel.rows.every(row => !row.action?.enabled && row.status.includes('named landing'))).toBe(true);
    expect(dispatch(state, { type: 'build_camp', station: 'fire' })).toMatchObject({ ok: false, reason: 'no_shore_in_reach' });
  });

  it('keeps recovery at 12 m and gives a verified walk back over the edge of First Fire', () => {
    const state = newGame();
    standOn(state, 'home_knoll');
    teleport(state, 'home_knoll', -259, 1295.82);
    const player = state.players[0];
    player.heading = 1.28;
    give(state, 'driftwood', 3);
    give(state, 'fiber', 2);
    expect(dispatch(state, { type: 'build_camp', station: 'bench' }).ok).toBe(true);
    const bench = state.camp[0].position!;
    function outside(distance: number) {
      const x = bench.x + distance, z = bench.z;
      player.position = { x, y: groundHeight(x, z), z };
      player.islandId = islandAt(x, z);
      expect(player.islandId).toBeNull();
      return buildCanoeBuilderPanel(state, 0, 'camp').camp!;
    }
    expect(outside(CAMP_PACK_RANGE + .01).pack.enabled).toBe(false);
    expect(outside(CAMP_PACK_RANGE).pack.enabled).toBe(true);
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    const nearby = outside(3);
    expect(unpackStep(state, player)).not.toBeNull();
    expect(nearby.actionNote).toMatch(/^Walk \d+ m /);
  });
});
