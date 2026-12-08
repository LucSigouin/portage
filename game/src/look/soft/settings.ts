/**
 * The soft look's two settings, on the game's own quality ladder (`look/quality.ts`): the player's preset sets the
 * ceiling, and the ladder sheds full to light when frames run slow.
 * - full: a sharp picture, the mirror on the water, a 2048 shadow map, models to the middle distance.
 * - light: no mirror (the water shows the sky), the shadow over the nearest ground only, the fewest models.
 * A third, middle, setting (a quarter-size mirror, fewer triangles) was folded away on 2026-12-08: measured on this
 * Mac it cost what full costs, since a soft frame is bound by its draw calls and the CPU, which it barely cut.
 * Each has a triangle budget for a frame, every pass (the scene trial's: 2.0 M and 0.45 M); `overBudget` says
 * when a view goes over, and the bench and the atlas fail on it.
 */
import type { Settings } from '../../settings/index.ts';

export type SoftTier = 'full' | 'light';
export const SOFT_TIERS: readonly SoftTier[] = ['full', 'light'];

export interface SoftSettings {
  tier: SoftTier;
  /** The mirror's share of the screen each way; 0 draws none. */
  mirror: number;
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
  full: { tier: 'full', mirror: 0.5, shadowMap: 2048, shadowReach: 60, full: 70, far: 220, forestAll: Infinity, forestKeep: 1, under: 110, underShare: 1, pixelRatio: 2, animalsMove: 140, budget: 2_000_000, msaa: true },
  light: { tier: 'light', mirror: 0, shadowMap: 1024, shadowReach: 30, full: 24, far: 80, forestAll: 200, forestKeep: 0.22, under: 32, underShare: 0.2, pixelRatio: 1, animalsMove: 45, budget: 450_000, msaa: false },
};

/** The rung of the frame-rate ladder from which a setting is taken: rung 4 (where full used to drop to middle) drops it to light. */
export const TIER_RUNGS: Readonly<Record<SoftTier, number>> = { full: 0, light: 4 };

/** `?soft=full|light` pins a setting (for timing and pictures); anything else leaves it to the preset and the ladder. */
export function pinnedTier(text: string | null): SoftTier | null {
  return text === 'full' || text === 'light' ? text : null;
}

/** The setting for the player's graphics preset and the ladder's rung (the low preset is light, any other full). A pinned setting wins. */
export function softTier(graphics: Pick<Settings['graphics'], 'qualityPreset'> | null, rung: number, pinned: SoftTier | null = null): SoftTier {
  if (pinned) return pinned;
  const ceiling: SoftTier = graphics?.qualityPreset === 'low' ? 'light' : 'full';
  const shed: SoftTier = rung >= TIER_RUNGS.light ? 'light' : 'full';
  return SOFT_TIERS[Math.max(SOFT_TIERS.indexOf(ceiling), SOFT_TIERS.indexOf(shed))];
}

/** Null when a frame's triangles are inside the setting's budget, or the words saying by how much it is over. */
export function overBudget(tier: SoftTier, triangles: number): string | null {
  const budget = SOFT_SETTINGS[tier].budget;
  return triangles > budget ? `OVER BUDGET (${tier}): ${triangles} triangles a frame against ${budget}` : null;
}
