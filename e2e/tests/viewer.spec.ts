/**
 * The asset viewer (/viewer.html), checked in a real browser on the real graphics card:
 *
 * - every entry in the list opens with a clean console and draws something;
 * - a still view changes 0 pixels over a second;
 * - the grid switches, and the three backgrounds switch;
 * - the saved PNG has see-through pixels around the thing, and none of the grid;
 * - a pasted link reopens the same thing and view, pixel for pixel;
 * - the list, the search, the views and the stage answer the keyboard;
 * - every item says where to find it and what it is for, and the guide fits a phone;
 * - a normal game load fetches no viewer code, and the viewer fetches nothing from another site.
 *
 * Needs the dev server (PORTAGE_URL, default http://localhost:5227).
 * To prove a check can fail: PORTAGE_VIEWER_BREAK=boil (a view that drifts by itself) or =leak (the page asks another site).
 */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5227';
const BREAK = process.env.PORTAGE_VIEWER_BREAK ?? '';

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(600_000);

interface Probe {
  thing: string;
  options: Record<string, string>;
  view: string;
  free: { yaw: number; pitch: number; distance: number; aim: string } | null;
  background: string;
  grid: boolean;
  light: string;
  frames: number;
  width: number;
  height: number;
  failure: string;
  triangles: number;
  drawCalls: number;
  ids: string[];
}
interface Hooks {
  viewer: { probe(): Probe; open(id: string): void };
}

function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if ((message.type() === 'error' || message.type() === 'warning') && !message.text().includes('GL Driver Message')) problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => problems.push(`request failed: ${request.url()}`));
  return problems;
}

const probe = (page: Page): Promise<Probe> => page.evaluate(() => (window as unknown as Hooks).viewer.probe());

async function openViewer(page: Page, search = ''): Promise<void> {
  await page.goto(`${BASE}/viewer.html${search}`, { waitUntil: 'load' });
  await page.waitForFunction(() => (window as unknown as Hooks).viewer?.probe().frames > 0, null, { timeout: 60_000 });
  await settled(page);
}

/** The page draws a few frames while it loads (its first size, then its real one). Wait until the count has held for a moment. */
async function settled(page: Page): Promise<void> {
  let last = -1;
  for (let tries = 0; tries < 40; tries += 1) {
    const frames = (await probe(page)).frames;
    if (frames === last) return;
    last = frames;
    await page.waitForTimeout(350);
  }
}

/** Run something that should redraw, and wait for the next frame. */
async function andDrawn(page: Page, action: () => Promise<void>): Promise<void> {
  const before = (await probe(page)).frames;
  await action();
  await page.waitForFunction((was) => (window as unknown as Hooks).viewer.probe().frames > was, before, { timeout: 60_000 });
  await page.waitForTimeout(120);
}

interface Picture {
  width: number;
  height: number;
  corner: number[];
  /** Pixels that differ from the corner's colour by a clear margin. */
  inked: number;
  /** Pixels with alpha 255. */
  solid: number;
  /** Pixels with any alpha. */
  covered: number;
}

