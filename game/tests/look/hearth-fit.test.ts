import { it, expect } from 'vitest';
import { ISLANDS, spotPosition } from '../../src/data/index.ts';
import { hearthFit } from '../../src/beta/art/camp.ts';
import { nearGroundAt } from '../../src/look/ground.ts';

it('rests both the woodpile and seat on the rendered ground at every fire', () => {
  const contacts: number[] = [];
  for (const island of ISLANDS) for (const fire of island.landmarks) {
    if (fire.kind !== 'campfire') continue;
    const spot = spotPosition(island, fire.spot);
    const a = -fire.bearing-island.rotation, c = Math.cos(a), s = Math.sin(a);
    const { y, roll } = hearthFit(spot.x, spot.z, a, nearGroundAt);
    const delta = (x: number,z: number) => y + x*Math.sin(roll) - .012 - nearGroundAt(spot.x+c*x+s*z, spot.z-s*x+c*z);
    const gaps = [[1.05,-.25], [1.43,.34], [-1.343,-.691], [-.997,.915], [0,0]].map(([x,z])=>delta(x,z));
    contacts.push(...gaps);
    expect(Math.max(...gaps), island.id).toBeLessThanOrEqual(.001);
    expect(Math.min(...gaps), island.id).toBeGreaterThan(-.04);
  }
  expect(contacts.length).toBeGreaterThan(0);
});
