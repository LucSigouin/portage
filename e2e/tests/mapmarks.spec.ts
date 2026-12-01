/**
 * The map's marks can be found, in a real browser, headless (the master review of round 3, finding 4).
 *
 * - the map panel says in one line that a click marks a spot and a click on a mark takes it down;
 * - with a crew of four, four marks and the longest names the game allows, the legend has a row a mark, and the
 *   whole panel still fits at 1920x1080 and 1366x768: no scroll, no cut mark, no clipped word;
 * - a click on the chart puts "Your mark" in the legend, and a click on the mark takes the row away;
 * - nothing on the panel moves by itself.
 *
 * Needs the dev server on http://localhost:5220, or PORTAGE_URL. With PORTAGE_SHOTS set to a folder, it leaves
 * pictures there.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5220';
const SHOTS = process.env.PORTAGE_SHOTS ?? '';

test.use({
  viewport: { width: 1920, height: 1080 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(300_000);

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() !== 'error' && message.type() !== 'warning') return;
    if (!message.text().includes('GL Driver Message')) problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

const frames = (page: Page, count = 3): Promise<void> => page.evaluate((wanted) => new Promise<void>((resolve) => {
  const step = (left: number): void => void (left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
  step(wanted);
}), count);

const HINT = 'Click the map to mark a spot for the crew. Click a mark to take it down.';
/** Twelve letters each, the most a name may have, and wide ones. */
const NAMES = ['Wilhelmina M', 'Maximilian W', 'Gwendolyn Mm', 'Bartholomew'];

/** The map of a crew of four, open, with every player's mark standing on it. */
async function showMap(page: Page, marks: number): Promise<void> {
  await page.goto(`${BASE}/?shot=play&live=1&crew=4`);
  await page.waitForFunction(() => (window as any).portage?.app?.lastModel?.hud !== null && (window as any).portage?.session?.game);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(({ names, count }) => {
    const state = (window as any).portage.session.game;
    state.players.forEach((player: { name: string }, index: number) => {
      player.name = names[index] ?? player.name;
    });
    // One mark a player, spread over the lake south of the chart's middle, away from where anyone is.
    state.pings = Array.from({ length: count }, (_, playerId) => ({
      playerId, x: -500 + playerId * 330, z: 300 - playerId * 60, tick: state.tick, standing: true, inside: [],
    }));
  }, { names: NAMES, count: marks });
  await page.keyboard.press('KeyM');
  await page.waitForFunction((count) => document.querySelectorAll('.iw-panel-map .iw-legend-mark').length === count, marks);
  await frames(page, 3);
}

