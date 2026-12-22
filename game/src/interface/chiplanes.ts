/** Which row each compass label hangs in, so no two are written over each other. Pure: no page is read here. */
import type { CompassMarkModel } from '../client/contracts.ts';

/** The strip shows 90 degrees either side of dead ahead. Marks further round than this are pinned to its end with an arrow. */
export const COMPASS_PIN = 84;

const ORDER: Partial<Record<CompassMarkModel['kind'], number>> = { quest: 0, side: 1, ping: 2, canoe: 3, respawn: 4 };
/** The canoe and the camp have always hung a row down: they are where you were, not where you go. */
const FIRST_LANE: Partial<Record<CompassMarkModel['kind'], number>> = { canoe: 1, respawn: 1 };
/** A letter of the hand at the label's size, and the label's own padding, rem. A little wide on purpose. */
const LETTER_REM = 0.43;
const PADDING_REM = 1.4;

export function chipLanes(marks: readonly CompassMarkModel[], stripRem: number): Map<string, number> {
  const degree = stripRem / 180;
  const half = stripRem / 2;
  const lanes = new Map<string, number>();
  const taken: { from: number; to: number }[][] = [];
  const hung = marks.filter((mark) => ORDER[mark.kind] !== undefined)
    .sort((first, second) => ORDER[first.kind]! - ORDER[second.kind]!);
  for (const mark of hung) {
    const text = mark.distanceText ? `${mark.label} · ${mark.distanceText}` : mark.label;
    const width = text.length * LETTER_REM + PADDING_REM;
    const centre = Math.max(-COMPASS_PIN, Math.min(COMPASS_PIN, Math.round(mark.relativeDegrees))) * degree;
    // The label slides inward at the strip's ends, as the stylesheet has it.
    const from = Math.max(-half, Math.min(half - width, centre - width / 2));
    let lane = FIRST_LANE[mark.kind] ?? 0;
    while (taken[lane]?.some((other) => from < other.to && from + width > other.from)) lane += 1;
    (taken[lane] ??= []).push({ from, to: from + width });
    lanes.set(mark.id, lane);
  }
  return lanes;
}
