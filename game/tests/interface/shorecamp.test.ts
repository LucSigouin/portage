import { describe, expect, it } from 'vitest';
import { buildCanoeBuilderPanel } from '../../src/client/viewmodels/index.ts';
import { CAMP_COSTS, CAMP_NAMES, CAMP_PACK_RANGE, CAMP_STATIONS } from '../../src/data/camp.ts';
import { collectIntents, collectText } from '../../src/interface/dom.ts';
import type { ViewNode } from '../../src/interface/dom.ts';
import { STATION_KIND_ICON } from '../../src/interface/stationicons.ts';
import { panelView } from '../../src/interface/views.ts';
import { plannedSites } from '../../src/sim/camp.ts';
import { dispatch, landingBerth, selectCamp } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { newGame } from '../support.ts';

function shore(id: 'cabin_roofs' | 'fire_tower_ridge' = 'cabin_roofs') {
  const state = newGame(3);
  const { x, z, heading } = landingBerth(id, 0);
  state.canoe.position = { x, y: 0, z };
  state.players[0].position = { ...state.canoe.position };
  state.canoe.heading = state.players[0].heading = heading;
  expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
  return state;
}

function sheet(state: GameState) {
  const panel = buildCanoeBuilderPanel(state, 0, 'camp');
  const nodes = panelView({ ...panel, title: 'Shore camp',
    close: { label: 'Close', intent: { type: 'close_panel' }, enabled: true, note: null } });
  const all = (list: ViewNode[]): ViewNode[] => list.flatMap(n => [n, ...all(n.children)]);
  const find = (name: string) => all(nodes).filter(n => n.classes.split(' ').includes(name));
  return { camp: panel.camp!, nodes, find };
}

