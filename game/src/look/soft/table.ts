/**
 * The model table's pure half: the rows of the manifest, the aliases of the first Blender batch, the misfits, the
 * ground-fit check, and `buildTable`. No three.js loaders here, so `game/tools/sync-soft-models.mjs` (plain Node) and
 * the unit tests read the same table the game builds.
 */

import { WALK_ON_LANDMARKS } from '../../data/footprints.ts';

/** One row of a folder's `models.json`, as the dev server hands it on. */
export interface ModelRow {
  id?: string;
  name?: string;
  file: string;
  url: string;
  farUrl?: string | null;
  folder: string;
  triangles?: number;
  clips?: string[];
  parts?: string[];
  /** The file's own box, metres, as the sync script measured it: [min x, y, z, max x, y, z]. */
  box?: number[];
}

/** The first Blender batch's files by name, for the catalogue ids they stand in for (fitted to the coded height). */
export const ALIASES: Readonly<Record<string, string>> = {
  'prop/spruce-1': 'spruce-small', 'prop/spruce-2': 'spruce', 'prop/spruce-3': 'spruce', 'prop/spruce-4': 'spruce-tall',
  'prop/pine-1': 'pine', 'prop/pine-2': 'pine',
  'prop/birch-1': 'birch', 'prop/birch-2': 'birch', 'prop/birch-3': 'birch',
  'prop/scrub-1': 'bush', 'prop/scrub-2': 'bush',
  'prop/boulder-1': 'rock-a', 'prop/boulder-2': 'rock-b', 'prop/boulder-3': 'boulder',
  'prop/reed-1': 'reeds', 'prop/reed-2': 'reeds',
  'node/spruce': 'spruce', 'node/birch': 'birch',
  'animal/moose': 'moose',
  'crew/player-1': 'figure', 'crew/player-2': 'figure', 'crew/player-3': 'figure', 'crew/player-4': 'figure',
  'crew/odile': 'figure', 'crew/wren': 'figure', 'crew/tink': 'figure', 'crew/tom': 'figure',
  // The dense layer's own kinds (`dense.ts`): not in the catalogue, drawn only in the soft look.
  'dense/fern': 'fern', 'dense/deadfall': 'deadfall', 'dense/bush': 'bush', 'dense/rock': 'rock-a', 'dense/reeds': 'reeds',
};

/**
 * Models that landed but do not fit what the rules hold: drawn as their coded stand-in until remade, with the reason.
 * Empty since 2026-12-07: the quarry cut, out until then (the camera ended inside it), was refitted by the places
 * fixer and now passes the ground check (`groundFit`); its blocks are lifted onto the rules' bench tops and never fade
 * (`walkedOn`, `benchLift` in `dress.ts`).
 */
export const MISFITS: Readonly<Record<string, string>> = {};


/** How far an exact model's ground size may be off its coded shape's, per axis, before it is refused (15%). */
export const FIT_TOLERANCE = 0.15;

/** A box as [min x, y, z, max x, y, z]. */
export type Box6 = readonly number[];

export interface GroundFit {
  /** Model size over coded size, on x and on z. */
  ratios: [number, number];
  /** False when either ground axis is more than `FIT_TOLERANCE` off: the coded stand-in is drawn instead. */
  ok: boolean;
  /** Scale on x, y, z and the shift after it that put the model's ground box on the coded one (y keeps the model's proportions). */
  scale: [number, number, number];
  shift: [number, number, number];
}

/**
 * Fit an exact model to the coded shape it stands for: its ground (x and z) stretched to the coded box and centred on
 * it, so what is drawn is what blocks; its height scaled by the mean of the two ground scales (a model keeps its own
 * proportions up: a chimney's smoke is not squashed into the coded roof), its base kept where the model has it.
 */
export function groundFit(model: Box6, coded: Box6): GroundFit {
  const size = (box: Box6, axis: number): number => Math.max(1e-6, box[axis + 3] - box[axis]);
  const ratios: [number, number] = [size(model, 0) / size(coded, 0), size(model, 2) / size(coded, 2)];
  const ok = ratios.every((ratio) => Math.abs(ratio - 1) <= FIT_TOLERANCE + 1e-9);
  const sx = 1 / ratios[0];
  const sz = 1 / ratios[1];
  const sy = (sx + sz) / 2;
  const centre = (box: Box6, axis: number): number => (box[axis] + box[axis + 3]) / 2;
  return {
    ratios, ok, scale: [sx, sy, sz],
    shift: [centre(coded, 0) - centre(model, 0) * sx, 0, centre(coded, 2) - centre(model, 2) * sz],
  };
}

/**
 * Landmarks drawn to fit each site's own ground in the old look (`look/landmarks.ts` `FITTED_KINDS`): no one box to
 * fit to. The soft look lays their model along each site's coded drawing instead (`dock.ts`).
 */
export const SITE_FITTED: ReadonlySet<string> = new Set(['landmark/dock']);

/** Ids whose exact model is fitted to its coded box by ground (`groundFit`): props, nodes and landmarks, not the site-fitted ones. */
export function fitsByGround(id: string): boolean {
  return /^(prop|node|landmark)\/[\w-]+$/.test(id) && !id.endsWith('-far') && !SITE_FITTED.has(id);
}

/**
 * Landmarks the walker stands on (`data/footprints.ts` `WALK_ON_LANDMARKS`: the quarry's benches, a dam's crest):
 * their model never fades near the eye. The play camera rides over their floors and, at the quarry, inside the bench
 * a row up; as in the old look, the eye then sees out through the block's back faces instead of a dithered hole.
 */
export function walkedOn(id: string): boolean {
  const match = /^landmark\/(\w+)$/.exec(id);
  return match !== null && (WALK_ON_LANDMARKS as readonly string[]).includes(match[1]);
}

export interface TableEntry {
  row: ModelRow;
  /** True when the row named this id itself; false when it came by `ALIASES` (then it is fitted to the coded height). */
  exact: boolean;
}

/** Build the table from the server's rows: exact ids first, then aliases for ids no row names. Pure. */
export function buildTable(rows: readonly ModelRow[], misfits: Readonly<Record<string, string>> = MISFITS): Map<string, TableEntry> {
  const table = new Map<string, TableEntry>();
  for (const row of rows) {
    if (typeof row.id === 'string' && row.id.includes('/') && !table.has(row.id) && !(row.id in misfits)) table.set(row.id, { row, exact: true });
  }
  const byName = new Map<string, ModelRow>();
  for (const row of rows) {
    const name = row.name ?? row.file.replace(/\.glb$/, '');
    if (!byName.has(name)) byName.set(name, row);
  }
  for (const [id, name] of Object.entries(ALIASES)) {
    if (table.has(id)) continue;
    const row = byName.get(name);
    if (row) table.set(id, { row, exact: false });
  }
  return table;
}

