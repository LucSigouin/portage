/**
 * The boat's menu and the stations, with real keys and real clicks (Luc's list, Round 3; wave B, 2026-12-08):
 * B opens the canoe builder alone, afloat too: the firebox, the workbench, the smoker and the forge left the canoe
 * (made by hand, set down on the ground). C lists hand crafts; a camp's stations and the stations set down by the
 * player are cards on it, each with its own menu, whose Make crafts from the pack. A crafting list never shows a
 * recipe whose station is out of reach. Needs the dev server on http://localhost:5220.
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
  await page.waitForTimeout(500);
  return problems;
}

async function tap(page: Page, code: string): Promise<void> {
  await page.keyboard.press(code);
  await page.waitForTimeout(200);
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

/** Put stacks in the player's pack, as a walk round the island would. */
async function pack(page: Page, items: [string, number][]): Promise<void> {
  await page.evaluate((stacks) => {
    const { session } = (window as unknown as { portage: { session: any } }).portage;
    for (const [itemId, count] of stacks) session.game.players[0].backpack.push({ itemId, count });
  }, items);
}

/**
 * On Home Knoll on foot, well off the camp and the landing on ground the rules would take a forge on (their own
 * check), with the four stations standing in a ring round the player, as if set down there one by one.
 */
async function byFourSetDown(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const sim = await import('/src/sim/index.ts');
    const { session } = (window as unknown as { portage: { session: any } }).portage;
    const game = session.game;
    const player = game.players[0];
    const middle = { x: player.position.x, z: player.position.z };
    for (let ring = 20; ring <= 70; ring += 2) {
      for (let step = 0; step < 24; step += 1) {
        const x = middle.x + Math.sin((step / 24) * Math.PI * 2) * ring;
        const z = middle.z - Math.cos((step / 24) * Math.PI * 2) * ring;
        Object.assign(player, { mode: 'foot', position: { x, y: sim.terrainHeight(x, z + 2.2), z: z + 2.2 }, heading: 0 });
        if (sim.placeRefusal(game, player, 'forge', x, z, 0) !== null) continue;
        if (sim.selectInventory(game).stations.length > 1) continue; // no camp here
        game.placed = ['firebox', 'workbench', 'smoker', 'forge'].map((kind, index) => {
          const angle = (index / 4) * Math.PI * 2 + Math.PI / 4;
          return { id: index + 1, kind, x: player.position.x + Math.cos(angle) * 1.6, z: player.position.z + Math.sin(angle) * 1.6, turn: 0, islandId: player.islandId, store: [], progress: 0 };
        });
        return;
      }
    }
    throw new Error('no open ground on Home Knoll');
  });
  await page.waitForTimeout(300);
}

const card = (page: Page, tab: string) => page.locator(`.iw-boat-tab[data-boat-tab="${tab}"]`);
/** The cards' names. A card may also carry a red ! for a quest: the name is its label alone. */
const cards = (page: Page) => page.locator('.iw-boat-tab .iw-label');
const entries = (page: Page) => page.locator('.iw-panel-canoe_builder .iw-entry');
const title = (page: Page) => page.locator('.iw-panel-canoe_builder h2');

test('B on open water opens the canoe builder alone, with the six carried: no station rides the canoe now', async ({ page }) => {
  const problems = await open(page, '?shot=upgraded&live=1');
  expect(await read(page)).toMatchObject({ mode: 'canoe', beached: false, panels: [] });
  await tap(page, 'KeyB');
  expect(await read(page)).toMatchObject({ panels: ['canoe_builder'], boatTab: 'builder' });
  await expect(cards(page)).toHaveText(['Canoe builder']);
  await expect(title(page)).toHaveText('Canoe builder');
  await expect(page.locator('.iw-boat-hint')).toContainText('made by hand now (C) and set down ashore');
  // Afloat it lists every part and says why nothing can be built.
  await expect(page.locator('.iw-panel-canoe_builder .iw-blocked')).toHaveText('Beach the canoe to work on it.');
  await expect(page.locator('.iw-panel-canoe_builder .iw-stats')).toBeVisible();
  for (const name of ['Firebox', 'Workbench', 'Smoker', 'Forge', 'Planter', 'Rain catcher']) {
    await expect(entries(page).filter({ hasText: new RegExp(`^${name}`) }), name).toHaveCount(0);
  }
  // B closes it, and the game goes on.
  await tap(page, 'KeyB');
  expect((await read(page)).panels).toEqual([]);
  expect(problems).toEqual([]);
});

