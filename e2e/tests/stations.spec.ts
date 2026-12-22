/**
 * The boat's menu and the stations, with real keys and real clicks (Luc's list, Round 3):
 * B opens one panel with an icon for the canoe builder and one for each station built on the canoe, each icon
 * shows that station's own menu, the menus craft on open water, and a crafting list never shows a recipe whose
 * station is out of reach. Needs the dev server on http://localhost:5220.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5220';

test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(120_000);

async function open(page: Page, query: string): Promise<string[]> {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  await page.goto(`${BASE}/${query}`);
  await page.waitForFunction(() => (window as unknown as { portage?: { app?: { lastModel?: unknown } } }).portage?.app?.lastModel != null);
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 45_000 });
  await page.waitForTimeout(500);
  return problems;
}

async function tap(page: Page, code: string): Promise<void> {
  await page.keyboard.press(code);
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
}

interface Seen {
  panels: string[];
  boatTab: string;
  beached: boolean;
  mode: string;
  pitch: number;
}

async function read(page: Page): Promise<Seen> {
  return page.evaluate(() => {
    const { session } = (window as unknown as { portage: { session: any } }).portage;
    const game = session.game;
    const count = (stacks: { itemId: string; count: number }[]): number =>
      stacks.filter((stack) => stack.itemId === 'pitch').reduce((sum, stack) => sum + stack.count, 0);
    return {
      panels: [...session.panels.stack], boatTab: session.panels.boatTab, beached: game.canoe.beached, mode: game.players[0].mode,
      pitch: count(game.canoe.cargo) + count(game.players[0].backpack),
    };
  });
}

/** Put stacks in the canoe's cargo, as a haul would. */
async function stock(page: Page, items: [string, number][]): Promise<void> {
  await page.evaluate((stacks) => {
    const { session } = (window as unknown as { portage: { session: any } }).portage;
    for (const [itemId, count] of stacks) session.game.canoe.cargo.push({ itemId, count });
  }, items);
}

const card = (page: Page, tab: string) => page.locator(`.iw-boat-tab[data-boat-tab="${tab}"]`);
/** The cards' names. A card may also carry a red ! for a quest: the name is its label alone. */
const cards = (page: Page) => page.locator('.iw-boat-tab .iw-label');
const entries = (page: Page) => page.locator('.iw-panel-canoe_builder .iw-entry');
const title = (page: Page) => page.locator('.iw-panel-canoe_builder h2');

test('B on open water opens the boat\'s menu on the first station, each icon shows its own menu, and Make crafts afloat', async ({ page }) => {
  const problems = await open(page, '?shot=upgraded&live=1');
  expect(await read(page)).toMatchObject({ mode: 'canoe', beached: false, panels: [] });
  await stock(page, [['spruce_gum', 4], ['driftwood', 6]]);
  await tap(page, 'KeyB');
  expect(await read(page)).toMatchObject({ panels: ['canoe_builder'], boatTab: 'firebox' });
  // An installed canopy also offers Sleep, unavailable at midday while rested.
  await expect(cards(page)).toHaveText(['Canoe builder', 'Firebox', 'Sleep']);
  await expect(page.locator('.iw-boat-tab.iw-on .iw-label')).toHaveText(['Firebox']);
  await expect(title(page)).toHaveText('Firebox');
  await expect(entries(page)).toHaveCount(8);
  // The canoe builder is one of the icons. Afloat it lists every part and says why nothing can be built.
  await card(page, 'builder').click();
  await expect(title(page)).toHaveText('Canoe builder');
  await expect(page.locator('.iw-panel-canoe_builder .iw-blocked')).toHaveText('Beach the canoe to work on it.');
  await page.getByRole('button', { name: 'All parts & stats' }).click();
  await expect(page.locator('.iw-panel-canoe_builder .iw-stats')).toBeVisible();
  // Back at the firebox, Make cooks pitch on the water.
  await card(page, 'firebox').click();
  const before = (await read(page)).pitch;
  await entries(page).filter({ hasText: 'Melt spruce gum' }).getByRole('button', { name: 'Make', exact: true }).click();
  await expect.poll(async () => (await read(page)).pitch).toBe(before + 1);
  expect(await read(page)).toMatchObject({ beached: false, mode: 'canoe', panels: ['canoe_builder'], boatTab: 'firebox' });
  // B closes it, and the game goes on.
  await tap(page, 'KeyB');
  expect((await read(page)).panels).toEqual([]);
  expect(problems).toEqual([]);
});

