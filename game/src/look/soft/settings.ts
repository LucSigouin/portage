/**
 * The soft look's three settings, on the game's own quality ladder (`look/quality.ts`): the player's preset sets the
 * ceiling, and each rung the ladder sheds can drop the soft look a setting.
 * - full: a sharp picture, the mirror on the water, a 2048 shadow map, models to the middle distance.
 * - middle: a quarter-size mirror, a smaller shadow, models nearer, less undergrowth.
 * - light: no mirror (the water shows the sky), the shadow over the nearest ground only, the fewest models.
 * Each has a triangle budget for a frame, every pass (the scene trial's: 2.0 M, 1.0 M, 0.45 M); `overBudget` says
 * when a view goes over, and the bench and the atlas fail on it.
 */
import type { Settings } from '../../settings/index.ts';

export type SoftTier = 'full' | 'middle' | 'light';
export const SOFT_TIERS: readonly SoftTier[] = ['full', 'middle', 'light'];

export interface SoftSettings {
  tier: SoftTier;
  /** The mirror's share of the screen each way; 0 draws none. */
  mirror: number;
  /**
   * The mirror is drawn every this many frames (1: each frame). Between, the water keeps the last mirror with the
   * matrix it was drawn with, so a reflection is at most a frame old; a fresh target or a jump redraws it at once.
   */
  mirrorEvery: number;
  /** Shadow map texels a side, and metres round the subject it covers; 0 casts none. */
  shadowMap: number;
  shadowReach: number;
  /** Metres from the eye a thing is drawn as its full model, then as its far copy. */
  full: number;
  far: number;
  /** The mainland forest past `forestAll` metres keeps `forestKeep` of its trees, each drawn wider to cover the hills. */
  forestAll: number;
  forestKeep: number;
  /** Metres from the eye undergrowth is drawn to (the dense layer, `dense.ts`). */
  under: number;
  /** Share of the undergrowth planted. */
  underShare: number;
  /** Most of the screen's pixels drawn each way (the render scale and the ladder's resolution still apply under it). */
  pixelRatio: number;
  /** Metres within which an animal's clip moves (past it the model holds its pose: a few pixels at that distance). */
  animalsMove: number;
  /** Triangles a frame, every pass. */
  budget: number;
  /** Multisampled edges. Chosen when the renderer is made (the setting the game starts at): the ladder cannot add it back. */
  msaa: boolean;
}

export const SOFT_SETTINGS: Readonly<Record<SoftTier, SoftSettings>> = {
  full: { tier: 'full', mirror: 0.5, mirrorEvery: 1, shadowMap: 2048, shadowReach: 60, full: 70, far: 220, forestAll: Infinity, forestKeep: 1, under: 110, underShare: 1, pixelRatio: 2, animalsMove: 140, budget: 2_000_000, msaa: true },
  middle: { tier: 'middle', mirror: 0.25, mirrorEvery: 2, shadowMap: 1024, shadowReach: 45, full: 40, far: 130, forestAll: 400, forestKeep: 0.5, under: 70, underShare: 0.5, pixelRatio: 1, animalsMove: 80, budget: 1_000_000, msaa: false },
  light: { tier: 'light', mirror: 0, mirrorEvery: 1, shadowMap: 1024, shadowReach: 30, full: 24, far: 80, forestAll: 200, forestKeep: 0.22, under: 32, underShare: 0.2, pixelRatio: 1, animalsMove: 45, budget: 450_000, msaa: false },
};

/** The rung of the frame-rate ladder from which a setting is shed: rung 4 drops full to middle, rung 9 middle to light. */
export const TIER_RUNGS: Readonly<Record<SoftTier, number>> = { full: 0, middle: 4, light: 9 };

/** `?soft=full|middle|light` pins a setting (for timing and pictures); anything else leaves it to the preset and the ladder. */
export function pinnedTier(text: string | null): SoftTier | null {
  return text === 'full' || text === 'middle' || text === 'light' ? text : null;
}

/** The setting for the player's graphics preset and the ladder's rung. A pinned setting wins. */
export function softTier(graphics: Pick<Settings['graphics'], 'qualityPreset'> | null, rung: number, pinned: SoftTier | null = null): SoftTier {
  if (pinned) return pinned;
  const ceiling: SoftTier = graphics?.qualityPreset === 'low' ? 'light' : graphics?.qualityPreset === 'medium' ? 'middle' : 'full';
  const shed: SoftTier = rung >= TIER_RUNGS.light ? 'light' : rung >= TIER_RUNGS.middle ? 'middle' : 'full';
  return SOFT_TIERS[Math.max(SOFT_TIERS.indexOf(ceiling), SOFT_TIERS.indexOf(shed))];
}

/** Null when a frame's triangles are inside the setting's budget, or the words saying by how much it is over. */
export function overBudget(tier: SoftTier, triangles: number): string | null {
  const budget = SOFT_SETTINGS[tier].budget;
  return triangles > budget ? `OVER BUDGET (${tier}): ${triangles} triangles a frame against ${budget}` : null;
}

/** Metres the eye may move, or radians it may turn, before a skipped mirror is redrawn at once (a jump, a cut). */
export const MIRROR_JUMP = { metres: 1.5, radians: 0.12 };

/** Whether this frame draws the mirror: each `every` frames, and at once on a fresh target or after a jump. */
export function mirrorDue(frame: number, every: number, fresh: boolean, moved: number, turned: number): boolean {
  return fresh || every <= 1 || moved > MIRROR_JUMP.metres || turned > MIRROR_JUMP.radians || frame % every === 0;
}
