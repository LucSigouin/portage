import { COUNTRY } from './country.ts';
import type { LakePortage } from './lakes.ts';

/** Jar 4's carry south of Pointer Landing. The first leg runs 80 m up from the beach.
 * The fish blaze stands halfway up that leg. The map, trail art and pickup use this same point. */
export const HOURGLASS = COUNTRY.links.find((link): link is LakePortage => link.kind === 'portage' && link.id === 'c-p1')!;
export const CARRY_START = HOURGLASS.path[0];
const bend = HOURGLASS.path[1];
export const FISH_BLAZE = { x: (CARRY_START.x + bend.x) / 2, z: (CARRY_START.z + bend.z) / 2 };
export const TRAIL_FISH = 2;
