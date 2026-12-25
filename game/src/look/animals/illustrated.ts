/** Close birds and swimmers use the same acts and the same matrix texture as
 * the distant flock. Convert the artist's coordinates exactly once, at the
 * pivot as well as at the skin, so the beak follows every turn of the head. */
import * as THREE from 'three';
import { Brush } from '../art/brush.ts';
import * as wildlife from '../art/wildlife.js';
import { nextId, type PieceOptions } from '../b2/geo.js';
import { beaverWake, wake } from './beasts.ts';
import { betaWildlife } from '../../beta/wildlife.ts';
import { wings } from './birds.ts';
import type { ModelName } from './habits.ts';
import { buildModel, Parts } from './rig.ts';
import { markWater, mirrored, ripples, splash } from './ripples.ts';
import type { Model } from './rig.ts';

const flight: Partial<Record<keyof typeof wildlife, Parameters<typeof wings>[1]>> = {
  loon: {
    posture: 'diver',
    shoulder: [0.09, 0.09, -0.1],
    inner: 0.26,
    outer: 0.3,
    chord: 0.19,
    colour: '#1d3542',
    hand: '#385166',
    tip: '#192937',
    tipShare: 0,
  },
  heron: {
    posture: 'wader',
    fingers: 5,
    shoulder: [0.08, 0.81, 0.055],
    inner: 0.36,
    outer: 0.44,
    chord: 0.32,
    colour: '#7698ad',
    hand: '#55738c',
    tip: '#33516c',
    tipShare: 0.35,
  },
  gull: {
    posture: 'gull',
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
    colour: '#7d8c9a',
    hand: '#526075',
    tip: '#343e52',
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
  const mantle = species === 'gull' || species === 'heron' ? nextId() : undefined;
  wildlife[species]((joint, parent, [x, y, z], draw) => {
    parts.add(joint, parent, [-size * x, size * y, -size * z], (builder) => {
      builder.root = facing;
      draw(builder);
    });
  }, mantle);
  const wing = flight[species];
  if (wing) wings(parts, wing, true, mantle);
  if (species === 'heron') {
    ripples(parts, ['L', 'R'], [0.014, 0.018], [
      [0, 0.0105, '#6b4a35'],
      [0.12, 0.0105, '#75533a'],
      [0.25, 0.015, '#7a553c'],
      [0.36, 0.014, '#6f5a4c'],
      [0.5, 0.018, '#66727c'],
      [0.62, 0.03, '#6f8aa2'],
    ]);
    mirrored(parts, 10, 2, 2);
    splash(parts);
  }
  if (species === 'otter') wake(parts, 'front', [0, 0, -0.45], 1.6, 0.4);
  if (species === 'beaver') beaverWake(parts);
  if (species === 'beaver' || species === 'otter' || species === 'gull') mirrored(parts, species === 'beaver' ? 3 : 8, 1);
  return markWater(buildModel(name, 527, parts.specs, FeatherBrush));
}
