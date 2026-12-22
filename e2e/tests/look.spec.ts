/**
 * The Ink & Wash look, checked in a real browser on the real graphics card:
 *
 * - it draws the screen's full size at 1920×1080, 2560×1440 and 3840×2160;
 * - the ground holds still as plants bend, and the entire painting holds still on pause;
 * - the canoe is drawn at the rules engine's height, on water drawn at the rules engine's height;
 * - it holds 55 frames a second on the water, with the full canoe, on a mid-game island, and zoomed
 *   fully out on an island with the ladder still on rung 0;
 * - the heroes (the crew and the canoe) are drawn at the window's size on the ladder's last rung and
 *   on a 5120×2160 window, and the player is as sharp on the last rung as on the first;
 * - what is aboard below the waterline is drawn, not painted over by the world's water (`&floor=0.05` puts the floor there);
 * - the chip is timed at load: a chip too slow for any rung starts on the last one with no change shown, this
 *   machine starts at the top, and `&chiptest=0` leaves the test out;
 * - the ladder climbs back after a slow spell, and never changes twice within ten seconds;
 * - the whole crew is drawn (a real crew: `?crew=N`), each at their own seat on every hull tier;
 * - each player is drawn doing what their own state says: one paddles while three rest, a drifting canoe
 *   shows nobody paddling, bailing, sleeping and walking follow the player who does them;
 * - a person wears the same clothes whichever player the screen follows;
 * - a far figure reads: zoomed fully out its pen is thinner, its scarf and coat show, and it carries far less
 *   ink than with the full pen. The near views are untouched by it, and it changes smoothly through a zoom;
 * - every staged view runs with a clean console.
 *
 * Needs the dev server (PORTAGE_URL, default http://localhost:5221).
 *
 * PORTAGE_LOOK_BREAK adds switches to every address, to prove each check can fail:
 * `&rung=11` (size), `&boil=1` (steadiness), `&bench=24` (frame rate), `&hero=0` (hero size and sharpness),
 * `&heropen=0` (the far figure), `&hullwater=1` (the hull floor). The crew checks are broken in the source: see game/LOOK.md.
 */
import { setDynamicResolution } from './resolution';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
const BREAK = process.env.PORTAGE_LOOK_BREAK ?? '';
const SHOTS = ['lobby', 'settings', 'play', 'island', 'inventory', 'crafting', 'builder', 'quests', 'map', 'dialogue', 'pause', 'storm', 'night', 'upgraded', 'beacon'];

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(240_000);

/** One crew figure, as the look drew it. */
interface Figure {
  id: number;
  seat: number | null;
  position: [number, number, number];
  paddling: number;
  bailing: number;
  asleep: number;
  walking: number;
  kneeling: boolean;
  side: number;
  stride: number;
  coat: string;
  legs: string;
}

/** The parts of the running game the crew tests reach into. */
interface Hooks {
  portage: {
    session: {
      frozen: boolean;
      settings: { accessibility: { reduceCameraMotion: boolean } };
      game: {
        canoe: { hullTier: number; speed: number; waterLevel: number };
        players: { asleep: boolean; position: { x: number; y: number; z: number } }[];
      };
    };
  };
}

/** The coat each player wears, by player id (CREW_MARKS in game/src/data/crew.ts). */
const COATS = ['#d5a542', '#55778f', '#6d866b', '#cd7c5d'];

interface Probe {
  drawingWidth: number;
  drawingHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  hero: {
    windows: { x: number; y: number; w: number; h: number }[];
    pixelsPerCanvasPixel: number;
    inkScale: number;
    fine: number;
    crew: number;
    figures: Figure[];
    /** Metres of world the window's height covers at the local player's depth. */
    span: number;
    pen: number;
    subject: { x: number; y: number; width: number; height: number } | null;
  };
  ladder: {
    changes: { at: number; from: number; to: number }[];
    bestAllowed: number;
    seconds: number;
    chipTest: { rung: number; took: number; timed: [number, number][] } | null;
  };
  rung: number;
  quality: { reflection: number; fine: number; ink: number; resolution: number };
  lineBoil: number;
  canoeDrawnHeight: number;
  canoeSimHeight: number;
  waterDrawnAtCanoe: number;
  waterSimAtCanoe: number;
}

/** Console errors, warnings and page errors. The graphics driver's own performance chatter is not a page fault. */
function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() !== 'error' && message.type() !== 'warning') return;
    if (!message.text().includes('GL Driver Message')) problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

/** Open a view and wait until the look has drawn a few frames of it. */
async function open(page: Page, query: string, settleMilliseconds = 1500): Promise<void> {
  await page.goto(`${BASE}/?${query}${BREAK}`);
  await page.waitForFunction(() => {
    const view = (window as unknown as { portage?: { worldView?: { probe?: () => { drawingWidth: number } } } }).portage?.worldView;
    return view?.probe !== undefined && view.probe().drawingWidth > 0;
  });
  await page.waitForTimeout(settleMilliseconds);
}

const probe = (page: Page): Promise<Probe> =>
  page.evaluate(() => (window as unknown as { portage: { worldView: { probe: () => Probe } } }).portage.worldView.probe());

/** Count the pixels that differ between two PNG captures of the same size. */
async function differingPixels(page: Page, first: Buffer, second: Buffer, window?: Probe['hero']['windows'][number]) {
  return page.evaluate(async ({ firstPng, secondPng, window }) => {
    const pixelsOf = async (base64: string): Promise<ImageData> => {
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height);
    };
    const [left, right] = [await pixelsOf(firstPng), await pixelsOf(secondPng)];
    let different = 0, outside = 0;
    for (let offset = 0; offset < left.data.length; offset += 4) {
      if (left.data[offset] === right.data[offset] && left.data[offset + 1] === right.data[offset + 1] && left.data[offset + 2] === right.data[offset + 2]) continue;
      different += 1;
      if (window) {
        const x = (offset / 4) % left.width, y = left.height - 1 - Math.floor(offset / 4 / left.width);
        if (x < window.x || x >= window.x + window.w || y < window.y || y >= window.y + window.h) outside += 1;
      }
    }
    return { different, total: left.data.length / 4, outside };
  }, { firstPng: first.toString('base64'), secondPng: second.toString('base64'), window });
}

/** Roll the mouse wheel until the camera is as far out as it goes. */
/**
 * The game's pen on a small hero, written out a second time so the tests hold the law and not only its echo:
 * the numbers are `PENS['calm-hull'].hero` in game/src/look/b2/pens.js, the law is `heroPen` in b2/post.js.
 * All of the width while the window's height covers up to `start` metres of world at the hero's depth, then
 * less, gently (`fall`), never under `floor`.
 */
