import { siteOf } from '../../world/kit.ts';

// The hillside below the workings. Subtract the
// landmark's bearing and keep the game's actual slope under the machinery.
let site;
export const heightAt = (x, z) => 9.1 + (site ??= siteOf('quarry_cut')).ground(-x, -z - 9.25);
