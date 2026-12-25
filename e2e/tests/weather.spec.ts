/**
 * The weather and the night, checked in a real browser on the real graphics card:
 *
 * - calm: paused in a storm at night with the lantern lit, not one pixel changes; playing, the picture's
 *   brightness never jumps from one frame to the next; and with a still camera the land changes only where
 *   a rain stroke is drawn (with the strokes left out, `&rain=0`, not one pixel of it changes);
 * - clear, rain, storm and fog are told apart, afloat: by the sky, the far shore, the water and the rain;
 * - night: the lantern makes the canoe and the water round it plainly brighter, and the canoe still shows
 *   with the lantern dark;
 * - true to the rules: the rain eases in when the rules start it, and holds still when the game is paused;
 *   the sky shows the next weather standing upwind as its time nears;
 * - it holds 55 frames a second in a storm, at night, and in a storm at night, at 1920×1080 on rung 0;
 * - the heroes are drawn at the window's size with the full pen in a storm at night on the ladder's last rung;
 * - the ladder's first rung sheds the weather's fine work and nothing else;
 * - a rain stroke stops at what stands in front of it: none shows through the canoe and its crew, none through the ground;
 * - the lantern's pool on the water is drawn in strokes of lamp light, and a whitecap near the eye is a pen stroke, not a band.
 *
 * Needs the dev server (PORTAGE_URL, default http://localhost:5221).
 *
 * PORTAGE_LOOK_BREAK adds switches to every address: `&bench=24` fails the frame rate, `&hero=0` the heroes.
 * The other checks are broken in the source: see "Weather and night" in game/LOOK.md.
 */
import { setDynamicResolution } from './resolution';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
const BREAK = process.env.PORTAGE_LOOK_BREAK ?? '';

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  launchOptions: { args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(240_000);

interface Probe {
  canvasWidth: number;
  canvasHeight: number;
  drawingWidth: number;
  drawingHeight: number;
  hero: { windows: { x: number; y: number; w: number; h: number }[]; pixelsPerCanvasPixel: number; inkScale: number; fine: number };
  weather: {
    rain: number; storm: number; veil: number; overcast: number; visibility: number; wind: [number, number]; ahead: number;
    stars: number; lampShare: number; wet: number; strokes: number; fallen: [number, number, number]; pools: number; glows: number;
  };
  rung: number;
  quality: { weather: number; reflection: number; fine: number; ink: number; resolution: number };
  shed: string;
}

/** Strokes in a full storm (RAIN_STROKES in game/src/look/rain.ts). */
const STORM_STROKES = 2400;

/** Run in the page before a staging line: `W(kind, next)` sets the rules' weather, `H(hour)` the rules' clock. */
const STAGE = `
  const W = (kind, next) => { const w = game.weather; w.kind = kind; w.secondsRemaining = 240; w.nextKind = next ?? (kind === 'clear' ? 'rain' : 'clear');
    w.stormLevel = kind === 'storm' ? 1 : 0; w.windSpeed = w.windTarget = { clear: 4, fog: 1.5, rain: 6, storm: 10 }[kind]; };
  const H = (hour) => { game.time = Math.floor(game.time / 1440) * 1440 + hour * 60; };
`;

function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() !== 'error' && message.type() !== 'warning') return;
    if (!message.text().includes('GL Driver Message')) problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function open(page: Page, query: string, settleMilliseconds = 1500): Promise<void> {
  await page.goto(`${BASE}/?${query}${BREAK}`);
  await page.waitForFunction(() => {
    const view = (window as unknown as { portage?: { worldView?: { probe?: () => { drawingWidth: number } } } }).portage?.worldView;
    return view?.probe !== undefined && view.probe().drawingWidth > 0;
  });
  await page.addStyleTag({ content: '#interface { visibility: hidden !important; }' });
  await page.waitForTimeout(settleMilliseconds);
}

const probe = (page: Page): Promise<Probe> =>
  page.evaluate(() => (window as unknown as { portage: { worldView: { probe: () => Probe } } }).portage.worldView.probe());

/** Change the rules' state in the page (`game`, `session` and `view` are in scope, with `W` and `H`). `settle` lands the look on it at once. */
async function stage(page: Page, code: string, settle = true, waitMilliseconds = 700): Promise<void> {
  await page.evaluate(([body, land]) => {
    const { session, worldView } = (window as unknown as { portage: { session: { game: unknown }; worldView: { settle: () => void } } }).portage;
    new Function('game', 'session', 'view', body as string)(session.game, session, worldView);
    if (land) worldView.settle();
  }, [`${STAGE}\n${code}`, settle] as const);
  await page.waitForTimeout(waitMilliseconds);
}

/** What two captures of one size are, pixel against pixel: how many differ, and each one's mean brightness (0 to 255). */
async function compare(page: Page, first: Buffer, second: Buffer): Promise<{ different: number; total: number; brightness: [number, number] }> {
  return page.evaluate(async ([firstPng, secondPng]) => {
    const pixelsOf = async (base64: string): Promise<ImageData> => {
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height);
    };
    const [left, right] = [await pixelsOf(firstPng), await pixelsOf(secondPng)];
    let different = 0;
    const sums = [0, 0];
    for (let offset = 0; offset < left.data.length; offset += 4) {
      if (left.data[offset] !== right.data[offset] || left.data[offset + 1] !== right.data[offset + 1] || left.data[offset + 2] !== right.data[offset + 2]) different += 1;
      sums[0] += left.data[offset] * 0.3 + left.data[offset + 1] * 0.5 + left.data[offset + 2] * 0.2;
      sums[1] += right.data[offset] * 0.3 + right.data[offset + 1] * 0.5 + right.data[offset + 2] * 0.2;
    }
    const total = left.data.length / 4;
    return { different, total, brightness: [sums[0] / total, sums[1] / total] as [number, number] };
  }, [first.toString('base64'), second.toString('base64')]);
}

