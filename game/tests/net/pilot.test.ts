import { describe, expect, it } from 'vitest';
import { buildNotebookPanel, foundNotes, newestNote, toastsForPlayer } from '../../src/client/viewmodels/index.ts';
import { BOTTLE_IDS, NOTE_ORDER } from '../../src/data/bottles.ts';
import { PILOT_PAGES } from '../../src/data/pilot.ts';
import type { PilotPage } from '../../src/data/pilot.ts';
import { readCommand } from '../../src/net/index.ts';
import { createAutosaver, createSaveStore, deserialize, serialize } from '../../src/save/index.ts';
import { DEFAULT_KEY_BINDINGS } from '../../src/settings/index.ts';
import { bodyBlocked, createGame, dispatch, drainEvents, hasFinish, terrainHeight } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { findInteractable } from '../../src/sim/interact.ts';
import { PILOT_SPOTS } from '../../src/sim/pilot.ts';
import { FakeStorage, standOn, teleportToNode } from '../support.ts';
import { createRig } from './rig.ts';

function beside(game: GameState, page: PilotPage, seat = 0, distance = 1.86) {
  const site = PILOT_SPOTS[page];
  const x = site.x + site.normalX * distance, z = site.z + site.normalZ * distance;
  const player = game.players[seat];
  player.mode = 'foot';
  player.islandId = site.islandId;
  player.position = { x, y: terrainHeight(x, z), z };
  return player;
}

const read = (page: PilotPage) => ({ type: 'read_pilot', page } as const);

describe('the two loose pages from Fishhook', () => {
  it.each(PILOT_PAGES)('allows %s first, with one crew reward, even across a save', first => {
    const second = first === 'pilot_log' ? 'pilot_tin' : 'pilot_log';
    let game = createGame(73);
    const autosave = createAutosaver(createSaveStore(new FakeStorage()), 0, 0);
    const keys = structuredClone(game.keyItems);
    const quests = structuredClone(game.quests);
    expect(foundNotes(game)).toEqual(['trip_plan']);
    for (const page of [first, second] as const) {
      standOn(game, PILOT_SPOTS[page].islandId);
      const p = beside(game, page);
      expect(bodyBlocked(p.position.x, p.position.z)).toBe(false);
      expect(findInteractable(game, p)).toMatchObject({ kind: 'pilot', command: read(page) });
      expect(dispatch(game, read(page)).ok).toBe(true);
      expect(dispatch(game, read(page)).ok).toBe(false);
      expect(findInteractable(game, p)?.kind).not.toBe('pilot');
      expect(game.keyItems).toEqual(keys);
      expect(game.quests).toEqual(quests);
      const events = drainEvents(game);
      expect(events.filter(e => e.type === 'pilot_read')).toHaveLength(1);
      expect(events.filter(e => e.type === 'finish_earned')).toHaveLength(page === 'pilot_tin' ? 1 : 0);
      expect(autosave.update(game, events, 0)).toBe(page === 'pilot_tin' ? 'paint' : 'note');
      const saved = deserialize(serialize(game, 1));
      if (!saved.ok) throw new Error(saved.reason);
      game = saved.state;
      expect(newestNote(game)).toBe(page);
      expect(hasFinish(game, 'pilot')).toBe(first === 'pilot_tin' || page === 'pilot_tin');
      expect(game.bottlesFound).toEqual([]);
    }
    const book = buildNotebookPanel(game, undefined, DEFAULT_KEY_BINDINGS);
    expect(book.page.id).toBe(second);
    expect(book.countText).toBe('0 of 27 jars');
    expect(book.index.filter(row => row.found).map(row => row.id)).toEqual(['trip_plan', ...PILOT_PAGES]);
    expect(book.index.filter(row => row.number).map(row => row.id)).toEqual(BOTTLE_IDS);
    expect(NOTE_ORDER).toHaveLength(29);
    game.bottlesFound.push('bottle_18');
    expect(newestNote(game)).toBe('bottle_18');
    expect(foundNotes(game)).toEqual(['trip_plan', ...PILOT_PAGES, 'bottle_18']);
  });

  it.each(PILOT_PAGES)('checks %s on the host, including side, range, seat and a forged page', page => {
    const game = createGame(41), site = PILOT_SPOTS[page];
    const command = read(page);
    for (const bad of [{ ...command, page: 'dads_line' }, { ...command, page: '__proto__' }, { ...command, finish: 'pilot' }]) {
      expect(readCommand(bad)).toBeNull();
    }
    expect(readCommand(command)).toEqual(command);
    for (const distance of [-1.9, 2.65, 32]) {
      beside(game, page, 0, distance);
      expect(dispatch(game, command)).toMatchObject({ ok: false, reason: 'nothing_in_reach' });
    }
    const p = beside(game, page);
    expect(dispatch(game, command, 5)).toMatchObject({ ok: false, reason: 'no_such_crewmate' });
    p.islandId = 'home_knoll';
    expect(dispatch(game, command).ok).toBe(false);
    p.islandId = site.islandId;
    p.mode = 'canoe';
    expect(dispatch(game, command).ok).toBe(false);
    p.mode = 'portage';
    expect(dispatch(game, command).ok).toBe(false);
    expect(game.flags[page]).toBeFalsy();
  });

  it('leaves the compass and engine within reach before and after the tin', () => {
    const game = createGame(4);
    standOn(game, 'plane_bay');
    for (const opened of [false, true]) {
      if (opened) {
        beside(game, 'pilot_tin');
        expect(dispatch(game, read('pilot_tin')).ok).toBe(true);
      }
      for (const id of ['plane_bay.pilot_compass', 'plane_bay.machinery.1']) {
        teleportToNode(game, id);
        expect(findInteractable(game, game.players[0])).toMatchObject({ kind: 'node', nodeId: id });
      }
    }
  });

  it('credits a simultaneous find once and gives a late arrival both pages', () => {
    const rig = createRig({ conditions: { delay: .07 } });
    const first = rig.join('Pat'), second = rig.join('Sam');
    rig.run(.9);
    for (const page of PILOT_PAGES) {
      for (const seat of [1, 2]) beside(rig.game, page, seat);
      rig.run(.35);
      first.link.sendCommand(read(page));
      second.link.sendCommand(read(page));
      rig.run(.6);
      expect(rig.settle()).toBe(true);
      const finds = first.events.filter(e => e.type === 'pilot_read' && e.page === page);
      expect(finds).toHaveLength(1);
      expect(toastsForPlayer(finds, rig.game, 0)).toHaveLength(1);
      expect(toastsForPlayer(finds, rig.game, finds[0].playerId!)).toHaveLength(0);
      expect(second.link.view()?.flags[page]).toBe(true);
    }
    expect(rig.hostEvents.filter(e => e.type === 'finish_earned' && e.finish === 'pilot')).toHaveLength(1);
    const third = rig.join('Jay');
    rig.run(.6);
    expect(rig.settle()).toBe(true);
    expect(foundNotes(third.link.view()!)).toEqual(['trip_plan', ...PILOT_PAGES]);
    expect(hasFinish(third.link.view()!, 'pilot')).toBe(true);
  });
});