const GAME_PEN = { start: 6, fall: 1.2, floor: 0.3 };
function penShareAt(spanMetres: number): number {
  const past = Math.max(0, spanMetres / GAME_PEN.start - 1);
  const fallen = GAME_PEN.fall * past * past;
  return 1 - ((1 - GAME_PEN.floor) * fallen) / (1 + fallen);
}
/** The most the law itself can lose in one turn of the wheel that takes the camera `ratio` times further out. */
function steepestPenStep(ratio: number): number {
  let steepest = 0;
  for (let span = GAME_PEN.start; span < 60; span *= 1.002) steepest = Math.max(steepest, penShareAt(span) - penShareAt(span * ratio));
  return steepest;
}
/** The closest the wheel takes the camera: `minimumDistance` in game/src/client/camera.ts, on foot and afloat. */
const CLOSEST = { foot: 2.5, canoe: 4 };

async function zoomFullyOut(page: Page): Promise<void> {
  const size = page.viewportSize()!;
  await page.mouse.move(size.width / 2, size.height / 2);
  for (let step = 0; step < 30; step += 1) {
    await page.mouse.wheel(0, 240);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(1200);
}

/**
 * How crisp a capture is: the mean of the strongest tenth of its brightness steps between neighbouring pixels.
 * A pen line on a hero is a step of a hundred or more in one pixel. Stretched from a smaller drawing it is
 * spread over two.
 */
async function edgeStrength(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const brightness = (x: number, y: number): number => {
      const offset = (y * width + x) * 4;
      return data[offset] * 0.3 + data[offset + 1] * 0.5 + data[offset + 2] * 0.2;
    };
    const steps: number[] = [];
    for (let y = 0; y < height - 1; y += 1) {
      for (let x = 0; x < width - 1; x += 1) {
        steps.push(Math.max(Math.abs(brightness(x + 1, y) - brightness(x, y)), Math.abs(brightness(x, y + 1) - brightness(x, y))));
      }
    }
    steps.sort((first, second) => second - first);
    const strongest = steps.slice(0, Math.max(1, Math.floor(steps.length / 10)));
    return strongest.reduce((sum, step) => sum + step, 0) / strongest.length;
  }, png.toString('base64'));
}

/** A capture of the local player's figure, from the look's own account of where it is. */
async function playerCrop(page: Page): Promise<Buffer> {
  const subject = (await probe(page)).hero.subject;
  expect(subject, 'the player is on screen').not.toBeNull();
  const clip = { x: Math.floor(subject!.x), y: Math.floor(subject!.y), width: Math.ceil(subject!.width), height: Math.ceil(subject!.height) };
  await page.addStyleTag({ content: '#interface { visibility: hidden !important; }' });
  return page.screenshot({ clip });
}

/**
 * What a capture is made of, as shares of its pixels: pen ink (darker than any wash), the local player's
 * ochre coat and their red scarf.
 */
async function paintShares(page: Page, png: Buffer): Promise<{ ink: number; coat: number; scarf: number }> {
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const count = { ink: 0, coat: 0, scarf: 0 };
    for (let offset = 0; offset < data.length; offset += 4) {
      const [red, green, blue] = [data[offset], data[offset + 1], data[offset + 2]];
      if (red * 0.3 + green * 0.5 + blue * 0.2 < 70) count.ink += 1;
      else if (red > 190 && green > 130 && green < 200 && blue < 110) count.coat += 1;
      else if (red > 170 && green < 120 && blue < 110) count.scarf += 1;
    }
    const total = data.length / 4;
    return { ink: count.ink / total, coat: count.coat / total, scarf: count.scarf / total };
  }, png.toString('base64'));
}

/** Hold the game still without the pause wash, as a staged shot is held. */
const freeze = (page: Page): Promise<void> => page.evaluate(() => { (window as unknown as Hooks).portage.session.frozen = true; });

/** Median frames a second over a few seconds of real frames. */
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