/** A capture's mean brightness, how much drawn detail it holds (the mean brightness step between neighbours), and the share of it that is white marks. */
async function measure(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<{ brightness: number; contrast: number; marks: number }> {
  const png = await page.screenshot({ clip });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const at = (x: number, y: number): number => { const offset = (y * width + x) * 4; return data[offset] * 0.3 + data[offset + 1] * 0.5 + data[offset + 2] * 0.2; };
    let sum = 0;
    let steps = 0;
    for (let y = 0; y < height - 1; y += 1) {
      for (let x = 0; x < width - 1; x += 1) {
        const here = at(x, y);
        sum += here;
        steps += Math.max(Math.abs(at(x + 1, y) - here), Math.abs(at(x, y + 1) - here));
      }
    }
    const total = (width - 1) * (height - 1);
    // White marks: pixels far brighter than the capture's own mean.
    let marks = 0;
    for (let y = 0; y < height - 1; y += 1) for (let x = 0; x < width - 1; x += 1) if (at(x, y) > sum / total + 45) marks += 1;
    return { brightness: sum / total, contrast: steps / total, marks: marks / total };
  }, png.toString('base64'));
}

/**
 * The picture's mean brightness on each of `frames` frames in a row, read from the canvas itself straight after the
 * look draws it (a screenshot would skip frames).
 */
async function brightnessByFrame(page: Page, frames: number): Promise<number[]> {
  return page.evaluate((count) => new Promise<number[]>((resolve) => {
    const canvas = document.querySelector<HTMLCanvasElement>('#world canvas')!;
    const gl = canvas.getContext('webgl2')!;
    const [width, height] = [canvas.width, Math.floor(canvas.height / 2)];
    const pixels = new Uint8Array(width * height * 4);
    const means: number[] = [];
    const frame = (): void => {
      // The middle half of the picture, every pixel.
      gl.readPixels(0, Math.floor(canvas.height / 4), width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let sum = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) sum += pixels[offset] * 0.3 + pixels[offset + 1] * 0.5 + pixels[offset + 2] * 0.2;
      means.push(sum / (width * height));
      if (means.length < count) requestAnimationFrame(frame);
      else resolve(means);
    };
    requestAnimationFrame(frame);
  }), frames);
}

async function medianFrameRate(page: Page, seconds: number): Promise<number> {
  return page.evaluate((milliseconds) => new Promise<number>((resolve) => {
    const gaps: number[] = [];
    let last = 0;
    const started = performance.now();
    const frame = (now: number): void => {
      if (last > 0) gaps.push(now - last);
      last = now;
      if (now - started < milliseconds) requestAnimationFrame(frame);
      else resolve(1000 / [...gaps].sort((first, second) => first - second)[Math.floor(gaps.length / 2)]);
    };
    requestAnimationFrame(frame);
  }), seconds * 1000);
}

const WHOLE = { x: 0, y: 150, width: 1920, height: 750 };
// Land only, in the staged island view: rock, moss and trees, clear of the sky, the water and the player.
const LAND = { x: 60, y: 600, width: 700, height: 300 };

test('paused in a storm at night with the lantern lit, not one pixel changes', async ({ page }) => {
  const problems = watchConsole(page);
  await open(page, 'shot=night&hold=1');
  await stage(page, "W('storm'); H(23.5);");
  const look = await probe(page);
  expect(look.weather.strokes).toBe(STORM_STROKES);
  expect(look.weather.pools).toBeGreaterThanOrEqual(2);
  expect(look.weather.lampShare).toBe(1);
  const first = await page.screenshot({ clip: WHOLE });
  await page.waitForTimeout(400);
  const second = await page.screenshot({ clip: WHOLE });
  const still = await compare(page, first, second);
  console.log(`paused, storm at night, lantern lit: ${still.different} of ${still.total} pixels changed in 400 ms; ${look.weather.strokes} rain strokes, ${look.weather.pools} lamp pools`);
  expect(still.different).toBe(0);
  expect((await probe(page)).weather.fallen).toEqual(look.weather.fallen);
  expect(problems).toEqual([]);
});

test('playing in a storm at night, the brightness never jumps from one frame to the next', async ({ page }) => {
  const problems = watchConsole(page);
  await open(page, 'shot=night&live=1&hold=1');
  await stage(page, "W('storm'); H(23.5);", true, 1500);
  const means = await brightnessByFrame(page, 120);
  const jumps = means.slice(1).map((mean, index) => Math.abs(mean - means[index]));
  const [worst, spread] = [Math.max(...jumps), Math.max(...means) - Math.min(...means)];
  console.log(`storm at night, 120 frames: mean brightness ${Math.min(...means).toFixed(2)} to ${Math.max(...means).toFixed(2)} of 255; biggest step between two frames ${worst.toFixed(3)}`);
  expect((await probe(page)).weather.strokes).toBe(STORM_STROKES);
  // No flash, no strobe: a frame is never more than a third of one grey level from the last, and two seconds stay within four
  // (the waves roll under the lantern's pool, slowly).
  expect(worst).toBeLessThan(0.35);
  expect(spread).toBeLessThan(4);
  expect(problems).toEqual([]);
});

