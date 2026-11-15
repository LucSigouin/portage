import { describe, expect, it } from 'vitest';
import { BETA_PROTOCOL_OFFSET, CHANNEL, STORAGE_KEYS, channelProtocolVersion, storageKeys, storagePrefix } from '../src/channel.ts';
import { carrySlot } from '../src/client/carrystore.ts';
import { FEEDBACK_DRAFT_SLOT } from '../src/client/feedback.ts';
import { CAST_PICK_SLOT } from '../src/client/viewmodels/cast.ts';
import { PROTOCOL_VERSION, answerVersion, isOtherVersion, readClientMessage, readHostMessage } from '../src/net/messages.ts';
import { SAVE_KEY_PREFIX } from '../src/save/index.ts';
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

describe('the live game and the beta are kept apart', () => {
  it('a build without PORTAGE_CHANNEL is the live game, with every storage name as it has always been', () => {
    expect(CHANNEL).toBe('live');
    expect(storageKeys('live')).toEqual(LIVE_KEYS);
    expect(STORAGE_KEYS).toEqual(LIVE_KEYS);
    expect(SETTINGS_KEY).toBe('portage.settings');
    expect(SAVE_KEY_PREFIX).toBe('portage.save.');
    expect(FEEDBACK_DRAFT_SLOT).toBe('portage.feedback.draft');
    expect(CAST_PICK_SLOT).toBe('portage.cast.pick');
    expect(carrySlot('Ada')).toBe('portage.crew.carry.Ada');
  });

  it('no beta storage name is a live name, the start of one, or under one', () => {
    const live = Object.values(storageKeys('live'));
    const beta = Object.values(storageKeys('beta'));
    expect(beta).toHaveLength(live.length);
    expect(storagePrefix('beta').startsWith(storagePrefix('live'))).toBe(false);
    expect(storagePrefix('live').startsWith(storagePrefix('beta'))).toBe(false);
    for (const name of beta) {
      expect(name.startsWith(storagePrefix('beta')), name).toBe(true);
      for (const other of live) {
        expect(name === other || name.startsWith(other) || other.startsWith(name), `beta "${name}" meets live "${other}"`).toBe(false);
      }
    }
  });

  it('no storage name is written anywhere but channel.ts', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100);
    for (const [path, source] of Object.entries(sources)) {
      if (path.endsWith('/src/channel.ts')) continue;
      const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(/['"`]portage\.[a-z]/.test(code), `${path} writes a 'portage.' name of its own: make it in channel.ts`).toBe(false);
    }
  });

  it('the beta speaks its own co-op version, so the two turn each other away', () => {
    expect(PROTOCOL_VERSION).toBe(channelProtocolVersion(PROTOCOL_VERSION, 'live'));
    const beta = channelProtocolVersion(PROTOCOL_VERSION, 'beta');
    expect(beta).toBe(PROTOCOL_VERSION + BETA_PROTOCOL_OFFSET);
    expect(beta).not.toBe(PROTOCOL_VERSION);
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