for (const [width, height] of [[1920, 1080], [2560, 1440], [3840, 2160]]) {
  test(`draws the screen's full size at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // Pinned on rung 0: this is the drawing's size at render scale 1, not the ladder. Unpinned, the chip test at load
    // would start a 3840×2160 window some rungs down whenever another page is using the chip.
    await open(page, 'shot=play&hold=1');
    const canvas = await page.evaluate(() => {
      const element = document.querySelector<HTMLCanvasElement>('#world canvas')!;
      return { width: element.width, height: element.height, window: [window.innerWidth, window.innerHeight], ratio: window.devicePixelRatio };
    });
    const look = await probe(page);
    console.log(`${width}×${height}: canvas ${canvas.width}×${canvas.height}, window ${canvas.window.join('×')}, pixel ratio ${canvas.ratio}, rung ${look.rung}`);
    expect(canvas.ratio).toBe(1);
    expect(canvas.window).toEqual([width, height]);
    expect([canvas.width, canvas.height]).toEqual([width, height]);
    expect([look.drawingWidth, look.drawingHeight]).toEqual([width, height]);
    expect(look.quality.resolution).toBe(1);
  });
}

// Both former soil samples now include full-height leaves. Keep those
// rectangles for wind and sample the open path on either side of the fern.
const LAND = { x: 60, y: 600, width: 700, height: 300 };
const FLOWERS = { x: 1030, y: 390, width: 155, height: 305 };
const BELOW_FLOWERS = { x: 1030, y: 550, width: 155, height: 145 };
const PATH_EDGE = { x: 1156, y: 709, width: 244, height: 196 };
const GROUND = [
  { x: 1160, y: 709, width: 258, height: 169 },
  { x: 1020, y: 538, width: 162, height: 95 },
  { x: 1336, y: 600, width: 115, height: 104 },
];

/**
 * Two captures 400 ms apart, taken on one rung of the frame-rate ladder. A ladder step redraws the world on
 * purpose (other pages share this graphics chip, so it can step at any time): that is not a pixel that shimmers.
 * A pair with a step inside it is taken again.
 */
async function stillPair(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<{ first: Buffer; second: Buffer; rungs: string }> {
  const rungs: number[] = [];
  for (let attempt = 0; ; attempt += 1) {
    const changesBefore = (await probe(page)).ladder.changes.length;
    const first = await page.screenshot({ clip });
    await page.waitForTimeout(400);
    const second = await page.screenshot({ clip });
    const look = await probe(page);
    rungs.push(look.rung);
    if (look.ladder.changes.length === changesBefore || attempt >= 4) return { first, second, rungs: rungs.join(' then ') };
  }
}

test('paused, with a still camera, no pixel of the land changes', async ({ page }) => {
  await open(page, 'shot=island', 3000);
  const paused = await page.evaluate(() => (window as unknown as { portage: { session: { paused: boolean } } }).portage.session.paused);
  expect(paused).toBe(true);
  const landPair = await stillPair(page, LAND);
  // The whole-view check judges the painting alone. The HUD's half-clear tape and shadows round one colour step
  // differently from one capture to the next over a live canvas (25 pixels, 1 part in 255). The HUD's own stillness
  // is checked in interface.spec.ts.
  await page.addStyleTag({ content: '#interface { visibility: hidden !important; }' });
  const wholePair = await stillPair(page, { x: 0, y: 150, width: 1920, height: 750 });
  const land = await differingPixels(page, landPair.first, landPair.second);
  const view = await differingPixels(page, wholePair.first, wholePair.second);
  console.log(`paused: land crop ${land.different} of ${land.total} pixels changed in 400 ms (ladder rung ${landPair.rungs}); whole view ${view.different} of ${view.total} (ladder rung ${wholePair.rungs})`);
  expect((await probe(page)).lineBoil).toBe(0);
  expect(land.total).toBe(LAND.width * LAND.height);
  expect(land.different).toBe(0);
  // Paused, the water, the sky and the canoe hold still too.
  expect(view.different).toBe(0);
});

test('while playing, the ground stays still in the wind and reduced motion stills the foliage', async ({ page }) => {
  await open(page, 'shot=island&live=1&hold=1', 3000);
  const changes = async (clip: typeof LAND) => {
    const { first, second } = await stillPair(page, clip);
    return (await differingPixels(page, first, second)).different;
  };
  const checkSoil = async () => {
    for (const patch of GROUND) {
      expect(await changes(patch), `bare path at ${patch.x}, ${patch.y} must stay still`).toBe(0);
    }
  };
  expect(GROUND.reduce((sum, p) => sum + p.width * p.height, 0)).toBeGreaterThanOrEqual(244 * 196 + 155 * 145);
  await checkSoil();
  expect(await changes(PATH_EDGE), 'the breeze reaches the leaves at the bottom of the path').toBeGreaterThan(0);
  expect(await changes(BELOW_FLOWERS), 'the breeze reaches the shrub below the flowers').toBeGreaterThan(0);
  expect(await changes(FLOWERS), 'the breeze reaches the flowers beside the path').toBeGreaterThan(0);
  expect(await changes(LAND), 'the breeze reaches the patch of spruce').toBeGreaterThan(0);
  await page.evaluate(async () => {
    (window as unknown as Hooks).portage.session.settings.accessibility.reduceCameraMotion = true;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await checkSoil();
  expect(await changes(PATH_EDGE), 'the path edge holds still with reduced motion').toBe(0);
  expect(await changes(BELOW_FLOWERS), 'the shrub below the flowers holds still with reduced motion').toBe(0);
  expect(await changes(FLOWERS), 'the flowers hold still with reduced motion').toBe(0);
  expect(await changes(LAND), 'every pixel in the original 700 × 300 crop holds still').toBe(0);
});

for (const shot of ['play', 'storm']) {
  test(`the canoe sits on the drawn water (${shot})`, async ({ page }) => {
    await open(page, `shot=${shot}`);
    const look = await probe(page);
    console.log(`${shot}: canoe drawn ${look.canoeDrawnHeight.toFixed(4)} m, rules engine ${look.canoeSimHeight.toFixed(4)} m; `
      + `water at the canoe drawn ${look.waterDrawnAtCanoe.toFixed(4)} m, rules engine ${look.waterSimAtCanoe.toFixed(4)} m`);
    // The hull is drawn where the rules engine floats it.
    expect(Math.abs(look.canoeDrawnHeight - look.canoeSimHeight)).toBeLessThan(0.0001);
    // The water under it is drawn at the rules engine's wave height, read back from the graphics card.
    expect(Number.isFinite(look.waterDrawnAtCanoe)).toBe(true);
    expect(Math.abs(look.waterDrawnAtCanoe - look.waterSimAtCanoe)).toBeLessThan(0.01);
    // So the hull sits on the drawn water as closely as the rules engine floats it (its buoyancy trails the wave a little).
    expect(Math.abs(look.canoeDrawnHeight - look.waterDrawnAtCanoe)).toBeLessThan(Math.abs(look.canoeSimHeight - look.waterSimAtCanoe) + 0.01);
  });
}

test('holds 55 frames a second on the water, with the full canoe, and on a mid-game island', async ({ page }) => {
  const rates: Record<string, number> = {};
  for (const [name, query] of [['play', 'shot=play&live=1'], ['upgraded', 'shot=upgraded&live=1'], ['mid-game island', 'at=quest7']]) {
    await open(page, query, 3500);
    rates[name] = await medianFrameRate(page, 4);
    const look = await probe(page);
    console.log(`${name}: median ${rates[name].toFixed(1)} fps at ${look.drawingWidth}×${look.drawingHeight}, ladder rung ${look.rung}`);
  }
  for (const rate of Object.values(rates)) expect(rate).toBeGreaterThanOrEqual(55);
});

test('zoomed fully out on an island it holds 55 frames a second with the ladder on rung 0', async ({ page }) => {
  // The ladder is pinned on rung 0, so this is the full picture's own cost: nothing is shed to make the number.
  await open(page, 'shot=island&live=1&hold=1', 2500);
  await zoomFullyOut(page);
  const rate = await medianFrameRate(page, 6);
  const look = await probe(page);
  console.log(`island, zoomed fully out: median ${rate.toFixed(1)} fps at ${look.drawingWidth}×${look.drawingHeight}, ladder rung ${look.rung}, nothing shed: ${look.quality.fine === 1 && look.quality.ink === 2 && look.quality.resolution === 1}`);
  expect(look.rung).toBe(0);
  expect([look.drawingWidth, look.drawingHeight]).toEqual([1920, 1080]);
  expect(rate).toBeGreaterThanOrEqual(55);
});

// The heroes: the crew and the canoe. Whatever the world is drawn at, they are drawn at the window's own pixels.
for (const [name, width, height, query, zoomOut] of [
  ['on the ladder\'s last rung', 1920, 1080, 'shot=island&live=1&rung=11&hold=1', false],
  ['on the last rung, zoomed fully out', 1920, 1080, 'shot=island&live=1&rung=11&hold=1', true],
  ['on the last rung, afloat', 1920, 1080, 'shot=play&live=1&rung=11&hold=1', false],
  ['at 3840×2160 on the last rung', 3840, 2160, 'shot=island&live=1&rung=11&hold=1', true],
  ['at 5120×2160, past the pixel budget', 5120, 2160, 'shot=island&live=1&hold=1', false],
  ['at 5120×2160 on the last rung, zoomed fully out', 5120, 2160, 'shot=island&live=1&rung=11&hold=1', true],
] as const) {
  test(`the heroes are drawn at the window's size ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, query);
    await setDynamicResolution(page, true);
    if (zoomOut) await zoomFullyOut(page);
    const canvas = await page.evaluate(() => {
      const element = document.querySelector<HTMLCanvasElement>('#world canvas')!;
      return [element.width, element.height];
    });
    const look = await probe(page);
    console.log(`${name}: window ${width}×${height}, canvas ${canvas.join('×')}, world drawn ${look.drawingWidth}×${look.drawingHeight} (rung ${look.rung}), `
      + `hero windows ${look.hero.windows.map((window) => `${window.w}×${window.h}`).join(' ')}, ${look.hero.inkScale} ink texels a pixel, fine strokes ${look.hero.fine}`);
    // The world really is drawn smaller than the window here: that is the case being tested.
    expect(look.drawingWidth).toBeLessThan(width);
    // The canvas is the window's own pixels, and the heroes are drawn into it one pixel for one.
    expect(canvas).toEqual([width, height]);
    expect([look.canvasWidth, look.canvasHeight]).toEqual([width, height]);
    expect(look.hero.windows.length).toBeGreaterThanOrEqual(1);
    expect(look.hero.pixelsPerCanvasPixel).toBe(1);
    // Full pen: the pen's anti-aliasing and the fine strokes, whatever the ladder shed from the world.
    expect(look.hero.inkScale).toBe(2);
    expect(look.hero.fine).toBe(1);
    // The player is inside a hero window, with room for the pen round them.
    const subject = look.hero.subject!;
    const inside = look.hero.windows.some((window) => subject.x >= window.x + 8 && subject.x + subject.width <= window.x + window.w - 8
      && height - subject.y - subject.height >= window.y + 8 && height - subject.y <= window.y + window.h - 8);
    expect(inside).toBe(true);
  });
}

