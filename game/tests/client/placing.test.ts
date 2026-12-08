/** Setting a camp thing down by the keys (wave B, `client/viewmodels/placing.ts`, `Session.startPlacing`). */
import { describe, expect, it } from 'vitest';
import { Session } from '../../src/client/session.ts';
import type { SessionSignal } from '../../src/client/session.ts';
import { buildHudModel, buildInventoryPanel } from '../../src/client/viewmodels/index.ts';
import { GHOST_AHEAD, TURN_STEP, ghostSpot, placingPrompt, takeUpCommand } from '../../src/client/viewmodels/placing.ts';
import { SET_DOWN_ASHORE } from '../../src/client/viewmodels/inventory.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';

const DEFAULT_SETTINGS = createDefaultSettings();
import { terrainHeight } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import type { PlaceableId } from '../../src/data/index.ts';
import { FakeStorage } from '../support.ts';
import { HOME, openGround } from '../ashore-support.ts';

function playing(): { session: Session; game: GameState; notices: () => string[] } {
  const session = new Session({ storage: new FakeStorage(), now: () => 1000, randomSeed: () => 7 });
  session.newGame(0);
  const signals: SessionSignal[] = [];
  session.subscribe((signal) => signals.push(signal));
  return { session, game: session.game!, notices: () => signals.flatMap((signal) => (signal.type === 'notice' ? [signal.text] : [])) };
}

const tap = (session: Session, key: string): void => {
  session.keyDown(key);
  session.keyUp(key);
};

/** The player on open ground, facing north, with the ghost of `kind` falling on the spot found. */
function facingOpenGround(game: GameState, kind: PlaceableId = 'workbench'): { x: number; z: number } {
  const spot = openGround(game, kind);
  const player = game.players[0];
  player.position = { x: spot.x, y: terrainHeight(spot.x, spot.z + GHOST_AHEAD), z: spot.z + GHOST_AHEAD };
  player.heading = 0;
  game.keyItems[kind] = 1;
  return spot;
}

describe('the ghost', () => {
  it('stands 2.2 m ahead of the player, the way they face', () => {
    const { game } = playing();
    const player = game.players[0];
    player.position = { x: 10, y: 0, z: 20 };
    player.heading = Math.PI / 2;
    const at = ghostSpot(player);
    expect(at.x).toBeCloseTo(10 + GHOST_AHEAD);
    expect(at.z).toBeCloseTo(20);
  });

  it('says the key that sets it down, or why not, with R to turn beside it', () => {
    const ok = placingPrompt({ kind: 'workbench', x: 0, z: 0, turn: 0, refusal: null }, DEFAULT_SETTINGS);
    expect(ok.mode).toBe('press');
    expect(ok.keyLabel).toBe('F');
    expect(ok.text).toContain('Set down the workbench');
    expect(ok.also).toEqual({ text: 'Turn', keyLabel: 'R' });
    const refused = placingPrompt({ kind: 'workbench', x: 0, z: 0, turn: 0, refusal: 'place_on_water' }, DEFAULT_SETTINGS);
    expect(refused.mode).toBe('blocked');
    expect(refused.keyLabel).toBe('');
    expect(refused.text).toContain('Not on the water');
  });
});