test('the map says how to mark a spot, and four marks with their legend fit at 1920x1080 and 1366x768', async ({ page }) => {
  const problems = watch(page);
  for (const size of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }]) {
    const where = `${size.width}x${size.height}`;
    await page.setViewportSize(size);
    await showMap(page, 4);
    const seen = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>('.iw-panel-map')!;
      const body = panel.querySelector<HTMLElement>('.iw-body')!;
      const hint = panel.querySelector<HTMLElement>('.iw-map-hint')!;
      const close = panel.querySelector<HTMLElement>('footer button')!;
      const rows = [...panel.querySelectorAll<HTMLElement>('.iw-legend li')];
      const box = panel.getBoundingClientRect();
      const bodyBox = body.getBoundingClientRect();
      const hintBox = hint.getBoundingClientRect();
      const closeBox = close.getBoundingClientRect();
      const lineHeight = parseFloat(getComputedStyle(hint).lineHeight);
      return {
        hint: (hint.textContent ?? '').trim(),
        hintLines: Math.round(hintBox.height / lineHeight),
        hintClearOfClose: hintBox.right <= closeBox.left,
        hintInside: hintBox.left >= box.left && hintBox.bottom <= box.bottom,
        marks: [...panel.querySelectorAll('.iw-legend-mark')].map((row) => (row.textContent ?? '').trim()),
        glints: [...panel.querySelectorAll('.iw-legend-mark svg path')].map((path) => path.getAttribute('fill')),
        // Every legend row whole: inside the body, on one line, no word cut.
        rowsInside: rows.every((row) => {
          const each = row.getBoundingClientRect();
          return each.top >= bodyBox.top - 0.5 && each.bottom <= bodyBox.bottom + 0.5 && each.right <= bodyBox.right + 0.5;
        }),
        rowsCut: rows.filter((row) => row.scrollWidth > row.clientWidth + 1 || [...row.querySelectorAll('span')].some((span) => span.scrollWidth > span.clientWidth + 1))
          .map((row) => (row.textContent ?? '').trim()),
        rowsOneLine: rows.every((row) => row.getBoundingClientRect().height < 2 * parseFloat(getComputedStyle(row).fontSize) * 1.25),
        below: body.scrollHeight - body.clientHeight, sideways: body.scrollWidth - body.clientWidth,
        cutMarkHidden: panel.querySelector<HTMLElement>('.iw-cut')!.hidden,
        panelInside: box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth,
        pageScrolls: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight,
        running: document.getAnimations().filter((animation) => animation.playState === 'running').length,
      };
    });
    expect(seen, where).toEqual({
      hint: HINT, hintLines: 1, hintClearOfClose: true, hintInside: true,
      marks: ['Your mark', `${NAMES[1]}'s mark`, `${NAMES[2]}'s mark`, `${NAMES[3]}'s mark`],
      glints: [expect.stringMatching(/^#[0-9a-f]{6}$/i), expect.stringMatching(/^#[0-9a-f]{6}$/i), expect.stringMatching(/^#[0-9a-f]{6}$/i), expect.stringMatching(/^#[0-9a-f]{6}$/i)],
      rowsInside: true, rowsCut: [], rowsOneLine: true, below: 0, sideways: 0, cutMarkHidden: true, panelInside: true, pageScrolls: false, running: 0,
    });
    expect(new Set(seen.glints).size, where).toBe(4);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/map-four-marks-${where}.png` });
  }
  expect(problems).toEqual([]);
});

test('a click on the chart puts "Your mark" in the legend, and a click on the mark takes the row away', async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await showMap(page, 0);
  expect(await page.locator('.iw-panel-map .iw-map-hint').textContent()).toBe(HINT);
  const chart = (await page.locator('.iw-panel-map .iw-chart-canvas').boundingBox())!;
  // A spot up and left of the middle: open paper, nobody there.
  const spot = { x: chart.x + chart.width * 0.36, y: chart.y + chart.height * 0.34 };
  await page.mouse.click(spot.x, spot.y);
  await page.waitForFunction(() => document.querySelectorAll('.iw-panel-map .iw-legend-mark').length === 1);
  expect(await page.locator('.iw-panel-map .iw-legend-mark').textContent()).toBe('Your mark');
  expect(await page.evaluate(() => (window as any).portage.session.game.pings.filter((ping: { standing: boolean }) => ping.standing).length)).toBe(1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/map-your-mark-1366x768.png` });
  // The same spot again: the click is on the mark, and it comes down.
  await page.mouse.click(spot.x, spot.y);
  await page.waitForFunction(() => document.querySelectorAll('.iw-panel-map .iw-legend-mark').length === 0);
  expect(await page.evaluate(() => (window as any).portage.session.game.pings.filter((ping: { standing: boolean }) => ping.standing).length)).toBe(0);
  expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  expect(problems).toEqual([]);
});

// --- The paper map (stage 7a) ------------------------------------------------------------------

/** The twenty places, as `game/src/data/world.ts` has them (`ISLANDS`): id and name. */
const PLACES: readonly { id: string; name: string }[] = [
  ['home_knoll', 'First Fire'], ['cabin_roofs', 'Chopping Block'], ['birch_islet', 'Birch Point'], ['orchard_hill', 'Odile\u2019s Clearing'],
  ['the_boathouse', 'Pointer Landing'], ['heron_marsh', 'Trout Dam'], ['silo_twins', 'Gull Rock'], ['steeple_rock', 'Bell Dock'],
  ['pylon_line', 'Windbound Rock'], ['scrapyard_bar', 'Camp Nine'], ['truss_bridge', 'Last Calm'], ['dam_crest', 'Drying Rocks'],
  ['otter_rock', 'Otter Rock'], ['quarry_face', 'The Diggings'], ['fire_tower_ridge', 'Tower Landing'], ['fogbound', 'Fogbound'],
  ['wolf_sand', 'Wolf Sand'], ['dads_lean_to', 'Dad\u2019s Lean-To'], ['the_beacon', 'The Cairn'], ['whistle_rock', 'Whistle Rock'],
].map(([id, name]) => ({ id: id!, name: name! }));