/**
 * The share of the player's crop that must be pixel for pixel the same on rung 11 as on rung 0.
 * Measured: 39 to 51% (the rest is the world round the player). With the heroes left in the world (`&hero=0`): 2 to 5%.
 */
const SAME_ON_THE_LAST_RUNG = 0.3;

/**
 * Open ground on Home Knoll, asked of the game: the dry point nearest the place's middle with nothing solid within
 * 12 m of it (`sim/solids.ts`), so that the crop round a figure standing there holds the figure and bare ground
 * (a boulder is not solid by that list and may stand nearer: one does, a few metres off, and clips the crop's corner).
 * The `island` shot stood the figure on such ground on the islands. On the lake country it stands in front of a
 * driftwood pile, and the pile, which is world and is drawn at half size on the last rung, fills the crop
 * (edge strength 70% and 84% of the first rung's, where the islands gave 97%).
 */
const openGround = (page: Page): Promise<{ x: number; z: number } | null> => page.evaluate(async () => {
  const solids = await import('/src/sim/solids.ts' as string);
  const sim = await import('/src/sim/index.ts' as string);
  const data = await import('/src/data/index.ts' as string);
  const index = solids.solidIndex();
  const things = [...index.circles, ...index.footprints.map((placed: { x: number; z: number }) => ({ x: placed.x, z: placed.z, radius: 4 }))];
  const { center } = data.ISLANDS_BY_ID.home_knoll;
  const points: { x: number; z: number; away: number }[] = [];
  for (let east = -80; east <= 80; east += 2) for (let south = -80; south <= 80; south += 2) points.push({ x: Math.round(center.x + east), z: Math.round(center.z + south), away: Math.hypot(east, south) });
  points.sort((a, b) => a.away - b.away || a.x - b.x || a.z - b.z);
  const open = points.find((point) => {
    // Dry, and dry all round: the shore's own line is world too.
    for (const [east, south] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]]) if (sim.terrainHeight(point.x + east!, point.z + south!) < 0.5) return false;
    return !things.some((thing: { x: number; z: number; radius: number }) => Math.hypot(thing.x - point.x, thing.z - point.z) < 12 + thing.radius);
  });
  return open ? { x: open.x, z: open.z } : null;
});

for (const [name, width, height, zoomOut] of [
  ['near', 1920, 1080, false],
  ['zoomed fully out', 1920, 1080, true],
  ['zoomed fully out at 5120×2160', 5120, 2160, true],
] as const) {
  test(`the player is as sharp on the last rung as on the first (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, 'shot=island&hold=1', 0);
    const ground = await openGround(page);
    expect(ground, 'open ground on Home Knoll, 12 m clear of anything solid').not.toBeNull();
    const strength: Record<string, number> = {};
    const crops: Record<string, Buffer> = {};
    for (const rung of [0, 11]) {
      // On foot on that open ground, with the `island` shot's camera (8 m back, 0.42 down).
      await open(page, `shot=at&x=${ground!.x}&z=${ground!.z}&cam=8,0.42&rung=${rung}&hold=1`);
      await setDynamicResolution(page, true);
      if (process.env.LOOK_CROPS) await page.screenshot({ path: `${process.env.LOOK_CROPS}-${name.replace(/\W+/g, '-')}-rung${rung}.png` });
      if (zoomOut) await zoomFullyOut(page);
      crops[rung] = await playerCrop(page);
      strength[rung] = await edgeStrength(page, crops[rung]);
      expect((await probe(page)).rung).toBe(rung);
    }
    // The player is drawn at the window's size whatever the world is drawn at. So on the last rung the pixels of
    // the player are the very same pixels as on the first: only the world round them in the crop is softer.
    const changed = await differingPixels(page, crops[0], crops[11]);
    const same = 1 - changed.different / changed.total;
    console.log(`player crop, ${name}: edge strength ${strength[0].toFixed(1)} on rung 0, ${strength[11].toFixed(1)} on rung 11 (${Math.round((strength[11] / strength[0]) * 100)}%); `
      + `${(same * 100).toFixed(1)}% of the crop's ${changed.total} pixels are the same on both rungs`);
    expect(strength[0]).toBeGreaterThan(20);
    // The world behind the player is in the crop too, and at half size its lines are softer: that is the few percent.
    expect(strength[11]).toBeGreaterThanOrEqual(strength[0] * 0.85);
    expect(same).toBeGreaterThanOrEqual(SAME_ON_THE_LAST_RUNG);
  });
}

/** A capture of the biggest hero window: the canoe and whoever is aboard. */
async function canoeCrop(page: Page): Promise<Buffer> {
  const windows = (await probe(page)).hero.windows;
  const big = windows.reduce((best, each) => (each.w * each.h > best.w * best.h ? each : best), windows[0]);
  await page.addStyleTag({ content: '#interface { visibility: hidden !important; }' });
  return page.screenshot({ clip: { x: big.x, y: page.viewportSize()!.height - big.y - big.h, width: big.w, height: big.h } });
}

test('what is aboard below the waterline is drawn, not painted over by the water', async ({ page }) => {
  // The floor you see is 5 cm above the waterline today, so nothing aboard is under the water and the fix changes no pixel.
  // `&floor=0.05` draws the floor 5 cm above the keel, 10 cm under the water. `&hullwater=1` leaves the world's water in the hull, as it was.
  const crops: Record<string, Buffer> = {};
  for (const [name, query] of [['today', ''], ['today, water left in', '&hullwater=1'], ['low floor', '&floor=0.05'], ['low floor, water left in', '&floor=0.05&hullwater=1']]) {
    await open(page, `shot=play&hold=1${query}`);
    crops[name] = await canoeCrop(page);
  }
  const today = await differingPixels(page, crops.today, crops['today, water left in']);
  const low = await differingPixels(page, crops['low floor'], crops['low floor, water left in']);
  const moved = await differingPixels(page, crops.today, crops['low floor']);
  console.log(`hull floor: today the water left in changes ${today.different} of ${today.total} pixels of the canoe's window; with the floor 5 cm above the keel it paints over ${low.different}; `
    + `the lower floor itself changes ${moved.different}`);
  expect(today.different).toBe(0);
  // 1,456 measured: the water's patch inside the hull.
  expect(low.different).toBeGreaterThan(500);
  expect(moved.different).toBeGreaterThan(500);
});

