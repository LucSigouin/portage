import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../src/storagekeys.ts';
import { carrySlot } from '../src/client/carrystore.ts';
import { FEEDBACK_DRAFT_SLOT } from '../src/client/feedback.ts';
import { CAST_PICK_SLOT } from '../src/client/viewmodels/cast.ts';
import { PROTOCOL_VERSION, answerVersion, isOtherVersion, readClientMessage, readHostMessage } from '../src/net/messages.ts';
import { SAVE_KEY_PREFIX, SAVE_VERSION } from '../src/save/index.ts';
import { STATE_VERSION } from '../src/sim/index.ts';
import { SETTINGS_KEY } from '../src/settings/index.ts';

const sources = import.meta.glob('../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Every name the live game has ever used in browser storage. A change here strands every player's saves and settings. */
const LIVE_KEYS = {
  probe: 'portage.probe',
  settings: 'portage.settings',
  savePrefix: 'portage.save.',
  feedbackDraft: 'portage.feedback.draft',
  crewName: 'portage.crew.name',
  crewSeats: 'portage.crew.seats',
  castPick: 'portage.cast.pick',
  crewCarryPrefix: 'portage.crew.carry.',
  crewKeyPrefix: 'portage.crew.key.',
  tabRoomPrefix: 'portage.crew.',
};

describe('the names the game keeps in browser storage', () => {
  it('are every one as it has always been', () => {
    expect(STORAGE_KEYS).toEqual(LIVE_KEYS);
    expect(SETTINGS_KEY).toBe('portage.settings');
    expect(SAVE_KEY_PREFIX).toBe('portage.save.');
    expect(FEEDBACK_DRAFT_SLOT).toBe('portage.feedback.draft');
    expect(CAST_PICK_SLOT).toBe('portage.cast.pick');
    expect(carrySlot('Ada')).toBe('portage.crew.carry.Ada');
  });

  it('go with the save, state and co-op versions they were last proven with (cut 2 of 2026-12-07; wave B moved them to 15 and 9)', () => {
    // Before that date a one-off check outside the repo (`scratch/revamp/cut1/tools/names.test.ts`) held these together.
    expect({ keys: STORAGE_KEYS, PROTOCOL_VERSION, SAVE_VERSION, STATE_VERSION }).toEqual({ keys: LIVE_KEYS, PROTOCOL_VERSION: 15, SAVE_VERSION: 9, STATE_VERSION: 9 });
  });

  it('are written nowhere but storagekeys.ts', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100);
    for (const [path, source] of Object.entries(sources)) {
      if (path.endsWith('/src/storagekeys.ts')) continue;
      const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(/['"`]portage\.[a-z]/.test(code), `${path} writes a 'portage.' name of its own: make it in storagekeys.ts`).toBe(false);
    }
  });
});

describe('a tab still open on the old beta (co-op version 1014, the beta site is down since 2026-12-01)', () => {
  it('is turned away as another version, both ways, and told so in its own version', () => {
    expect(PROTOCOL_VERSION).toBe(15);
    const beta = 1014;
    // A live host: a beta guest's join is not read, is seen as another version, and is answered in the beta's own
    // version so the beta tab reads the answer.
    const join = { v: beta, type: 'join', name: 'Ada', key: 'abcdefgh12345678', character: 'ada' };
    expect(readClientMessage(join)).toBeNull();
    expect(isOtherVersion(join)).toBe(true);
    expect(answerVersion(join)).toBe(beta);
    // A live guest: a beta host's welcome is not read, and its "another version" is.
    expect(readHostMessage({ v: beta, type: 'welcome' })).toBeNull();
    expect(readHostMessage({ v: beta, type: 'leave', reason: 'version' })).toEqual({ v: PROTOCOL_VERSION, type: 'leave', reason: 'version' });
  });
});