/** Keep the stage's pixels in the page under `name` (the pipeline's canvas, or the see-through one) and say what is in them. */
function takePicture(page: Page, name: string): Promise<Picture> {
  return page.evaluate((key) => {
    const store = ((window as unknown as { shots?: Record<string, Uint8ClampedArray> }).shots ??= {});
    const canvas = [...document.querySelectorAll<HTMLCanvasElement>('.vw-stage canvas')].filter((candidate) => !candidate.hidden)[0];
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    context.drawImage(canvas, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    store[key] = data;
    const corner = [data[0], data[1], data[2], data[3]];
    let inked = 0;
    let solid = 0;
    let covered = 0;
    for (let at = 0; at < data.length; at += 4) {
      if (data[at + 3] > 0) covered += 1;
      if (Math.abs(data[at] - corner[0]) + Math.abs(data[at + 1] - corner[1]) + Math.abs(data[at + 2] - corner[2]) > 40) inked += 1;
      if (data[at + 3] === 255) solid += 1;
    }
    return { width: copy.width, height: copy.height, corner, inked, solid, covered };
  }, name);
}

/** How many pixels differ between two pictures kept in a page. */
function differing(page: Page, first: string, second: string): Promise<number> {
  return page.evaluate(([one, two]) => {
    const store = (window as unknown as { shots: Record<string, Uint8ClampedArray> }).shots;
    const a = store[one];
    const b = store[two];
    if (a.length !== b.length) return a.length;
    let count = 0;
    for (let at = 0; at < a.length; at += 4) if (a[at] !== b[at] || a[at + 1] !== b[at + 1] || a[at + 2] !== b[at + 2] || a[at + 3] !== b[at + 3]) count += 1;
    return count;
  }, [first, second]);
}

/** A page's picture as a string, to carry to another page. */
const digest = (page: Page, name: string): Promise<string> =>
  page.evaluate((key) => {
    const data = (window as unknown as { shots: Record<string, Uint8ClampedArray> }).shots[key];
    let hash = 2166136261;
    for (let at = 0; at < data.length; at += 1) hash = Math.imul(hash ^ data[at], 16777619) >>> 0;
    return `${data.length}:${hash}`;
  }, name);

test('every entry opens with a clean console and draws something', async ({ page }) => {
  const problems = watchConsole(page);
  // the grid is off, so what is counted is the thing and nothing else
  await openViewer(page, '?grid=0');
  const ids = (await probe(page)).ids;
  expect(ids.length).toBeGreaterThan(150);
  const bare: string[] = [];
  for (const id of ids) {
    await andDrawn(page, () => page.evaluate((target) => (window as unknown as Hooks).viewer.open(target), id));
    const state = await probe(page);
    expect(state.failure, id).toBe('');
    expect(state.thing).toBe(id);
    if (id.startsWith('icon/')) {
      await expect(page.locator('.vw-flat svg')).toHaveCount(1);
      continue;
    }
    // something is drawn: well over a few hundred pixels differ from the corner's colour
    const picture = await takePicture(page, 'entry');
    if (picture.inked < 300) bare.push(`${id}: ${picture.inked}`);
  }
  console.log(`opened ${ids.length} entries`);
  expect(bare).toEqual([]);
  expect(problems).toEqual([]);
});

test('every item says where to find it and what it is for, and the guide fits a phone', async ({ page }) => {
  const problems = watchConsole(page);
  await openViewer(page, '?thing=icon/pitch');
  const items = (await probe(page)).ids.filter((id) => id.startsWith('icon/'));
  expect(items.length).toBeGreaterThan(40);
  const thin: string[] = [];
  for (const id of items) {
    await page.evaluate((target) => (window as unknown as Hooks).viewer.open(target), id);
    const parts = await page.locator('.vw-guide-part').evaluateAll((sections) => sections.map((section) => ({
      title: section.querySelector('h3')?.textContent ?? '',
      lines: section.querySelectorAll('li').length,
    })));
    const where = parts.find((part) => part.title === 'Where to find it');
    const usedFor = parts.find((part) => part.title === 'Used for');
    if (!where || where.lines === 0 || !usedFor || usedFor.lines === 0) thin.push(`${id}: ${JSON.stringify(parts)}`);
  }
  expect(thin).toEqual([]);
  // a phone: the guide is on the page and the page does not scroll sideways
  await page.setViewportSize({ width: 390, height: 844 });
  await openViewer(page, '?thing=icon/nails');
  await expect(page.locator('.vw-guide li').first()).toBeVisible();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(390);
  expect(problems).toEqual([]);
});

test('a still view changes 0 pixels over a second', async ({ page }) => {
  const problems = watchConsole(page);
  await openViewer(page, '?thing=hull%2Flong_canoe&crew=3&fitted=all&sail=up&lantern=lit');
  if (BREAK === 'boil') {
    // the break: the view drifts by itself, a hair every 100 ms
    await page.addScriptTag({ content: `window.setInterval(() => document.querySelector('.vw-stage').dispatchEvent(new WheelEvent('wheel', { deltaY: (Math.random() - 0.5) * 6, cancelable: true })), 100);` });
  }
  await page.waitForTimeout(300);
  const first = await takePicture(page, 'first');
  const shotA = await page.locator('.vw-stage').screenshot();
  await page.waitForTimeout(1000);
  const second = await takePicture(page, 'second');
  const shotB = await page.locator('.vw-stage').screenshot();
  const moved = await differing(page, 'first', 'second');
  console.log(`still view: ${first.width}x${first.height}, differing canvas pixels ${moved}, screenshot bytes equal ${shotA.equals(shotB)}`);
  expect(moved).toBe(0);
  expect(shotA.equals(shotB)).toBe(true);
  // and not a single frame was drawn while it stood still
  const frames = (await probe(page)).frames;
  await page.waitForTimeout(500);
  expect((await probe(page)).frames).toBe(frames);
  expect(problems).toEqual([]);
});

test('the grid and the three backgrounds switch', async ({ page }) => {
  const problems = watchConsole(page);
  await openViewer(page, '?thing=attachment%2Fcargo_rack&mount=hull&tier=2');
  await takePicture(page, 'withGrid');
  await andDrawn(page, () => page.getByRole('button', { name: 'Grid', exact: true }).click());
  expect((await probe(page)).grid).toBe(false);
  await takePicture(page, 'withoutGrid');
  const gridPixels = await differing(page, 'withGrid', 'withoutGrid');
  console.log(`grid on/off: ${gridPixels} pixels differ`);
  expect(gridPixels).toBeGreaterThan(2000);
  await andDrawn(page, () => page.getByRole('button', { name: 'Grid', exact: true }).click());
  await takePicture(page, 'again');
  expect(await differing(page, 'again', 'withGrid')).toBe(0);

  // paper, dark, see-through
  const paper = await takePicture(page, 'paper');
  await andDrawn(page, () => page.getByRole('button', { name: 'Dark', exact: true }).click());
  const dark = await takePicture(page, 'dark');
  await andDrawn(page, () => page.getByRole('button', { name: 'See-through', exact: true }).click());
  const clear = await takePicture(page, 'clear');
  const lightness = (picture: Picture): number => picture.corner[0] + picture.corner[1] + picture.corner[2];
  console.log(`corner: paper ${lightness(paper)}, dark ${lightness(dark)}, see-through alpha ${clear.corner[3]}`);
  expect(lightness(paper)).toBeGreaterThan(600);
  expect(lightness(dark)).toBeLessThan(150);
  expect(clear.corner[3]).toBe(0);
  expect(clear.solid).toBeGreaterThan(500);
  await expect(page.locator('.vw-stage')).toHaveAttribute('data-background', 'checker');
  // night changes the light, and the picture
  await andDrawn(page, () => page.getByRole('button', { name: 'Paper', exact: true }).click());
  await andDrawn(page, () => page.getByRole('button', { name: 'Night', exact: true }).click());
  await takePicture(page, 'night');
  expect(await differing(page, 'night', 'paper')).toBeGreaterThan(5000);
  expect(problems).toEqual([]);
});

test('the saved picture is the thing alone on a see-through background', async ({ page }) => {
  const problems = watchConsole(page);
  // the thing alone on the stage, see-through, grid off: what the picture should hold
  await openViewer(page, '?thing=crew%2Fplayer-2&pose=pull&bg=checker&grid=0');
  const alone = await takePicture(page, 'alone');
  // then the grid goes on, and the picture is saved: the grid is not in it
  await andDrawn(page, () => page.getByRole('button', { name: 'Grid', exact: true }).click());
  const withGrid = await takePicture(page, 'withGridOn');
  expect(withGrid.covered).toBeGreaterThan(alone.covered * 1.3);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save picture' }).click()]);
  expect(download.suggestedFilename()).toBe('portage-crew-player-2.png');
  const path = await download.path();
  const base64 = readFileSync(path).toString('base64');
  expect(readFileSync(path).subarray(1, 4).toString()).toBe('PNG');
  const result = await page.evaluate(async (data) => {
    const image = new Image();
    await new Promise<void>((resolve) => {
      image.onload = () => resolve();
      image.src = `data:image/png;base64,${data}`;
    });
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    context.drawImage(image, 0, 0);
    const { data: pixels } = context.getImageData(0, 0, image.width, image.height);
    let clear = 0;
    let solid = 0;
    let grey = 0;
    for (let at = 3; at < pixels.length; at += 4) {
      if (pixels[at] === 0) clear += 1;
      else if (pixels[at] === 255) solid += 1;
    }
    // the corners and the four edges' middles are see-through
    const alphaAt = (x: number, y: number): number => pixels[(y * image.width + x) * 4 + 3];
    const edges = [alphaAt(0, 0), alphaAt(image.width - 1, 0), alphaAt(0, image.height - 1), alphaAt(image.width - 1, image.height - 1), alphaAt(image.width >> 1, 0), alphaAt(image.width >> 1, image.height - 1)];
    for (let at = 3; at < pixels.length; at += 4) if (pixels[at] > 0) grey += 1;
    return { width: image.width, height: image.height, clear, solid, edges, covered: grey };
  }, base64);
  const total = result.width * result.height;
  console.log(`saved picture ${result.width}x${result.height}: ${(100 * result.clear / total).toFixed(1)}% see-through, ${result.solid} solid pixels, edges ${result.edges.join(',')}, covered ${result.covered} against ${alone.covered} alone, ${withGrid.covered} with the grid on screen`);
  expect(result.edges).toEqual([0, 0, 0, 0, 0, 0]);
  expect(result.clear / total).toBeGreaterThan(0.6);
  expect(result.solid).toBeGreaterThan(2000);
  expect(Math.abs(result.covered - alone.covered) / alone.covered).toBeLessThan(0.02);
  expect(problems).toEqual([]);
});

test('an icon saves too, see-through', async ({ page }) => {
  const problems = watchConsole(page);
  await openViewer(page, '?thing=icon%2Fberries');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save picture' }).click()]);
  const base64 = readFileSync(await download.path()).toString('base64');
  const alpha = await page.evaluate(async (data) => {
    const image = new Image();
    await new Promise<void>((resolve) => {
      image.onload = () => resolve();
      image.src = `data:image/png;base64,${data}`;
    });
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    context.drawImage(image, 0, 0);
    const { data: pixels } = context.getImageData(0, 0, image.width, image.height);
    let solid = 0;
    for (let at = 3; at < pixels.length; at += 4) if (pixels[at] > 200) solid += 1;
    return { corner: pixels[3], solid, width: image.width };
  }, base64);
  expect(alpha.corner).toBe(0);
  expect(alpha.solid).toBeGreaterThan(5000);
  expect(problems).toEqual([]);
});

test('a pasted link reopens the same thing and view, pixel for pixel', async ({ page, browser }) => {
  const problems = watchConsole(page);
  await openViewer(page, '?thing=hull%2Fribbed_canoe');
  await page.getByLabel('Crew aboard').selectOption('3');
  await page.getByLabel('Rig').selectOption('all');
  const stage = page.locator('.vw-stage');
  const box = (await stage.boundingBox()) as { x: number; y: number; width: number; height: number };
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2 - 70, { steps: 8 });
  await page.mouse.up();
  await page.mouse.wheel(0, -260);
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.getByRole('button', { name: 'Night', exact: true }).click();
  await page.waitForTimeout(500);
  const here = await probe(page);
  expect(here.view).toBe('free');
  const address = page.url();
  console.log(`address: ${address.replace(BASE, '')}`);
  expect(address).toContain('thing=hull%2Fribbed_canoe');
  expect(address).toContain('crew=3');
  expect(address).toContain('view=free');
  expect(address).toContain('bg=dark');
  await takePicture(page, 'here');
  const pictureHere = await digest(page, 'here');

  const other = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const otherProblems = watchConsole(other);
  await other.goto(address, { waitUntil: 'load' });
  await other.waitForFunction(() => (window as unknown as Hooks).viewer?.probe().frames > 0, null, { timeout: 60_000 });
  await settled(other);
  const there = await probe(other);
  expect({ ...there, frames: 0 }).toEqual({ ...here, frames: 0 });
  await takePicture(other, 'there');
  const pictureThere = await digest(other, 'there');
  console.log(`pasted link: picture ${pictureHere} against ${pictureThere}`);
  expect(pictureThere).toBe(pictureHere);
  expect(await other.getByLabel('Crew aboard').inputValue()).toBe('3');
  await other.close();
  expect(otherProblems).toEqual([]);
  expect(problems).toEqual([]);
});