test('the chip is timed at load: a slow chip starts on its rung with no change shown, a fast one at the top', async ({ page }) => {
  // A small window, so this machine has room to spare whoever else is using the chip.
  await page.setViewportSize({ width: 960, height: 540 });
  await open(page, 'shot=play&live=1', 500);
  const fast = await probe(page);
  // 24 times the work: a chip too slow for any rung. It starts on the last one, still at full size, and that is not a change.
  await open(page, 'shot=play&live=1&bench=24', 500);
  const slow = await probe(page);
  // The off switch: the ladder starts at the top and is still warming up.
  await open(page, 'shot=play&live=1&bench=24&chiptest=0', 500);
  const off = await probe(page);
  const told = (look: Probe): string => (look.ladder.chipTest
    ? `rung ${look.ladder.chipTest.rung} in ${look.ladder.chipTest.took.toFixed(0)} ms (${look.ladder.chipTest.timed.map(([rung, cost]) => `rung ${rung} ${cost.toFixed(1)} ms`).join(', ')})`
    : 'not run');
  console.log(`chip test: this machine ${told(fast)}; 24 times the work ${told(slow)}, world ${slow.drawingWidth}×${slow.drawingHeight}; switched off ${told(off)}, rung ${off.rung}`);
  expect(fast.ladder.chipTest?.rung).toBe(0);
  expect(fast.rung).toBe(0);
  expect(slow.ladder.chipTest?.rung).toBe(7);
  expect(slow.rung).toBe(7);
  expect(slow.ladder.changes).toEqual([]);
  expect([slow.drawingWidth, slow.drawingHeight]).toEqual([960, 540]);
  expect([slow.canvasWidth, slow.canvasHeight]).toEqual([960, 540]);
  // Half a second, and a little over for the rung it was on when time ran out.
  expect(slow.ladder.chipTest!.took).toBeLessThan(1500);
  expect(off.ladder.chipTest).toBeNull();
  expect(off.rung).toBe(0);
});

test('the ladder climbs back after a slow spell, and never changes twice within ten seconds', async ({ page }) => {
  // A small window, so the graphics chip is never the reason a frame is long: only the stall is.
  await page.setViewportSize({ width: 960, height: 540 });
  // No chip test: the ladder is what is tested. And sixteen seconds of good frames first, so it has found its
  // level: until then steps down may follow each other two seconds apart.
  await open(page, 'shot=island&live=1&chiptest=0', 16_000);
  const stall = (milliseconds: number): Promise<void> =>
    page.evaluate((hold) => (window as unknown as { portage: { worldView: { stall: (hold: number) => void } } }).portage.worldView.stall(hold), milliseconds);
  expect((await probe(page)).rung).toBe(0);
  // A slow spell: every frame held 22 ms, so the game runs at 30 frames a second.
  await stall(22);
  await expect.poll(async () => (await probe(page)).rung, { timeout: 20_000, intervals: [200] }).toBeGreaterThan(0);
  const down = await probe(page);
  // Still slow for five more seconds: the ladder must sit still, not step again.
  await page.waitForTimeout(5000);
  expect((await probe(page)).ladder.changes.length).toBe(down.ladder.changes.length);
  await stall(0);
  await expect.poll(async () => (await probe(page)).rung, { timeout: 60_000, intervals: [500] }).toBe(0);
  const { changes } = (await probe(page)).ladder;
  console.log(`ladder: ${changes.map((change) => `${change.from}>${change.to} at ${change.at.toFixed(1)} s`).join(', ')}`);
  expect(changes[0].to).toBeGreaterThan(changes[0].from);
  // Back up: the world view times the rung above first, and with room to spare goes to the top in one change.
  for (const change of changes.slice(1)) expect(change.to).toBeLessThan(change.from);
  for (let index = 1; index < changes.length; index += 1) expect(changes[index].at - changes[index - 1].at).toBeGreaterThanOrEqual(10);
  // It stays there.
  await page.waitForTimeout(3000);
  expect((await probe(page)).ladder.changes.length).toBe(changes.length);
});

// The whole crew, real players (`?crew=N`). Ashore they stand in a row; one sent a few steps off gets a hero window of their own.
for (const [name, query, crew, stray, windowsAtLeast] of [
  ['ashore, a crew of 4', 'shot=island&crew=4', 4, false, 1],
  ['ashore, a crew of 3 with one a few steps off', 'shot=island&crew=3', 3, true, 2],
  ['afloat, a crew of 4', 'crew=4', 4, false, 1],
] as const) {
  test(`the whole crew is drawn (${name})`, async ({ page }) => {
    const problems = watchConsole(page);
    await open(page, `${query}&rung=11&hold=1`);
    await setDynamicResolution(page, true);
    if (stray) {
      await page.evaluate(() => { (window as unknown as Hooks).portage.session.game.players[2].position.x -= 4; });
      await page.waitForTimeout(300);
    }
    const look = await probe(page);
    console.log(`${name}: ${look.hero.crew} figures, hero windows ${look.hero.windows.map((window) => `${window.w}×${window.h}`).join(' ')}`);
    expect(look.hero.crew).toBe(crew);
    expect(look.hero.figures.map((figure) => figure.id)).toEqual([0, 1, 2, 3].slice(0, crew));
    expect(look.hero.windows.length).toBeGreaterThanOrEqual(windowsAtLeast);
    expect(look.hero.pixelsPerCanvasPixel).toBe(1);
    // A live game can log the audio engine's filter warning in a headless browser. That one is not the look's.
    expect(problems.filter((problem) => !problem.includes('BiquadFilter'))).toEqual([]);
  });
}

test('a crew of four sits at their own seats on every hull tier', async ({ page }) => {
  await open(page, 'crew=4&hold=1');
  await freeze(page);
  for (const tier of [0, 1, 2, 3]) {
    await page.evaluate((hullTier) => { (window as unknown as Hooks).portage.session.game.canoe.hullTier = hullTier; }, tier);
    await page.waitForTimeout(250);
    const { figures } = (await probe(page)).hero;
    const along = (seat: number): number => figures.find((figure) => figure.seat === seat)!.position[2];
    console.log(`hull tier ${tier}: seats ${figures.map((figure) => `${figure.seat} at ${figure.position[2].toFixed(2)} m`).join(', ')}`);
    // Player n holds seat n, on the centreline. Along the hull from the stern: seats 0, 2, 3, 1.
    expect(figures.map((figure) => figure.seat)).toEqual([0, 1, 2, 3]);
    for (const figure of figures) expect(figure.position[0]).toBe(0);
    for (const [aft, forward] of [[0, 2], [2, 3], [3, 1]]) expect(along(aft) - along(forward)).toBeGreaterThan(0.6);
    // The two between the seats kneel.
    expect(figures.map((figure) => figure.kneeling)).toEqual([false, false, true, true]);
  }
});

