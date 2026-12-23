/** Who hears what, and in what order (feedback 65 and 66). The audio element itself is held by e2e/tests/voices.spec.ts. */
import { describe, expect, it } from 'vitest';
import { VOICES_WAITING, admitVoice, voiceLines } from '../../src/client/voicelines.ts';
import type { VoiceLine } from '../../src/client/voicelines.ts';
import { settingsRows } from '../../src/client/viewmodels/settings.ts';
import { ISLANDS_BY_ID, NPCS, spotPosition } from '../../src/data/index.ts';
import { RECORDED_REPLIES, REPLY_LINES, replyRecording } from '../../src/data/replyvoices.ts';
import { createDefaultSettings, sanitizeSettings } from '../../src/settings/index.ts';
import { dispatch, drainEvents } from '../../src/sim/index.ts';
import type { GameEvent, GameState } from '../../src/sim/index.ts';
import { createRig } from '../net/rig.ts';
import { newGame, teleport } from '../support.ts';

const { readdirSync } = await import(/* @vite-ignore */ 'node:fs' as string) as { readdirSync(path: URL): string[] };
const LORE = readdirSync(new URL('../../public/lore/', import.meta.url));

function besideOdile(crew = 1): GameState {
  const state = newGame(7, { crew });
  const odile = spotPosition(ISLANDS_BY_ID.orchard_hill, NPCS.odile.spot);
  teleport(state, 'orchard_hill', odile.x + 1, odile.z + 1);
  drainEvents(state);
  return state;
}
const spoken = (events: GameEvent[]) => events.filter((event) => event.type === 'spoken');
const line = (over: Partial<VoiceLine>): VoiceLine => ({ kind: 'npc', id: 'x', title: '', note: '', own: true, ...over });
const ids = (lines: readonly VoiceLine[]): (string | null)[] => lines.map((entry) => entry.id);

describe('a talk is spoken', () => {
  it('says the survivor\'s page as the talk opens, then the answer, then the next page, in that order', () => {
    const state = besideOdile();
    dispatch(state, { type: 'talk', npcId: 'odile' });
    const opened = spoken(drainEvents(state));
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatchObject({ npcId: 'odile', nodeId: state.players[0]!.dialogue!.nodeId, playerId: 0 });
    const from = state.players[0]!.dialogue!.nodeId;
    const index = NPCS.odile.nodes[from]!.options.findIndex((option) => option.next !== null);
    dispatch(state, { type: 'choose_dialogue_option', optionIndex: index });
    const answered = spoken(drainEvents(state));
    expect(answered).toEqual([
      { type: 'spoken', npcId: 'odile', nodeId: from, optionIndex: index, playerId: 0 },
      { type: 'spoken', npcId: 'odile', nodeId: state.players[0]!.dialogue!.nodeId, playerId: 0 },
    ]);
    expect(voiceLines(state, answered, 0)).toMatchObject([
      { kind: 'reply', id: 'reply_odile_meet_1', title: 'You', note: 'To Odile' },
      { kind: 'npc', id: 'odile_welcome', title: 'Odile' },
    ]);
  });

  it('has a recording for every page of every talk', () => {
    for (const npc of Object.values(NPCS)) for (const node of Object.values(npc.nodes)) {
      expect(LORE).toContain(`${npc.id}_${node.id}.mp3`);
    }
  });

  it('has one recording per distinct answer and skips unknown lines', () => {
    expect(new Set(REPLY_LINES.map((entry) => entry.id)).size).toBe(REPLY_LINES.length);
    expect(new Set(REPLY_LINES.map((entry) => entry.text)).size).toBe(REPLY_LINES.length);
    const first = REPLY_LINES[0]!;
    expect(replyRecording(first.text, new Set())).toBeNull();
    expect(replyRecording(first.text, new Set([first.id]))).toBe(first.id);
    // The list and the folder say the same: a recording added without the other is caught here.
    const files = LORE.filter((name) => name.startsWith('reply_')).map((name) => name.replace('.mp3', ''));
    expect([...RECORDED_REPLIES].sort()).toEqual(files.sort());
    for (const { id, text } of REPLY_LINES) expect(replyRecording(text), text).toBe(id);
    expect(replyRecording('An unscripted answer')).toBeNull();
  });
});

