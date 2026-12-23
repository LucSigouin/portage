import { expect, it } from 'vitest';
import { ENDING_LINES } from '../../src/client/viewmodels/menus.ts';
import { questCardText } from '../../src/client/viewmodels/questwords.ts';
import { BOTTLE_IDS, JAR_REACTIONS, NOTE_ORDER, noteOf } from '../../src/data/bottles.ts';
import { CAST } from '../../src/data/cast.ts';
import { NPCS } from '../../src/data/dialogue.ts';
import { REPLY_LINES } from '../../src/data/replyvoices.ts';
import { PILOT_PAGES } from '../../src/data/pilot.ts';
import { fillPlaceWords, placeWordsOf, QUEST_LIST, QUEST_WORDS } from '../../src/data/quests.ts';
import { lineReading } from '../../src/interface/readingButton.ts';

// Check the files the local player and the game share, including every variation of discovered place names.
it('pairs every story with the recording of its displayed words', async () => {
  const fs = await import(/* @vite-ignore */ 'node:fs' as string);
  const crypto = await import(/* @vite-ignore */ 'node:crypto' as string);
  const source = fs.readFileSync(new URL('../../../docs/lore/recordings.js', import.meta.url), 'utf8') as string;
  type Part = { voice: string; voice_id: string; start: number };
  const { recordings, voice_id: narrator } = JSON.parse(source.trim().slice('window.portageLore = '.length, -1)) as {
    voice_id: string;
    recordings: {
      id: string; file: string; sha256: string; text: string; seconds: number;
      voice?: string; voice_id?: string; reply?: Part; quote?: Part; thought?: Part & { end: number };
    }[];
  };
  const player = recordings.find(r => r.id === 'bottle_12')!.reply!;
  const dad = recordings.find(r => r.id === 'dads_line')!;
  expect(player.voice).toBe('Josh');
  expect(dad.voice).toBe('Ryder');
  expect(dad.voice_id).toBeTruthy();
  expect(new Set([player.voice_id, dad.voice_id, narrator]).size).toBe(3);
  for (const id of ['dad_meet', 'dad_home']) {
    expect(recordings.find(r => r.id === id)?.voice_id, id).toBe(dad.voice_id);
  }
  for (let n = 1; n <= 5; n++) {
    const track = recordings.find(r => r.id === 'quest_dads_spot_' + n)!;
    expect(track.quote?.voice_id, track.id).toBe(dad.voice_id);
    expect(track.quote?.start).toBeGreaterThan(0);
    expect(track.quote?.start).toBeLessThan(track.seconds);
  }
  const supper = recordings.find(r => r.id === 'quest_something_to_eat')!;
  expect(supper.thought?.voice_id).toBe(player.voice_id);
  expect(supper.thought?.start).toBe(0);
  expect(supper.thought?.end).toBeGreaterThan(0);
  expect(supper.thought?.end).toBeLessThan(supper.seconds);
  const printed = new Map<string, string>();
  for (const id of [...NOTE_ORDER, ...PILOT_PAGES]) printed.set(id, noteOf(id).text);
  for (const id of BOTTLE_IDS) {
    const recording = recordings.find(track => track.id === id)!;
    expect(recording.reply?.start, id).toBeGreaterThan(0);
    expect(recording.reply?.start, id).toBeLessThan(recording.seconds);
    expect(recording.reply?.voice_id, id).toBeTruthy();
    expect(recording.reply?.voice_id, id).toBe(player.voice_id);
    expect(recording.voice_id, id).toBe(narrator);
    printed.set(id, noteOf(id).text + '\n\n' + JAR_REACTIONS[id]);
  }
  for (const card of Object.values(CAST)) printed.set('cast_' + card.id, card.line + ' ' + card.friend);
  printed.set('ending', ENDING_LINES.filter(Boolean).join(' '));
  function checkLine(text: string) {
    const button = lineReading(text, 'Reading');
    const id = button?.attributes['data-trip-reading'];
    if (typeof id !== 'string') throw Error('No reading for ' + text);
    printed.set(id, text);
  }
  for (const npc of Object.values(NPCS)) for (const line of Object.values(npc.nodes)) checkLine(line.text);
  for (const { id, text } of REPLY_LINES) {
    const recording = recordings.find(track => track.id === id);
    expect(recording?.voice_id, id).toBe(player.voice_id);
    printed.set(id, text);
  }
  for (const { id } of QUEST_LIST) {
    const script = QUEST_WORDS[id].description;
    const places = placeWordsOf(script);
    let maps = [new Set<string>()];
    for (const place of places) maps = maps.concat(maps.map(map => new Set(map).add(place.id)));
    for (const names of maps) {
      const words = fillPlaceWords(script, (_, name) => names.has(name));
      checkLine(words);
      checkLine(questCardText(id, words, true));
    }
  }
  expect([...printed.keys()].sort()).toEqual(recordings.map(r => r.id).sort());
  for (const { id, file, sha256, text } of recordings) {
    expect(printed.get(id), id).toBe(text);
    expect(file).toBe(id + '.mp3');
    const data = fs.readFileSync(new URL('../../public/lore/' + file, import.meta.url));
    expect(crypto.createHash('sha256').update(data).digest('hex'), file).toBe(sha256);
  }
});