test('one paddles while three rest, and a drifting canoe shows nobody paddling', async ({ page }) => {
  await open(page, 'crew=4&hold=1');
  const speed = (): Promise<number> => page.evaluate(() => (window as unknown as Hooks).portage.session.game.canoe.speed);
  expect((await probe(page)).hero.figures.map((figure) => figure.paddling)).toEqual([0, 0, 0, 0]);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2500);
  const working = (await probe(page)).hero.figures.map((figure) => figure.paddling);
  await page.keyboard.up('KeyW');
  // The local player strokes; the three idle crewmates rest their paddles.
  expect(working[0]).toBeGreaterThan(0.95);
  for (const mate of working.slice(1)) expect(mate).toBe(0);
  // Let go: the canoe runs on, and the paddle comes to rest while it still moves.
  await expect.poll(async () => (await probe(page)).hero.figures[0].paddling, { timeout: 4000, intervals: [100] }).toBeLessThan(0.02);
  const drift = await speed();
  console.log(`one paddling: ${working.map((value) => value.toFixed(2)).join(' ')}; at rest again while the canoe still drifts at ${drift.toFixed(2)} m/s`);
  expect(drift).toBeGreaterThan(0.3);
});

test('bailing and sleeping follow the player who does them', async ({ page }) => {
  await open(page, 'crew=4&hold=1');
  await page.evaluate(() => { (window as unknown as Hooks).portage.session.game.canoe.waterLevel = 60; });
  await page.keyboard.down('KeyR');
  await page.waitForTimeout(1500);
  const bailing = (await probe(page)).hero.figures.map((figure) => figure.bailing);
  await page.keyboard.up('KeyR');
  expect(bailing[0]).toBeGreaterThan(0.95);
  for (const mate of bailing.slice(1)) expect(mate).toBe(0);
  await page.evaluate(() => { (window as unknown as Hooks).portage.session.game.players[2].asleep = true; });
  await page.waitForTimeout(1500);
  const asleep = (await probe(page)).hero.figures.map((figure) => figure.asleep);
  console.log(`bailing ${bailing.map((value) => value.toFixed(2)).join(' ')}; asleep ${asleep.map((value) => value.toFixed(2)).join(' ')}`);
  expect(asleep[2]).toBeGreaterThan(0.95);
  for (const index of [0, 1, 3]) expect(asleep[index]).toBe(0);
});

test('ashore, each player walks by their own change in position', async ({ page }) => {
  await open(page, 'at=quest3&crew=4&hold=1');
  expect((await probe(page)).hero.figures.map((figure) => figure.seat)).toEqual([null, null, null, null]);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1200);
  const local = (await probe(page)).hero.figures;
  await page.keyboard.up('KeyW');
  expect(local[0].walking).toBeGreaterThan(0.8);
  expect(local[0].stride).toBeGreaterThan(1);
  for (const mate of local.slice(1)) expect([mate.walking, mate.stride]).toEqual([0, 0]);
  await expect.poll(async () => (await probe(page)).hero.figures[0].walking, { timeout: 4000, intervals: [100] }).toBeLessThan(0.02);
  // A crewmate is moved along, as their own player would move them. They walk; the local player stands.
  // The figures are read while they are still being moved: a walk eases out within a few frames of stopping.
  const mates = await page.evaluate(() => new Promise<Figure[]>((resolve) => {
    const hooks = window as unknown as Hooks & { portage: { worldView: { probe: () => Probe } } };
    const mate = hooks.portage.session.game.players[1];
    let frames = 0;
    const move = (): void => {
      mate.position.x += 0.03;
      frames += 1;
      if (frames < 90) requestAnimationFrame(move);
      else resolve(hooks.portage.worldView.probe().hero.figures);
    };
    requestAnimationFrame(move);
  }));
  console.log(`local walking ${local[0].walking.toFixed(2)} (stride ${local[0].stride.toFixed(1)}); then the mate ${mates[1].walking.toFixed(2)} (stride ${mates[1].stride.toFixed(1)}) while the local stands at ${mates[0].walking.toFixed(2)}`);
  expect(mates[1].walking).toBeGreaterThan(0.8);
  expect(mates[1].stride).toBeGreaterThan(1);
  expect(mates[0].walking).toBeLessThan(0.02);
});

test('a person wears the same clothes whichever player the screen follows', async ({ page }) => {
  await open(page, 'crew=4&hold=1');
  await freeze(page);
  await page.addStyleTag({ content: '#interface { visibility: hidden !important; }' });
  // A new game's camera is still easing in behind the canoe. Wait until the picture holds still.
  let asPlayer0 = await page.screenshot();
  await expect.poll(async () => {
    await page.waitForTimeout(400);
    const again = await page.screenshot();
    const moved = (await differingPixels(page, asPlayer0, again)).different;
    asPlayer0 = again;
    return moved;
  }, { timeout: 20_000, intervals: [100] }).toBe(0);
  const first = await probe(page);
  // The look is told this screen follows player 2 (the dev server hands out the look's own module).
  await page.evaluate(async () => {
    // The very module the page loaded, by the address it was served from (it carries a stamp after an edit).
    const address = performance.getEntriesByType('resource').map((entry) => entry.name).find((name) => name.includes('/src/look/crew.ts'));
    const crew = await import(/* @vite-ignore */ address!) as { setLocalPlayerId: (playerId: number) => void };
    crew.setLocalPlayerId(2);
  });
  await page.waitForTimeout(300);
  const second = await probe(page);
  const asPlayer2 = await page.screenshot();
  const changed = await differingPixels(page, asPlayer0, asPlayer2);
  console.log(`a crew of four afloat, screen of player 0 against screen of player 2: ${changed.different} of ${changed.total} pixels differ; coats ${second.hero.figures.map((figure) => figure.coat).join(' ')}`);
  // The look now follows another figure, at another seat.
  expect(second.hero.subject!.y).not.toBe(first.hero.subject!.y);
  // Everyone still wears their own coat, by player id, and the picture is the same one.
  for (const look of [first, second]) expect(look.hero.figures.map((figure) => figure.coat)).toEqual(COATS);
  expect(changed.different).toBe(0);
});