test('playing with the foliage still, only rain strokes move and lamp light holds still', async ({ page }) => {
  const problems = watchConsole(page);
  const pair = async (): Promise<{ different: number; total: number }> => {
    const first = await page.screenshot({ clip: LAND });
    await page.waitForTimeout(400);
    return compare(page, first, await page.screenshot({ clip: LAND }));
  };
  // Isolate rain and lamp light from the breeze and blinking fireflies
  // in the same 700 × 300 patch. The live breeze is checked in look.spec.
  const stillBrush = 'session.settings.accessibility.reduceCameraMotion = true;';
  await open(page, 'shot=island&live=1&hold=1&animals=0&rain=0');
  await stage(page, stillBrush + " W('storm'); H(10);");
  const bare = await pair();
  expect((await probe(page)).weather.wet).toBeGreaterThan(0.85);
  // The same with the strokes: something changes, and only a little of the land.
  await open(page, 'shot=island&live=1&hold=1&animals=0');
  await stage(page, stillBrush + " W('storm'); H(10);");
  const rained = await pair();
  // Night by the camp fire, dry: the fire's light does not flicker.
  await stage(page, "W('clear'); H(23.5);");
  const lit = await pair();
  const night = await probe(page);
  console.log(`land crop, playing: storm without strokes ${bare.different} of ${bare.total} pixels changed in 400 ms; storm with strokes ${rained.different} `
    + `(${((rained.different / rained.total) * 100).toFixed(1)}%); night by the fire ${lit.different} (${night.weather.pools} pools, lamp share ${night.weather.lampShare})`);
  expect(bare.different).toBe(0);
  expect(rained.different).toBeGreaterThan(200);
  expect(rained.different / rained.total).toBeLessThan(0.12);
  expect(night.weather.pools).toBeGreaterThanOrEqual(1);
  expect(lit.different).toBe(0);
  expect(problems).toEqual([]);
});

/** The three bands the weathers are read in afloat: the sky, the far shore, the water ahead. */
interface FarShoreBands { SKY: Clip; SHORE: Clip; WATER: Clip }
type Clip = { x: number; y: number; width: number; height: number };

/**
 * Stand the canoe on the longest water the lake country has, bow on its far shore, and say where the sky, that far
 * shore and the water ahead are in the picture.
 */
async function standOffTheFarShore(page: Page): Promise<FarShoreBands> {
  // Fog leaves a tenth of the shore visible at WEATHER.fog.visibility. The roomiest point in each lake
  // can be too close to the far shore, so sample open water on a grid. Keep 40 m clear all around
  // the canoe for the camera, the crew and the drift during the live storm.
  await open(page, 'shot=play&live=1&hold=1');
  const stand = await page.evaluate(async () => {
    const data = await import('/src/data/index.ts' as string);
    const sim = await import('/src/sim/index.ts' as string);
    const { COUNTRY_BOX, shoreGap, countryRegion } = await import('/src/sim/country.ts' as string);
    let best: { x: number; z: number; bearing: number; away: number; room: number; region: string } | null = null;
    const step = 40;
    const rays = Array.from({ length: 360 }, (_, turn) => sim.bearingVector((turn / 360) * Math.PI * 2));
    for (let z = COUNTRY_BOX.northZ; z <= COUNTRY_BOX.southZ; z += step) {
      for (let x = COUNTRY_BOX.westX; x <= COUNTRY_BOX.eastX; x += step) {
        const room = -shoreGap(x, z);
        if (room < 40) continue;
        // Score each bearing by its shortest ray across nine degrees so a narrow gap can't win.
        const water = rays.map((forward) => {
          let away = 0;
          while (away < 4000 && sim.terrainHeight(x + forward.x * away, z + forward.z * away) <= 0) away += 2;
          return away;
        });
        for (let turn = 0; turn < 360; turn += 1) {
          let away = Infinity;
          for (let side = -4; side <= 4; side += 1) away = Math.min(away, water[(turn + side + 360) % 360]);
          if (!best || away > best.away) best = { x, z, bearing: (turn / 360) * Math.PI * 2, away, room, region: countryRegion(x, z) };
        }
      }
    }
    if (!best) throw new Error('No open water for the far shore test');
    return { ...best, sight: data.WEATHER.fog.visibility as number };
  });
  console.log(`staged on the ${stand.region}'s open water at ${stand.x.toFixed(0)}, ${stand.z.toFixed(0)} (${stand.room.toFixed(0)} m of room), bow on bearing ${stand.bearing.toFixed(2)}: at least ${stand.away} m of water ahead across 9 degrees, fog's sight is ${stand.sight} m`);
  // Two and a half times fog's sight: a three-hundredth of that shore is left.
  expect(stand.away, 'water ahead of the bow').toBeGreaterThan(stand.sight * 2.5);
  // At the default pitch (0.36), hills and treetops reach into the sky band. Tilt up just enough
  // for sky above the ridges, keeping the waterline above the water band.
  await open(page, `shot=at&x=${stand.x}&z=${stand.z}&h=${stand.bearing}&cam=8.5,0.28&live=1&hold=1`);
  // The sky over the far shore, the far shore itself, and the water in front of the canoe. Where the far shore is in
  // the picture is asked of the game: the first dry ground straight ahead of the eye, seen through the look's own
  // camera, and the 65 pixels above its waterline. On the islands that band was written here as y 55 to 120; on the
  // lake country the staged canoe's far shore is nearer and sits lower, and the old band read the haze over it.
  const shore = await page.evaluate(async (beyond) => {
    const sim = await import('/src/sim/index.ts' as string);
    const { camera } = (window as any).portage.worldView;
    camera.updateMatrixWorld(true);
    const Vector = camera.position.constructor;
    const forward = camera.getWorldDirection(new Vector());
    const level = Math.hypot(forward.x, forward.z);
    // How far off the first dry ground is along a level line from the eye through a column of the picture.
    const dry = (column: number): { away: number; x: number; z: number } | null => {
      const through = new Vector((column / window.innerWidth) * 2 - 1, 0, 0.5).unproject(camera).sub(camera.position);
      const flat = Math.hypot(through.x, through.z);
      for (let away = 5; away < 3000; away += 1) {
        const [x, z] = [camera.position.x + (through.x / flat) * away, camera.position.z + (through.z / flat) * away];
        if (sim.terrainHeight(x, z) > 0) return { away, x, z };
      }
      return null;
    };
    const ahead = dry(window.innerWidth / 2);
    if (!ahead || level === 0) return null;
    // The far shore is the run of columns round the middle whose shore is as far as the water the stage was picked
    // for, or nearly: a nearer shore at the side of the frame is not the far shore, and fog rightly hides less of it.
    const far = (column: number): boolean => (dry(column)?.away ?? 0) >= beyond;
    let [left, right] = [window.innerWidth / 2, window.innerWidth / 2];
    while (left - 20 >= 200 && far(left - 20)) left -= 20;
    while (right + 20 <= 1700 && far(right + 20)) right += 20;
    return { away: ahead.away, left, right, waterline: Math.round(((1 - new Vector(ahead.x, 0, ahead.z).project(camera).y) / 2) * window.innerHeight) };
  }, stand.away * 0.9);
  expect(shore, 'dry ground straight ahead of the eye').not.toBeNull();
  console.log(`far shore: ${shore!.away} m ahead of the eye, its waterline at y ${shore!.waterline}, columns ${shore!.left} to ${shore!.right}`);
  expect(shore!.right - shore!.left, 'the far shore is wide enough to read').toBeGreaterThanOrEqual(100);
  // The band is clear of the sky's band above it and of the water's below.
  expect(shore!.waterline - 65).toBeGreaterThan(18 + 32);
  expect(shore!.waterline).toBeLessThan(330);
  const [SKY, SHORE, WATER] = [{ x: 200, y: 18, width: 1500, height: 32 }, { x: shore!.left, y: shore!.waterline - 65, width: shore!.right - shore!.left, height: 65 }, { x: 200, y: 330, width: 1500, height: 500 }];
  return { SKY, SHORE, WATER };
}

