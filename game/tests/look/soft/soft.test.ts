/**
 * The soft look (`look/soft`, `?look=soft`): its pure parts, no graphics card. The palette by hour and weather, the
 * three settings and their budget, the model table, the undergrowth kept off what the game keeps clear, the clips,
 * and the far forest's thinning.
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS, NODES_BY_ISLAND } from '../../../src/data/index.ts';
import { keepOutCircles } from '../../../src/sim/index.ts';
import type { WeatherLook } from '../../../src/look/weather.ts';
import { softPalette, sunAt } from '../../../src/look/soft/palette.ts';
import { MIRROR_JUMP, SOFT_SETTINGS, SOFT_TIERS, TIER_RUNGS, mirrorDue, overBudget, pinnedTier, softTier } from '../../../src/look/soft/settings.ts';
import { ALIASES, MISFITS, buildTable } from '../../../src/look/soft/models.ts';
import type { ModelRow } from '../../../src/look/soft/models.ts';
import { DENSE_MOST, carryPlacements, densePlacements } from '../../../src/look/soft/dense.ts';
import { CAMP_CLEARING } from '../../../src/sim/scatter.ts';
import { COUNTRY } from '../../../src/data/country.ts';
import { dryRows, trailRows } from '../../../src/look/portage-trails.ts';
import { spotPosition } from '../../../src/data/index.ts';
import { terrainHeight } from '../../../src/sim/index.ts';
import { MISSING_CLIPS, clipFor } from '../../../src/look/soft/figure.ts';
import { keepTree, propNearest } from '../../../src/look/soft/dress.ts';
import { NEAR_FADE } from '../../../src/look/soft/materials.ts';

const weather = (over: Partial<WeatherLook> = {}): WeatherLook => ({
  overcast: 0, visibility: 4000, rain: 0, storm: 0, veil: 0, windX: 0, windZ: 0,
  ahead: 0, aheadStorm: 0, aheadRain: 0, aheadFog: 0, aheadClear: 1, ...over,
});
const brightness = (colour: [number, number, number]): number => colour[0] + colour[1] + colour[2];

describe('soft palette', () => {
  it('is day at noon and night at midnight, with the key light from above at noon', () => {
    const noon = softPalette(12, weather());
    const midnight = softPalette(0, weather());
    expect(noon.night).toBeLessThan(0.05);
    expect(midnight.night).toBeGreaterThan(0.9);
    expect(noon.key[1]).toBeGreaterThan(0.5);
    expect(brightness(noon.zenith)).toBeGreaterThan(brightness(midnight.zenith) * 2);
    expect(noon.sunShown).toBeGreaterThan(midnight.sunShown);
    expect(midnight.stars).toBeGreaterThan(noon.stars);
    expect(midnight.lampShare).toBeGreaterThan(noon.lampShare);
  });

  it('puts the sun up by day and under the ground at night', () => {
    expect(sunAt(12).elevation).toBeGreaterThan(30);
    expect(sunAt(0).elevation).toBeLessThan(0);
  });

  it('closes the air in fog and greys and darkens the sky in a storm', () => {
    const clear = softPalette(12, weather());
    const fog = softPalette(12, weather({ veil: 1, visibility: 120 }));
    const storm = softPalette(12, weather({ overcast: 1, storm: 1, rain: 1, visibility: 900 }));
    expect(fog.fogDensity).toBeGreaterThan(clear.fogDensity * 4);
    expect(brightness(storm.zenith)).toBeLessThan(brightness(clear.zenith));
    expect(storm.keyIntensity).toBeLessThan(clear.keyIntensity);
    // Greyer: the spread between channels shrinks; fog closes the sky to its own pale grey.
    const spread = (colour: [number, number, number]): number => Math.max(...colour) - Math.min(...colour);
    expect(spread(storm.zenith)).toBeLessThan(spread(clear.zenith));
    expect(spread(fog.zenith)).toBeLessThan(spread(clear.zenith) * 0.5);
  });

  it('gives finite numbers at every quarter hour in every weather', () => {
    for (const look of [weather(), weather({ veil: 1, visibility: 120 }), weather({ overcast: 1, storm: 1, rain: 1 })]) {
      for (let hour = 0; hour < 24; hour += 0.25) {
        const palette = softPalette(hour, look);
        for (const value of [...palette.zenith, ...palette.horizon, ...palette.key, palette.keyIntensity, palette.fogDensity, palette.exposure]) {
          expect(Number.isFinite(value)).toBe(true);
        }
      }
    }
  });
});

describe('soft settings', () => {
  it('holds the trial budgets: 2.0 M, 1.0 M and 0.45 M triangles a frame', () => {
    expect(SOFT_SETTINGS.full.budget).toBe(2_000_000);
    expect(SOFT_SETTINGS.middle.budget).toBe(1_000_000);
    expect(SOFT_SETTINGS.light.budget).toBe(450_000);
  });

  it('draws less at each step down', () => {
    for (let index = 1; index < SOFT_TIERS.length; index += 1) {
      const above = SOFT_SETTINGS[SOFT_TIERS[index - 1]];
      const below = SOFT_SETTINGS[SOFT_TIERS[index]];
      for (const key of ['mirror', 'shadowReach', 'full', 'far', 'under', 'underShare', 'pixelRatio', 'forestAll', 'forestKeep', 'budget'] as const) {
        expect(below[key], `${below.tier}.${key}`).toBeLessThanOrEqual(above[key]);
      }
    }
    expect(SOFT_SETTINGS.light.mirror).toBe(0);
  });

  it('saves time below full, not only triangles: no multisampling and a pixel ratio of 1 at middle and light', () => {
    expect(SOFT_SETTINGS.full.msaa).toBe(true);
    expect(SOFT_SETTINGS.middle.msaa).toBe(false);
    expect(SOFT_SETTINGS.light.msaa).toBe(false);
    expect(SOFT_SETTINGS.middle.pixelRatio).toBeLessThan(SOFT_SETTINGS.full.pixelRatio);
    expect(SOFT_SETTINGS.middle.pixelRatio).toBeLessThanOrEqual(1);
  });

  it('says when a frame is over its budget, and only then', () => {
    expect(overBudget('light', 450_000)).toBeNull();
    expect(overBudget('light', 450_001)).toMatch(/OVER BUDGET \(light\)/);
    expect(overBudget('full', 1_999_999)).toBeNull();
    expect(overBudget('middle', 1_200_000)).toMatch(/middle/);
  });

  it('follows the preset as a ceiling and the quality ladder down, a pin over both', () => {
    expect(softTier({ qualityPreset: 'high' }, 0)).toBe('full');
    expect(softTier({ qualityPreset: 'ultra' }, 0)).toBe('full');
    expect(softTier({ qualityPreset: 'medium' }, 0)).toBe('middle');
    expect(softTier({ qualityPreset: 'low' }, 0)).toBe('light');
    expect(softTier({ qualityPreset: 'high' }, TIER_RUNGS.middle - 1)).toBe('full');
    expect(softTier({ qualityPreset: 'high' }, TIER_RUNGS.middle)).toBe('middle');
    expect(softTier({ qualityPreset: 'high' }, TIER_RUNGS.light)).toBe('light');
    // The ladder never raises a setting above the preset.
    expect(softTier({ qualityPreset: 'low' }, 0)).toBe('light');
    expect(softTier({ qualityPreset: 'low' }, 0, 'full')).toBe('full');
    expect(softTier(null, 0)).toBe('full');
    expect(pinnedTier('middle')).toBe('middle');
    expect(pinnedTier('ultra')).toBeNull();
    expect(pinnedTier('light')).toBe('light');
    // The lightest setting was called phone until 2026-12-08 (the game is desktop only): no alias is kept.
    expect(pinnedTier('phone')).toBeNull();
    expect(SOFT_TIERS).toEqual(['full', 'middle', 'light']);
    expect(pinnedTier(null)).toBeNull();
  });
});

describe('soft model table', () => {
  const row = (file: string, extra: Partial<ModelRow> = {}): ModelRow => ({ file, url: `/__soft/x/${file}`, folder: 'x', ...extra });

  it('takes a row that names a catalogue id as exact, before any alias', () => {
    const table = buildTable([row('spruce.glb'), row('my-spruce.glb', { id: 'prop/spruce-2' })]);
    expect(table.get('prop/spruce-2')?.row.file).toBe('my-spruce.glb');
    expect(table.get('prop/spruce-2')?.exact).toBe(true);
    // The other ids the Blender batch's spruce stands for still come by alias, fitted.
    expect(table.get('prop/spruce-3')?.row.file).toBe('spruce.glb');
    expect(table.get('prop/spruce-3')?.exact).toBe(false);
  });

  it('keeps the first row for an id, and leaves out ids nothing stands for', () => {
    const table = buildTable([row('a.glb', { id: 'node/flint' }), row('b.glb', { id: 'node/flint' })]);
    expect(table.get('node/flint')?.row.file).toBe('a.glb');
    expect(table.has('prop/spruce-2')).toBe(false);
    expect(buildTable([]).size).toBe(0);
  });

  it('leaves a misfit model out: its coded stand-in is drawn', () => {
    const quarry = row('m.glb', { id: 'landmark/quarry_cut' });
    expect(buildTable([quarry], { 'landmark/quarry_cut': 'the camera ends inside it' }).has('landmark/quarry_cut')).toBe(false);
    // The refitted quarry passes the ground check and is off the list: it is drawn as its model.
    expect(MISFITS).not.toHaveProperty('landmark/quarry_cut');
    expect(buildTable([quarry]).has('landmark/quarry_cut')).toBe(true);
  });

  it('matches an alias by the row name before the file name', () => {
    const table = buildTable([row('x1.glb', { name: 'moose' })]);
    expect(table.get('animal/moose')?.row.file).toBe('x1.glb');
  });

  it('a model that lands is used with no code change: every alias names a catalogue-shaped id', () => {
    for (const id of Object.keys(ALIASES)) expect(id).toMatch(/^[a-z]+\/[a-z0-9-]+$/);
  });
});

describe('soft undergrowth', () => {
  it('is never inside the ground the game keeps clear, nor on a resource node, on every island; low cover only in a camp', () => {
    let total = 0;
    let inRing = 0;
    for (const island of ISLANDS) {
      const placements = densePlacements(island);
      total += placements.length;
      expect(placements.length).toBeLessThanOrEqual(DENSE_MOST);
      // The camp's clearing takes low cover now (grass, flowers, ferns): every other circle stays bare.
      const camp = island.camp ? spotPosition(island, island.camp.spot) : null;
      const isRing = (circle: { x: number; z: number; radius: number }): boolean => camp !== null && circle.x === camp.x && circle.z === camp.z && circle.radius === CAMP_CLEARING;
      const circles = keepOutCircles(island).filter((circle) => !isRing(circle));
      const nodes = NODES_BY_ISLAND[island.id] ?? [];
      for (const placed of placements) {
        if (camp && Math.hypot(camp.x - placed.x, camp.z - placed.z) < CAMP_CLEARING) {
          expect(['grass', 'flowers', 'fern']).toContain(placed.kind);
          inRing += 1;
        }
        for (const circle of circles) expect(Math.hypot(circle.x - placed.x, circle.z - placed.z)).toBeGreaterThanOrEqual(circle.radius);
        for (const node of nodes) expect(Math.hypot(node.position.x - placed.x, node.position.z - placed.z)).toBeGreaterThanOrEqual(2.4);
      }
    }
    expect(total).toBeGreaterThan(1000);
    expect(inRing).toBeGreaterThan(50);
  });

  it('grows by every carry, off its trail and on dry ground', () => {
    const carries = carryPlacements();
    expect(carries.length).toBeGreaterThanOrEqual(5);
    COUNTRY.links.filter((link) => link.kind === 'portage').forEach((link) => {
      const index = COUNTRY.links.indexOf(link);
      const carry = carries.find((each) => each.id === `carry-${index}`)!;
      expect(carry.placements.length).toBeGreaterThan(100);
      const rows = dryRows(trailRows(link, 7300 + index * 97), (x, z) => terrainHeight(x, z));
      for (const placed of carry.placements) {
        expect(placed.y).toBeGreaterThanOrEqual(0.3);
        // Off the trail: farther from every row's middle than that row's half width.
        for (const row of rows) {
          const along = (placed.x - row.x) * -row.acrossZ + (placed.z - row.z) * row.acrossX;
          if (Math.abs(along) > 0.45) continue;
          expect(Math.abs((placed.x - row.x) * row.acrossX + (placed.z - row.z) * row.acrossZ)).toBeGreaterThan(row.half);
        }
      }
    });
  });

  it('is the same every time for an island', () => {
    const island = ISLANDS[0];
    expect(densePlacements(island)).toEqual(densePlacements(island));
  });
});

describe('soft clips', () => {
  const at = (over: Partial<Parameters<typeof clipFor>[0]> = {}): Parameters<typeof clipFor>[0] => ({
    seat: null, paddling: 0, bailing: 0, asleep: 0, walking: 0, carrying: false, holding: null, ...over,
  } as Parameters<typeof clipFor>[0]);

  it('paddles, sits, bails and sleeps in the canoe', () => {
    expect(clipFor(at({ seat: 0, paddling: 1 }))).toBe('paddle');
    expect(clipFor(at({ seat: 0 }))).toBe('sit');
    expect(clipFor(at({ seat: 1, bailing: 1 }))).toBe(MISSING_CLIPS.bailing);
    expect(clipFor(at({ seat: 1, asleep: 1, paddling: 1 }))).toBe(MISSING_CLIPS.asleep);
  });

  it('carries the canoe, walks, chops with an edge, gathers by hand, stands', () => {
    expect(clipFor(at({ carrying: true, walking: 1 }))).toBe('portage');
    expect(clipFor(at({ walking: 1 }))).toBe('walk');
    expect(clipFor(at({ holding: 'hatchet' } as never), true)).toBe('chop');
    expect(clipFor(at({ holding: 'saw' } as never), true)).toBe('chop');
    expect(clipFor(at(), true)).toBe('gather');
    expect(clipFor(at())).toBe('idle');
  });
});

describe('soft far forest', () => {
  it('keeps every tree near, and the same share of trees far, each drawn wider', () => {
    expect(keepTree(5, 100, 220, 0.3)).toBe(1);
    expect(keepTree(5, 5000, Infinity, 1)).toBe(1);
    let kept = 0;
    for (let index = 0; index < 20000; index += 1) {
      const widen = keepTree(index, 900, 220, 0.3);
      if (widen > 0) {
        kept += 1;
        expect(widen).toBeCloseTo(1 / Math.sqrt(0.3));
      }
      expect(keepTree(index, 900, 220, 0.3)).toBe(widen);
    }
    expect(kept / 20000).toBeGreaterThan(0.27);
    expect(kept / 20000).toBeLessThan(0.33);
  });
});

describe('soft props by the eye', () => {
  it('leaves out only a far stand-in by the eye; anything near fades out (gone at 1.2 m, whole from 3.5 m) instead of popping', () => {
    expect(propNearest('prop/birch-far')).toBeGreaterThan(40);
    for (const id of ['prop/birch-1', 'prop/spruce-3', 'node/birch', 'landmark/steeple', 'forest/tree', 'figure/crew']) expect(propNearest(id)).toBe(0);
    expect(NEAR_FADE.gone).toBeGreaterThan(0.5);
    expect(NEAR_FADE.whole).toBeGreaterThan(NEAR_FADE.gone);
    expect(NEAR_FADE.whole).toBeLessThan(5);
  });
});

describe('the middle setting is cheaper than full', () => {
  it('draws the mirror (a second drawing of the world) every second frame; full every frame', () => {
    expect(SOFT_SETTINGS.full.mirrorEvery).toBe(1);
    expect(SOFT_SETTINGS.middle.mirrorEvery).toBe(2);
    expect(SOFT_SETTINGS.middle.mirror).toBeGreaterThan(0);
    const drawn = (every: number): number => Array.from({ length: 60 }, (_, frame) => mirrorDue(frame, every, false, 0.05, 0.01)).filter(Boolean).length;
    expect(drawn(SOFT_SETTINGS.full.mirrorEvery)).toBe(60);
    expect(drawn(SOFT_SETTINGS.middle.mirrorEvery)).toBe(30);
  });

  it('redraws a skipped mirror at once on a fresh target, a jump or a sharp turn, so a reflection is never from elsewhere', () => {
    expect(mirrorDue(1, 2, true, 0, 0)).toBe(true);
    expect(mirrorDue(1, 2, false, MIRROR_JUMP.metres + 0.1, 0)).toBe(true);
    expect(mirrorDue(1, 2, false, 0, MIRROR_JUMP.radians + 0.01)).toBe(true);
    expect(mirrorDue(1, 2, false, 0.1, 0.01)).toBe(false);
    expect(mirrorDue(2, 2, false, 0.1, 0.01)).toBe(true);
  });
});