// The far figure (issue 6). Zoomed fully out a player is under a tenth of the window's height: the full pen was a black blob round it.
for (const [width, height] of [[1920, 1080], [5120, 2160]] as const) {
  test(`a far figure reads at ${width}×${height}: thinner pen, less ink, the scarf and coat show`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const shares: Record<string, { ink: number; coat: number; scarf: number }> = {};
    const pen: Record<string, number> = {};
    const span: Record<string, number> = {};
    for (const [name, query, zoomOut] of [['near', '', false], ['far', '', true], ['far, full pen', '&heropen=0', true]] as const) {
      await open(page, `shot=island&rung=11&hold=1${query}`);
      await setDynamicResolution(page, true);
      if (zoomOut) await zoomFullyOut(page);
      shares[name] = await paintShares(page, await playerCrop(page));
      const look = await probe(page);
      pen[name] = look.hero.pen;
      span[name] = look.hero.span;
    }
    const [near, far, full] = [shares.near, shares.far, shares['far, full pen']];
    console.log(`${width}×${height}, zoomed fully out: pen ${pen.far.toFixed(2)} of its width (near ${pen.near}); ink ${(far.ink * 100).toFixed(1)}% of the figure's crop `
      + `against ${(full.ink * 100).toFixed(1)}% with the full pen and ${(near.ink * 100).toFixed(1)}% near; scarf ${(far.scarf * 100).toFixed(2)}% against ${(full.scarf * 100).toFixed(2)}%; `
      + `coat ${(far.coat * 100).toFixed(1)}% against ${(full.coat * 100).toFixed(1)}%`);
    // At the normal play distance (the staged camera: the window's height covers about 10 m of world at the figure)
    // the game's pen has begun to thin and keeps about three quarters of its width: the law's own value for that
    // much world, from the pen's numbers. Fully out (18 m away, about 21 m of world) the law gives 0.38.
    expect(span.near).toBeGreaterThan(9);
    expect(span.near).toBeLessThan(11);
    expect(pen.near).toBeCloseTo(penShareAt(span.near), 9);
    expect(pen.near).toBeGreaterThan(0.7);
    expect(pen.near).toBeLessThan(0.85);
    expect(pen.far).toBeCloseTo(penShareAt(span.far), 9);
    expect(pen.far).toBeLessThan(0.6);
    expect(pen.far).toBeGreaterThan(0.3);
    // With the full pen everywhere (&heropen=0) the far figure's pen is whole: the blob the thinning is there to cure.
    expect(pen['far, full pen']).toBe(1);
    // Far less ink round the figure than the full pen leaves, and no more than half again what a near figure carries for its size.
    expect(far.ink).toBeLessThan(full.ink * 0.75);
    expect(far.ink).toBeLessThan(near.ink * 1.5);
    // The scarf and the coat are no longer under the outline.
    expect(far.scarf).toBeGreaterThan(full.scarf * 1.4);
    expect(far.coat).toBeGreaterThan(full.coat * 1.15);
  });
}

test('the thin pen leaves the closest views alone, and the staged views get the share the law gives', async ({ page }) => {
  // The pen is whole where the window's height covers no more than 6 m of world: with the camera all the way in.
  // There, with the thin pen and with the full pen everywhere, the picture is the same one, pixel for pixel.
  // The canoe is seen side on, so that the whole hull is at the closest distance and none of it runs off into the thinning.
  // Look inland to isolate the walker. In the original view the canoe is also visible through the trees.
  for (const [shot, camera] of [['island', `${CLOSEST.foot},0.34,0`], ['play', `${CLOSEST.canoe},0.07,1.57`], ['upgraded', `${CLOSEST.canoe},0.07,1.57`]] as const) {
    const captures: Buffer[] = [];
    for (const query of ['', '&heropen=0']) {
      await open(page, `shot=${shot}&hold=1&cam=${camera}${query}`);
      await page.addStyleTag({ content: '#interface { visibility: hidden !important; }' });
      const look = await probe(page);
      expect(look.hero.span, `shot=${shot}, camera all the way in`).toBeLessThan(GAME_PEN.start);
      if (shot === 'island') expect(look.hero.windows).toHaveLength(1);
      expect(look.hero.pen, `shot=${shot}, camera all the way in`).toBe(1);
      captures.push(await page.screenshot());
    }
    const changed = await differingPixels(page, captures[0], captures[1]);
    console.log(`shot=${shot}, camera all the way in: ${changed.different} of ${changed.total} pixels differ between the thin pen and the full pen`);
    // The figure ashore and the plain canoe are whole: not one pixel. The upgraded canoe is wider than the pen's
    // whole range: its far float is 2 m further from the camera, past 6 m of world, and is thinned a little
    // (473 pixels when this was written). The paddler and the hull are whole; under a thousandth of the picture moves.
    if (shot === 'upgraded') expect(changed.different).toBeLessThan(changed.total / 1000);
    else expect(changed.different).toBe(0);
  }
  // Face the beach as well. Only the distant hull can take a thinner line.
  const beach: Buffer[] = [];
  let hull: Probe['hero']['windows'][number] | undefined;
  for (const query of ['', '&heropen=0']) {
    await open(page, `shot=island&hold=1&cam=${CLOSEST.foot},0.34${query}`);
    await page.addStyleTag({ content: '#interface { visibility: hidden !important; }' });
    const { hero } = await probe(page);
    expect(hero.pen).toBe(1);
    expect(hero.windows).toHaveLength(2);
    const [canoe, walker] = hero.windows;
    expect(canoe.x).toBeGreaterThan(walker.x + walker.w);
    if (hull) expect(canoe).toEqual(hull);
    hull = canoe;
    beach.push(await page.screenshot());
  }
  const onShore = await differingPixels(page, beach[0], beach[1], hull);
  expect(onShore.outside, 'all pixels outside the distant canoe stay identical').toBe(0);
  expect(onShore.different, 'the distant canoe has a thinner line').toBeGreaterThan(0);

  // The staged cameras stand further back than 6 m of world, so the game's pen has begun to thin in each of them:
  // about three quarters of its width on the figure ashore, more on the paddler seen from behind, about half on
  // the upgraded canoe (its camera is 10.5 m out). Each is the law's value for the world its window covers,
  // and the same view with the full pen everywhere (&heropen=0) is no longer the same picture.
  const expected = { island: [0.72, 0.8], play: [0.83, 0.92], upgraded: [0.47, 0.57] } as const;
  for (const shot of ['island', 'play', 'upgraded'] as const) {
    const captures: Buffer[] = [];
    const pens: number[] = [];
    for (const query of ['', '&heropen=0']) {
      await open(page, `shot=${shot}&hold=1${query}`);
      await page.addStyleTag({ content: '#interface { visibility: hidden !important; }' });
      const look = await probe(page);
      pens.push(look.hero.pen);
      if (query === '') expect(look.hero.pen, `shot=${shot}`).toBeCloseTo(penShareAt(look.hero.span), 9);
      captures.push(await page.screenshot());
    }
    const changed = await differingPixels(page, captures[0], captures[1]);
    console.log(`shot=${shot}: pen ${pens[0].toFixed(3)} of its width; ${changed.different} of ${changed.total} pixels differ from the full pen`);
    expect(pens[0], `shot=${shot}`).toBeGreaterThan(expected[shot][0]);
    expect(pens[0], `shot=${shot}`).toBeLessThan(expected[shot][1]);
    expect(pens[1], `shot=${shot}, full pen`).toBe(1);
    expect(changed.different, `shot=${shot}`).toBeGreaterThan(0);
  }
});

