import { describe, expect, it } from 'vitest';
import { buildCanoeBuilderPanel } from '../../src/client/viewmodels/gamepanels.ts';
import { FINISH_IDS } from '../../src/data/finishes.ts';
import { readCommand } from '../../src/net/index.ts';
import { createAutosaver, createSaveStore, deserialize, serialize } from '../../src/save/index.ts';
import {
  BELL_PIER, BELL_POST, TOLLS, TOLL_INTERVAL, createGame, dispatch, drainEvents, hasFinish, returningLoon, selectCanoeStats,
} from '../../src/sim/index.ts';
import { noticeFinishes } from '../../src/sim/finishes.ts';
import { floatCanoeAt, standOn } from '../support.ts';
import { createRig } from './rig.ts';

describe('one finish for the canoe', () => {
  it('loads an old boat in Pines, and an unknown or unearned finish can never hide the hull', () => {
    const game = createGame(7);
    for (const finish of [undefined, 'paint', null, 'pilot', 0, '__proto__']) {
      const save = JSON.parse(serialize(game, 1));
      save.state.canoe.finish = finish;
      const loaded = deserialize(JSON.stringify(save));
      if (!loaded.ok) throw new Error(loaded.reason);
      expect(loaded.state.canoe.finish).toBeUndefined();
      expect(buildCanoeBuilderPanel(loaded.state, 0, 'paint').paint?.selected).toBe('pines');
      expect(FINISH_IDS.filter(id => hasFinish(loaded.state, id))).toEqual(['pines']);
    }
  });

  it('offers all four previews without changing the boat, forbids painting away from it or afloat', () => {
    const game = createGame(1);
    const command = { type: 'paint_canoe', finish: 'bell' } as const;
    expect(dispatch(game, command)).toMatchObject({ok:false, reason:'finish_locked'});
    for (const finish of FINISH_IDS) {
      const page = buildCanoeBuilderPanel(game, 0, 'paint', undefined, finish).paint!;
      expect(page.selected).toBe(finish);
      expect(page.apply.enabled).toBe(false);
      expect(game.canoe.finish).toBeUndefined();
    }
    game.flags.wren_heard = true;
    expect(dispatch(game, command)).toMatchObject({ok:false, reason:'canoe_not_beached'});
    standOn(game, 'home_knoll');
    expect(dispatch(game, command, 5)).toMatchObject({ok:false, reason:'no_such_crewmate'});
    game.players[0].position.x += 50;
    expect(dispatch(game, command)).toMatchObject({ok:false, reason:'not_at_canoe'});
    for (const wrong of [{...command,finish:'other'}, {...command,actor:1}, {...command,finish:3}]) expect(readCommand(wrong)).toBeNull();
  });

  it('witnesses a successful delivery, on the water or by the lodge, not a missed one', () => {
    const game = createGame(2);
    game.time = 18.5 * 60 + 59;
    const bird = returningLoon(game.time)!;
    noticeFinishes(game);
    expect(hasFinish(game, 'loon')).toBe(false);
    floatCanoeAt(game, bird.x - 4, bird.z);
    game.lodgeAlarms = [18.5 * 60 + 11];
    noticeFinishes(game);
    expect(hasFinish(game, 'loon')).toBe(false);
    game.lodgeAlarms = [];
    noticeFinishes(game);
    expect(hasFinish(game, 'loon')).toBe(true);
    noticeFinishes(game);
    expect(drainEvents(game).filter(e=>e.type === 'finish_earned')).toHaveLength(1);
    const walker = createGame(3);
    walker.time = 4 * 60 + 61;
    Object.assign(walker.players[0], {mode:'foot',position:{x:-526,y:1.8,z:637}});
    noticeFinishes(walker);
    expect(hasFinish(walker,'loon')).toBe(true);
  });

  it('the evening toll reaches the pier and post, once, and triggers a save even with the timer off', () => {
    for (const spot of [BELL_PIER, BELL_POST]) {
      const game = createGame(3);
      game.time = 21 * 60;
      noticeFinishes(game);
      floatCanoeAt(game,spot.x,spot.z);
      game.time = 7 * 60 + 1;
      noticeFinishes(game);
      expect(hasFinish(game,'bell')).toBe(false);
      game.time = 21 * 60 + (TOLLS - 1) * TOLL_INTERVAL;
      noticeFinishes(game);
      noticeFinishes(game);
      expect(hasFinish(game,'bell')).toBe(true);
      let written = '';
      const autosaver = createAutosaver(createSaveStore({
        setItem(_key,value) { written = value; }, getItem() { return null; }, removeItem() {},
      }), 0, 0);
      const events = drainEvents(game);
      expect(events.filter(e=>e.type==='finish_earned')).toHaveLength(1);
      expect(autosaver.update(game, events, 0)).toBe('paint');
      expect(JSON.parse(written).state.flags.wren_heard).toBe(true);
    }
  });

  it('takes a guest’s choice, with no changes to speed or storage, and keeps it on a rejoin without a sail', () => {
    const rig = createRig({ conditions: { delay: .07 } });
    const guest = rig.join('Sal');
    rig.run(.6);
    const game = rig.game;
    game.canoe.hullTier = 3;
    game.canoe.attachments = ['mast_sail', 'flag', 'canopy', 'cargo_rack'];
    game.canoe.cargo = [{ itemId:'plank', count:3 }];
    standOn(game,'home_knoll');
    game.flags.loon_seen = true;
    rig.run(.3);
    // The landing itself can add quest provisions to the rack.
    const cargo = structuredClone(game.canoe.cargo);
    expect(cargo).toContainEqual({ itemId:'plank', count:3 });
    const before = selectCanoeStats(game);
    guest.link.sendCommand({ type:'paint_canoe', finish:'loon' });
    rig.run(.6);
    expect(rig.settle()).toBe(true);
    expect(game.canoe.finish).toBe('loon');
    expect(guest.link.view()?.canoe.finish).toBe('loon');
    expect(game.canoe.cargo).toEqual(cargo);
    expect(selectCanoeStats(game)).toEqual(before);
    guest.link.close();
    rig.run(.2);
    game.canoe.attachments = game.canoe.attachments.filter(id=>id!=='mast_sail');
    const back = deserialize(serialize(game,100));
    if (!back.ok) throw new Error(back.reason);
    const other = createRig({game:back.state});
    const rejoin = other.join('Sal');
    other.run(.6);
    expect(other.settle()).toBe(true);
    expect(rejoin.link.view()?.canoe.finish).toBe('loon');
    expect(rejoin.link.view()?.canoe.attachments).not.toContain('mast_sail');
    expect(dispatch(other.game, {type:'paint_canoe',finish:'pines'}).ok).toBe(true);
    other.run(.3);
    expect(rejoin.link.view()?.canoe.finish).toBe('pines');
  });
});
