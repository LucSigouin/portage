/**
 * The lake layout as the game holds it, pinned: layout C, the country, the snapped spots (carry paths, places, spawn,
 * goal) and the fingerprint of the shore functions. `lakes.test.ts` checks the rules a layout must keep; this checks it
 * did not move at all, so a carry point moved 1 m goes red here. Before 2026-12-07 this was a one-off check outside
 * the repo (`scratch/revamp/cut1/tools/layout.test.ts`). A change on purpose: update the carry table and the hash.
 */
import { describe, expect, it } from 'vitest';
import { COUNTRY } from '../src/data/country.ts';
import { LAKE_LAYOUTS_BY_ID } from '../src/data/lakes.ts';
import { LAKE_SPOTS } from '../src/data/lakespots.ts';
import { fingerprint } from './lakes-support.ts';

/** Each carry's trail, shore to shore, in metres. */
const CARRY_PATHS = {
  'c-p1': [[-58, 781.2], [-134.7, 759.2], [-211.2, 808.2], [-284.9, 796.9]],
  'c-p2': [[495, 480], [554, 490], [627, 444], [705, 482]],
  'c-p3': [[548.6, -192.6], [600.2, -167.4], [660.4, -192.5], [711.2, -175.2]],
  'c-p4': [[-541.6, 177.4], [-597.3, 163.4], [-651, 200.6], [-704.2, 194.2]],
  'c-p5': [[-79.5, -1007.2], [-20.6, -994.8], [34.2, -1035.9], [90.3, -1031.5]],
  'c-p6': [[712, 326], [728, 263], [781, 205], [792, 130], [825, 65], [792, -6], [783, -83]],
};

/** sha256 of the whole layout output as JSON. */
const LAYOUT_HASH = '915319a603bb39b2b167d0c4731e64a9e9817fb68060d6a9c2d848aa48105100';

const carriesOf = (links: readonly { id: string; kind: string; path?: readonly { x: number; z: number }[] }[]) =>
  Object.fromEntries(links.filter((link) => link.kind === 'portage').map((link) => [link.id, link.path!.map((point) => [point.x, point.z])]));

describe('the lake layout the game holds', () => {
  it('keeps every carry where it was', () => {
    expect(carriesOf(LAKE_SPOTS.c.portages)).toEqual(CARRY_PATHS);
    expect(carriesOf(COUNTRY.links)).toEqual(CARRY_PATHS);
  });
  it('keeps the shores, the country, the spots and the paddle as they were', async () => {
    expect(fingerprint(COUNTRY)).toBe('1452.668563 3566.088');
    const output = JSON.stringify({ c: LAKE_LAYOUTS_BY_ID.c, country: COUNTRY, spotsC: LAKE_SPOTS.c, fingerprint: fingerprint(COUNTRY) });
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(output));
    expect([...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')).toBe(LAYOUT_HASH);
  });
});