test('the pen thins smoothly through a zoom: no pop', async ({ page }) => {
  // From the camera all the way in, where the pen is whole, so that the sweep crosses the point where thinning starts.
  await open(page, `shot=island&hold=1&cam=${CLOSEST.foot},0.34`);
  await page.mouse.move(960, 540);
  const pens: number[] = [];
  const spans: number[] = [];
  const inks: number[] = [];
  // 75 small turns of the wheel, 3% further out each, from the closest 2.5 m to the camera's limit of 18 m (reached after 67).
  for (let step = 0; step < 75; step += 1) {
    const look = await probe(page);
    pens.push(look.hero.pen);
    spans.push(look.hero.span);
    inks.push((await paintShares(page, await playerCrop(page))).ink * look.hero.subject!.width * look.hero.subject!.height);
    await page.mouse.wheel(0, 30);
    await page.waitForTimeout(80);
  }
  let largestStep = 0;
  let largestInkStep = 0;
  let largestTurn = 1;
  for (let index = 1; index < pens.length; index += 1) {
    // Never back up, never a jump.
    expect(pens[index]).toBeLessThanOrEqual(pens[index - 1]);
    largestStep = Math.max(largestStep, pens[index - 1] - pens[index]);
    largestInkStep = Math.max(largestInkStep, Math.abs(inks[index] - inks[index - 1]) / inks[index - 1]);
    largestTurn = Math.max(largestTurn, spans[index] / spans[index - 1]);
  }
  const lawSteepest = steepestPenStep(Math.exp(0.03));
  console.log(`zoom: pen ${pens[0]} all the way in, ${pens[pens.length - 1].toFixed(3)} fully out, largest step ${largestStep.toFixed(4)} in one 3% turn `
    + `(the law's own steepest: ${lawSteepest.toFixed(4)}; the largest turn took the camera ${((largestTurn - 1) * 100).toFixed(1)}% further out); `
    + `ink on the figure changes by at most ${(largestInkStep * 100).toFixed(1)}% from one turn to the next`);
  // Whole at the start, thinned at every turn past 6 m of world, and at the law's value all the way.
  expect(pens[0]).toBe(1);
  expect(spans[0]).toBeLessThan(GAME_PEN.start);
  for (let index = 0; index < pens.length; index += 1) expect(pens[index]).toBeCloseTo(penShareAt(spans[index]), 9);
  expect(pens[pens.length - 1]).toBeLessThan(0.6);
  // The law's own steepest 3% is 0.024, worked out here from the pen's numbers; half as much again is allowed
  // for a turn that lands a little long. A pen that switched at one distance would step by 0.2 or more
  // (from whole to 0.76 at the staged view, to 0.38 fully out: 0.62).
  expect(largestStep).toBeLessThan(lawSteepest * 1.5);
  expect(lawSteepest * 1.5).toBeLessThan(0.04);
  // The picture itself: the ink on the figure never jumps between two turns.
  expect(largestInkStep).toBeLessThan(0.25);
});

test('every staged view runs with a clean console', async ({ page }) => {
  const problems = watchConsole(page);
  for (const shot of SHOTS) {
    await open(page, `shot=${shot}`, 1200);
    expect(problems, `shot=${shot}`).toEqual([]);
  }
  console.log(`${SHOTS.length} views, console clean`);
});

test('thin outlines stay attached on both sides at full and reduced resolution', async ({ page }) => {
  // An empty same-origin document loads the test mesh without starting another game.
  await page.goto(`${BASE}/favicon.svg`);
  const strips = [
    [1080, 4, 2, true, 6], [1080, 6.5, 2, true, 2], [1080, 12, 2, true, 6],
    [1080, 4, 2, false, 6], [1080, 4, 2, false, 2], [1080, 16, 2, false, 2], [360, 120, 1, false, 6],
  ] as const;
  for (const strip of strips) {
    const [left, right, skyLeft, skyRight, centre] = await page.evaluate(async (args) => {
      const { penStrip } = await import('/tests/look/pen-strip.ts' as string);
      return penStrip(...args) as number[][];
    }, strip);
    // A black frame, filled-in pole, detached line, or missing stretch of ink must fail.
    const [height, depth, , hero, width] = strip;
    const label = `${height}p, ${depth} m, ${width}px ${hero ? 'hero' : 'world'}`;
    expect(Math.min(...skyLeft, ...skyRight), label).toBeGreaterThan(245);
    expect(Math.min(...centre), label).toBeGreaterThan(130);
    expect(Math.max(...left, ...right), label).toBeLessThan(210);
    expect(Math.max(...left, ...right) - Math.min(...left, ...right), label).toBeLessThan(8);
  }
});

test('a narrow world prop keeps the same outline as a paddle as it turns and recedes', async ({ page }) => {
  await page.goto(`${BASE}/favicon.svg`);
  // Two pixels across, like the legs of the heron or the fishing stand.
  // The background alternates between sky, rock and foliage that draws its own detail.
  for (const [depth, tilt, ground] of [[4, 0, false], [8, 0, true], [11, 0.07, false], [12, 0.68, true], [12, -0.72, false], [32, 0, true], [4, 0, 'foliage'], [12, 0.68, 'foliage']] as const) {
    const label = `${depth} m, ${tilt} radians against ${ground === 'foliage' ? 'foliage' : ground ? 'rock' : 'sky'}`;
    const [world, hero] = await page.evaluate(async ({ depth, tilt, ground }) => {
      const { penStrip } = await import('/tests/look/pen-strip.ts' as string);
      return [false, true].map((isHero) => penStrip(1080, depth, 2, isHero, 2, tilt, ground) as number[][]);
    }, { depth, tilt, ground });
    const [left, right, beyondLeft, beyondRight, centre, background] = world;
    expect(Math.min(...background), label).toBeGreaterThan(240);
    for (const margin of [beyondLeft, beyondRight]) {
      expect(Math.max(...margin.map((value, i) => Math.abs(value - background[i]))), label).toBeLessThan(3);
    }
    expect(Math.min(...centre), label).toBeGreaterThan(115);
    expect(Math.max(...left, ...right), label).toBeLessThan(230);
    // Check both sides and the fill independently. A consistently heavy
    // stroke can be unbroken and still swallow a whole leg.
    for (const part of [0, 1, 4]) {
      const delta = world[part].map((value, i) => Math.abs(value - hero[part][i]));
      expect(delta.reduce((a, b) => a + b) / delta.length, label).toBeLessThan(5);
    }
  }
});

test('100% render scale survives the lowest quality, resizing and toggling dynamic resolution', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await open(page, 'shot=play&rung=11&hold=1');
  const size = async () => {
    const view = await probe(page);
    return [view.drawingWidth, view.drawingHeight, view.quality.resolution];
  };
  expect(await size()).toEqual([960, 540, 1]);
  await setDynamicResolution(page, true);
  await expect.poll(size).toEqual([480, 270, 0.5]);
  await setDynamicResolution(page, false);
  await expect.poll(size).toEqual([960, 540, 1]);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(size).toEqual([1280, 720, 1]);
});