describe('Shore camp field plan', () => {
  it('offers the portable bed as a sleep action without an empty recipe menu', () => {
    const state = shore();
    state.canoe.cargo = structuredClone(CAMP_COSTS.bed);
    expect(dispatch(state, { type: 'build_camp', station: 'bed' }).ok).toBe(true);
    const before = buildCanoeBuilderPanel(state, 0, 'camp');
    expect(before.sleep).toMatchObject({ label: 'Sleep', enabled: false });
    expect(before.camp?.rows.find(row => row.station === 'bed')).toMatchObject({ recipes: null, outputs: [] });
    state.time = 21 * 60;
    const { nodes } = sheet(state);
    expect(collectText(nodes)).not.toContain('View 0 recipes');
    expect(collectIntents(nodes)).toContainEqual({ type: 'command', command: { type: 'sleep' } });
  });

  it('names, points and turns each packed station just as it will be set down, then keeps those fronts', () => {
    const state = shore();
    for (const station of ['bench', 'smoker', 'fire', 'forge', 'bed'] as const) {
      state.canoe.cargo = structuredClone(CAMP_COSTS[station]);
      expect(dispatch(state, { type: 'build_camp', station }).ok).toBe(true);
    }
    state.camp[1].heading += Math.PI;
    state.camp[2].heading -= Math.PI / 2;
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    const plan = selectCamp(state);
    expect(plan.preview).toHaveLength(CAMP_STATIONS.length);
    const sites = plannedSites(plan);
    expect(sites).toEqual(plan.preview.map(p => ({ ...p.position, station: p.station, heading: p.heading })));
    for (const planned of [true, false]) {
      const { camp, find, nodes } = sheet(state);
      const buttons = find('iw-camp-spot');
      expect(buttons).toHaveLength(CAMP_STATIONS.length);
      expect(find('iw-camp-front')).toHaveLength(CAMP_STATIONS.length);
      expect(find('iw-see-camp')[0].tag).toBe('button');
      expect(collectIntents(nodes)).toContainEqual((planned ? camp.unpack : camp.pack).intent);
      for (const [i, mark] of camp.marks.entries()) {
        const p = plan.preview.find(s => s.station === mark.station)!;
        const label = CAMP_NAMES[p.station];
        expect(mark.planned).toBe(planned);
        expect(mark.turn).toBeCloseTo(p.heading - state.players[0].heading);
        expect(buttons[i].tag).toBe('button');
        expect(buttons[i].attributes).toMatchObject({ type: 'button', title: label });
        expect(buttons[i].attributes.tabindex).toBeUndefined();
        expect(buttons[i].attributes.disabled).toBeUndefined();
        expect(buttons[i].attributes['aria-label']).toContain(planned ? 'Planned' : 'Set up');
        expect(buttons[i].attributes['aria-label']).toContain(label);
        expect(buttons[i].attributes['aria-label']).toContain(mark.where);
        expect(buttons[i].attributes['aria-label']).toContain('Front faces ' + mark.front);
        expect(buttons[i].children[0].html).toBe(STATION_KIND_ICON[p.station]);
        expect(find('iw-camp-front')[i].attributes.style).toBe('transform:rotate(' + mark.turn + 'rad)');
        expect(collectText([find('iw-camp-detail')[i]])).toContain(label);
      }
      const smoker = camp.marks.find(m => m.station === 'smoker')!;
      const bench = camp.marks.find(m => m.station === 'bench')!;
      expect(Math.cos(smoker.turn - bench.turn)).toBeCloseTo(-1);
      if (planned) expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(true);
    }
  });

  it('keeps positions at true scale and separates the drawings for clustered placed stations at the boundary', () => {
    const state = shore(), player = state.players[0];
    const points = [[0, -12], [2.35, -11.7], [-2.35, -11.7], [0, -9.6], [2.35, -9.3]];
    state.camp = CAMP_STATIONS.map((station, i) => ({
      owner: 0, islandId: 'cabin_roofs', heading: 0, station,
      position: { x: player.position.x + points[i][0], z: player.position.z + points[i][1] },
    }));
    for (const heading of [0, Math.PI / 2, -Math.PI / 4]) {
      player.heading = heading;
      const { camp, find } = sheet(state);
      expect(camp.marks).toHaveLength(CAMP_STATIONS.length);
      expect(find('iw-camp-lead')).toHaveLength(CAMP_STATIONS.length);
      expect(find('iw-camp-lead').map(dot => dot.attributes.title)).toEqual(camp.marks.map(mark => mark.label));
      expect(camp.reach).toContain('12 m');
      const fire = camp.marks[0];
      expect(fire.x).toBeCloseTo(-Math.sin(heading));
      expect(fire.y).toBeCloseTo(-Math.cos(heading));
      expect(fire.where).toBe('12 m N');
      expect(fire.front).toBe('S');
      if (heading === Math.PI / 2) {
        expect(camp.facing).toBe('Facing E');
        expect(camp.sides).toEqual({ left: 'N', right: 'S', back: 'W' });
        expect(fire.turn).toBeCloseTo(-Math.PI / 2);
        expect(find('iw-camp-lead')[0].attributes.style).toContain('left:0.00%;top:50.00%');
      }
      for (const [i, m] of camp.marks.entries()) {
        expect(Math.hypot(m.x, m.y) * CAMP_PACK_RANGE).toBeCloseTo(Math.hypot(...points[i]));
        expect(Math.hypot(m.badgeX, m.badgeY)).toBeLessThanOrEqual(.78);
        expect(Math.hypot(m.badgeX, m.badgeY)).toBeGreaterThanOrEqual(.28);
        for (const other of camp.marks.slice(i + 1)) {
          expect(Math.hypot(m.badgeX - other.badgeX, m.badgeY - other.badgeY)).toBeGreaterThanOrEqual(.46);
          const current = Math.hypot(m.x - m.badgeX, m.y - m.badgeY)
            + Math.hypot(other.x - other.badgeX, other.y - other.badgeY);
          const swapped = Math.hypot(m.x - other.badgeX, m.y - other.badgeY)
            + Math.hypot(other.x - m.badgeX, other.y - m.badgeY);
          expect(current).toBeLessThanOrEqual(swapped + .0001);
        }
      }
    }
    state.camp[0].position!.z -= .01;
    expect(sheet(state).camp.marks.map(m => m.station)).not.toContain('fire');
  });

  it('uses the same shared or single build symbol as the world and keeps Unpack blocked on a tight beach', () => {
    const state = shore();
    expect(sheet(state).find('iw-camp-spot')[0].attributes.title).toBe('Next build');
    state.canoe.cargo = structuredClone(CAMP_COSTS.smoker);
    const { camp, find } = sheet(state);
    expect(plannedSites(selectCamp(state))[0].station).toBe('smoker');
    expect(camp.marks[0]).toMatchObject({ station: 'smoker', turn: 0, planned: true });
    expect(find('iw-camp-spot')[0].attributes.title).toBe('Smoker');
    const tower = shore('fire_tower_ridge');
    tower.camp = CAMP_STATIONS.map(station => ({ station, heading: 0, position: null, islandId: null, owner: 0 }));
    const blocked = sheet(tower);
    expect(blocked.camp.unpack.enabled).toBe(false);
    expect(blocked.find('iw-camp-spot')).toHaveLength(0);
    expect(blocked.find('iw-camp-front')).toHaveLength(0);
    expect(blocked.find('iw-camp-plan')[0].attributes['aria-description']).not.toContain('Focus a symbol');
    expect(collectText(blocked.nodes)).toContain(blocked.camp.actionNote);
  });
});