test('a fitted canopy offers a working sleep button afloat', async ({ page }) => {
  const problems = await open(page, '?shot=upgraded&live=1');
  await page.evaluate(() => {
    const { game } = (window as unknown as { portage: { session: any } }).portage.session;
    game.time = 21 * 60;
  });
  await tap(page, 'KeyB');
  await page.getByRole('button', { name: 'Sleep', exact: true }).click();
  await expect.poll(async () => (await read(page)).panels).toEqual([]);
  const hour = await page.evaluate(() =>
    Math.floor((window as unknown as { portage: { session: any } }).portage.session.game.time / 60) % 24);
  expect(hour).toBe(6);
  expect(await read(page)).toMatchObject({ mode: 'canoe', beached: false });
  expect(problems).toEqual([]);
});

test('a canoe with no station shows the canoe builder alone, and says what would add a menu', async ({ page }) => {
  await open(page, '?shot=play&live=1');
  await tap(page, 'KeyB');
  expect(await read(page)).toMatchObject({ panels: ['canoe_builder'], boatTab: 'builder', beached: false });
  await expect(cards(page)).toHaveText(['Canoe builder']);
  await expect(page.locator('.iw-boat-hint')).toContainText('Fit a firebox');
  await expect(page.locator('.iw-panel-canoe_builder .iw-blocked')).toHaveText('Beach the canoe to work on it.');
});

test('C lists hand crafts only: a camp\'s stations are cards on it, the canoe\'s stations are on B', async ({ page }) => {
  // Round 4 (Luc: "The craft menu with c should only show you what you can craft without the benchs/tools").
  const sections = page.locator('.iw-panel-crafting .iw-body section:not(.iw-elsewhere) > h3');
  const doors = page.locator('.iw-panel-crafting .iw-craft-door');
  // Afloat with no station aboard: hands, and nothing else. No row of cards away from a camp.
  await open(page, '?shot=play&live=1');
  await tap(page, 'KeyC');
  expect((await read(page)).panels).toEqual(['crafting']);
  await expect(page.locator('.iw-panel-crafting .iw-body section:not(.iw-elsewhere) > h3')).toHaveText(['Hands']);
  await expect(page.locator('.iw-panel-crafting')).not.toContainText('not in reach');
  await expect(page.locator('.iw-panel-crafting .iw-entry')).toHaveCount(4);
  await expect(doors).toHaveCount(0);
  // At Home Knoll's camp: the hands' list, and a card each for the hands, the campfire and the stump bench.
  await open(page, '?shot=crafting&live=1');
  await expect(sections).toHaveText(['Hands']);
  await expect(page.locator('.iw-panel-crafting .iw-entry')).toHaveCount(4);
  // Each card's name. The red ! on a card is not part of its name: it marks the station an open quest needs.
  await expect(doors.locator('.iw-label')).toHaveText(['Hands', 'Campfire', 'Stump bench']);
  // Here the open quest is made at the stump bench: that card alone carries the mark, and the mark names the quest.
  expect(await doors.evaluateAll((cards) => cards.map((each) => [...each.querySelectorAll('.iw-quest-mark')].map((mark) => mark.textContent)))).toEqual([[], [], ['!']]);
  await expect(doors.nth(2).locator('.iw-quest-mark')).toHaveAttribute('title', /^For \S/);
  // And a card holds nothing but its name and that mark.
  expect(await doors.evaluateAll((cards) => cards.map((each) => each.textContent))).toEqual(['Hands', 'Campfire', 'Stump bench!']);
  await expect(page.locator('.iw-panel-crafting')).not.toContainText('not in reach');
  for (const name of ['Pitch', 'Plank', 'Smoked fish', 'Metal sheet']) await expect(page.locator('.iw-panel-crafting'), name).not.toContainText(name);
  // The campfire's card shows the campfire's own menu: its eight recipes, under its name.
  await doors.nth(1).click();
  expect((await read(page)).panels).toEqual(['crafting']);
  await expect(page.locator('.iw-panel-crafting h2')).toHaveText('Campfire');
  await expect(page.locator('.iw-panel-crafting .iw-craft-door.iw-on')).toHaveText('Campfire');
  await expect(page.locator('.iw-panel-crafting .iw-entry')).toHaveCount(8);
  await expect(page.locator('.iw-panel-crafting')).toContainText('Pitch');
  // A hammer lets the crew replace a lost pry bar at either kind of bench.
  await doors.nth(2).click();
  await expect(page.locator('.iw-panel-crafting h2')).toHaveText('Stump bench');
  await expect(page.locator('.iw-panel-crafting .iw-entry')).toHaveCount(5);
  await expect(page.locator('.iw-panel-crafting .iw-entry').filter({ hasText: 'Pry bar' })).toHaveCount(1);
  // C again is the hands again.
  await tap(page, 'KeyC');
  await tap(page, 'KeyC');
  await expect(page.locator('.iw-panel-crafting h2')).toHaveText('Crafting');
  await expect(sections).toHaveText(['Hands']);
  // Afloat with the firebox aboard: still the hands alone, and one line that says where the rest is.
  await open(page, '?shot=upgraded&live=1');
  await tap(page, 'KeyC');
  await expect(sections).toHaveText(['Hands']);
  await expect(page.locator('.iw-panel-crafting .iw-entry')).toHaveCount(4);
  await expect(doors).toHaveCount(0);
  await expect(page.locator('.iw-panel-crafting .iw-craft-rest')).toHaveText('The firebox has its own menu on the boat (B).');
});