/**
 * The stand point, kept: `KEEP` copies the staged canoe and its paddler when the stage is first set; `BACK` (run
 * before every weather of the test below) puts both back as they were: afloat, still, dry, at the stand. `AFLOAT`
 * says how far the canoe is from it and whether it is still afloat with its paddler aboard.
 *
 * Why (wave 8, 2026-11-17, scratch/map/wave8/budgets/NOTES.md): the stage is live (`live=1`), so the rules
 * run through the storm. On the lake country the storm swamps the staged canoe within the test's seconds and it
 * washes ashore at the nearest landing (`applyCapsize`), six hours later: the lull's picture then measured a beach,
 * sand and near-shore water, not the storm's open water, and the test was red 3 of 3 on a quiet Mac (wave 7 fix,
 * Red 4). Each weather is now looked at from the same water.
 */
const KEEP = 'window.__stand = { canoe: structuredClone(game.canoe), player: structuredClone(game.players[0]) };';
const BACK = `const kept = window.__stand; Object.assign(game.canoe, structuredClone(kept.canoe)); Object.assign(game.players[0], structuredClone(kept.player));`;
const AFLOAT = `(() => { const kept = window.__stand.canoe.position, at = game.canoe.position;
  return { off: Math.hypot(at.x - kept.x, at.z - kept.z), beached: game.canoe.beached, aboard: game.players[0].mode === 'canoe' }; })()`;

/** Where the canoe is against the kept stand point. */
async function afloat(page: Page): Promise<{ off: number; beached: boolean; aboard: boolean }> {
  return page.evaluate((body) => {
    const { session } = (window as unknown as { portage: { session: { game: unknown } } }).portage;
    return new Function('game', `return ${body};`)(session.game);
  }, AFLOAT);
}

