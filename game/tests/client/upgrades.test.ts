import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, ATTACHMENT_IDS, HULL_TIERS } from '../../src/data/index.ts';
import { buildCanoeBuilderPanel } from '../../src/client/viewmodels/index.ts';
import { stepActions } from '../../src/client/viewmodels/questguide.ts';
import type { UpgradePreview } from '../../src/client/panels.ts';
import { adjustWork, prepareBuild } from '../../src/client/fieldwork.ts';
import { dispatch } from '../../src/sim/index.ts';
import { give, newGame, standOn } from '../support.ts';

describe('illustrated canoe upgrades', () => {
  const game = () => {
    const state = newGame();
    standOn(state, 'cabin_roofs');
    return state;
  };
  const open = (state: ReturnType<typeof game>, id: UpgradePreview['id'], view: UpgradePreview['view'] = 'on') =>
    buildCanoeBuilderPanel(state, 0, 'builder', undefined, undefined, undefined, { id, view }).upgrades!;

  it('covers every fitting exactly once and changes only the drawing while previewing', () => {
    const state = game();
    const before = structuredClone(state);
    const groups = open(state, 'firebox').groups;
    expect(groups.flatMap(g => g.ids).sort()).toEqual([...ATTACHMENT_IDS, 'hull-0', 'hull-1', 'hull-2', 'hull-3'].sort());
    for (const id of ATTACHMENT_IDS) {
      const book = open(state, id);
      expect(book.parts.filter(p => p.selected).map(p => p.id)).toEqual([id]);
      expect(open(state, id, 'bare').image).toBe('./upgrades/fit-' + id + '-bare.webp');
      expect(book.image).toBe('./upgrades/fit-' + id + '-on.webp');
      expect(open(state, id, 'part').image).toBe('./upgrades/' + id + '.webp');
      if (ATTACHMENTS[id].cosmetic) {
        expect(book.status).toBe('Locked');
        expect(book.pin).toBeNull();
      } else {
        expect(book.tools.map(tool => tool.itemId)).toEqual(ATTACHMENTS[id].tools);
        expect(book.build?.enabled).toBe(false);
      }
    }
    expect(state).toEqual(before);
  });

  it('previews the shore recipes and shows double hardware when Hot work is complete', () => {
    const state = game();
    const recipes = () => buildCanoeBuilderPanel(state, 0, 'camp').camp!.rows;
    expect(recipes().map(row => [row.station, row.outputs.length])).toEqual([
      ['fire', 8], ['bench', 5], ['smoker', 2], ['forge', 3], ['bed', 0],
    ]);
    const forge = () => recipes().find(row => row.station === 'forge')!;
    const hardware = () => forge().outputs.find(output => output.itemId === 'hardware')!;
    expect(forge().tip).toBe('Find Tink at the logging camp.');
    state.quests.tink_hot_work.offered = true;
    expect(forge().tip).toContain('Finish Hot work');
    expect(hardware().count).toBe(2);
    delete state.quests.tink_hot_work.offered;
    state.quests.tink_hot_work.status = 'completed';
    expect(forge().tip).toContain('Hot work completed');
    expect(hardware().count).toBe(4);
  });

  it('links the log to the next hull or the named fitting without changing the pin', () => {
    const state = game();
    for (const tier of [0, 1, 2]) {
      state.canoe.hullTier = tier;
      const actions = stepActions(state, 0, { tip: '', build: 'hull' });
      expect(actions[0].intent).toMatchObject({ command: { type: 'pin_build', piece: HULL_TIERS[tier + 1].id } });
      expect(actions[1].intent).toEqual({
        type: 'open_panel', panel: 'canoe_builder', upgrade: { id: 'hull-' + (tier + 1), view: 'on' },
      });
    }
    for (const build of ['mast_sail', 'rudder', 'outrigger_port', 'lantern_mast'] as const) {
      expect(stepActions(state, 0, { tip: '', build })[1].intent).toMatchObject({
        panel: 'canoe_builder', upgrade: { id: build, view: 'on' },
      });
    }
    expect(state.pinnedBuilds ?? []).toEqual([]);
  });

  it('lets the crew inspect future hulls but only buy the next one', () => {
    const state = game();
    expect(open(state, 'hull-0').modes.map(m => m.label)).toEqual(['Fitted']);
    expect(open(state, 'hull-3').build).toBeUndefined();
    expect(open(state, 'hull-3', 'bare').image).toBe('./upgrades/hull-2.webp');
    for (const { itemId, count } of HULL_TIERS[1].cost) give(state, itemId, count);
    const patch = open(state, 'hull-1');
    expect(patch.build?.enabled).toBe(true);
    expect(patch.build?.intent).toEqual({ type: 'prepare_build', kind: 'patch' });
    const repair = prepareBuild(state, 0, 'patch')!;
    for (let i = 0; i < repair.target; i++) adjustWork(repair, { type: 'work', move: 'next' });
    expect(repair.ready).toBe(true);
    expect(dispatch(state, repair.command).ok).toBe(true);
    expect(open(state, 'hull-1').status).toBe('Fitted');
    expect(open(state, 'hull-2').build?.enabled).toBe(false);
  });

  it('shows the same costs and command as the overview and unlocks the fire menu when fitted', () => {
    const state = game();
    state.canoe.hullTier = 2;
    for (const { itemId, count } of ATTACHMENTS.firebox.cost) give(state, itemId, count);
    expect(open(state, 'firebox').build?.enabled).toBe(false);
    give(state, 'hammer');
    const firebox = open(state, 'firebox');
    const row = buildCanoeBuilderPanel(state).attachments.find(r => r.id === 'firebox')!;
    expect([...firebox.materials, ...firebox.tools]).toEqual(row.costs);
    expect(firebox.pin).toEqual(row.pin);
    expect(firebox.build).toEqual(row.build);
    expect(firebox.build?.enabled).toBe(true);
    if (firebox.build?.intent.type !== 'command') throw Error('No firebox command');
    expect(dispatch(state, firebox.build.intent.command).ok).toBe(true);
    expect(open(state, 'firebox').status).toBe('Fitted');
    expect(buildCanoeBuilderPanel(state).tabs.map(tab => tab.tab)).toEqual(['builder', 'firebox']);
  });
});
