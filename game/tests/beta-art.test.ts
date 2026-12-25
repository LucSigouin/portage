import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import { landmarkGeometry, landmarkFarGeometry } from '../src/look/landmarks.ts';
import { illustratedModel } from '../src/look/animals/illustrated.ts';
import { ANIMAL_TRIANGLES } from '../src/look/animals/index.ts';
import { PLACES } from '../src/data/places.ts';
import { placeInk } from '../src/interface/place-ink.ts';
import { hasPrint, redrawPrint } from '../src/viewer/review/prints.ts';
import { changelog } from '../src/client/viewmodels/changelog.ts';

describe.skipIf(import.meta.env.MODE !== 'beta')('beta artwork', () => {
  it('keeps every published release and uses all twenty new prints', () => {
    expect(changelog.releases).toHaveLength(20);
    const places = PLACES.filter(p => hasPrint(p.id));
    expect(places).toHaveLength(20);
    for (const p of places) expect(placeInk(p.id)).toBe(redrawPrint(p.id));
  });
  for (const id of ['loonNest', 'beaverStumps', 'mooseTracks', 'gullYoung'] as const) {
    it(id + ' fits the close flock', () => {
      const model = illustratedModel(id)!;
      expect(model.triangles).toBeLessThan(ANIMAL_TRIANGLES / 4);
      expect(model.position.every(Number.isFinite)).toBe(true);
      if (id === 'gullYoung') expect(model.partNames).toEqual(expect.arrayContaining(['fold','head','armR','armL']));
    });
  }
  for (const kind of ['blaze','bedroll','campfire','stump_bench','drying_rack','leaning_pine','burn_snags','struck_pine','reed_bed','orchard_rows'] as const) {
    it(kind + ' is finite and matches the far silhouette height', () => {
      const near = landmarkGeometry(kind), far = landmarkFarGeometry(kind);
      const heights = [near, far].map(g => { g.computeBoundingBox(); return g.boundingBox!.getSize(new Vector3()).y; });
      expect(near.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(Math.abs(heights[0] - heights[1])).toBeLessThan(Math.max(1.5, heights[0]*.1));
    });
  }
});