test('the list, the search and the stage answer the keyboard', async ({ page }) => {
  const problems = watchConsole(page);
  await openViewer(page);
  // the search: slash focuses it, a word filters, an arrow goes into the list, enter chooses
  await page.keyboard.press('/');
  await expect(page.locator('.vw-search')).toBeFocused();
  await page.keyboard.type('sail');
  await expect(page.locator('.vw-count')).toContainText('of');
  const shown = await page.locator('.vw-item:not([hidden])').count();
  expect(shown).toBeGreaterThan(0);
  expect(shown).toBeLessThan(20);
  await page.keyboard.press('ArrowDown');
  const first = await page.evaluate(() => (document.activeElement as HTMLElement).dataset.id);
  expect(first).toBeTruthy();
  await andDrawn(page, () => page.keyboard.press('Enter'));
  expect((await probe(page)).thing).toBe(first);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  // nothing matches: a message, not a broken list
  await page.locator('.vw-search').fill('zzzzzz');
  await expect(page.locator('.vw-count')).toContainText('0 of');
  await page.locator('.vw-search').fill('');
  // the stage: arrows turn, plus and minus zoom, letters pick the views, zero resets
  await page.locator('.vw-stage').focus();
  const home = await probe(page);
  expect(home.view).toBe('home');
  await andDrawn(page, () => page.keyboard.press('ArrowLeft'));
  const turned = await probe(page);
  expect(turned.view).toBe('free');
  expect(turned.free?.yaw).toBeCloseTo(210, 3);
  await andDrawn(page, () => page.keyboard.press('ArrowUp'));
  expect((await probe(page)).free?.pitch).toBeCloseTo(25, 3);
  const distance = (await probe(page)).free?.distance as number;
  await andDrawn(page, () => page.keyboard.press('+'));
  expect((await probe(page)).free?.distance as number).toBeLessThan(distance);
  for (const [key, view] of [['f', 'front'], ['s', 'side'], ['t', 'top']] as const) {
    await andDrawn(page, () => page.keyboard.press(key));
    expect((await probe(page)).view).toBe(view);
  }
  await andDrawn(page, () => page.keyboard.press('0'));
  expect((await probe(page)).view).toBe('home');
  // the buttons are reachable by Tab and have names
  await page.getByRole('button', { name: 'Front' }).focus();
  await andDrawn(page, () => page.keyboard.press('Enter'));
  expect((await probe(page)).view).toBe('front');
  await andDrawn(page, () => page.getByRole('button', { name: 'Reset' }).click());
  expect((await probe(page)).view).toBe('home');
  // an island and a landmark keep their own distance rules: no console noise on a long zoom out
  await andDrawn(page, () => page.evaluate(() => (window as unknown as Hooks).viewer.open('island/steeple_rock')));
  await page.locator('.vw-stage').focus();
  for (let step = 0; step < 4; step += 1) await andDrawn(page, () => page.keyboard.press('-'));
  expect(problems).toEqual([]);
});