test('clear, rain, storm and fog are told apart afloat', async ({ page }) => {
  const problems = watchConsole(page);
  const { SKY, SHORE, WATER } = await standOffTheFarShore(page);
  await stage(page, KEEP, false, 0);
  const seen: Record<string, { sky: number; shore: number; water: number; strokes: number }> = {};
  // (shore: how far the far shore's band stands off from the sky above it, in brightness. water: the share of it that is white marks.)
  // Each picture is taken from the stand point, afloat: a picture taken from anywhere else measures another view.
  const stillAfloat = async (what: string): Promise<void> => {
    const where = await afloat(page);
    expect(where.beached || !where.aboard, `${what}: the canoe is still afloat with its paddler`).toBe(false);
    expect(where.off, `${what}: metres from the stand point`).toBeLessThan(12);
  };
  for (const kind of ['clear', 'rain', 'storm', 'fog']) {
    await stage(page, `${BACK} W('${kind}'); H(10);`, true, 1200);
    if (process.env.WEATHER_SHOTS) await page.screenshot({ path: `${process.env.WEATHER_SHOTS}-${kind}.png` });
    const [sky, shore, water] = [await measure(page, SKY), await measure(page, SHORE), await measure(page, WATER)];
    await stillAfloat(kind);
    seen[kind] = { sky: sky.brightness, shore: Math.abs(sky.brightness - shore.brightness), water: water.marks, strokes: (await probe(page)).weather.strokes };
    console.log(`${kind}: sky brightness ${sky.brightness.toFixed(1)}, far shore ${seen[kind].shore.toFixed(1)} off the sky, white marks on the water ${(water.marks * 100).toFixed(2)}%, ${seen[kind].strokes} rain strokes`);
  }
  // Rain: strokes cross the sky, and the sky is greyer than a clear one.
  expect(seen.clear.strokes).toBe(0);
  expect(seen.fog.strokes).toBe(0);
  expect(seen.rain.strokes).toBe(Math.round(STORM_STROKES * 0.6));
  expect(seen.storm.strokes).toBe(STORM_STROKES);
  expect(seen.rain.sky).toBeLessThan(seen.clear.sky - 12);
  // Storm: a darker sky again, and whitecaps. They are the wind's: the same storm with the rules' wind dropped has fewer white marks.
  expect(seen.storm.sky).toBeLessThan(seen.rain.sky - 25);
  await stage(page, `${BACK} W('storm'); H(10); game.weather.windSpeed = game.weather.windTarget = 2;`, true, 1200);
  if (process.env.WEATHER_SHOTS) await page.screenshot({ path: `${process.env.WEATHER_SHOTS}-lull.png` });
  const lull = await measure(page, WATER);
  await stillAfloat('the lull');
  console.log(`storm: white marks on the water ${(seen.storm.water * 100).toFixed(2)}% in a 10 m/s wind, ${(lull.marks * 100).toFixed(2)}% at 2 m/s`);
  expect(seen.storm.water).toBeGreaterThan(lull.marks * 1.2);
  // Fog hides the far shore. The next test also checks that the ink fades.
  expect(seen.fog.shore).toBeLessThan(seen.clear.shore * 0.7);
  expect(problems).toEqual([]);
});

test('in fog the far shore goes into the sky whole', async ({ page }) => {
  const { SKY, SHORE } = await standOffTheFarShore(page);
  await stage(page, "W('fog'); H(10);", true, 1200);
  const [sky, shore] = [await measure(page, SKY), await measure(page, SHORE)];
  const off = Math.abs(sky.brightness - shore.brightness);
  console.log(`fog: far shore ${off.toFixed(1)} off the sky, the bound is 2.5`);
  expect(off, 'the far shore off the sky, in fog').toBeLessThan(2.5);

  // Even in clear weather the horizon wash hides all ink past 545 m. Include the nearer banks
  // on either side, then disable only the pen's fog fade (&penfog=0) on the same frozen frame.
  const banks = { ...SHORE, x: SKY.x, width: SKY.width };
  const redraw = 'view.render(window.portage.app.lastPose);';
  await stage(page, 'window.portage.loop.stop();' + redraw, false, 0);
  const mist = await measure(page, banks);
  await stage(page, 'view.post.clearFog.value = 1;' + redraw, false, 0);
  const ink = await measure(page, banks);
  console.log(`fog: shore contrast ${mist.contrast.toFixed(2)} with pen fade, ${ink.contrast.toFixed(2)} without`);
  expect(mist.contrast, 'fog softens the ink on the nearer shores').toBeLessThan(ink.contrast * 0.9);
});

test('at night the lantern makes a clear difference, and the canoe shows without it', async ({ page }) => {
  const problems = watchConsole(page);
  await open(page, 'shot=night&hold=1');
  await stage(page, "W('clear'); H(23.5); game.canoe.lanternLit = true;");
  const lit = await probe(page);
  const hero = lit.hero.windows[0];
  // The canoe and crew (their hero window), and a band of water beside them.
  const canoe = { x: hero.x, y: lit.canvasHeight - hero.y - hero.h, width: hero.w, height: hero.h };
  const water = { x: Math.max(0, canoe.x - 320), y: canoe.y + Math.round(canoe.height * 0.4), width: 300, height: Math.round(canoe.height * 0.5) };
  const far = { x: 1500, y: 300, width: 380, height: 200 };
  const [canoeLit, waterLit, farLit] = [await measure(page, canoe), await measure(page, water), await measure(page, far)];
  await stage(page, 'game.canoe.lanternLit = false;');
  const dark = await probe(page);
  const [canoeDark, waterDark, farDark] = [await measure(page, canoe), await measure(page, water), await measure(page, far)];
  console.log(`night: canoe brightness ${canoeDark.brightness.toFixed(1)} dark, ${canoeLit.brightness.toFixed(1)} lit (×${(canoeLit.brightness / canoeDark.brightness).toFixed(2)}); `
    + `water beside it ${waterDark.brightness.toFixed(1)} dark, ${waterLit.brightness.toFixed(1)} lit (×${(waterLit.brightness / waterDark.brightness).toFixed(2)}); `
    + `far water ${farDark.brightness.toFixed(1)} and ${farLit.brightness.toFixed(1)}; canoe contrast in the dark ${canoeDark.contrast.toFixed(2)}; `
    + `pools ${dark.weather.pools} dark, ${lit.weather.pools} lit; stars ${lit.weather.stars}`);
  expect(lit.weather.pools).toBe(dark.weather.pools + 1);
  expect(lit.weather.stars).toBe(1);
  // The lantern lights the canoe, the crew and the water near it, and nothing far off.
  // (the staged canoe has a firebox aboard, which the rules keep burning: it is not black with the lantern out)
  expect(canoeLit.brightness).toBeGreaterThan(canoeDark.brightness * 1.2);
  expect(waterLit.brightness).toBeGreaterThan(waterDark.brightness * 1.3);
  expect(Math.abs(farLit.brightness - farDark.brightness)).toBeLessThan(1);
  // Without it the canoe is still drawn in the full pen: its lines and washes carry contrast.
  expect(canoeDark.contrast).toBeGreaterThan(4);
  expect(problems).toEqual([]);
});