/** A game with only `found` on the crew's map (null: every place), the map open, the fonts in, the sheet painted. */
async function openPaperMap(page: Page, found: 'start' | 'all'): Promise<void> {
  await page.goto(`${BASE}/?shot=play&live=1`);
  await page.waitForFunction(() => (window as any).portage?.app?.lastModel?.hud !== null && (window as any).portage?.session?.game);
  await page.evaluate(() => document.fonts.ready);
  if (found === 'all') {
    await page.evaluate((ids) => {
      (window as any).portage.session.game.discoveredIslands = ids;
    }, PLACES.map((place) => place.id));
    await frames(page, 2);
  }
  await page.keyboard.press('KeyM');
  await page.waitForSelector('.iw-panel-map .iw-chart-canvas');
  // The sheet is painted in a quiet moment, or at once when the map asks for it: wait until the canvas holds a map,
  // not plain paper (a plain canvas makes a picture of a few hundred bytes, the painted map one of many thousand).
  await page.waitForFunction(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.iw-panel-map .iw-chart-canvas');
    return !!canvas && canvas.width > 0 && canvas.toDataURL('image/png').length > 100_000;
  }, null, { timeout: 20_000 });
  await frames(page, 3);
}

test.beforeEach(async ({ page }) => {
  // Every word any canvas is asked to write, so a test can say no place's name was painted.
  await page.addInitScript(() => {
    const written: string[] = [];
    (window as any).__canvasWords = written;
    for (const name of ['fillText', 'strokeText'] as const) {
      const original = CanvasRenderingContext2D.prototype[name];
      CanvasRenderingContext2D.prototype[name] = function (this: CanvasRenderingContext2D, text: string, ...rest: number[]) {
        written.push(String(text));
        return (original as (...values: unknown[]) => void).call(this, text, ...rest);
      } as typeof original;
    }
  });
});

for (const [width, height] of [[1366, 768], [390, 844]] as const) {
  test(`the whole country fits the map at ${width}x${height}: every name found on the paper, none over another`, async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize({ width, height });
    await openPaperMap(page, 'all');
    const seen = await page.evaluate(() => {
      const panel = document.querySelector<HTMLElement>('.iw-panel-map')!;
      const sheet = panel.querySelector<HTMLElement>('.iw-chart')!.getBoundingClientRect();
      const names = [...panel.querySelectorAll<HTMLElement>('.iw-place-name')];
      const boxes = names.map((name) => ({ label: name.getAttribute('aria-label') ?? '', box: name.querySelector('.iw-name-ink')!.getBoundingClientRect() }));
      const off = boxes.filter(({ box }) => box.left < sheet.left || box.right > sheet.right || box.top < sheet.top || box.bottom > sheet.bottom)
        .map(({ label }) => label);
      const over: string[] = [];
      for (let first = 0; first < boxes.length; first += 1) {
        for (let second = first + 1; second < boxes.length; second += 1) {
          const a = boxes[first]!.box;
          const b = boxes[second]!.box;
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) over.push(`${boxes[first]!.label} / ${boxes[second]!.label}`);
        }
      }
      const box = panel.getBoundingClientRect();
      return {
        names: names.length,
        off, over,
        // The sheet portrait, at the sheet's own proportions (2200 by 3000 m), whole on the screen.
        ratio: Math.round((sheet.width / sheet.height) * 100) / 100,
        sheetOnScreen: sheet.left >= 0 && sheet.top >= 0 && sheet.right <= innerWidth && sheet.bottom <= innerHeight,
        panelOnScreen: box.left >= 0 && box.top >= 0 && box.right <= innerWidth + 0.5 && box.bottom <= innerHeight + 0.5,
        pageScrolls: document.documentElement.scrollWidth > innerWidth,
        sheet: [Math.round(sheet.width), Math.round(sheet.height)],
      };
    });
    console.log(`${width}x${height}: sheet ${seen.sheet.join(' x ')} px, ${seen.names} names`);
    expect({ ...seen, sheet: null }).toEqual({ names: 20, off: [], over: [], ratio: 0.73, sheetOnScreen: true, panelOnScreen: true, pageScrolls: false, sheet: null });
    // The names set after the map first saw the crew's list are new to it: they are written on. Let the ink dry.
    await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running'));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/paper-map-all-${width}x${height}.png` });
    expect(problems).toEqual([]);
  });
}

