/**
 * The kinds of undergrowth the soft look draws, each from a model that exists (`game/public/soft/models.json`) or a
 * coded shape (`coded.ts`), and the rule each lives by:
 *
 * - `tallest`: metres it stands at its biggest, the model brought down to it when it is taller.
 * - `hard`: it looks solid (a rock, a log, a stump, a sapling's stem). A walker passes through everything the soft
 *   look adds, so a hard thing taller than `STEP_OVER` stands only where the rules already stop a walker: in the
 *   thick bush, or inside a solid (a trunk, a boulder, a crag, a landmark). On open ground a hard thing is low, or
 *   sunk into the ground (`sink`) until no more than `STEP_OVER` of it shows: a rotten log half in the moss.
 * - `reach`: the share of the setting's undergrowth reach it is drawn to. Small things go first with distance.
 * - `far`: drawn from the model's far copy (fewer triangles) when it has one.
 */
import type { CodedShape } from './coded.ts';

export type DenseKind =
  | 'tuft' | 'grass' | 'sedge' | 'fern' | 'flowers' | 'fireweed' | 'moss' | 'pebble' | 'stone' | 'rock'
  | 'bush' | 'shrub' | 'birchling' | 'spruceling' | 'log' | 'stumps' | 'stump' | 'reeds' | 'lily' | 'ash' | 'nest';

export interface KindSpec {
  /** Catalogue id of the model, or null for a coded shape. */
  model: string | null;
  /** The coded shape: the kind itself when it has no model, or the stand-in when its model is missing. */
  coded: CodedShape;
  /** Metres at its biggest (placement scale 1). A coded kind is drawn as made: its shape is this tall. */
  tallest: number;
  hard: boolean;
  reach: number;
  far?: boolean;
  /** Past `LOD_SHARE` of its reach a model kind is drawn as this coded shape instead (a few triangles). */
  lod?: CodedShape;
}

/** The share of a kind's reach past which it is drawn as its coded stand-in (`lod`). */
export const LOD_SHARE = 0.34;

/** The most of a hard thing that may stand above open ground a walker crosses, metres. */
export const STEP_OVER = 0.32;

export const KINDS: Readonly<Record<DenseKind, KindSpec>> = {
  tuft: { model: null, coded: 'tuft', tallest: 0.42, hard: false, reach: 0.34 },
  grass: { model: 'prop/sedge-1', coded: 'tuft', tallest: 0.5, hard: false, reach: 0.85, lod: 'tuft' },
  sedge: { model: 'prop/sedge-2', coded: 'tuft', tallest: 0.55, hard: false, reach: 0.85, lod: 'tuft' },
  fern: { model: 'dense/fern', coded: 'fan', tallest: 0.55, hard: false, reach: 1, lod: 'fan' },
  flowers: { model: null, coded: 'flowers', tallest: 0.4, hard: false, reach: 0.6 },
  fireweed: { model: null, coded: 'fireweed', tallest: 1.15, hard: false, reach: 1 },
  moss: { model: null, coded: 'moss', tallest: 0.1, hard: false, reach: 0.5 },
  pebble: { model: 'prop/boulder-1', coded: 'lump', tallest: 0.18, hard: true, reach: 0.4, far: true, lod: 'lump' },
  stone: { model: 'prop/boulder-2', coded: 'lump', tallest: 0.3, hard: true, reach: 0.7, far: true, lod: 'lump' },
  rock: { model: 'prop/boulder-3', coded: 'lump', tallest: 0.9, hard: true, reach: 1, far: true },
  bush: { model: 'prop/scrub-1', coded: 'fan', tallest: 0.45, hard: false, reach: 1, lod: 'fan' },
  shrub: { model: 'dense/bush', coded: 'fan', tallest: 0.8, hard: false, reach: 1, lod: 'fan' },
  birchling: { model: 'prop/birch-1', coded: 'fan', tallest: 2.2, hard: true, reach: 1, far: true },
  spruceling: { model: 'prop/spruce-1', coded: 'fan', tallest: 1.9, hard: true, reach: 1, far: true },
  log: { model: 'dense/deadfall', coded: 'lump', tallest: 0.66, hard: true, reach: 1 },
  stumps: { model: 'animal/beaverStumps', coded: 'stump', tallest: 0.55, hard: true, reach: 0.8 },
  stump: { model: null, coded: 'stump', tallest: 0.3, hard: true, reach: 0.7 },
  reeds: { model: 'prop/reed-1', coded: 'tuft', tallest: 1.4, hard: false, reach: 1, lod: 'tuft' },
  lily: { model: null, coded: 'lily', tallest: 0.07, hard: false, reach: 0.55 },
  ash: { model: null, coded: 'ash', tallest: 0.11, hard: false, reach: 0.6 },
  nest: { model: 'animal/loonNest', coded: 'moss', tallest: 0.16, hard: false, reach: 0.6 },
};

export const DENSE_KINDS = Object.keys(KINDS) as DenseKind[];

/** Kinds low enough to stand round a thing the player gathers without hiding it, metres. */
export const LOW = 0.32;

/** Metres a placement shows above the ground: its kind's tallest, times its scale, less what is sunk. */
export function shownHeight(kind: DenseKind, scale: number, sink = 0): number {
  return KINDS[kind].tallest * scale - sink;
}

/** One thing of the undergrowth where it stands. `y` is its base (below the ground when sunk); `tint` multiplies its colour. */
export interface DensePlacement {
  kind: DenseKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  /** 0 to 1: the order it is thinned in with distance (low rolls stay longest). */
  roll: number;
  tint?: [number, number, number];
}
