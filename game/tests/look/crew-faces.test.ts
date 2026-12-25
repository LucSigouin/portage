import { describe, expect, it } from 'vitest';
import { KIND } from '../../src/look/b2/detail.js';
import { Builder } from '../../src/look/b2/geo.js';
import { anglerFace, scoutFace, trapperFace, voyageurFace } from '../../src/look/cast-faces.ts';

describe('crew portraits', () => {
  // The previous heads, including hair and beard, set the per-paddler ceiling.
  const faces = [
    ['voyageur', voyageurFace, 3516],
    ['scout', scoutFace, 4248],
    ['trapper', trapperFace, 3720],
    ['angler', anglerFace, 3652],
  ] as const;

  for (const [name, draw, limit] of faces) {
    it(`keeps the ${name} within budget and blends both cheeks on the head`, () => {
      const b = new Builder();
      draw(b);
      const geometry = b.geometry();
      const position = geometry.getAttribute('position');
      const normal = geometry.getAttribute('normal');
      const colour = geometry.getAttribute('aColor');
      const piece = geometry.getAttribute('aInfo');
      expect(position.count / 3).toBeLessThanOrEqual(limit);
      for (const attribute of [position, normal, colour]) expect(attribute.array.every(Number.isFinite)).toBe(true);

      // Exclude the nose and ears. Each cheek needs intermediate tones in the skin itself.
      for (const side of [-1, 1]) {
        const tones = new Set<number>();
        for (let i = 0; i < position.count; i++) {
          if (piece.getZ(i) !== KIND.SKIN || position.getX(i) * side < .04 || position.getZ(i) < .04) continue;
          tones.add(colour.getY(i));
        }
        expect(tones.size).toBeGreaterThan(2);
      }
      geometry.dispose();
    });
  }
});