test('the rain eases in when the rules start it, and holds still while the game is paused', async ({ page }) => {
  const problems = watchConsole(page);
  await open(page, 'shot=play&live=1&hold=1');
  await stage(page, "W('clear'); H(10);");
  expect((await probe(page)).weather.rain).toBe(0);
  // The rules turn to rain: the look follows, a little at a time.
  await stage(page, "W('rain');", false, 1000);
  const easing = await probe(page);
  expect(easing.weather.rain).toBeGreaterThan(0.05);
  expect(easing.weather.rain).toBeLessThan(0.45);
  expect(easing.weather.strokes).toBeGreaterThan(0);
  expect(easing.weather.strokes).toBeLessThan(STORM_STROKES * 0.45);
  // Paused: the rain neither falls nor builds.
  await stage(page, 'session.frozen = true;', false, 300);
  const held = await probe(page);
  await page.waitForTimeout(600);
  const later = await probe(page);
  console.log(`rain a second after the rules start it: level ${easing.weather.rain.toFixed(3)}, ${easing.weather.strokes} strokes; paused: level ${held.weather.rain.toFixed(4)} then ${later.weather.rain.toFixed(4)}, fallen ${held.weather.fallen.map((value) => value.toFixed(3)).join(' ')} then ${later.weather.fallen.map((value) => value.toFixed(3)).join(' ')}`);
  expect(later.weather.rain).toBe(held.weather.rain);
  expect(later.weather.fallen).toEqual(held.weather.fallen);
  expect(problems).toEqual([]);
});

test('the sky shows the next weather standing upwind as its time nears', async ({ page }) => {
  const problems = watchConsole(page);
  await open(page, 'shot=play&hold=1');
  // The wind blows from dead ahead, so upwind is in the picture.
  const SKY = { x: 400, y: 30, width: 1100, height: 60 };
  await stage(page, "W('clear', 'storm'); H(10); game.weather.windDirection = game.canoe.heading + Math.PI; game.weather.secondsRemaining = 240;");
  const before = { look: await probe(page), sky: await measure(page, SKY) };
  await stage(page, 'game.weather.secondsRemaining = 45;');
  const coming = { look: await probe(page), sky: await measure(page, SKY) };
  await stage(page, 'game.weather.secondsRemaining = 5;');
  const near = { look: await probe(page), sky: await measure(page, SKY) };
  console.log(`a storm coming: sky ahead ${before.sky.brightness.toFixed(1)} at 240 s (ahead ${before.look.weather.ahead.toFixed(2)}), `
    + `${coming.sky.brightness.toFixed(1)} at 45 s (${coming.look.weather.ahead.toFixed(2)}), ${near.sky.brightness.toFixed(1)} at 5 s (${near.look.weather.ahead.toFixed(2)})`);
  expect(before.look.weather.ahead).toBe(0);
  expect(coming.look.weather.ahead).toBeGreaterThan(0.2);
  expect(near.look.weather.ahead).toBeGreaterThan(0.9);
  expect(near.sky.brightness).toBeLessThan(before.sky.brightness - 30);
  expect(coming.sky.brightness).toBeLessThanOrEqual(before.sky.brightness);
  expect(problems).toEqual([]);
});

test('holds 55 frames a second in a storm, at night, and in a storm at night, on rung 0', async ({ page }) => {
  const rates: Record<string, number> = {};
  for (const [name, query, code] of [
    ['storm', 'shot=storm&live=1&hold=1', "W('storm'); H(16);"],
    ['night, lantern lit', 'shot=night&live=1&hold=1', "W('clear'); H(23.5);"],
    ['storm at night, lantern lit', 'shot=night&live=1&hold=1', "W('storm'); H(23.5);"],
  ]) {
    await open(page, query, 3000);
    await stage(page, code, true, 1500);
    rates[name] = await medianFrameRate(page, 4);
    const look = await probe(page);
    console.log(`${name}: median ${rates[name].toFixed(1)} fps at ${look.drawingWidth}×${look.drawingHeight}, ladder rung ${look.rung}, ${look.weather.strokes} rain strokes, ${look.weather.pools} lamp pools`);
    expect(look.rung).toBe(0);
    expect(look.quality.weather).toBe(1);
    expect([look.drawingWidth, look.drawingHeight]).toEqual([1920, 1080]);
  }
  for (const rate of Object.values(rates)) expect(rate).toBeGreaterThanOrEqual(55);
});

test('the heroes are drawn at the window\'s size with the full pen in a storm at night, on the last rung', async ({ page }) => {
  const problems = watchConsole(page);
  await open(page, 'shot=night&live=1&rung=11&hold=1');
  await setDynamicResolution(page, true);
  await stage(page, "W('storm'); H(23.5);", true, 1200);
  const look = await probe(page);
  console.log(`storm at night, rung ${look.rung}: world ${look.drawingWidth}×${look.drawingHeight}, canvas ${look.canvasWidth}×${look.canvasHeight}, `
    + `${look.hero.windows.length} hero window(s) at ${look.hero.pixelsPerCanvasPixel} pixel a canvas pixel, ink ${look.hero.inkScale}×, fine ${look.hero.fine}`);
  expect(look.rung).toBe(11);
  // The last rung: the world at half size, the heroes at the window's.
  expect([look.drawingWidth, look.drawingHeight]).toEqual([960, 540]);
  expect([look.canvasWidth, look.canvasHeight]).toEqual([1920, 1080]);
  expect(look.hero.windows.length).toBeGreaterThan(0);
  expect(look.hero.pixelsPerCanvasPixel).toBe(1);
  expect(look.hero.inkScale).toBe(2);
  expect(look.hero.fine).toBe(1);
  expect(problems).toEqual([]);
});

