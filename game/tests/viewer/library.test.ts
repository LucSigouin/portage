import { expect, it } from 'vitest';
import { byId, featured, groups, matching, ordered } from '../../src/viewer/library/assets.ts';
import { catalogue } from '../../src/viewer/catalogue.ts';

it('gives every workshop asset a unique address and every 3D model a thumbnail', () => {
  expect(byId.size).toBe(ordered.length);
  expect(new Set(featured)).toEqual(new Set(ordered));
  for (const entry of catalogue()) expect(byId.has(entry.id), entry.id).toBe(true);
  for (const asset of ordered) {
    expect(groups[asset.group], asset.id).toBeTruthy();
    if (asset.model) expect(asset.thumb, asset.id).toBeTruthy();
  }
});

it('finds models, drawings and recordings by name, key and category', () => {
  for (const [query, id] of [['moose wildlife', 'animal/moose'], ['leaky_canoe', 'hull/leaky_canoe'],
    ['hatchet', 'icon/hatchet'], ['bottle 01', 'public/lore/bottle_01.mp3']]) {
    expect(ordered.filter(matching(query)).map(a => a.id)).toContain(id);
  }
});
