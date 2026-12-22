/** Stage a crossing, then use the real keyboard, notebook and crafting menu. */
import { expect, test } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
type Lake = typeof window & {
  portage: {
    session: Session;
    app: { snapCamera: boolean };
    worldView: {
      fieldGuide: { note: object | null; reading: boolean; gleam: number };
      understory: { mesh: { count: number } };
    };
  };
};
test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist'] },
});

test('follow Tom’s jar, reread the recipe, make the knife and cook at the permanent fire', async ({ page }) => {
  test.setTimeout(125_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + '/?shot=play&seed=3&live=1');
  await page.waitForFunction(() => (window as Lake).portage?.session.game && !document.querySelector('#loading'), undefined, { timeout: 40_000 });
  await page.evaluate(async () => {
    const { session, app } = (window as Lake).portage;
    const { gameAfterQuest, floatAt } = await import('/src/client/debug/staging.ts' as string);
    const { landingBerth } = await import('/src/sim/index.ts' as string);
    const { grantItems } = await import('/src/sim/inventory.ts' as string);
    const game = gameAfterQuest(3, 'bail_out');
    const { x, z, heading } = landingBerth('home_knoll', game.canoe.hullTier);
    floatAt(game, x, z, heading);
    game.canoe.beached = true;
    session.game = game;
    session.frozen = session.tripPlan = false;
    app.snapCamera = true;
    for (const [itemId,count] of Object.entries({ stone: 2, driftwood: 3, fiber: 2, spruce_gum: 2 })) {
      if (grantItems(game, game.players[0], [{ itemId, count }]).length) throw Error('No room for ' + itemId);
    }
  });
  const hit = (key: string) => page.keyboard.press(key);
  const guide = () => page.evaluate(() => (window as Lake).portage.worldView.fieldGuide);
  const row = (name: string) => page.locator('.iw-entry').filter({ has: page.getByText(name, { exact: true }) });
  const make = (name: string) => row(name).getByRole('button', { name: 'Make', exact: true }).click();
  // Watch the short glint inside the drawing loop. A busy browser can
  // receive the next Playwright poll well after it has faded.
  await Promise.all([
    page.waitForFunction(() => (window as Lake).portage.worldView.fieldGuide.gleam > 0, undefined, { timeout: 18_000 }),
    hit('f'),
  ]);
  await expect(page.locator('.iw-prompt')).toContainText('Board the canoe', { timeout: 18_000 });
  expect(await page.evaluate(() => (window as Lake).portage.session.game!.players[0].islandId)).toBe('home_knoll');
  expect((await guide()).note).toBeTruthy();
  expect(await page.evaluate(() => (window as Lake).portage.worldView.understory.mesh.count)).toBeGreaterThan(50);
  await page.waitForFunction(() => (window as Lake).portage.worldView.fieldGuide.gleam === 0, undefined, { timeout: 12_000 });
  await page.evaluate(async () => {
    const { session, app } = (window as Lake).portage;
    const { NODES_BY_ID } = await import('/src/data/index.ts' as string);
    const { groundHeight } = await import('/src/sim/index.ts' as string);
    const { x,z } = NODES_BY_ID['home_knoll.bottle'].position;
    const p = session.game!.players[0];
    p.position = { x: x - 1.1, z: z - 1.8, y: groundHeight(x - 1.1, z - 1.8) };
    p.heading = 2.86;
    app.snapCamera = true;
  });
  await expect(page.locator('.iw-prompt')).toContainText('Read Tom’s note');
  expect((await guide()).reading).toBe(true);
  await expect(page.locator('.iw-hint')).toHaveCount(0);
  await hit('f');
  const recipe = page.locator('.iw-nb-recipe');
  await expect(recipe).toContainText('Stone knife');
  await expect(recipe).toContainText('Cattail fiber');
  await expect(recipe).toContainText('Craft by hand');
  await recipe.getByRole('button', { name:'Pin Stone knife', exact:true }).click();
  await expect(recipe.getByRole('button', { name:'Unpin Stone knife', exact:true })).toBeVisible();
  await expect(page.locator('.iw-nb-text[data-note=bottle_01]')).toContainText('Dad’s old base camp');
  expect((await guide()).note).toBeNull();
  await hit('Escape');
  await hit('k');
  await expect(recipe).toBeVisible();
  await expect(page.locator('.iw-nb-card')).toHaveCount(0);
  await hit('Escape');
  await hit('c');
  await make('Stone knife');
  await expect(row('Stone knife')).toContainText('On crew belt');
  await hit('Escape');
  await page.evaluate(async () => {
    const { session, app } = (window as Lake).portage;
    const { ISLANDS_BY_ID, spotPosition } = await import('/src/data/index.ts' as string);
    const { groundHeight } = await import('/src/sim/index.ts' as string);
    const island = ISLANDS_BY_ID.home_knoll;
    const { x,z } = spotPosition(island, island.landmarks.find((p: {kind:string}) => p.kind === 'campfire').spot);
    session.game!.players[0].position = { x: x + .8, y: groundHeight(x + .8,z - 1.3), z: z - 1.3 };
    app.snapCamera = true;
  });
  await expect(page.locator('.iw-prompt')).toContainText('Cook at the fire');
  await expect(page.locator('.iw-hint')).toHaveCount(0);
  await hit('f');
  await make('Pitch');
  await expect.poll(() => page.evaluate(() => {
    const g = (window as Lake).portage.session.game!;
    return [g.camp.length, [...g.canoe.cargo, ...g.players[0].backpack].find((item) => item.itemId === 'pitch')?.count];
  })).toEqual([0,1]);
  expect(errors).toEqual([]);
});
