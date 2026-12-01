/**
 * The country room's "go to" list and a pin's facts (`src/viewer/marks.ts`), read from the game's own tables.
 */
import { describe, expect, it } from 'vitest';
import { COUNTRY, SEATS } from '../../src/data/country.ts';
import { ISLANDS_BY_ID } from '../../src/data/world.ts';
import type { IslandId } from '../../src/data/types.ts';
import { placeLanding } from '../../src/sim/country.ts';
import { terrainHeight } from '../../src/sim/index.ts';
import { countryMarks, spotFacts, surfaceAt } from '../../src/viewer/marks.ts';

describe('the go-to list', () => {
  const marks = countryMarks();
  const byId = new Map(marks.map((mark) => [mark.id, mark]));

  it('has every seated place and its landing, the spawn and the goal, every trail end and every lake', () => {
    const seated = Object.keys(SEATS) as IslandId[];
    // Twenty-five since the side lakes (wave 7).
    expect(seated.length).toBe(25);
    for (const placeId of seated) {
      const place = byId.get(`place/${placeId}`);
      expect(place?.label).toBe(ISLANDS_BY_ID[placeId].name);
      expect(place?.x).toBe(ISLANDS_BY_ID[placeId].center.x);
      expect(byId.get(`landing/${placeId}`)?.x).toBe(placeLanding(placeId).shore.x);
    }
    expect(byId.get('spawn')).toMatchObject({ x: COUNTRY.spawn.x, z: COUNTRY.spawn.z });
    expect(byId.get('goal')).toMatchObject({ x: COUNTRY.goal.x, z: COUNTRY.goal.z });
    const portages = COUNTRY.links.filter((link) => link.kind === 'portage');
    expect(portages.length).toBe(5);
    for (const link of portages) {
      if (link.kind !== 'portage') continue;
      expect(byId.get(`trail/${link.id}/start`)).toMatchObject({ x: link.path[0].x, z: link.path[0].z });
      expect(byId.get(`trail/${link.id}/end`)).toMatchObject({ x: link.path[link.path.length - 1].x });
    }
    for (const trail of COUNTRY.trails) expect(byId.has(`trail/${trail.id}/end`)).toBe(true);
    for (const water of COUNTRY.waters) expect(byId.has(`lake/${water.id}`)).toBe(true);
    expect(new Set(marks.map((mark) => mark.id)).size).toBe(marks.length);
  });

  it('every mark lies inside the country', () => {
    for (const mark of marks) {
      expect(mark.x).toBeGreaterThanOrEqual(-1100);
      expect(mark.x).toBeLessThanOrEqual(1100);
      expect(mark.z).toBeGreaterThanOrEqual(-1500);
      expect(mark.z).toBeLessThanOrEqual(1500);
    }
  });
});

describe('a spot\'s facts', () => {
  it('a place\'s middle is on that place\'s ground, by its lake', () => {
    const home = ISLANDS_BY_ID.home_knoll;
    const facts = spotFacts(home.center.x, home.center.z);
    expect(facts.placeId).toBe('home_knoll');
    expect(facts.placeName).toBe('First Fire');
    expect(facts.placeGap).toBeLessThan(0);
    expect(facts.afloat).toBe(false);
    expect(facts.ground).toBe(terrainHeight(home.center.x, home.center.z));
    expect(facts.lakeId).toBe('c-foot');
  });

  it('the water off the spawn is afloat, on its lake, and its surface is the water\'s level', () => {
    const { landing } = COUNTRY.spawn;
    const facts = spotFacts(landing.x, landing.z);
    expect(facts.afloat).toBe(true);
    expect(facts.lakeId).toBe(COUNTRY.spawn.waterId);
    expect(facts.lakeGap).toBeLessThan(0);
    expect(surfaceAt(landing.x, landing.z)).toBe(0);
  });
});
