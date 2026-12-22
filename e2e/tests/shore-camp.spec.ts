/** The campsite, crew belt and hull must all agree after a trip. Use the actual
 * menus and controls. Stage supplies, then run each paddle stroke at the fixed simulation step. */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { boardAtPutIn } from './put-in.ts';
import type { GameState } from '../../game/src/sim/index.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
type Lake = typeof window & { portage: { session: { game: GameState; tripPlan: boolean; frozen: boolean; newGame(slot: number, character: string): void } } };

test.use({
  viewport: { width: 1366, height: 768 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

async function arrive(page: Page, id: string) {
  await page.evaluate(async (island) => {
    const { canoeAtPutIn, islandLanding, step, NEUTRAL_INPUT, FIXED_STEP, bearingBetween, bearingDifference } =
      await import('/src/sim/index.ts' as string);
    const game = (window as Lake).portage.session.game;
    const { canoe, players } = game;
    if (players[0].mode !== 'canoe') throw Error('The crew must be aboard');
    const distance = ({ x, z }: { x: number; z: number }) => Math.hypot(canoe.position.x - x, canoe.position.z - z);
    const start = { ...canoe.position };
    if (canoe.beached) {
      // The first launch faces out toward the lean-to. A later landing faces into the beach.
      const paddle = canoeAtPutIn(game) ? 1 : -1;
      for (let i = 0; i < 600 && distance(start) < 12; i++) {
        step(game, { ...NEUTRAL_INPUT, paddle }, FIXED_STEP);
      }
    } else {
      for (let i = 0; i < 2500 && !game.quests.bail_out.progress[0]; i++) {
        step(game, { ...NEUTRAL_INPUT, bail: true }, FIXED_STEP);
      }
    }
    const { approach, shore } = islandLanding(island);
    const route = island === 'home_knoll' ? [shore] : [{ x: -370, z: 1250 }, approach, shore];
    const deadline = game.tick + 14000;
    for (const target of route) {
      while (!canoe.beached && distance(target) > 2 && game.tick < deadline) {
        const direction = bearingBetween(canoe.position.x, canoe.position.z, target.x, target.z);
        const turn = bearingDifference(direction, canoe.heading);
        step(game, { ...NEUTRAL_INPUT, paddle: Math.abs(turn) < 1.1 ? 1 : 0.2,
          steer: Math.max(-1, Math.min(1, turn * 2.5)) }, FIXED_STEP);
      }
    }
    if (!canoe.beached || distance(shore) > 8) throw Error('Missed the landing on ' + island);
  }, id);
  await page.keyboard.press('f');
  await expect.poll(() => page.evaluate(() => (window as Lake).portage.session.game.players[0].islandId)).toBe(id);
}

test('work from shore, patch the hull and carry the workshop to a second island', async ({ page }) => {
  test.setTimeout(65000);
  const errors: string[] = [];
  page.setDefaultTimeout(6500);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(BASE + '/?shot=play&seed=3&live=1', { waitUntil: 'commit' });
  await page.waitForFunction(() => (window as Lake).portage?.session.game && !document.querySelector('#loading'), undefined, { timeout: 35000 });
  await page.evaluate(async () => {
    const { grantItems } = await import('/src/sim/inventory.ts' as string);
    const session = (window as Lake).portage.session;
    session.newGame(0, 'voyageur');
    session.tripPlan = false;
    session.frozen = false;
    const g = session.game;
    const stores = { driftwood: 14, stone: 8, fiber: 5, clay: 4, rope: 3, scrap_metal: 5, spruce_gum: 4, birch_bark: 3 };
    for (const [itemId, count] of Object.entries(stores)) {
      if (grantItems(g, g.players[0], [{ itemId, count }]).length) throw Error('No room for ' + itemId);
    }
  });
  const key = (name: string) => page.keyboard.press(name);
  const open = (name: RegExp) => page.getByRole('button', { name }).first().click();
  const station = (id: string) => page.locator('[data-shore=' + id + ']');
  const row = (label: string) => page.locator('.iw-entry').filter({ has: page.getByText(label, { exact: true }) });
  const make = (label: string) => row(label).getByRole('button', { name: 'Make', exact: true }).click();
  const game = () => page.evaluate(() => {
    const { camp, tools, canoe, players } = (window as Lake).portage.session.game;
    return { sites: camp.map((piece) => piece.islandId), tools, tier: canoe.hullTier, mode: players[0].mode };
  });
  await boardAtPutIn(page);
  await arrive(page, 'home_knoll');
  await key('m');
  const chart = page.locator('.iw-chart');
  const canoe = page.locator('[data-map-zoom="canoe"]');
  await expect(page.locator('.iw-map-sketch')).toContainText('First Fire');
  await expect(page.locator('.iw-postcard img')).toBeVisible();
  await expect(page.locator('.iw-site-pin')).toHaveCount(0);
  await canoe.click();
  await expect(chart).toHaveAttribute('data-zoomed', '');
  await expect(page.locator('.iw-marker-canoe')).toBeInViewport();
  await canoe.focus();
  await key('Enter');
  await expect(chart).not.toHaveAttribute('data-zoomed', '');
  await expect(page.locator('.iw-legend-mark')).toHaveCount(0);
  await key('m');
  await key('b');
  await expect(station('fire')).toBeVisible();
  for (const id of ['fire', 'bench', 'smoker', 'forge']) {
    await station(id).getByText('Build', { exact: true }).click();
  }
  await expect.poll(async () => (await game()).sites).toEqual(Array(4).fill('home_knoll'));
  await expect(page.locator('.iw-shown-title')).toHaveText('Forge built');
  await key('Space');
  const overview = page.getByRole('button', { name: 'Hold to view camp' });
  await overview.hover();
  await page.mouse.down();
  await expect(page.locator('.iw-veil')).toHaveCSS('opacity', '0');
  await page.mouse.up();
  await expect(page.locator('.iw-veil')).toHaveCSS('opacity', '1');
  await station('bench').getByRole('button', { name: 'Recipes', exact: true }).click();
  await make('Hammer');
  await expect(row('Hammer')).toContainText('On crew belt');
  await open(/Shore camp/);
  await station('fire').getByRole('button', { name: 'Recipes', exact: true }).click();
  await make('Pitch');
  await make('Pitch');
  await key('Escape');
  await key('b');
  await open(/^Canoe builder/);
  await page.locator('.iw-guide [data-upgrade="hull-1"]').click();
  await page.locator('.iw-fit').click();
  const repair = page.locator('.iw-work[data-job=patch]');
  for (let step = 0; step < 3; step++) await repair.getByRole('button', { name: 'Press bark' }).click();
  await expect(repair).toHaveAttribute('data-ready', 'true');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await game()).tier).toBe(1);
  // The repaired hull takes the next key. Dismiss it before closing the builder and checking the camp save.
  await expect(page.locator('.iw-shown-title')).toBeVisible();
  await key('Space');
  await expect(page.locator('.iw-shown-title')).toBeHidden();
  await key('Escape');
  // The camp's own index centres the chart without spending the crew's shared mark.
  await key('m');
  const home = page.locator('[data-camp-zoom="home_knoll"]');
  const pin = page.locator('.iw-site-pin');
  await expect(home).toContainText('First Fire');
  await expect(home).toContainText('You · Campfire, Workbench, Smoker, Forge');
  await expect(pin).toHaveCount(1);
  await home.click();
  await expect(chart).toHaveAttribute('data-zoomed', '');
  await expect(pin).toBeInViewport();
  await expect(page.locator('.iw-site-piece:visible')).toHaveCount(4);
  await home.focus();
  await key('Enter');
  await expect(chart).not.toHaveAttribute('data-zoomed', '');
  await pin.click();
  await expect(chart).toHaveAttribute('data-zoomed', '');
  await key('0');
  await expect(chart).not.toHaveAttribute('data-zoomed', '');
  await expect(page.locator('.iw-legend-mark')).toHaveCount(0);
  await key('Escape');
  await expect(chart).toHaveCount(0);
  await key('Tab');
  await open(/Shore camp/);
  await open(/^Pack camp/);
  await expect(page.locator('.iw-shown-title')).toHaveText('Camp packed');
  await key('Space');
  const count = page.locator('.iw-fieldpack h3');
  await expect(count).toContainText('4 / 5');
  expect(await count.evaluate((heading) => heading.scrollWidth <= heading.clientWidth)).toBe(true);
  await expect.poll(async () => (await game()).sites).toEqual(Array(4).fill(null));
  await key('Escape');
  await key('Escape');
  await open(/Save and quit to the lobby/);
  await page.getByRole('button', { name: 'Save and quit', exact: true }).click();
  await open(/^Continue/);
  await expect.poll(async () => (await game()).sites).toEqual(Array(4).fill(null));
  await key('m');
  await expect(chart).toBeVisible();
  await expect(pin).toHaveCount(0);
  await key('Escape');
  await expect(chart).toHaveCount(0);
  await key('f');
  await expect.poll(async () => (await game()).mode).toBe('canoe');
  await expect(page.locator('.iw-canoe-lines')).toContainText('Camp · 4 packed');
  await arrive(page, 'cabin_roofs');
  await key('b');
  await expect(station('bench')).toHaveText(/Packed/);
  const plan = page.getByRole('group', { name: 'Camp plan, facing forward' });
  const marks = plan.getByRole('button', { name: /, Planned\..+Front faces / });
  await expect(marks).toHaveCount(4);
  await marks.first().focus();
  await key('Tab');
  await expect(marks.nth(1)).toBeFocused();
  await expect(plan.locator('.iw-camp-detail:visible')).toContainText('Front');
  await open(/^Unpack camp/);
  await expect(page.locator('.iw-shown-title')).toHaveText('Camp set up');
  await expect.poll(async () => (await game()).sites).toEqual(Array(4).fill('cabin_roofs'));
  await station('bench').getByRole('button', { name: 'Recipes', exact: true }).click();
  await expect(row('Hammer')).toContainText('On crew belt');
  expect((await game()).tools).toContain('hammer');
  expect((await game()).tier).toBe(1);
  await key('m');
  await expect(page.locator('[data-camp-zoom="cabin_roofs"]')).toContainText('Workbench');
  await expect(home).toHaveCount(0);
  await expect(pin).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a walker at the tree line can find stone, inspect the bench and pack without losing a step', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(BASE + '/', { waitUntil: 'commit' });
  await page.waitForFunction(() => (window as Lake).portage?.session && !document.querySelector('#loading'));
  await page.evaluate(async () => {
    const { gameAfterQuest, beachAt, teleport } = await import('/src/client/debug/staging.ts' as string);
    const { dispatch } = await import('/src/sim/index.ts' as string);
    const { grantItems } = await import('/src/sim/inventory.ts' as string);
    const session = (window as Lake).portage.session as Lake['portage']['session'] & {
      adoptGame(state: GameState): void;
      handleIntent(change: { type: 'change_setting'; setting: 'accessibility.uiScale'; value: number }): void;
    };
    const game = gameAfterQuest(3, 'bail_out');
    beachAt(game, 'home_knoll');
    const player = game.players[0];
    player.backpack = [];
    game.canoe.cargo = [];
    teleport(game, 'home_knoll', -259, 1295.82);
    player.heading = 1.28;
    grantItems(game, player, [{ itemId: 'driftwood', count: 3 }, { itemId: 'fiber', count: 2 }]);
    if (!dispatch(game, { type: 'build_camp', station: 'bench' }).ok) throw Error('No bench at the clearing');
    if (!dispatch(game, { type: 'pin_recipe', recipeId: 'stone_knife', pinned: true }).ok) throw Error('No knife pin');
    teleport(game, 'home_knoll', -253.83, 1294.21);
    player.heading = -2.36;
    session.adoptGame(game);
    session.handleIntent({ type: 'change_setting', setting: 'accessibility.uiScale', value: 1.5 });
  });
  await page.waitForFunction(() => (window as Lake).portage.session.game.players[0].islandId === null);
  // Both are in reach. Turn away from the workbench towards the pinned stone.
  await expect(page.locator('.iw-prompt')).toContainText('Use the bench');
  await expect(page.locator('.iw-pin li').filter({ hasText: 'Stone' })).toContainText('2 m E');
  await page.mouse.move(640, 390);
  await page.mouse.down();
  await page.mouse.move(165, 390, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.down('w');
  try {
    await expect(page.locator('.iw-prompt')).toContainText('Break: Boulder', { timeout: 2000 });
  } finally {
    await page.keyboard.up('w');
  }
  await page.keyboard.press('b');
  const panel = page.getByRole('dialog', { name: 'Shore camp' });
  await expect(panel).toContainText('On shore');
  const bench = panel.getByRole('button', { name: /^Workbench, Set up\./ });
  await bench.hover();
  const readout = panel.locator('.iw-camp-detail:visible');
  await expect(readout).toContainText('Workbench');
  await expect(readout).toBeInViewport({ ratio: .97 });
  await panel.getByRole('button', { name: /^Pack camp/ }).click();
  await expect(page.locator('.iw-shown-title')).toHaveText('Camp packed');
  const start = await page.evaluate(() => (window as Lake).portage.session.game.players[0].position);
  await page.keyboard.down('w');
  try {
    await page.waitForFunction(({ x, z }) => {
      const { position } = (window as Lake).portage.session.game.players[0];
      return Math.hypot(position.x - x, position.z - z) > .2;
    }, start, { timeout: 2000 });
  } finally {
    await page.keyboard.up('w');
  }
  await expect(panel).toHaveCount(0);
  await expect(page.locator('.iw-shown-title')).toHaveCount(0);
  expect(await page.evaluate(() => (window as Lake).portage.session.game.camp[0].position)).toBeNull();
});
