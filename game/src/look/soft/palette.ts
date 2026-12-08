/**
 * The soft look's light and colour for one moment: the hour (the game's own clock, `selectTimeOfDay`) and the
 * weather as the old look eases it (`WeatherLook`). Pure: no three.js objects are kept, only numbers, so it is tested
 * on its own (`tests/look/soft/palette.test.ts`).
 *
 * The day follows the old look's curves (`daylightAt`, `twilightAt`, `lampShareAt`), so a lamp is lit, a star shows
 * and the night begins at the same hours in both looks. The sun crosses the sky from about 06:00 in the east to
 * 21:00 in the west; at night the moon lights the land, cold and dim, so a night is dark and still playable.
 */
import { daylightAt, twilightAt } from '../daylight.ts';
import { lampShareAt, starsAt } from '../weather.ts';
import type { WeatherLook } from '../weather.ts';

export type Rgb = [number, number, number];
export type Direction = [number, number, number];

export interface SoftPalette {
  /** The sky straight up, at the horizon, and the haze things fade into (the fog's colour). */
  zenith: Rgb;
  horizon: Rgb;
  haze: Rgb;
  /** The light that throws shadows: the sun by day, the moon by night. Toward the light, unit. */
  key: Direction;
  keyColour: Rgb;
  keyIntensity: number;
  /** Where the sun and the moon are drawn, unit; each one's brightness in the sky, 0 to 1. */
  sun: Direction;
  moon: Direction;
  sunShown: number;
  moonShown: number;
  sunColour: Rgb;
  /** The sky's own light from above and the ground's from below. */
  hemiSky: Rgb;
  hemiGround: Rgb;
  hemiIntensity: number;
  /** Exponential-squared fog density: 90% of a shape is gone at the weather's visibility. */
  fogDensity: number;
  exposure: number;
  /** 0 to 1. */
  stars: number;
  cloud: number;
  cloudColour: Rgb;
  /** The share of a lamp's light that shows (the old look's `lampShareAt`). */
  lampShare: number;
  /** 0 day to 1 deep night. */
  night: number;
  waterDeep: Rgb;
  waterShallow: Rgb;
  foam: Rgb;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
const mixRgb = (from: Rgb, to: Rgb, share: number): Rgb => [mix(from[0], to[0], share), mix(from[1], to[1], share), mix(from[2], to[2], share)];
const scale = (colour: Rgb, by: number): Rgb => [colour[0] * by, colour[1] * by, colour[2] * by];
const grey = (colour: Rgb, share: number): Rgb => {
  const level = colour[0] * 0.3 + colour[1] * 0.55 + colour[2] * 0.15;
  return mixRgb(colour, [level, level, level], share);
};

/** A colour written as display hex, as plain 0..1 numbers (still display values: three turns them linear). */
export function rgb(hex: string): Rgb {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

/** Toward a bearing (0 north, -z; 90 east, +x) and an elevation, degrees. */
export function towards(bearingDegrees: number, elevationDegrees: number): Direction {
  const bearing = (bearingDegrees * Math.PI) / 180;
  const elevation = (elevationDegrees * Math.PI) / 180;
  return [Math.sin(bearing) * Math.cos(elevation), Math.sin(elevation), -Math.cos(bearing) * Math.cos(elevation)];
}

/** The sun's bearing and elevation at an hour: up at 06:00 in the east, highest at 13:30 in the south, down at 21:00 in the west. */
export function sunAt(hour: number): { bearing: number; elevation: number } {
  const arc = (hour - 6) / 15;
  return { bearing: 90 + arc * 180, elevation: 54 * Math.sin(Math.PI * arc) };
}

/** The moon: across the other half of the day, lower. */
export function moonAt(hour: number): { bearing: number; elevation: number } {
  const arc = (((hour - 20) % 24) + 24) % 24 / 11;
  return { bearing: 110 + arc * 140, elevation: arc <= 1 ? 6 + 34 * Math.sin(Math.PI * arc) : -10 };
}

/** The lowest the key light comes from, degrees, for the shading (the sun and moon drawn in the sky keep their own place). */
export const KEY_LOWEST = 28;

const DAY = {
  zenith: rgb('#5f93c9'), horizon: rgb('#cfe0ea'), haze: rgb('#c3d4dc'),
  sun: rgb('#fff1dc'), sunIntensity: 3.0, hemiSky: rgb('#b9d3ec'), hemiGround: rgb('#6a6640'), hemi: 1.6,
  cloud: rgb('#f4f6f7'), waterDeep: rgb('#1f4f63'), waterShallow: rgb('#4f8a86'), foam: rgb('#eef3ee'),
};
const DUSK = {
  zenith: rgb('#3e4a7e'), horizon: rgb('#f0a974'), haze: rgb('#b98a86'),
  sun: rgb('#ff9a5c'), hemiSky: rgb('#f0c2ae'), hemiGround: rgb('#6e5442'),
  cloud: rgb('#f3c4a4'), waterDeep: rgb('#273a5c'), waterShallow: rgb('#59607a'), foam: rgb('#f3d9c4'),
};
const NIGHT = {
  zenith: rgb('#0d1630'), horizon: rgb('#26355a'), haze: rgb('#1c2742'),
  moon: rgb('#a9bde6'), moonIntensity: 0.55, hemiSky: rgb('#3a4d80'), hemiGround: rgb('#1c1f28'), hemi: 0.75,
  cloud: rgb('#3a4560'), waterDeep: rgb('#0d1b2c'), waterShallow: rgb('#1d3346'), foam: rgb('#8796b0'),
};
/** Weather's colours: an overcast sky, a storm's, fog's. */
const OVERCAST = rgb('#b8c0c6');
const STORM = rgb('#4f5862');
const FOG = rgb('#d3d8d6');

/** How much stronger the sky's light is at the middle of dawn and dusk. */
export const DAWN_LIFT = 0.9;

/** The palette for an hour (0 to 24) and the weather as drawn. */
export function softPalette(hour: number, look: WeatherLook): SoftPalette {
  const day = daylightAt(hour);
  const twilight = twilightAt(hour);
  const night = 1 - day;
  const overcast = clamp01(look.overcast);
  const storm = clamp01(look.storm);
  const veil = clamp01(look.veil);

  // The sky: night to day, warmed at dawn and dusk, greyed by cloud, darkened by a storm, closed by fog.
  const sky = (dayColour: Rgb, duskColour: Rgb, nightColour: Rgb): Rgb => mixRgb(mixRgb(nightColour, dayColour, day), duskColour, twilight * 0.8);
  let zenith = sky(DAY.zenith, DUSK.zenith, NIGHT.zenith);
  let horizon = sky(DAY.horizon, DUSK.horizon, NIGHT.horizon);
  let haze = sky(DAY.haze, DUSK.haze, NIGHT.haze);
  let cloudColour = sky(DAY.cloud, DUSK.cloud, NIGHT.cloud);
  const weatherGrey = mixRgb(OVERCAST, STORM, storm);
  const dim = mix(1, 0.32, night);
  zenith = mixRgb(zenith, scale(weatherGrey, dim * 0.92), overcast * 0.85);
  horizon = mixRgb(horizon, scale(weatherGrey, dim * 1.05), overcast * 0.75);
  haze = mixRgb(haze, scale(weatherGrey, dim), overcast * 0.8);
  cloudColour = mixRgb(cloudColour, scale(weatherGrey, dim * 0.95), overcast * 0.6 + storm * 0.3);
  const fogColour = scale(FOG, mix(1, 0.3, night));
  zenith = mixRgb(zenith, fogColour, veil * 0.85);
  horizon = mixRgb(horizon, fogColour, veil);
  haze = mixRgb(haze, fogColour, veil);

  // The key light: the sun while it is up, the moon after, with a hand-over through twilight.
  const sunPlace = sunAt(hour);
  const moonPlace = moonAt(hour);
  const sun = towards(sunPlace.bearing, sunPlace.elevation);
  const moon = towards(moonPlace.bearing, moonPlace.elevation);
  const sunUp = clamp01(day * 1.2 - 0.1);
  const keyIsSun = sunUp > 0.15 && sunPlace.elevation > -2;
  // The light never grazes: a low sun or moon is lifted to `KEY_LOWEST` degrees for the shading (at 6 degrees a flat
  // shore at dawn took almost none of it and read purple-grey under the sky's blue, where today's look keeps it sand).
  const keyPlace = keyIsSun ? sunPlace : moonPlace.elevation > -5 ? moonPlace : { bearing: 200, elevation: 30 };
  const key = towards(keyPlace.bearing, Math.max(KEY_LOWEST, keyPlace.elevation));
  const sunColour = mixRgb(DAY.sun, DUSK.sun, clamp01(twilight * 1.1));
  const cover = clamp01(1 - overcast * 0.78 - storm * 0.15 - veil * 0.55);
  const keyColour = keyIsSun ? grey(sunColour, overcast * 0.5) : NIGHT.moon;
  const keyIntensity = keyIsSun ? DAY.sunIntensity * mix(0.8, 1, clamp01(sunPlace.elevation / 25)) * sunUp * cover
    : NIGHT.moonIntensity * clamp01(1 - overcast * 0.6) * (1 - veil * 0.5);

  let hemiSky = mixRgb(mixRgb(NIGHT.hemiSky, DAY.hemiSky, day), DUSK.hemiSky, twilight * 0.6);
  hemiSky = mixRgb(hemiSky, scale(weatherGrey, mix(1, 0.4, night)), overcast * 0.6);
  const hemiGround = mixRgb(mixRgb(NIGHT.hemiGround, DAY.hemiGround, day), DUSK.hemiGround, twilight * 0.6);
  // Cloud takes the sun away and gives a little more sky: an overcast day is flat, not dark. A storm is dark.
  // Dawn and dusk: a warm sky light, a little stronger, so a shore in the low sun's long shadow reads pink sand (wave B:
  // the dawn shore read mauve-grey under a violet twilight sky, 104,90,97 where today's look shows 183,157,141).
  const hemiIntensity = mix(NIGHT.hemi, DAY.hemi, day) * (1 + overcast * 0.35 * day) * (1 - storm * 0.3) * (1 + twilight * DAWN_LIFT);

  // Fog: 90% of a shape gone at the weather's visibility.
  const fogDensity = Math.sqrt(Math.log(10)) / Math.max(40, look.visibility);

  return {
    zenith, horizon, haze, key, keyColour, keyIntensity,
    sun, moon,
    sunShown: clamp01((sunPlace.elevation + 4) / 6) * clamp01(1 - overcast * 1.1) * (1 - veil),
    moonShown: clamp01((moonPlace.elevation + 2) / 5) * night * clamp01(1 - overcast * 1.2) * (1 - veil),
    sunColour,
    hemiSky, hemiGround, hemiIntensity,
    fogDensity,
    exposure: mix(1.0, 1.08, day) * (1 + twilight * 0.15),
    stars: starsAt(hour, look),
    cloud: clamp01(0.35 + overcast * 0.65),
    cloudColour,
    lampShare: lampShareAt(hour, look),
    night,
    waterDeep: mixRgb(mixRgb(sky(DAY.waterDeep, DUSK.waterDeep, NIGHT.waterDeep), [0.22, 0.27, 0.3], overcast * 0.45), [0.6, 0.64, 0.64], veil * 0.3),
    waterShallow: mixRgb(sky(DAY.waterShallow, DUSK.waterShallow, NIGHT.waterShallow), [0.36, 0.42, 0.42], overcast * 0.35),
    foam: sky(DAY.foam, DUSK.foam, NIGHT.foam),
  };
}
