/**
 * The actual browser door. No debug URL, staged quest, fabricated save or direct newGame call.
 * Seeks use the film controls. Each check gets a clean browser and local save slots.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const BASE = (process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220').replace(/\/$/, '') + '/';
const film = /\/first-light(?:-[^/]+)?\.(?:mp4|webm)(?:\?.*)?$/;
type Lake = Window & { portage: { session: Session } };
test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(150_000);

async function arrive(page: Page): Promise<void> {
  await page.goto(BASE);
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 55000 });
  await expect(page.locator('.iw-trip-compass')).toBeVisible();
}

async function start(page: Page, character: string): Promise<void> {
  await page.getByRole('button', { name: 'New Game', exact: true }).click();
  await page.getByRole('button', { name: 'New game here' }).first().click();
  await page.locator(`.cs-card[data-character="${character}"]`).click();
  await page.locator('.cs-start').click();
  await expect(page.locator('dialog.iw-cinema')).toBeVisible();
}

const state = (page: Page) => page.evaluate(() => {
  const s = (window as Lake).portage.session, game = s.game;
  return {
    screen: s.screen, selected: game?.players[0].character, phase: s.shore?.phase,
    time: game?.playedSeconds, mode: game?.players[0].mode, y: game?.players[0].position.y,
    water: game?.canoe.waterLevel, panels: s.panels.stack, travelled: game?.statistics.distancePaddled,
    quest: game?.quests.bail_out.progress, visited: game?.discoveredIslands,
    slot: s.slot, saves: Object.keys(localStorage).filter((name) => name.startsWith('portage.save.')).length,
  };
});
const phase = (page: Page, name: string) =>
  expect(page.locator('.iw-put-in')).toHaveAttribute('data-phase', name, { timeout: 16000 });
const seek = (page: Page, value: number) => page.locator('.fl-seek').evaluate((slider: HTMLInputElement, sec) => {
  slider.value = String(sec);
  slider.dispatchEvent(new Event('input', { bubbles: true }));
}, value);
const ready = (page: Page) => page.waitForFunction(() => {
  const v = document.querySelector<HTMLVideoElement>('.fl-print');
  return v && !v.paused && v.currentTime > 0.1 && v.readyState >= 2;
}, undefined, { timeout: 30000 });

test('the film owns the keys, shows the chosen coat, ends on dry ground and Continue skips it', async ({ page }) => {
  const requests: string[] = [], errors: string[] = [];
  page.on('request', (request) => { if (film.test(request.url()) && request.resourceType() === 'media') requests.push(request.url()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await arrive(page);
  expect(requests).toHaveLength(0);
  await start(page, 'trapper');
  await ready(page);
  const reel = page.locator('.fl-print'), alternate = page.locator('.fl-coat');
  await page.keyboard.press('Space');
  await expect.poll(() => reel.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  const first = await state(page);
  expect(first).toMatchObject({ time: 0, mode: 'foot', selected: 'trapper', panels: [], saves: 1, slot: 0, water: 30 });
  await page.keyboard.down('w');
  await page.keyboard.press('k');
  await page.keyboard.press('f');
  await page.keyboard.up('w');
  for (const [time, words] of [[1.6, 'Why do I do this every time?'], [4.1, 'I try to do a nice thing, I screw it up…'],
    [7, 'I’m three hours late and he doesn’t even know I’m coming.'], [9.8, 'He left by himself already, for sure…']] as const) {
    await seek(page, time);
    await expect(page.locator('.fl-caption')).toContainText(words);
    await expect(alternate).toBeVisible();
    await expect.poll(() => alternate.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(time, 1);
  }
  await expect(alternate).toHaveAttribute('src', /trapper.*\.(mp4|webm)/);
  await seek(page, 11.99);
  await expect(alternate).toBeVisible();
  await expect.poll(() => alternate.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(11.96, 1);
  await seek(page, 12);
  await expect(alternate).toBeHidden();
  await expect(page.locator('.iw-cinema')).not.toContainText(/August|five days|5 days/i);
  await seek(page, 13.75);
  await expect(page.locator('.fl-caption')).toContainText('Tom');
  await expect(page.locator('.fl-caption')).toContainText('I leave a jar');
  await seek(page, 15);
  await expect(page.locator('.fl-caption')).toContainText('I leave a jar');
  await page.keyboard.press('c');
  await expect(page.locator('.fl-caption')).toBeHidden();
  await page.keyboard.press('c');
  await page.keyboard.press('m');
  await expect.poll(() => reel.evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);
  await page.keyboard.press('m');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => reel.evaluate((v: HTMLVideoElement) => Math.round(v.currentTime))).toBe(20);
  await seek(page, 20.5);
  await expect(page.locator('.fl-caption')).toContainText('If I am overdue, follow the jars.');
  await seek(page, 26);
  await expect(page.locator('.fl-caption')).toContainText('use a bucket');
  await seek(page, 29.5);
  await expect(page.locator('.fl-caption')).toContainText('I can swim, Tom.');
  await seek(page, 37);
  await expect(alternate).toBeVisible({ timeout: 15000 });
  await expect(alternate).toHaveAttribute('src', /trapper.*\.(mp4|webm)/);
  await expect.poll(() => alternate.evaluate((v: HTMLVideoElement) => Math.abs(v.currentTime - 14))).toBeLessThan(0.05);
  await seek(page, 4);
  await expect(alternate).toBeVisible();
  await expect.poll(() => alternate.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(4, 1);
  await seek(page, 19);
  await expect(alternate).toBeHidden();
  await seek(page, 42.04);
  const picture = page.locator('.fl-picture');
  await expect.poll(() => picture.evaluate((element) => Number(element.style.opacity))).toBeGreaterThan(.1);
  await expect.poll(() => picture.evaluate((element) => Number(element.style.opacity))).toBeLessThan(.9);
  await seek(page, 42.96);
  await expect(picture).toHaveCSS('opacity', '0');
  await expect(page.locator('#interface')).toHaveCSS('opacity', '1');
  expect(await state(page)).toEqual(first);
  await seek(page, 41);
  await expect(picture).toHaveCSS('opacity', '1');
  await expect(alternate).toBeVisible();
  expect(await state(page)).toEqual(first);
  await page.keyboard.press('Space');
  await page.locator('.iw-cinema').waitFor({ state: 'detached' });
  await phase(page, 'inspect');
  await expect(page.locator('.iw-first-camp')).toContainText('Find Tom’s first camp');
  expect(await state(page)).toMatchObject({ mode: 'foot', water: 30, quest: [0, 0], visited: [] });
  expect((await state(page)).y).toBeGreaterThan(0);
  expect(requests.length).toBeGreaterThan(0);
  const before = requests.length;
  await page.reload();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await phase(page, 'inspect');
  expect((await state(page)).selected).toBe('trapper');
  await expect(page.locator('dialog.iw-cinema')).toHaveCount(0);
  expect(requests).toHaveLength(before);
  expect(errors).toEqual([]);
});

test('a tap on the hull, the trip plan, three scoops and the actual first paddle', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await arrive(page);
  await start(page, 'voyageur');
  await page.keyboard.press('Escape');
  await phase(page, 'inspect');
  await expect(page.locator('.iw-cinema')).toHaveCount(0);
  await page.locator('.iw-shore-plan').click();
  await expect(page.locator('.iw-trip-book')).toBeVisible();
  await page.keyboard.press('Escape');
  await phase(page, 'inspect');
  await page.mouse.click(1280 * 0.54, 720 * 0.52);
  await phase(page, 'ready');
  await expect(page.locator('.iw-bail-level')).toContainText('30%');
  await page.locator('.iw-shore-step').click();
  await phase(page, 'bail');
  await phase(page, 'sight');
  expect(await state(page)).toMatchObject({ mode: 'foot', water: 0, quest: [1, 0] });
  await page.locator('.iw-shore-step').click();
  await phase(page, 'look');
  await expect(page.locator('.iw-sighting')).toHaveCSS('opacity', '1');
  await page.keyboard.press('f');
  await expect(page.locator('.iw-put-in')).toHaveCount(0);
  expect((await state(page)).mode).toBe('canoe');
  await page.keyboard.down('w');
  await expect.poll(async () => (await state(page)).travelled, { timeout: 15000 }).toBeGreaterThan(4);
  await page.keyboard.up('w');
  expect(errors).toEqual([]);
});

test('Credits plays First Light and returns to Credits without creating a journey', async ({ page }) => {
  await arrive(page);
  await page.getByRole('button', { name: 'Credits', exact: true }).click();
  await page.getByRole('button', { name: 'Watch First Light' }).click();
  await ready(page);
  await page.keyboard.press('Space');
  await seek(page, 42.6);
  await expect(page.locator('.fl-picture')).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: 'Back to credits' }).click();
  await expect(page.locator('.iw-cinema')).toHaveCount(0);
  expect(await state(page)).toMatchObject({ screen: 'lobby', panels: ['credits'], saves: 0, slot: null });
  await expect(page.getByRole('button', { name: 'Watch First Light' })).toBeVisible();
});

test('failure of both film formats still leaves a way onto the island', async ({ page }) => {
  const requested = new Set<string>();
  await page.route(film, (route) => {
    if (route.request().resourceType() !== 'media') return route.continue();
    requested.add(route.request().url().split('?')[0].split('.').pop()!);
    return route.abort('failed');
  });
  await arrive(page);
  await start(page, 'angler');
  await expect(page.locator('.fl-gate')).toContainText('couldn’t load', { timeout: 20000 });
  expect([...requested].sort()).toEqual(['mp4', 'webm']);
  await page.unroute(film);
  await page.getByRole('button', { name: 'Try again' }).click();
  await ready(page);
  await page.getByRole('button', { name: 'Skip to shore' }).click();
  await phase(page, 'inspect');
  expect(await state(page)).toMatchObject({ mode: 'foot', selected: 'angler', water: 30, saves: 1 });
});

test('if the Scout film is offline the main drive plays and the Scout still covers the landing', async ({ page }) => {
  const requested = new Set<string>();
  await page.route(/\/scout(?:-[^/]+)?\.(mp4|webm)(?:\?.*)?$/, (route) => {
    if (route.request().resourceType() !== 'media') return route.continue();
    requested.add(route.request().url().split('?')[0].split('.').pop()!);
    return route.abort('failed');
  });
  await arrive(page);
  await start(page, 'scout');
  await ready(page);
  await page.keyboard.press('Space');
  await seek(page, 4);
  await expect(page.locator('.fl-coat')).toBeHidden();
  await expect(page.locator('.fl-print')).toBeVisible();
  await expect(page.locator('.fl-caption')).toContainText('I try to do a nice thing');
  await seek(page, 37);
  const alternate = page.locator('.fl-coat');
  await expect(alternate).toBeVisible();
  await expect.poll(() => [...requested].sort()).toEqual(['mp4', 'webm']);
  await expect(alternate).not.toHaveAttribute('src');
  await expect(alternate).toHaveAttribute('poster', /scout.*\.jpg/);
  await expect(page.locator('.fl-caption')).toContainText('Paper rustles');
  await seek(page, 42.4);
  await page.keyboard.press('Space');
  await phase(page, 'inspect');
  expect(await state(page)).toMatchObject({ mode: 'foot', selected: 'scout', saves: 1 });
});