describe('the whole crew hears it', () => {
  it('a jar, a talk and a new quest, each with whose it is', () => {
    const state = newGame(7, { crew: 2 });
    state.players[1]!.name = 'Ike';
    state.quests.first_haul.status = 'active';
    const events: GameEvent[] = [
      { type: 'quest_started', questId: 'first_haul' },
      { type: 'bottle_found', bottleId: 'bottle_02', playerId: 1 },
      { type: 'spoken', npcId: 'odile', nodeId: 'meet', playerId: 1 },
    ];
    const heard = voiceLines(state, events, 0);
    // What was said comes before the quest it began.
    expect(heard.map((entry) => entry.kind)).toEqual(['jar', 'npc', 'quest']);
    expect(heard[0]).toMatchObject({ id: 'bottle_02', own: false, note: 'Ike found it' });
    expect(heard[1]).toMatchObject({ id: 'odile_meet', title: 'Odile', own: false, note: 'Talking with Ike', talk: 1 });
    expect(voiceLines(state, events, 1).slice(0, 2).every((entry) => entry.own && entry.note === 'The whole crew hears this')).toBe(true);
    // Alone there is no crew to speak of.
    expect(voiceLines(newGame(), [{ type: 'bottle_found', bottleId: 'bottle_02', playerId: 0 }], 0)[0]!.note).toBe('');
  });

  it('reaches a guest over the wire', () => {
    const rig = createRig({ game: besideOdile() });
    const guest = rig.join('Sam');
    expect(rig.settle()).toBe(true);
    guest.events.length = 0;
    dispatch(rig.game, { type: 'talk', npcId: 'odile' }, 0);
    rig.run(0.5);
    const heard = voiceLines(guest.link.truth!, guest.events, 1);
    expect(heard.map((entry) => [entry.kind, entry.own, entry.title])).toEqual([['npc', false, 'Odile']]);
    guest.events.length = 0;
    dispatch(rig.game, { type: 'choose_dialogue_option', optionIndex: 0 }, 0);
    rig.run(0.5);
    expect(voiceLines(guest.link.truth!, guest.events, 1)).toMatchObject([
      { kind: 'reply', id: 'reply_odile_meet_1', own: false, talk: 0 },
      { kind: 'npc', id: 'odile_welcome', own: false, talk: 0 },
    ]);
  });

  it('reads the closing line when a quest with one is done', () => {
    const state = newGame();
    state.quests.dads_envelope.status = 'completed';
    expect(voiceLines(state, [{ type: 'quest_completed', questId: 'dads_envelope' }], 0)[0]!.words).toMatch(/Thirty-two next year\.$/);
    expect(voiceLines(state, [{ type: 'quest_completed', questId: 'first_haul' }], 0)).toEqual([]);
  });
});

describe('who goes first', () => {
  it('what this player does cuts in; a crewmate\'s line and a quest wait', () => {
    const playing = line({ kind: 'jar', id: 'bottle_01' });
    expect(admitVoice(playing, [], line({ id: 'odile_meet', talk: 0 })).now).toBe(true);
    expect(admitVoice(playing, [], line({ id: 'odile_meet', own: false, talk: 1 }))).toMatchObject({ now: false, waiting: [{ id: 'odile_meet' }] });
    expect(admitVoice(playing, [], line({ kind: 'quest', id: 'quest_first_haul' }))).toMatchObject({ now: false, waiting: [{ id: 'quest_first_haul' }] });
    expect(admitVoice(null, [], line({ own: false })).now).toBe(true);
  });

  it('an answer cuts the survivor off, and what they say to it waits for the answer to end', () => {
    const answer = line({ kind: 'reply', id: 'reply_odile_meet_1', talk: 1, own: false });
    expect(admitVoice(line({ id: 'odile_meet', talk: 1, own: false }), [], answer).now).toBe(true);
    const next = admitVoice(answer, [line({ kind: 'jar', id: 'bottle_02', own: false })], line({ id: 'odile_hub', talk: 1, own: false }));
    expect(next.now).toBe(false);
    expect(ids(next.waiting)).toEqual(['odile_hub', 'bottle_02']);
    // Moving on before it came up: the page passed by is never read.
    expect(ids(admitVoice(answer, next.waiting, line({ id: 'odile_stay', talk: 1, own: false })).waiting)).toEqual(['odile_stay', 'bottle_02']);
  });

  it('keeps a crewmate’s answer before the next page while a jar plays', () => {
    const jar = line({ kind: 'jar', id: 'bottle_01' });
    const answer = line({ kind: 'reply', id: 'reply_odile_meet_1', talk: 1, own: false });
    const page = line({ id: 'odile_welcome', talk: 1, own: false });
    const queued = admitVoice(jar, [], answer);
    expect(admitVoice(jar, queued.waiting, page)).toEqual({ now: false, waiting: [answer, page] });
  });

  it('keeps one quest and three lines waiting, and never the same line twice', () => {
    const playing = line({ kind: 'jar', id: 'bottle_01' });
    let waiting: VoiceLine[] = [];
    for (const id of ['quest_a', 'quest_b']) waiting = admitVoice(playing, waiting, line({ kind: 'quest', id })).waiting;
    expect(ids(waiting)).toEqual(['quest_b']);
    for (let jar = 2; jar < 8; jar += 1) waiting = admitVoice(playing, waiting, line({ kind: 'jar', id: `bottle_0${jar}`, own: false })).waiting;
    expect(waiting).toHaveLength(VOICES_WAITING);
    expect(ids(waiting).at(-1)).toBe('bottle_07');
    expect(ids(admitVoice(playing, waiting, line({ kind: 'jar', id: 'bottle_07', own: false })).waiting).filter((id) => id === 'bottle_07')).toHaveLength(1);
    expect(admitVoice(playing, [], line({ kind: 'jar', id: 'bottle_01' })).now).toBe(false);
  });
});

it('voices are on until muted, for settings stored before there was a switch too, and the switch is under Audio', () => {
  const { audio: { voices: _new, ...audio }, ...rest } = createDefaultSettings();
  expect(sanitizeSettings({ ...rest, audio }).audio.voices).toBe(true);
  expect(sanitizeSettings({ ...rest, audio: { ...audio, voices: false } }).audio.voices).toBe(false);
  expect(settingsRows(createDefaultSettings(), 'audio').some((row) => row.setting === 'audio.voices')).toBe(true);
});
