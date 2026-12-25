import { nextId } from '../look/b2/geo.js';
import type { PieceOptions } from '../look/b2/geo.js';
import { wings } from '../look/animals/birds.ts';
import type { ModelName } from '../look/animals/habits.ts';
import { buildModel, Parts } from '../look/animals/rig.ts';
import { Pen } from './art/kit.ts';
import { nest, stumps, gull, tracks } from './art/shore.ts';

// Keep small feather spots inexpensive. The existing flock manager only
// promotes these models when the entire visible flock still fits.
class ShorePen extends Pen {
  override sphere(radius: number, colour: string, options: PieceOptions = {}, sides = 10) {
    const scale = options.scale;
    return super.sphere(radius, colour, options,
      Array.isArray(scale) && Math.min(...scale) < .014 ? 4 : Math.min(sides, 6));
  }
}
export function betaWildlife(name: ModelName) {
  const parts = new Parts();
  if (name === 'loonNest' || name === 'beaverStumps' || name === 'mooseTracks') {
    const draw = name === 'loonNest' ? nest : name === 'mooseTracks' ? tracks : stumps;
    parts.add('body', null, [0, 0, 0], b => draw(b as Pen));
  } else if (name === 'gullYoung') {
    const down = nextId();
    parts.add('body', null, [0, .2, 0], b => gull(b as Pen, 'body', down));
    parts.add('fold', 'body', [0, .24, 0], b => gull(b as Pen, 'fold'));
    parts.add('head', 'body', [0, .27, -.13], b => gull(b as Pen, 'head', down));
    parts.add('legs', 'body', [0, .167, .054], b => gull(b as Pen, 'legs'));
    parts.add('toesL', 'legs', [-.041, .01, .038], b => gull(b as Pen, 'toesL'));
    parts.add('toesR', 'legs', [.041, .01, .038], b => gull(b as Pen, 'toesR'));
    parts.add('jaw', 'head', [0, .316, -.238], b => gull(b as Pen, 'jaw'));
    wings(parts, {posture: 'gull', shoulder: [.06, .25, -.04], inner: .27, outer: .34, chord: .17,
      colour: '#9b754e', hand: '#87634e', tip: '#48393a', tipShare: 0}, true, down);
  } else return;
  return buildModel(name, 1984, parts.specs, ShorePen);
}