test('a normal game load fetches no viewer code, and the viewer asks no other site for anything', async ({ page }) => {
  const seen: string[] = [];
  page.on('request', (request) => seen.push(request.url()));
  await page.goto(`${BASE}/?shot=upgraded`, { waitUntil: 'load' });
  await page.waitForFunction(() => (window as unknown as { portage?: { session?: { game: unknown } } }).portage?.session?.game !== undefined, null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  const gameRequests = seen.length;
  const viewerRequests = seen.filter((url) => /viewer/i.test(url));
  console.log(`game load: ${gameRequests} requests, ${viewerRequests.length} mention the viewer`);
  expect(gameRequests).toBeGreaterThan(20);
  expect(viewerRequests).toEqual([]);

  // the control: the viewer's own page does fetch its code, all from this site
  const viewerSeen: string[] = [];
  const viewerPage = await page.context().newPage();
  viewerPage.on('request', (request) => viewerSeen.push(request.url()));
  if (BREAK === 'leak') await viewerPage.addInitScript(() => void fetch('https://example.com/ping', { mode: 'no-cors' }).catch(() => {}));
  await viewerPage.goto(`${BASE}/viewer.html`, { waitUntil: 'load' });
  await viewerPage.waitForFunction(() => (window as unknown as Hooks).viewer?.probe().frames > 0, null, { timeout: 60_000 });
  expect(viewerSeen.some((url) => url.includes('/src/viewer/main.ts'))).toBe(true);
  const away = viewerSeen.filter((url) => !url.startsWith(BASE) && !url.startsWith('data:') && !url.startsWith('blob:'));
  expect(away).toEqual([]);
  const stored = await viewerPage.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie }));
  expect(stored).toEqual({ local: 0, session: 0, cookie: '' });
  await viewerPage.close();
});

