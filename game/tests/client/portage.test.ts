/**
 * The portage on the screen (stage 6c): the key (H by default), the prompt's words for each case, the line while
 * carrying, and How to Play. The rules are in `tests/portage.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { InputController } from '../../src/client/input.ts';
import type { InputSnapshot } from '../../src/client/input.ts';
import { buildHudModel } from '../../src/client/viewmodels/hud.ts';
import { buildHowToPlayPanel } from '../../src/client/viewmodels/menus.ts';
import {
  PORTAGE_HOLD_TEXT, PORTAGE_LET_GO_TEXT, PORTAGE_LIFT_TEXT, PORTAGE_SET_DOWN_TEXT,
} from '../../src/client/viewmodels/portage.ts';
import { COUNTRY } from '../../src/data/country.ts';
import type { LakePortage } from '../../src/data/lakes.ts';
import { ACTION_CONTEXT, createDefaultSettings, actionForKey } from '../../src/settings/index.ts';
import { dispatch, drainEvents, portageCommand, terrainHeight } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { newGame } from '../support.ts';

const P1 = COUNTRY.links.find((link): link is LakePortage => link.kind === 'portage')!;

function atTrailHead(crew = 1): GameState {
  const game = newGame(7, { crew });
  const [first, second] = [P1.path[0]!, P1.path[1]!];
  const heading = Math.atan2(second.x - first.x, -(second.z - first.z));
  Object.assign(game.canoe, { position: { x: first.x, y: terrainHeight(first.x, first.z), z: first.z }, heading, speed: 0, beached: true });
  game.players.forEach((player, index) => {
    const x = first.x + Math.cos(heading) * (0.8 + 0.6 * index);
    const z = first.z + Math.sin(heading) * (0.8 + 0.6 * index);
    Object.assign(player, { mode: 'foot', seat: null, position: { x, y: terrainHeight(x, z), z }, heading });
  });
  drainEvents(game);
  return game;
}

const settings = createDefaultSettings();
const prompt = (game: GameState, playerId = 0) => buildHudModel(game, settings, 0, playerId).prompt;

describe('the portage key', () => {
  it('is H on foot by default, and H is no other action\'s', () => {
    expect(settings.controls.keyBindings.portage).toEqual(['KeyH']);
    expect(ACTION_CONTEXT.portage).toBe('foot');
    expect(actionForKey(settings.controls.keyBindings, 'KeyH', 'foot')).toBe('portage');
    expect(actionForKey(settings.controls.keyBindings, 'KeyH', 'canoe')).toBeNull();
  });

  it('sends what the snapshot says it would do, and nothing when it would do nothing', () => {
    const input = new InputController({ keyBindings: settings.controls.keyBindings, mouseSensitivity: 1, invertY: false });
    const base: InputSnapshot = { mode: 'foot', interactable: null, sailRaised: false, tools: [], selectedTool: null };
    expect(input.keyDown('KeyH', false, { ...base, portage: { type: 'portage_lift' } })).toEqual([{ type: 'command', command: { type: 'portage_lift' } }]);
    input.keyUp('KeyH');
    expect(input.keyDown('KeyH', false, { ...base, portage: null })).toEqual([]);
  });
});

describe('the portage on the prompt', () => {
  it('by a beached canoe: boarding on F, and carrying on H beside it on the same slip', () => {
    const game = atTrailHead();
    expect(portageCommand(game, 0)).toEqual({ type: 'portage_lift' });
    expect(prompt(game)).toMatchObject({ text: 'Board the canoe', keyLabel: 'F', also: { text: PORTAGE_LIFT_TEXT, keyLabel: 'H' } });
  });

  it('under it: the leader sets it down, a second carrier lets go, a walker by it takes hold', () => {
    const game = atTrailHead(3);
    dispatch(game, { type: 'portage_lift' }, 0);
    expect(prompt(game, 0)).toEqual({ text: PORTAGE_SET_DOWN_TEXT, keyLabel: 'H', mode: 'press' });
    expect(prompt(game, 1)).toEqual({ text: PORTAGE_HOLD_TEXT, keyLabel: 'H', mode: 'press' });
    dispatch(game, { type: 'portage_lift' }, 1);
    expect(prompt(game, 1)).toEqual({ text: PORTAGE_LET_GO_TEXT, keyLabel: 'H', mode: 'press' });
    expect(buildHudModel(game, settings, 0, 0).canoeLines).toEqual([{ text: 'Carrying the canoe, 2 under it', tone: 'info' }]);
    expect(buildHudModel(game, settings, 0, 1).canoeLines).toEqual([{ text: 'Holding the canoe, 2 under it', tone: 'info' }]);
    expect(buildHudModel(game, settings, 0, 2).canoeLines).toEqual([]);
  });

  it('afloat, or with someone in it, there is no carrying on the slip', () => {
    const afloat = atTrailHead();
    afloat.canoe.beached = false;
    expect(prompt(afloat)?.also).toBeUndefined();
    const aboard = atTrailHead(2);
    Object.assign(aboard.players[1]!, { mode: 'canoe', seat: 0 });
    expect(prompt(aboard, 0)?.also).toBeUndefined();
  });

  it('How to Play says it, with the key as bound', () => {
    const onFoot = buildHowToPlayPanel(settings).sections.find((section) => section.heading === 'On foot')!;
    expect(onFoot.controls).toContainEqual({ label: 'Carry the beached canoe over land, set it down. Others take hold to go faster', keys: 'H' });
  });
});