/**
 * Of three captures of one held view (with the rain's strokes, without them, and without the heroes either): the share of
 * pixels a stroke plainly marks (more than `step` of 255 on some channel), on the heroes and off them.
 */
async function strokesOn(page: Page, withStrokes: Buffer, without: Buffer, bare: Buffer, step: number): Promise<{ hero: number; heroPixels: number; elsewhere: number }> {
  return page.evaluate(async ([strokesPng, plainPng, barePng, limit]) => {
    const pixelsOf = async (base64: string): Promise<Uint8ClampedArray> => {
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    };
    const [strokes, plain, empty] = [await pixelsOf(strokesPng as string), await pixelsOf(plainPng as string), await pixelsOf(barePng as string)];
    const counts = { hero: 0, heroMarked: 0, elsewhere: 0, elsewhereMarked: 0 };
    for (let offset = 0; offset < plain.length; offset += 4) {
      const differs = (first: Uint8ClampedArray, second: Uint8ClampedArray, by: number): boolean =>
        Math.abs(first[offset] - second[offset]) > by || Math.abs(first[offset + 1] - second[offset + 1]) > by || Math.abs(first[offset + 2] - second[offset + 2]) > by;
      const hero = differs(plain, empty, 0);
      const marked = differs(strokes, plain, limit as number);
      if (hero) { counts.hero += 1; if (marked) counts.heroMarked += 1; } else { counts.elsewhere += 1; if (marked) counts.elsewhereMarked += 1; }
    }
    return { hero: counts.heroMarked / Math.max(1, counts.hero), heroPixels: counts.hero, elsewhere: counts.elsewhereMarked / Math.max(1, counts.elsewhere) };
  }, [withStrokes.toString('base64'), without.toString('base64'), bare.toString('base64'), step] as const);
}

test('a rain stroke stops at what stands in front of it: the canoe and its crew, and the ground', async ({ page }) => {
  const problems = watchConsole(page);
  await open(page, 'shot=play&hold=1');
  await stage(page, "W('storm'); H(12);");
  expect((await probe(page)).weather.strokes).toBe(STORM_STROKES);
  // The test's own eye. `strokes`, `heroes`: what is drawn. The game is held still throughout, so the three captures differ in that alone.
  const look = (eye: [number, number, number], target: [number, number, number], strokes: boolean, heroes: boolean): Promise<void> =>
    page.evaluate(async ([from, to, rain, crew]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const view = (window as any).portage.worldView;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const hold = ((window as any).__look ??= { drawn: view.render.bind(view), pose: null });
      hold.pose = { position: { x: from[0], y: from[1], z: from[2] }, target: { x: to[0], y: to[1], z: to[2] }, fieldOfView: 60 };
      view.render = () => hold.drawn(hold.pose);
      view.marks.scene.visible = false;
      view.rainStrokes = rain;
      view.canoe.group.visible = crew;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }, [eye, target, strokes, heroes] as const);

  // 1. Side on to the canoe from 2.6 m, from low down, so the sky is behind the paddler. A stroke nearer the eye than
  //    2.2 m is not drawn at all (rain.ts), so the strokes that could mark the canoe are nearly all behind it: they must not show.
  const canoe = await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { position, heading } = (window as any).portage.session.game.canoe;
    return { x: position.x as number, z: position.z as number, heading: heading as number };
  });
  const eye: [number, number, number] = [canoe.x + Math.cos(canoe.heading) * 2.6, 0.6, canoe.z + Math.sin(canoe.heading) * 2.6];
  const frame = { x: 100, y: 100, width: 1720, height: 880 };
  await look(eye, [canoe.x, 1, canoe.z], true, true);
  // The top four rows are bare paper at this size, even under the uneven wash edge.
  const margin = { x: 0, y: 0, width: 1920, height: 4 };
  const wetMargin = await page.screenshot({ clip: margin });
  const withStrokes = await page.screenshot({ clip: frame });
  await look(eye, [canoe.x, 1, canoe.z], false, true);
  const dryMargin = await page.screenshot({ clip: margin });
  expect((await compare(page, wetMargin, dryMargin)).different, 'rain stays inside the painting').toBe(0);
  const without = await page.screenshot({ clip: frame });
  await look(eye, [canoe.x, 1, canoe.z], false, false);
  const bare = await page.screenshot({ clip: frame });
  const marked = await strokesOn(page, withStrokes, without, bare, 10);
  console.log(`storm, side on to the canoe from 2.6 m: strokes mark ${(marked.elsewhere * 100).toFixed(2)}% of the view round it, ${(marked.hero * 100).toFixed(3)}% of the canoe and crew (${marked.heroPixels} pixels)`);
  expect(marked.heroPixels, 'the canoe fills a good part of the view').toBeGreaterThan(60_000);
  expect(marked.elsewhere, 'it is raining round the canoe').toBeGreaterThan(0.004);
  expect(marked.hero, 'no rain shows through the canoe').toBeLessThan(marked.elsewhere * 0.2);

  // 2. Looking down at open ground from 1.5 m: everything in the lower half is nearer than 2.2 m, so every stroke
  //    that could show there is under the ground.
  const ground = await page.evaluate(async () => {
    const sim = await import(/* @vite-ignore */ `${'/src/sim/index.ts'}`);
    return [sim.terrainHeight(14, 1163) as number, sim.terrainHeight(14.9, 1163) as number];
  });
  const lower = { x: 300, y: 560, width: 1320, height: 420 };
  await look([14, ground[0] + 1.5, 1163], [14.9, ground[1], 1163], true, true);
  const wet = await page.screenshot({ clip: lower });
  await look([14, ground[0] + 1.5, 1163], [14.9, ground[1], 1163], false, true);
  const dry = await page.screenshot({ clip: lower });
  const through = await strokesOn(page, wet, dry, dry, 10);
  console.log(`storm, looking down at the ground from 1.5 m: strokes mark ${(through.elsewhere * 100).toFixed(3)}% of it`);
  expect(through.elsewhere, 'no rain shows through the ground').toBe(0);
  expect(problems).toEqual([]);
});