test('the illustrated builder previews every fitting without spending supplies, then pins and builds one', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = await open(page, '?shot=builder&live=1&seed=3&rung=0');
  const guide = page.locator('.iw-guide');
  const picture = guide.locator('.iw-study-water img');
  const canoe = () => page.evaluate(() => {
    const { attachments, cargo } = (window as unknown as { portage: any }).portage.session.game.canoe;
    return { attachments, cargo };
  });
  // The rack is aboard by now, built for its quest (feedback 62). Taken off again, with what it costs, so one can be built.
  await page.evaluate(() => {
    const { canoe } = (window as unknown as { portage: any }).portage.session.game;
    canoe.attachments = canoe.attachments.filter((id: string) => id !== 'cargo_rack');
    canoe.cargo = [{ itemId: 'plank', count: 8 }, { itemId: 'rope', count: 6 }, { itemId: 'nails', count: 8 }, { itemId: 'log', count: 8 }];
  });
  const before = await canoe();
  const groups = guide.getByRole('group', { name: 'Upgrades' }).getByRole('button');
  await expect(groups).toHaveCount(6);
  // Drive the same controls for every drawing in one browser pass. Wait for
  // the next game frame and image decode on each change, even on slow GPUs.
  const ids = await guide.evaluate(async root => {
    const buttons = (selector: string) => [...root.querySelectorAll<HTMLButtonElement>(selector)];
    const press = async (button: HTMLButtonElement) => {
      button.click();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (button.getAttribute('aria-pressed') !== 'true') throw Error('Selection lost: ' + button.textContent);
    };
    const entries = [];
    for (const group of buttons('[aria-label="Upgrades"] button')) {
      await press(group);
      for (const item of buttons('[data-upgrade]')) {
        await press(item);
        entries.push(item.dataset.upgrade!);
        for (const mode of buttons('[aria-label="Preview"] button')) {
          await press(mode);
          await root.querySelector<HTMLImageElement>('.iw-study-water img')!.decode();
        }
      }
    }
    return entries;
  });
  const parts = new Set(ids.filter(id => !id.startsWith('hull-')));
  expect(parts.size).toBe(19);
  for (const retired of ['workbench', 'smoker', 'forge']) expect(parts.has(retired)).toBe(false);
  expect(await canoe()).toEqual(before);
  await guide.getByRole('button', { name: 'Storage' }).click();
  await expect(picture).toHaveAttribute('src', /fit-cargo_rack-on.webp$/);
  const pin = page.locator('.iw-study-actions [data-action=pin]');
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.iw-fit').click();
  await expect.poll(async () => (await canoe()).attachments).toContain('cargo_rack');
  await expect(page.locator('.iw-study-actions')).toContainText('Fitted', { timeout: 10000 });
  await page.locator('.iw-camp-tab').click();
  for (const [station, count] of [['bench', 5], ['smoker', 2], ['forge', 3], ['fire', 8]] as const) {
    const details = page.locator('[data-shore=' + station + '] details');
    await details.locator('summary').click();
    await page.locator('[data-shore=' + station + '] img').evaluate(async (img: HTMLImageElement) => img.decode());
    await expect(details.locator('.iw-item-ico')).toHaveCount(count);
    await expect(details.locator('.iw-item-ico').first()).toBeVisible();
    await details.locator('summary').click();
  }
  expect(problems).toEqual([]);
});