test('the country room: fly with the keys, go to a place, drop a pin that lands on disk with its picture, edit it, delete it', async ({ page, request }) => {
  type Flight = { x: number; y: number; z: number; yaw: number; pitch: number };
  type Room = { probe(): { frames: number; failure: string; flight: Flight; marks: string[]; lastPick: { x: number; z: number } | null } };
  type PinPanel = { probe(): { loaded: boolean; pins: { id: string; note: string; x: number; z: number; picture: string }[]; editing: boolean; pictureReady: boolean } };
  const room = (): Promise<ReturnType<Room['probe']>> => page.evaluate(() => (window as unknown as { country: Room }).country.probe());
  const panel = (): Promise<ReturnType<PinPanel['probe']>> => page.evaluate(() => (window as unknown as { pins: PinPanel }).pins.probe());
  const problems = watchConsole(page);
  // The test's own book (pins/e2e/), never Luc's pins. Start it empty.
  const book = `${BASE}/__pins?book=e2e`;
  for (const pin of ((await (await request.get(book)).json()) as { pins: { id: string }[] }).pins) await request.delete(`${BASE}/__pins/${pin.id}?book=e2e`);

  await page.goto(`${BASE}/viewer.html?room=country&book=e2e`, { waitUntil: 'load' });
  await page.waitForFunction(() => ((window as unknown as { country?: Room }).country?.probe().frames ?? 0) > 0 && (window as unknown as { pins?: PinPanel }).pins?.probe().loaded === true, null, { timeout: 60_000 });
  expect((await room()).failure).toBe('');
  // every key is said on screen
  for (const key of ['W A S D', 'E Q', 'Shift', 'Alt', 'Wheel', 'Right drag', 'Esc']) await expect(page.locator('.cr-keys')).toContainText(key);
  // go to a place: the camera cuts to it, a short way off
  await page.locator('.cr-mark[data-id="place/home_knoll"]').click();
  const atPlace = (await room()).flight;
  expect(Math.hypot(atPlace.x + 280.16, atPlace.z - 1369.7)).toBeLessThan(200);
  // W flies north, E climbs, and nothing moves once the keys are let go
  await page.locator('.cr-stage').focus();
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyW');
  const flown = (await room()).flight;
  expect(flown.z).toBeLessThan(atPlace.z - 5);
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyE');
  const climbed = (await room()).flight;
  expect(climbed.y).toBeGreaterThan(flown.y);
  await page.waitForTimeout(400);
  expect((await room()).flight).toEqual(climbed);
  // back to the place, and a click on the middle of the picture drops a pin there
  await page.locator('.cr-mark[data-id="place/home_knoll"]').click();
  const stage = await page.locator('.cr-stage').boundingBox();
  if (!stage) throw new Error('no stage');
  await page.mouse.click(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await expect(page.locator('.cr-editor')).toBeVisible();
  await page.waitForFunction(() => (window as unknown as { pins: PinPanel }).pins.probe().pictureReady, null, { timeout: 30_000 });
  const pick = (await room()).lastPick as { x: number; z: number };
  await page.locator('.cr-editor textarea').fill('e2e: a gap in the bush');
  await page.keyboard.press('Enter');
  await expect(page.locator('.cr-pin-row')).toHaveCount(1);
  // on disk: the book lists it at the spot clicked, and its picture is a PNG of the view
  const saved = ((await (await request.get(book)).json()) as { pins: { id: string; note: string; x: number; z: number; picture: string; placeId: string; camera: { y: number } }[] }).pins;
  expect(saved).toHaveLength(1);
  expect(saved[0].note).toBe('e2e: a gap in the bush');
  expect(saved[0].x).toBeCloseTo(pick.x, 2);
  expect(saved[0].z).toBeCloseTo(pick.z, 2);
  expect(saved[0].placeId).toBe('home_knoll');
  const picture = await request.get(`${BASE}/__pins/${saved[0].picture}?book=e2e`);
  expect(picture.headers()['content-type']).toBe('image/png');
  const bytes = await picture.body();
  expect(bytes.length).toBeGreaterThan(50_000);
  expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  // the list flies back to the pin's camera from anywhere
  await page.keyboard.press('KeyO');
  await page.locator('.cr-pin-go').click();
  expect((await room()).flight.y).toBeCloseTo(saved[0].camera.y, 2);
  // edit the note, then delete (asked twice)
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.locator('.cr-editor textarea').fill('e2e: changed');
  await page.keyboard.press('Enter');
  await expect(page.locator('.cr-pin-words strong')).toContainText('e2e: changed');
  expect(((await (await request.get(book)).json()) as { pins: { note: string }[] }).pins[0].note).toBe('e2e: changed');
  await page.locator('.cr-pin-delete').click();
  await page.locator('.cr-pin-delete').click();
  await expect(page.locator('.cr-pin-row')).toHaveCount(0);
  expect(((await (await request.get(book)).json()) as { pins: unknown[] }).pins).toEqual([]);
  expect((await panel()).pins).toEqual([]);
  expect(problems).toEqual([]);
});

test('the map board: layer switches kept in the address, Walk at a walker\'s eye and back by Esc, Play quest opens the game at that quest', async ({ page }) => {
  type Flight = { x: number; y: number; z: number; yaw: number; pitch: number };
  type Room = { probe(): { frames: number; failure: string; flight: Flight; mode: string; names: boolean } };
  type Board = { probe(): { layers: string[]; mode: string; lines: number; marks: number; legend: string[] } };
  const room = (): Promise<ReturnType<Room['probe']>> => page.evaluate(() => (window as unknown as { country: Room }).country.probe());
  const board = (): Promise<ReturnType<Board['probe']>> => page.evaluate(() => (window as unknown as { board: Board }).board.probe());
  // A frame drawn after now: asked for here, so one that already came cannot be taken for it.
  const nextFrame = async (): Promise<void> => {
    const frames = await page.evaluate(() => {
      const country = (window as unknown as { country: Room & { redraw(): void } }).country;
      country.redraw();
      return country.probe().frames;
    });
    await page.waitForFunction((before) => (window as unknown as { country: Room }).country.probe().frames > before, frames, { timeout: 30_000 });
  };
  const problems = watchConsole(page);
  await page.setViewportSize({ width: 1070, height: 760 });
  await page.goto(`${BASE}/viewer.html?room=country&layers=route,jars`, { waitUntil: 'load' });
  await page.waitForFunction(() => ((window as unknown as { country?: Room }).country?.probe().frames ?? 0) > 0 && (window as unknown as { board?: Board }).board !== undefined, null, { timeout: 60_000 });
  // the address's switches, and only theirs, are on; the names follow the Labels switch
  expect((await board()).layers).toEqual(['route', 'jars']);
  expect((await room()).names).toBe(false);
  expect((await board()).legend).toEqual(['Main route', 'Quest stop', 'Tom’s jar', 'Dad’s keepsake']);
  await page.locator('.cr-board-pill', { hasText: 'Animals' }).click();
  await page.locator('.cr-board-pill', { hasText: 'Labels' }).click();
  await nextFrame();
  expect((await board()).layers).toEqual(['labels', 'route', 'jars', 'animals']);
  expect((await room()).names).toBe(true);
  await expect.poll(() => new URL(page.url()).searchParams.get('layers')).toBe('labels,route,jars,animals');
  expect((await board()).marks).toBeGreaterThan(30);
  // N switches the names, and the Labels pill with them
  await page.locator('.cr-stage').focus();
  await page.keyboard.press('KeyN');
  await expect(page.locator('.cr-board-pill[data-layer="labels"]')).toHaveAttribute('aria-pressed', 'false');
  // a reload keeps them
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => ((window as unknown as { country?: Room }).country?.probe().frames ?? 0) > 0, null, { timeout: 60_000 });
  expect((await board()).layers).toEqual(['route', 'jars', 'animals']);
  // Walk: the next click picks the spot, the eye drops to 1.6 m over the ground there, W walks at a walker's pace
  await page.evaluate(() => (window as unknown as { country: { goTo(id: string): void } }).country.goTo('place/home_knoll'));
  await page.locator('.cr-board-mode', { hasText: 'Walk' }).click();
  expect((await room()).mode).toBe('pick');
  const stage = await page.locator('.cr-stage').boundingBox();
  if (!stage) throw new Error('no stage');
  await page.mouse.click(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await nextFrame();
  const start = await room();
  expect(start.mode).toBe('walk');
  expect(start.flight.y).toBeLessThan(40);
  // the key strip names a walker's keys only: no flying up or down, no wheel
  await expect(page.locator('.cr-keys')).toContainText('W A S D walk');
  for (const key of ['E Q', 'Wheel', 'Right drag', 'fly']) await expect(page.locator('.cr-keys')).not.toContainText(key);
  await page.locator('.cr-stage').focus();
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyW');
  await nextFrame();
  const walked = await room();
  const moved = Math.hypot(walked.flight.x - start.flight.x, walked.flight.z - start.flight.z);
  expect(moved).toBeGreaterThan(1);
  expect(moved).toBeLessThan(8);
  // the wheel does not lift a walker
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await page.mouse.wheel(0, -800);
  await page.waitForTimeout(300);
  expect((await room()).flight.y).toBeCloseTo(walked.flight.y, 6);
  // Esc: back to the whole country
  await page.keyboard.press('Escape');
  await nextFrame();
  const back = await room();
  expect(back.mode).toBe('overview');
  expect(back.flight.y).toBeGreaterThan(2000);
  await expect(page.locator('.cr-keys')).toContainText('W A S D fly');
  await expect(page.locator('.cr-keys')).toContainText('E Q');
  // Play quest: twelve quests, each the game's own switch; one click opens the game started at that quest
  await page.locator('.cr-board-mode', { hasText: 'Play quest' }).click();
  await expect(page.locator('.cr-board-quest')).toHaveCount(12);
  // a quest says where it heads, not where the game opens (quest 12 opens at Tower Landing)
  await expect(page.locator('.cr-board-quest[data-quest="12"] small')).toHaveText('to Whistle Rock');
  // a quest whose goal is a water says the water its card names
  await expect(page.locator('.cr-board-quest[data-quest="7"] small')).toHaveText('to Whitecap Lake');
  for (let order = 1; order <= 12; order += 1) await expect(page.locator(`.cr-board-quest[data-quest="${order}"]`)).toHaveAttribute('href', `/?at=quest${order}`);
  expect(problems).toEqual([]);
  await page.locator('.cr-board-quest[data-quest="2"]').click();
  await page.waitForURL(/\?at=quest2$/);
  await expect(page.getByText('started at quest 2', { exact: false })).toBeVisible({ timeout: 120_000 });
});

test('the map board\'s marks lie on the picture\'s own pixels, and no quest stop sits under a place\'s name or touches another, at 707 and 1070', async ({ page }) => {
  type Room = { probe(): { frames: number }; redraw(): void };
  const problems = watchConsole(page);
  for (const width of [1070, 707]) {
    await page.setViewportSize({ width, height: 760 });
    await page.goto(`${BASE}/viewer.html?room=country&layers=labels,carries,route,jars`, { waitUntil: 'load' });
    await page.waitForFunction(() => ((window as unknown as { country?: Room }).country?.probe().frames ?? 0) > 0 && (window as unknown as { board?: unknown }).board !== undefined, null, { timeout: 60_000 });
    // a frame drawn after the layout has settled
    const frames = await page.evaluate(() => {
      const country = (window as unknown as { country: Room }).country;
      country.redraw();
      return country.probe().frames;
    });
    await page.waitForFunction((before) => (window as unknown as { country: Room }).country.probe().frames > before, frames, { timeout: 30_000 });
    const found = await page.evaluate(() => {
      type Matrix = { elements: number[] };
      const country = window as unknown as {
        country: { world: { camera: { matrixWorldInverse: Matrix; projectionMatrix: Matrix } } };
        board: { probeMarks(): { layer: string; at: { x: number; y: number; z: number }; screen: { x: number; y: number } }[] };
      };
      // Where the world's own camera puts a spot on the canvas: the picture's pixel, by the drawing's own matrices.
      const camera = country.country.world.camera;
      const canvas = document.querySelector('.cr-stage canvas') as HTMLCanvasElement;
      const rect = canvas.getBoundingClientRect();
      const times = (m: number[], v: number[]): number[] => [0, 1, 2, 3].map((row) => m[row] * v[0] + m[row + 4] * v[1] + m[row + 8] * v[2] + m[row + 12] * v[3]);
      const pixel = (at: { x: number; y: number; z: number }): { x: number; y: number } => {
        const clip = times(camera.projectionMatrix.elements, times(camera.matrixWorldInverse.elements, [at.x, at.y, at.z, 1]));
        return { x: rect.left + ((clip[0] / clip[3] + 1) / 2) * rect.width, y: rect.top + ((1 - clip[1] / clip[3]) / 2) * rect.height };
      };
      const marks = country.board.probeMarks();
      const errors = marks.map((mark) => {
        const want = pixel(mark.at);
        return Math.hypot(mark.screen.x - want.x, mark.screen.y - want.y);
      });
      // Each quest stop's badge against each place's name shown
      const names = [...document.querySelectorAll<HTMLElement>('.cr-name')].filter((name) => !name.hidden).map((name) => ({ text: name.textContent, box: name.getBoundingClientRect() }));
      const badges = [...document.querySelectorAll<SVGGElement>('.cr-board-stop')].filter((stop) => stop.style.display !== 'none').map((stop) => ({
        quest: stop.querySelector('text')?.textContent ?? '',
        box: (stop.querySelector('.cr-board-badge circle') as SVGCircleElement).getBoundingClientRect(),
      }));
      const hit = (a: DOMRect, b: DOMRect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const covered = badges.flatMap((badge) => names.filter((name) => hit(badge.box, name.box)).map((name) => `${badge.quest} under ${name.text}`));
      const touching = badges.flatMap((badge, index) => badges.slice(index + 1).filter((other) => hit(badge.box, other.box)).map((other) => `${badge.quest} touches ${other.quest}`));
      return { count: marks.length, worst: Math.max(...errors), stops: badges.length, quests: badges.map((badge) => badge.quest), names: names.length, covered, touching };
    });
    // the layers drawn: jars and quest stops, each within half a pixel of the picture's pixel for its spot
    expect(found.count, `${width} px`).toBeGreaterThan(20);
    expect(found.worst, `${width} px`).toBeLessThan(0.5);
    // every quest stop in view, clear of every name
    expect(found.stops, `${width} px`).toBeGreaterThan(5);
    expect(found.names, `${width} px`).toBeGreaterThan(5);
    expect(found.covered, `${width} px`).toEqual([]);
    // no two badges touch, and quest 7's stop (where the route enters Whitecap Lake) is among them
    expect(found.touching, `${width} px`).toEqual([]);
    expect(found.quests, `${width} px`).toContain('7');
  }
  expect(problems).toEqual([]);
});