/**
 * Marks in a capture. `warm`: the share of its pixels that are lamp light (lighter than night water, and redder than blue: night water is bluer than red).
 * `heaviest`: how thick the heaviest white marks are, in pixels: for every white pixel the shortest white run through
 * it over 16 bearings, every 11.25 degrees (the run across the stroke, its own width, whichever way it lies; rows and
 * columns alone read a slanted stroke up to 1.4 times too thick), and of those the one 98 in 100 are under.
 */
async function marksIn(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<{ warm: number; white: number; heaviest: number }> {
  const png = await page.screenshot({ clip });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const white = new Uint8Array(width * height);
    let warm = 0;
    for (let index = 0; index < width * height; index += 1) {
      const [red, green, blue] = [data[index * 4], data[index * 4 + 1], data[index * 4 + 2]];
      if (red > 110 && red - blue > 25) warm += 1;
      if (red > 185 && green > 185 && blue > 185) white[index] = 1;
    }
    // The white run through each pixel on each of 16 bearings, in pixels: the steps it takes each way to leave the
    // white, plus the pixel itself. The shortest of them crosses the stroke.
    const bearings = Array.from({ length: 16 }, (_, turn) => [Math.cos((turn * Math.PI) / 16), Math.sin((turn * Math.PI) / 16)]);
    const isWhite = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height && white[y * width + x] === 1;
    const widths: number[] = [];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (!white[y * width + x]) continue;
        let shortest = Infinity;
        for (const [stepX, stepY] of bearings) {
          let run = 1;
          for (const sign of [1, -1]) {
            for (let step = 1; run < shortest; step += 1) {
              if (!isWhite(Math.round(x + sign * step * stepX), Math.round(y + sign * step * stepY))) break;
              run += 1;
            }
          }
          shortest = Math.min(shortest, run);
        }
        widths.push(shortest);
      }
    }
    widths.sort((first, second) => first - second);
    return { warm: warm / (width * height), white: widths.length / (width * height), heaviest: widths.length ? widths[Math.floor(widths.length * 0.98)] : 0 };
  }, png.toString('base64'));
}

test('the lantern\'s pool is strokes of lamp light, and a whitecap near the eye is a pen stroke', async ({ page }) => {
  const problems = watchConsole(page);
  // 1. Night, the lantern lit: the water beside the canoe carries marks in the lamp's colour. One flat wash had none.
  await open(page, 'shot=night&hold=1');
  await stage(page, "W('clear'); H(23.5); game.canoe.lanternLit = true;");
  const lit = await probe(page);
  const hero = lit.hero.windows[0];
  const beside = { x: Math.max(0, hero.x - 320), y: lit.canvasHeight - hero.y - hero.h + Math.round(hero.h * 0.4), width: 300, height: Math.round(hero.h * 0.5) };
  const pool = await marksIn(page, beside);
  await stage(page, 'game.canoe.lanternLit = false;');
  const dark = await marksIn(page, beside);
  console.log(`night, the water beside the canoe: ${(pool.warm * 100).toFixed(2)}% of it is marks of lamp light with the lantern lit, ${(dark.warm * 100).toFixed(2)}% with it out`);
  expect(pool.warm).toBeGreaterThan(0.02);
  expect(dark.warm).toBeLessThan(0.005);

  // 2. A storm by day, the strokes of rain left out: the white marks on the water nearest the eye (the foot of the
  //    picture, clear of the canoe and its wake) are no heavier than a pen line. They were bands 10 pixels and more thick.
  await open(page, 'shot=storm&hold=1&rain=0');
  const near = await marksIn(page, { x: 60, y: 780, width: 620, height: 260 });
  console.log(`storm, the water nearest the eye: white marks cover ${(near.white * 100).toFixed(2)}% of it, the heaviest ${near.heaviest} pixels thick`);
  expect(near.white, 'there are whitecaps near the eye').toBeGreaterThan(0.005);
  expect(near.heaviest).toBeLessThanOrEqual(7);
  expect(problems).toEqual([]);
});

test('the ladder\'s first rung sheds the weather\'s fine work and nothing else', async ({ page }) => {
  const problems = watchConsole(page);
  await open(page, 'shot=play&live=1&hold=1');
  await stage(page, "W('storm'); H(10);");
  const full = await probe(page);
  await open(page, 'shot=play&live=1&rung=1&hold=1');
  await stage(page, "W('storm'); H(10);");
  const shed = await probe(page);
  console.log(`storm: rung 0 ${full.weather.strokes} strokes (${full.shed}); rung 1 ${shed.weather.strokes} strokes (${shed.shed})`);
  expect(full.quality.weather).toBe(1);
  expect(shed.quality).toEqual({ ...full.quality, weather: 0 });
  expect(shed.shed).toBe('shed: weather detail off');
  expect(shed.weather.strokes).toBe(STORM_STROKES / 2);
  expect([shed.drawingWidth, shed.drawingHeight]).toEqual([1920, 1080]);
  expect(problems).toEqual([]);
});
