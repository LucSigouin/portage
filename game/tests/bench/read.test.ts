/**
 * What an agent reads: `state()` alone says where you are and what is going on, and the marks keep a moment for it.
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS_BY_ID } from '../../src/data/index.ts';
import { answerMark, markIndex } from '../../src/bench/marks.ts';
import type { MarkStore } from '../../src/bench/marks.ts';
import { compass, sideOf } from '../../src/bench/state.ts';
import { fakeBench } from './fake.ts';

describe('state()', () => {
  it('says in one line where, when, the weather, the quest, the meters, the canoe and what is near', async () => {
    const { bench } = fakeBench();
    await bench.quest('stop_the_leak', 2);
    await bench.goto('orchard_hill');
    await bench.time(15.5);
    await bench.weather('rain');
    const read = bench.state() as { summary: string; near: { kind: string; name: string; metres: number; side: string }[]; quests: { id: string; step: number }[]; canoe: { metres: number; side: string; beached: boolean } };
    const place = ISLANDS_BY_ID.orchard_hill.name;
    expect(read.summary).toContain(`On foot at ${place}`);
    expect(read.summary).toContain('15:30');
    expect(read.summary).toContain('rain');
    expect(read.summary).toMatch(/quest 3 Stop the leak: step 2 of 4/);
    expect(read.summary).toMatch(/hunger \d+, thirst \d+, energy \d+/);
    expect(read.summary).toMatch(/canoe .* beached/);
    expect(read.summary).toContain('nearest:');
    // The canoe is beached on the landing: how far and which way, from the figure.
    expect(read.canoe.beached).toBe(true);
    expect(read.canoe.metres).toBeGreaterThan(0);
    expect(read.canoe.side).toMatch(/ahead|behind|left|right/);
    // What is within 40 m: the camp's fire at 8 m (the place shot stands 8 m from it), nearest first.
    expect(read.near.find((thing) => thing.name === 'campfire')?.metres).toBeCloseTo(8, 0);
    expect(read.near.map((thing) => thing.metres)).toEqual([...read.near.map((thing) => thing.metres)].sort((first, second) => first - second));
    expect(read.quests[0]).toMatchObject({ id: 'stop_the_leak', step: 2 });
  });

  it('names the open screen and keeps the game\'s notes', async () => {
    const { bench } = fakeBench();
    await bench.canoe({ water: 0 });
    await bench.goto('home_knoll');
    await bench.step(1);
    await bench.open('inventory');
    const read = bench.state() as { summary: string; messages: { text: string }[] };
    expect(read.summary).toContain('open: inventory');
    // The arrival card replaces the redundant landing toast. Both rewards still appear.
    expect(read.messages.map(message => message.text)).toEqual(['+4 Berries', '+2 Clean water']);
  });

  it('turns bearings into words', () => {
    expect(compass(0)).toBe('N');
    expect(compass(Math.PI / 2)).toBe('E');
    expect(compass(-Math.PI / 2)).toBe('W');
    expect(sideOf(0, 0)).toBe('ahead');
    expect(sideOf(Math.PI / 2, 0)).toBe('right');
    expect(sideOf(Math.PI, 0)).toBe('behind');
    expect(sideOf(-Math.PI / 2, 0)).toBe('left');
  });
});

/** A marks folder in memory. */
function memoryStore(): MarkStore & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    list: () => [...new Set([...files.keys()].map((path) => path.split('/')[0]))],
    read: (path) => files.get(path) ?? null,
    write: (path, data) => void files.set(path, data),
  };
}

const post = (store: MarkStore, body: unknown): { status: number; json: Record<string, unknown> } => {
  const reply = answerMark({ method: 'POST', body: new TextEncoder().encode(JSON.stringify(body)) }, store);
  return { status: reply.status, json: JSON.parse(new TextDecoder().decode(reply.body)) as Record<string, unknown> };
};

describe('marks', () => {
  // A 1 x 1 JPEG.
  const picture = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

  it('keeps the note, the state and the picture in a numbered folder, and lists them newest first', () => {
    const store = memoryStore();
    const first = post(store, { note: 'the tree is too green', state: { summary: 'On foot at First Fire' }, picture, at: '2026-12-07T15:00:00Z' });
    const second = post(store, { note: 'line two\nhas a break', state: { summary: 'Afloat' }, picture, at: '2026-12-07T15:01:00Z' });
    expect(first).toMatchObject({ status: 200, json: { ok: true, number: 1, folder: '1/', picture: true } });
    expect(second.json.number).toBe(2);
    expect(new TextDecoder().decode(store.files.get('1/note.txt'))).toBe('the tree is too green\n');
    expect(new TextDecoder().decode(store.files.get('2/note.txt'))).toBe('line two has a break\n');
    expect(JSON.parse(new TextDecoder().decode(store.files.get('1/state.json'))).state.summary).toBe('On foot at First Fire');
    expect(store.files.get('1/picture.jpg')?.[0]).toBe(0xff);
    const index = new TextDecoder().decode(store.files.get('index.md'));
    expect(index.indexOf('## 2:')).toBeLessThan(index.indexOf('## 1:'));
    expect(index).toContain('the tree is too green');
    expect(markIndex(store)).toBe(index);
  });

  it('refuses what is not JSON and keeps a mark with no picture', () => {
    const store = memoryStore();
    expect(answerMark({ method: 'POST', body: new TextEncoder().encode('not json') }, store).status).toBe(400);
    expect(post(store, { note: 'no picture', state: {} }).json).toMatchObject({ ok: true, picture: false });
    expect(store.files.has('1/picture.jpg')).toBe(false);
  });
});
