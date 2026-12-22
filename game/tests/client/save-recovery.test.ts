import { describe, expect, it } from 'vitest';
import { stageLastAct } from '../../src/client/debug/lastactstage.ts';
import { Session } from '../../src/client/session.ts';
import { createLoopbackPair } from '../../src/net/index.ts';
import { createSaveStore } from '../../src/save/index.ts';
import { FakeStorage } from '../support.ts';

function start() {
  const storage = new FakeStorage();
  const session = new Session({ storage });
  session.newGame(0);
  session.game!.canoe.waterLevel = 0;
  session.keyDown('Escape');
  session.handleIntent({ type: 'quit_to_lobby' });
  storage.failWrites = true;
  session.handleIntent({ type: 'answer_confirm', accepted: true });
  return { storage, session };
}

describe('a failed save on the way to the lobby', () => {
  it('leaves the live crew together on refusal and saves away seats on a successful retry', () => {
    const storage = new FakeStorage();
    const host = new Session({ storage });
    const guest = new Session({ storage: new FakeStorage() });
    const pair = createLoopbackPair();
    host.onShare = link => link.accept(pair.host);
    host.newGame(0);
    guest.joinGame(pair.guest, { name: 'Sam', key: 'sam-0123456789' });
    for (let i = 0; i < 60; ++i) {
      pair.advance(1 / 60);
      host.advance(1 / 60, 0);
      guest.advance(1 / 60, 0);
    }
    expect(host.crewed).toBe(true);
    storage.failWrites = true;
    expect(host.quitToLobby()).toBe(false);
    expect(host.host).not.toBeNull();
    expect(host.crewed).toBe(true);
    storage.failWrites = false;
    host.handleIntent({ type: 'answer_confirm', accepted: true });
    const kept = createSaveStore(storage).load(0);
    expect(kept.ok && kept.state.players.map(p => p.connected)).toEqual([true, false]);
    expect(host.host).toBeNull();
  });

  it('keeps the live game and can retry twice without losing it', () => {
    const { session, storage } = start();
    expect(session.panels.stack).toEqual(['pause', 'confirm']);
    expect(session.game?.canoe.waterLevel).toBe(0);
    session.handleIntent({ type: 'answer_confirm', accepted: true });
    expect(session.screen).toBe('game');
    storage.failWrites = false;
    session.handleIntent({ type: 'answer_confirm', accepted: true });
    expect(session.screen).toBe('lobby');
    const again = new Session({ storage });
    expect(again.continueGame()).toBe(true);
    expect(again.game!.canoe.waterLevel).toBe(0);
  });

  it('cancels to pause, ignores stale discard requests and only discards on an explicit choice', () => {
    const { session, storage } = start();
    session.keyDown('Escape');
    expect(session.panels.stack).toEqual(['pause']);
    session.handleIntent({ type: 'quit_without_saving' });
    expect(session.screen).toBe('game');
    session.handleIntent({ type: 'quit_to_lobby' });
    session.handleIntent({ type: 'answer_confirm', accepted: true });
    storage.failWrites = false;
    session.handleIntent({ type: 'quit_without_saving' });
    expect(session.screen).toBe('lobby');
    expect(session.continueGame()).toBe(true);
    expect(session.game!.canoe.waterLevel).toBeGreaterThan(0);
  });
});

describe('exporting a temporary save', () => {
  it('uses the current game, only imports into an empty slot and checks again after the file picker', () => {
    const { session } = start();
    const text = session.exportSave()!;
    const storage = new FakeStorage();
    const importing = new Session({ storage });
    importing.handleIntent({ type: 'open_panel', panel: 'save_slots' });
    importing.importSave(0, 'bad data');
    expect(importing.latestSlot()).toBeNull();
    storage.failWrites = true;
    importing.importSave(0, text);
    expect(importing.latestSlot()).toBeNull();
    storage.failWrites = false;
    const otherTab = new Session({ storage });
    otherTab.newGame(0);
    importing.importSave(0, text);
    const first = createSaveStore(storage).load(0);
    expect(first.ok && first.state.canoe.waterLevel).toBeGreaterThan(0);
    importing.importSave(1, text);
    expect(importing.loadGame(1)).toBe(true);
    expect(importing.game?.canoe.waterLevel).toBe(0);
    importing.importSave(2, text);
    expect(importing.slotSummaries()[2].empty).toBe(true);
  });
});

describe('the ending survives a reload', () => {
  function load(storage: FakeStorage) {
    const session = new Session({ storage });
    expect(session.loadGame(0)).toBe(true);
    return session;
  }

  it.each([42, 45, 50, 53])('restores the timer at %i s and shows one ending, including after saving on the card', seconds => {
    const storage = new FakeStorage();
    const { state } = stageLastAct('plane', 3);
    expect(createSaveStore(storage).save(0, state!)).toBe(true);
    const before = load(storage);
    const elapsed = (s: Session) => s.game!.time - s.game!.beaconLitAt!;
    for (let i = 0; i < 900 && elapsed(before) < seconds; ++i) before.advance(1 / 60, 0);
    expect(elapsed(before)).toBeCloseTo(seconds, 1);
    before.pageClosing();
    const after = load(storage);
    for (let i = 0; i < 900 && !after.paused; ++i) after.advance(1 / 60, 0);
    expect(after.panels.stack).toEqual(['credits']);
    expect(elapsed(after)).toBeCloseTo(54, 1);
    after.pageClosing();
    const onCard = load(storage);
    onCard.advance(1 / 60, 0);
    expect(onCard.panels.stack).toEqual(['credits']);
    onCard.keyDown('Escape');
    expect(onCard.panels.stack).toEqual([]);
    const free = load(storage);
    for (let i = 0; i < 90; ++i) free.advance(1 / 60, 0);
    expect(free.panels.stack).toEqual([]);
  });

  it('leaves an older free-play save past the ending alone', () => {
    const storage = new FakeStorage();
    const { state } = stageLastAct('ending', 3);
    expect(createSaveStore(storage).save(0, state!)).toBe(true);
    const session = load(storage);
    session.advance(1 / 60, 0);
    expect(session.panels.stack).toEqual([]);
  });
});
