import { expect, it } from 'vitest';
import { byId } from '../../src/viewer/library/assets.ts';
import reviewed from '../../src/viewer/review/reviewed.json';
import { redrawPrint } from '../../src/viewer/review/prints.ts';
import { second } from '../../src/viewer/review/second.ts';
import { studies, review } from '../../src/viewer/review/notes.ts';

it('covers each reviewed ID once and keeps audio checks separate from visual findings', () => {
  expect(new Set(reviewed).size).toBe(reviewed.length);
  for (const id of reviewed) {
    const item = byId.get(id)!;
    expect(item, id).toBeDefined();
    const [status, note] = review(item);
    expect(['Signal OK', 'Listen'].includes(status), id).toBe(item.kind === 'Audio');
    expect(note, id).toBeTruthy();
  }
});

it('keeps the two sets distinct and gives each of the ten arrival prints a unique replacement', () => {
  expect(second).toHaveLength(16);
  expect(new Set(studies.map(([id]) => id)).size).toBe(26);
  const prints = new Set<string>();
  for (const [id] of studies) {
    const asset = byId.get(id)!;
    expect(reviewed).toContain(id);
    expect(review(asset)[0]).toBe('Redraw');
    if (!asset.svg) continue;
    const svg = redrawPrint(id);
    expect(svg).toContain('viewBox="0 0 156 96"');
    expect(svg).not.toMatch(/NaN|undefined/);
    expect(svg).not.toEqual(asset.svg);
    prints.add(svg);
  }
  expect(prints.size).toBe(10);
});

it('pairs each priority model with both stills and matching turntables', () => {
  const plates = import.meta.glob('../../src/viewer/review/plates/*.webp');
  const models = studies.filter(([id]) => byId.get(id)?.model);
  expect(models).toHaveLength(16);
  for (const [id] of models) {
    expect(reviewed).toContain(id);
    expect(byId.get(id)?.model, id).toBeDefined();
    for (const side of ['before', 'after']) {
      for (const suffix of ['', '-turn']) {
        expect(plates['../../src/viewer/review/plates/' + id.split('/')[1] + '-' + side + suffix + '.webp'], id).toBeDefined();
      }
    }
  }
});

it('pairs every non-Keep visual exactly once in the portable book', async () => {
  const { entries } = await import('../../src/viewer/review/book.ts');
  const ids = reviewed.filter(id => {
    const asset = byId.get(id)!;
    return asset.kind !== 'Audio' && review(asset)[0] !== 'Keep';
  });
  expect(entries).toHaveLength(118);
  expect(entries.map(e => e.id).sort()).toEqual(ids.sort());
  const graphics = new Set<string>();
  for (const entry of entries) {
    expect(entry.issue, entry.id).toBeTruthy();
    expect(entry.change, entry.id).toBeTruthy();
    if (entry.svg) {
      expect(entry.after).not.toMatch(/NaN|undefined/);
      expect(entry.after).not.toEqual(entry.svg);
      graphics.add(entry.after!);
    }
  }
  expect(graphics.size).toEqual(22);
});
