/** Close birds and swimmers use the same acts and the same matrix texture as
 * the distant flock. Convert the artist's coordinates exactly once, at the
 * pivot as well as at the skin, so the beak follows every turn of the head. */
import * as THREE from 'three';
import { Brush } from '../art/brush.ts';
import * as wildlife from '../art/wildlife.js';
import type { PieceOptions } from '../b2/geo.js';
import { wake } from './beasts.ts';
import { betaWildlife } from '../../beta/wildlife.ts';
import { wings } from './birds.ts';
import type { ModelName } from './habits.ts';
import { buildModel, Parts } from './rig.ts';
import type { Model } from './rig.ts';

const flight: Partial<Record<keyof typeof wildlife, Parameters<typeof wings>[1]>> = {
  loon: {
    shoulder: [0.09, 0.09, -0.1],
    inner: 0.26,
    outer: 0.3,
    chord: 0.19,
    colour: '#1d3542',
    hand: '#192937',
    tip: '#192937',
    tipShare: 0,
  },
  heron: {
    shoulder: [0.08, 0.82, -0.06],
    inner: 0.36,
    outer: 0.44,
    chord: 0.32,
    colour: '#7698ad',
    hand: '#55738c',
    tip: '#33516c',
    tipShare: 0.35,
  },
  gull: {
    shoulder: [0.06, 0.25, -0.04],
    inner: 0.27,
    outer: 0.34,
    chord: 0.17,
    colour: '#acbfcc',
    hand: '#e8e4d8',
    tip: '#263144',
    tipShare: 0.55,
  },
  jay: {
    shoulder: [0.04, 0.12, -0.02],
    inner: 0.09,
    outer: 0.11,
    chord: 0.08,
    colour: '#697887',
    hand: '#52677b',
    tip: '#354053',
    tipShare: 0,
  },
  raven: {
    shoulder: [0.06, 0.25, -0.05],
    inner: 0.24,
    outer: 0.31,
    chord: 0.2,
    colour: '#293f54',
    hand: '#1c2536',
    tip: '#181e2b',
    tipShare: 0,
    fingers: 4,
  },
};

// The flock is a single dynamic buffer. Small markings and eyes need
// only a few facets, leaving room for a family to share a frame.
class FeatherBrush extends Brush {
  override sphere(r: number, colour: string, options: PieceOptions = {}, sides = 10): number {
    const scale = options.scale ?? 1;
    const size = r * (typeof scale === 'number' ? scale : Math.max(...scale)) * (this.root?.getMaxScaleOnAxis() ?? 1);
    const slim = typeof scale !== 'number' && Math.min(...scale) < 0.23 * Math.max(...scale);
    const count = !this.root ? 8 : slim && size > 0.055 ? 6 : size < 0.021 ? 5 : size < 0.043 ? 6 : size < 0.065 ? 8 : 11;
    return super.sphere(r, colour, options, Math.min(sides, count));
  }
}

export function illustratedModel(name: ModelName): Model | undefined {
  if (import.meta.env?.MODE === 'beta') {
    const near = betaWildlife(name);
    if (near) return near;
  }
  if (!Object.hasOwn(wildlife, name)) return;
  const species = name as keyof typeof wildlife;
  const size = species === 'gull' || species === 'raven' || species === 'jay' ? 0.01 : 1;
  const facing = new THREE.Matrix4().makeScale(-size, size, -size);
  const parts = new Parts();
  wildlife[species]((joint, parent, [x, y, z], draw) => {
    parts.add(joint, parent, [-size * x, size * y, -size * z], (builder) => {
      builder.root = facing;
      draw(builder);
    });
  });
  const wing = flight[species];
  if (wing) wings(parts, wing, true);
  if (species === 'otter') wake(parts, 'front', [0, 0, -0.45], 1.6, 0.4);
  if (species === 'beaver') wake(parts, 'body', [0, 0, -0.5], 2.2, 0.45);
  return buildModel(name, 527, parts.specs, FeatherBrush);
}