describe('placing by the keys', () => {
  it('Set down in the inventory starts it; R turns; F sets it down where the ghost stands', () => {
    const { session, game } = playing();
    const spot = facingOpenGround(game);
    session.handleIntent({ type: 'open_panel', panel: 'inventory' });
    const panel = buildInventoryPanel(game, 0, DEFAULT_SETTINGS.controls.keyBindings);
    const setDown = panel.keyItems.find((item) => item.itemId === 'workbench')!.buttons.find((button) => button.label === 'Set down')!;
    expect(setDown.enabled).toBe(true);
    session.handleIntent(setDown.intent);
    expect(session.isOpen('inventory')).toBe(false);
    expect(session.placing).toEqual({ kind: 'workbench', turn: 0 });
    const ghost = session.placingGhost!;
    expect(ghost.refusal).toBeNull();
    expect(ghost.x).toBeCloseTo(spot.x);
    expect(ghost.z).toBeCloseTo(spot.z);
    // The slip is the placing's own.
    const hud = buildHudModel(game, DEFAULT_SETTINGS, 0, 0, null, false, ghost);
    expect(hud.prompt?.text).toContain('Set down the workbench');

    tap(session, 'KeyR');
    expect(session.placing!.turn).toBeCloseTo(TURN_STEP);
    tap(session, 'KeyF');
    expect(session.placing).toBeNull();
    expect(game.placed).toHaveLength(1);
    expect(game.placed![0]).toMatchObject({ kind: 'workbench', islandId: HOME });
    expect(game.placed![0].x).toBeCloseTo(spot.x);
    expect(game.placed![0].turn).toBeCloseTo(TURN_STEP);
    expect(game.keyItems.workbench ?? 0).toBe(0);
  });

  it('Enter sets it down as F does', () => {
    const { session, game } = playing();
    facingOpenGround(game, 'firebox');
    session.startPlacing('firebox');
    tap(session, 'Enter');
    expect(game.placed?.map((thing) => thing.kind)).toEqual(['firebox']);
  });

  it('Esc puts it away: nothing set down, no pause menu', () => {
    const { session, game } = playing();
    facingOpenGround(game);
    session.startPlacing('workbench');
    tap(session, 'Escape');
    expect(session.placing).toBeNull();
    expect(session.isOpen('pause')).toBe(false);
    expect(game.placed ?? []).toHaveLength(0);
    expect(game.keyItems.workbench).toBe(1);
  });

  it('a refused spot says why and keeps the ghost for another try', () => {
    const { session, game, notices } = playing();
    facingOpenGround(game);
    // Facing the water from the landing: the ghost falls on the landing or the lake.
    const player = game.players[0];
    const canoe = game.canoe.position;
    player.position = { x: canoe.x + 3, y: terrainHeight(canoe.x + 3, canoe.z), z: canoe.z };
    player.heading = -Math.PI / 2;
    session.startPlacing('workbench');
    const ghost = session.placingGhost!;
    expect(ghost.refusal).not.toBeNull();
    tap(session, 'KeyF');
    expect(game.placed ?? []).toHaveLength(0);
    expect(session.placing).not.toBeNull();
    expect(notices().length).toBeGreaterThan(0);
  });

  it('ends by itself when the player boards', () => {
    const { session, game } = playing();
    facingOpenGround(game);
    session.startPlacing('workbench');
    game.players[0].mode = 'canoe';
    session.advance(1 / 60, 0);
    expect(session.placing).toBeNull();
  });

  it('Set down waits aboard, and says why', () => {
    const { game } = playing();
    game.keyItems.workbench = 1;
    game.players[0].mode = 'canoe';
    const panel = buildInventoryPanel(game, 0, DEFAULT_SETTINGS.controls.keyBindings);
    const setDown = panel.keyItems.find((item) => item.itemId === 'workbench')!.buttons.find((button) => button.label === 'Set down')!;
    expect(setDown.enabled).toBe(false);
    expect(setDown.note).toBe(SET_DOWN_ASHORE);
  });
});

describe('taking it up', () => {
  it('the portage key by a thing set down takes it up, and its slip says so', () => {
    const { session, game } = playing();
    facingOpenGround(game);
    session.startPlacing('workbench');
    tap(session, 'KeyF');
    expect(game.placed).toHaveLength(1);
    expect(takeUpCommand(game, 0)).toEqual({ type: 'pick_up_thing', placedId: game.placed![0].id });
    const hud = buildHudModel(game, DEFAULT_SETTINGS, 0, 0);
    const slips = [hud.prompt?.text, hud.prompt?.also?.text];
    expect(slips).toContain('Take up the workbench');
    tap(session, 'KeyH');
    expect(game.placed ?? []).toHaveLength(0);
    expect(game.keyItems.workbench).toBe(1);
  });
});

describe('walking up to a thing set down', () => {
  it('F at a workbench set down opens the crafting panel on its card', () => {
    const { session, game } = playing();
    facingOpenGround(game);
    session.startPlacing('workbench');
    tap(session, 'KeyF');
    tap(session, 'KeyF');
    expect(session.isOpen('crafting')).toBe(true);
    expect(session.panels.craftTab).toBe('bench');
  });

  it('F at a planter with a crop takes it into the pack', () => {
    const { session, game } = playing();
    facingOpenGround(game, 'planter');
    session.startPlacing('planter');
    expect(session.placingGhost!.refusal).toBeNull();
    tap(session, 'KeyF');
    const planter = game.placed!.find((thing) => thing.kind === 'planter')!;
    planter.store = [{ itemId: 'berries', count: 3 }];
    const before = game.players[0].backpack.filter((stack) => stack.itemId === 'berries').reduce((sum, stack) => sum + stack.count, 0);
    tap(session, 'KeyF');
    const after = game.players[0].backpack.filter((stack) => stack.itemId === 'berries').reduce((sum, stack) => sum + stack.count, 0);
    expect(after - before).toBe(3);
    expect(planter.store).toEqual([]);
  });
});