test('no place the crew has not found is named anywhere on the map, in the page or on a canvas', async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await openPaperMap(page, 'start');
  const all = PLACES;
  const found = await page.evaluate(() => [...(window as any).portage.session.game.discoveredIslands] as string[]);
  expect(found).toHaveLength(1);
  const panel = await page.locator('.iw-panel-map').evaluate((element) => element.outerHTML);
  // No minimap to name anything on (Luc, 2026-11-16): the map panel is the only map.
  expect(await page.locator('.iw-minimap').count()).toBe(0);
  const written = await page.evaluate(() => (window as any).__canvasWords as string[]);
  for (const place of all) {
    if (found.includes(place.id)) {
      expect(panel, place.name).toContain(place.name);
      continue;
    }
    expect(panel.includes(place.name), `${place.name} in the map panel`).toBe(false);
    expect(panel.includes(place.id), `${place.id} in the map panel`).toBe(false);
    expect(written.filter((word) => word.includes(place.name)), `${place.name} painted`).toEqual([]);
  }
  expect(await page.locator('.iw-panel-map .iw-place-name').count()).toBe(1);
  expect(problems).toEqual([]);
});

test('a click on the paper map puts the mark on the very metre under the pointer', async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await openPaperMap(page, 'start');
  const sheet = (await page.locator('.iw-panel-map .iw-chart-canvas').boundingBox())!;
  // The sheet is drawn at one scale both ways, its middle at the canvas's (`mapChartView`).
  const scale = Math.min(sheet.width / 2200, sheet.height / 3000);
  const middle = { x: sheet.x + sheet.width / 2, y: sheet.y + sheet.height / 2 };
  for (const [x, z] of [[-640, 850], [412, -318], [0, 1000]] as const) {
    // The pointer where that spot is drawn, then the metre that pixel is: the mark must be on it exactly.
    const pointer = { x: middle.x + x * scale, y: middle.y + z * scale };
    // The page is handed the pointer in whole pixels: note where the click landed as the page saw it.
    await page.evaluate(() => {
      document.addEventListener('click', (event) => { (window as any).__lastClick = { x: event.clientX, y: event.clientY }; }, { capture: true, once: true });
    });
    // A player has one mark: each click moves it. Wait for it to stand on a new spot.
    const before = await page.evaluate(() => JSON.stringify(((window as any).portage.session.game.pings ?? []).find((each: { standing: boolean }) => each.standing) ?? null));
    await page.mouse.click(pointer.x, pointer.y);
    await page.waitForFunction((old) => {
      const now = ((window as any).portage.session.game.pings ?? []).find((each: { standing: boolean }) => each.standing);
      return !!now && JSON.stringify(now) !== old;
    }, before, { timeout: 15_000 });
    const ping = await page.evaluate(() => (window as any).portage.session.game.pings.find((each: { standing: boolean }) => each.standing));
    const landed = await page.evaluate(() => (window as any).__lastClick as { x: number; y: number });
    const under = { x: Math.round((landed.x - middle.x) / scale), z: Math.round((landed.y - middle.y) / scale) };
    expect({ x: ping.x, z: ping.z }, `${x},${z}`).toEqual(under);
    // And that is the spot meant, to within a pixel of the sheet (about 6 m at this size).
    expect(Math.hypot(ping.x - x, ping.z - z)).toBeLessThan(1 / scale + 1);
    // Wait out the rest before the next (`PING.restSteps`, 60 steps). A crew of one is paused while its map is open,
    // so the rest runs only with the map shut: shut it, let 65 steps pass, open it again.
    const tick = await page.evaluate(() => (window as any).portage.session.game.tick as number);
    await page.keyboard.press('KeyM');
    await page.waitForSelector('.iw-panel-map', { state: 'detached' });
    await page.waitForFunction((from) => (window as any).portage.session.game.tick > from + 65, tick, { timeout: 30_000 });
    await page.keyboard.press('KeyM');
    await page.waitForSelector('.iw-panel-map .iw-chart-canvas');
    await frames(page, 3);
  }
  expect(problems).toEqual([]);
});