test('C lists hand crafts only: a camp\'s stations and the stations set down are cards on it, and Make crafts there', async ({ page }) => {
  // Round 4 (Luc: "The craft menu with c should only show you what you can craft without the benchs/tools").
  const sections = page.locator('.iw-panel-crafting .iw-body section:not(.iw-elsewhere) > h3');
  const doors = page.locator('.iw-panel-crafting .iw-craft-door');
  // Afloat with all six carried: hands, and nothing else. No row of cards, and no line about the boat.
  await open(page, '?shot=upgraded&live=1');
  await tap(page, 'KeyC');
  expect((await read(page)).panels).toEqual(['crafting']);
  await expect(sections).toHaveText(['Hands']);
  await expect(page.locator('.iw-panel-crafting')).not.toContainText('not in reach');
  await expect(doors).toHaveCount(0);
  await expect(page.locator('.iw-panel-crafting .iw-craft-rest')).toHaveCount(0);
  // At Home Knoll's camp: the hands' list, and a card each for the hands, the campfire and the stump bench.
  await open(page, '?shot=crafting&live=1');
  await expect(sections).toHaveText(['Hands']);
  await expect(page.locator('.iw-panel-crafting .iw-entry')).toHaveCount(4);
  // Each card's name. The red ! on a card is not part of its name: it marks the station an open quest needs.
  await expect(doors.locator('.iw-label')).toHaveText(['Hands', 'Campfire', 'Stump bench']);
  // Here the open quest is made at the stump bench: that card alone carries the mark, and the mark names the quest.
  expect(await doors.evaluateAll((cards) => cards.map((each) => [...each.querySelectorAll('.iw-quest-mark')].map((mark) => mark.textContent)))).toEqual([[], [], ['!']]);
  await expect(doors.nth(2).locator('.iw-quest-mark')).toHaveAttribute('title', /^For \S/);
  expect(await doors.evaluateAll((cards) => cards.map((each) => each.textContent))).toEqual(['Hands', 'Campfire', 'Stump bench!']);
  for (const name of ['Pitch', 'Plank', 'Smoked fish', 'Metal sheet']) await expect(page.locator('.iw-panel-crafting'), name).not.toContainText(name);
  // The campfire's card shows the campfire's own menu: its eight recipes, under its name.
  await doors.nth(1).click();
  await expect(page.locator('.iw-panel-crafting h2')).toHaveText('Campfire');
  await expect(page.locator('.iw-panel-crafting .iw-entry')).toHaveCount(8);
  await tap(page, 'KeyC');
  // On open ground by the four set down: a card for each, in one order, each its own menu; Make cooks from the pack.
  await open(page, '?shot=island&live=1');
  await byFourSetDown(page);
  await pack(page, [['spruce_gum', 2], ['driftwood', 1]]);
  await tap(page, 'KeyC');
  await expect(doors.locator('.iw-label')).toHaveText(['Hands', 'Firebox', 'Workbench', 'Smoker', 'Forge']);
  for (const [index, name, recipes] of [[2, 'Workbench', 4], [3, 'Smoker', 2], [4, 'Forge', 2], [1, 'Firebox', 8]] as const) {
    await doors.nth(index).click();
    await expect(page.locator('.iw-panel-crafting h2')).toHaveText(name);
    await expect(page.locator('.iw-panel-crafting .iw-entry'), name).toHaveCount(recipes);
  }
  const before = (await read(page)).pitch;
  await page.locator('.iw-panel-crafting .iw-entry').filter({ hasText: 'Melt spruce gum' }).getByRole('button', { name: 'Make', exact: true }).click();
  await expect.poll(async () => (await read(page)).pitch).toBe(before + 1);
  expect((await read(page)).panels).toEqual(['crafting']);
});
