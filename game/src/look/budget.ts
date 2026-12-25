/**
 * What a frame may draw (stage 4, builder 4c), in counts the graphics card cannot argue with: instances, triangles
 * and draw calls a pass. `tests/look/budget.test.ts` holds the forest and the room left for animals to it.
 *
 * Where the numbers come from (scratch/map/s4look/NOTES.md):
 * - Before stage 4, the dearest eye's colour pass drew 307 014 triangles in 188 calls (the hill top, 49 shore stands
 *   in it), and the whole frame took 12.5 ms on this Mac with its display on (rung 0, 1920 x 1080): 4.2 ms of room.
 * - The cuts of stage 4 (the mirror's reach, the pen in the fog) take pixels, not triangles: they leave the counts
 *   as they were on a clear day.
 * - Draw calls cost the script about 3 microseconds each (1.3 to 1.6 ms for 152 to 524): the forest adds two a pass,
 *   whatever its size, and so may the animals.
 * - What the forest's first form costs, measured inside one page with the forest shown, hidden, shown again (whole
 *   runs shift by up to 3 ms on this Mac, so only a comparison inside one page counts; s4look/run-fc.log, 2026-11-15
 *   22:23, load 2.2 to 2.9, three rounds, middle, display on): +2.9 ms at the launch (11.8 against 8.9), +1.9 off Home
 *   Knoll, +3.8 on the lawn, +2.1 at the hill top, **+4.2 at the forest's dearest eye (12.9 against 8.7)**. So 3.8 ms
 *   of room is left at that eye, for the animals and everything else. Which part pays (near trees, spires, the pen's
 *   buffer) could not be told apart at load 2.2 to 3.9 (s4look/run-fp.log): to be split on a quiet Mac.
 * So the budget is set at what was measured and not past it. Its dearest eye (tests/look/budget.test.ts) is the
 * probe's fifth eye, and the forest may not grow until that split is done.
 */

/** The scene before any forest, at its dearest eye: one pass. */
export const SCENE_BEFORE = { triangles: 307_014, calls: 188 } as const;

/** The forest: full trees on the tiles within 650 m, spires on every other. */
export const FOREST_BUDGET = {
  /** Full trees drawn at once, from any eye. */
  nearTrees: 24_000,
  /** Trees in the whole country (each a spire when far). */
  trees: 110_000,
  /** Triangles of one pass, from any eye: near trees in full, every tree's spire (a near one's folded to nothing). */
  triangles: 981_000,
  /** Draw calls a pass, however many trees. */
  calls: 2,
} as const;

/** The room kept for animals, packed in the nearby wildlife drawing. */
export const ANIMAL_BUDGET = { animals: 60, trianglesEach: 400, calls: 4 } as const;

/** Three two-triangle fans per root, three roots per granite shelf.
 * Move 18,840 triangles from the forest allowance to the existing ground batch. One batch each for wings and chalk.
 * Allow for two permanent fires near the eye, 16 instances of 96 triangles,
 * and the smoke at First Fire, a 24-segment strip. */
export const ISLAND_BUDGET = {
  cragTriangles: 1100, roots: 5400, wings: 28, hearths: 2, smokeSegments: 24, ringTriangles: 256, calls: 6,
} as const;

/** One pass of the whole frame, at most: the scene, the forest and the animals together. */
export const FRAME_BUDGET = { triangles: 1_350_000, calls: 200 } as const;