test('a name earned while the map is shut is written on the next time it opens, once, and no other name moves', async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await openPaperMap(page, 'start');
  // The name the crew had at the start is not written on: it was there.
  expect(await page.locator('.iw-panel-map .iw-place-name[data-fresh]').count()).toBe(0);
  await page.keyboard.press('KeyM');
  await page.waitForSelector('.iw-panel-map', { state: 'detached' });
  const next = await page.evaluate((all) => {
    const state = (window as any).portage.session.game;
    const place = all.find((each) => !state.discoveredIslands.includes(each.id))!;
    state.discoveredIslands.push(place.id);
    return place;
  }, [...PLACES]);
  await frames(page, 3);
  await page.keyboard.press('KeyM');
  await page.waitForSelector(`.iw-panel-map .iw-place-name[data-place="${next.id}"]`);
  await frames(page, 2);
  const fresh = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.iw-panel-map .iw-place-name[data-fresh]')].map((name) => name.dataset['place']));
  expect(fresh).toEqual([next.id]);
  const writing = await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length);
  expect(writing).toBeGreaterThan(0);
  if (SHOTS) {
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${SHOTS}/paper-map-writing-on.png` });
  }
  // Once written, it stays written: shut and open again, nothing is written on and nothing moves.
  await page.waitForTimeout(2500);
  await page.keyboard.press('KeyM');
  await page.waitForSelector('.iw-panel-map', { state: 'detached' });
  await page.keyboard.press('KeyM');
  await page.waitForSelector(`.iw-panel-map .iw-place-name[data-place="${next.id}"]`);
  await frames(page, 3);
  expect(await page.locator('.iw-panel-map .iw-place-name[data-fresh]').count()).toBe(0);
  expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
  expect(problems).toEqual([]);
});

// --- Zoom (Luc, 2026-11-17: "we need to be able to zoom on the map") --------------------------------------------

/** The sheet's place on the card at the zoom now: its west edge's left, its north edge's top, and pixels a metre. */
async function sheetLaid(page: Page): Promise<{ zoomed: boolean; left: number; top: number; scale: number }> {
  return page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('.iw-panel-map .iw-chart')!;
    const canvas = card.querySelector<HTMLCanvasElement>('.iw-chart-canvas')!.getBoundingClientRect();
    const read = (name: string): number => parseFloat(card.style.getPropertyValue(name));
    if (!card.hasAttribute('data-zoomed')) {
      const scale = Math.min(canvas.width / 2200, canvas.height / 3000);
      return { zoomed: false, left: canvas.left + canvas.width / 2 - 1100 * scale, top: canvas.top + canvas.height / 2 - 1500 * scale, scale };
    }
    return { zoomed: true, left: canvas.left + read('--sheet-left'), top: canvas.top + read('--sheet-top'), scale: read('--sheet-width') / 2200 };
  });
}

/** The world spot (x east, z south, metres; the sheet is 2200 by 3000 m round 0, 0) under a page pixel. */
const spotAt = (laid: { left: number; top: number; scale: number }, x: number, y: number): { x: number; z: number } =>
  ({ x: -1100 + (x - laid.left) / laid.scale, z: -1500 + (y - laid.top) / laid.scale });

test('zoom: the wheel zooms toward the pointer, a drag moves the sheet and marks nothing, a click marks the true spot', async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await openPaperMap(page, 'all');
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running'));
  const chart = (await page.locator('.iw-panel-map .iw-chart-canvas').boundingBox())!;
  /** Every name: where its place is (its share of the sheet), and its box on the screen. */
  const names = (): Promise<{ id: string; share: [number, number]; box: { x: number; y: number; height: number } }[]> => page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.iw-panel-map .iw-place-name')].map((element) => {
      const box = element.getBoundingClientRect();
      return {
        id: element.dataset['place'] ?? '', share: [parseFloat(element.style.left) / 100, parseFloat(element.style.top) / 100] as [number, number],
        box: { x: box.left + box.width / 2, y: box.top + box.height / 2, height: box.height },
      };
    }));
  const namesBefore = await names();
  // The pointer on a whole pixel, a little up and left of the sheet's middle.
  const pointer = { x: Math.round(chart.x + chart.width * 0.42), y: Math.round(chart.y + chart.height * 0.47) };
  const whole = await sheetLaid(page);
  expect(whole.zoomed).toBe(false);
  const under = spotAt(whole, pointer.x, pointer.y);
  await page.mouse.move(pointer.x, pointer.y);
  for (let notch = 0; notch < 12; notch += 1) {
    await page.mouse.wheel(0, -100);
    await frames(page, 1);
  }
  await frames(page, 2);
  const close = await sheetLaid(page);
  // As close as it goes (6 times the whole sheet), and the spot under the pointer is still under it, to a metre.
  expect(close.zoomed).toBe(true);
  expect(close.scale / whole.scale).toBeCloseTo(6, 3);
  const stillUnder = spotAt(close, pointer.x, pointer.y);
  expect(Math.hypot(stillUnder.x - under.x, stillUnder.z - under.z)).toBeLessThan(1);
  // Every name followed its place and kept its size on the screen. At least one is in sight.
  let inSight = 0;
  for (const now of await names()) {
    const before = namesBefore.find((each) => each.id === now.id)!;
    expect(Math.abs(now.box.height - before.box.height), now.id).toBeLessThan(0.5);
    const meant = { x: close.left + now.share[0] * 2200 * close.scale, y: close.top + now.share[1] * 3000 * close.scale };
    expect(Math.hypot(now.box.x - meant.x, now.box.y - meant.y), now.id).toBeLessThan(1.5);
    if (meant.x > chart.x && meant.x < chart.x + chart.width && meant.y > chart.y && meant.y < chart.y + chart.height) inSight += 1;
  }
  expect(inSight).toBeGreaterThan(0);
  // Nothing past the card's edge shows: the card cuts it.
  expect(await page.locator('.iw-panel-map .iw-chart').evaluate((card) => getComputedStyle(card).overflow)).toBe('hidden');

  // A drag: the paper follows the pointer, and no mark is made.
  const marks = (): Promise<number> => page.evaluate(() => ((window as any).portage.session.game.pings ?? []).filter((ping: { standing: boolean }) => ping.standing).length);
  await page.mouse.down();
  await page.mouse.move(pointer.x - 90, pointer.y + 60, { steps: 10 });
  await page.mouse.up();
  await frames(page, 3);
  await page.waitForTimeout(300);
  expect(await marks()).toBe(0);
  const dragged = await sheetLaid(page);
  const followed = spotAt(dragged, pointer.x - 90, pointer.y + 60);
  expect(Math.hypot(followed.x - under.x, followed.z - under.z)).toBeLessThan(1);

  // A click, zoomed and dragged: the mark stands on the very metre under the pointer.
  await page.evaluate(() => {
    document.addEventListener('click', (event) => { (window as any).__lastClick = { x: event.clientX, y: event.clientY }; }, { capture: true, once: true });
  });
  const spot = { x: Math.round(chart.x + chart.width * 0.63), y: Math.round(chart.y + chart.height * 0.31) };
  await page.mouse.click(spot.x, spot.y);
  await page.waitForFunction(() => ((window as any).portage.session.game.pings ?? []).some((ping: { standing: boolean }) => ping.standing), null, { timeout: 15_000 });
  const ping = await page.evaluate(() => (window as any).portage.session.game.pings.find((each: { standing: boolean }) => each.standing));
  const landed = await page.evaluate(() => (window as any).__lastClick as { x: number; y: number });
  const meant = spotAt(dragged, landed.x, landed.y);
  expect({ x: ping.x, z: ping.z }).toEqual({ x: Math.round(meant.x), z: Math.round(meant.z) });
  await page.waitForFunction(() => document.querySelectorAll('.iw-panel-map .iw-legend-mark').length === 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/map-zoomed-mark-1366x768.png` });

  // Shut and opened again in the same game: the same zoom, the same place.
  await page.keyboard.press('KeyM');
  await page.waitForSelector('.iw-panel-map', { state: 'detached' });
  await page.keyboard.press('KeyM');
  await page.waitForSelector('.iw-panel-map .iw-chart-canvas');
  await frames(page, 3);
  const reopened = await sheetLaid(page);
  expect(reopened.zoomed).toBe(true);
  expect(Math.abs(reopened.left - dragged.left) + Math.abs(reopened.top - dragged.top) + Math.abs(reopened.scale - dragged.scale)).toBeLessThan(0.05);
  // 0 shows the whole sheet, + zooms in on the middle, - back out.
  await page.keyboard.press('Digit0');
  await frames(page, 2);
  expect((await sheetLaid(page)).zoomed).toBe(false);
  await page.keyboard.press('Equal');
  await frames(page, 2);
  const keyed = await sheetLaid(page);
  expect(keyed.zoomed).toBe(true);
  expect(keyed.scale / whole.scale).toBeCloseTo(1.5, 3);
  await page.keyboard.press('Minus');
  await frames(page, 2);
  expect((await sheetLaid(page)).zoomed).toBe(false);
  expect(problems).toEqual([]);
});
