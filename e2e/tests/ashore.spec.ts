/**
 * Stations ashore (wave B), with real keys and real clicks: a workbench the crew carries is set down from the
 * inventory (Tab, the tile, Set down), its ghost turned with R and set down with F; F at it opens the crafting panel
 * on its card and Make saws a plank there; H takes it up again. A ghost over the landing is red and its slip says why.
 * Needs the dev server: PORTAGE_URL (default http://localhost:5220). With ASHORE_SHEETS set to a folder, it leaves a
 * picture of each moment there.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5220';
const SHEETS = process.env.ASHORE_SHEETS ?? '';

test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(180_000);

async function open(page: Page, query: string): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  await page.goto(`${BASE}/${query}`);
  await page.waitForFunction(() => (window as unknown as { portage?: { app?: { lastModel?: unknown } } }).portage?.app?.lastModel != null);
  await page.waitForTimeout(500);
  return problems;
}

async function tap(page: Page, code: string): Promise<void> {
  await page.keyboard.press(code);
  await page.waitForTimeout(250);
}

async function picture(page: Page, name: string): Promise<void> {
  if (!SHEETS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHEETS}/${name}.jpg`, type: 'jpeg', quality: 88 });
}

interface Seen {
  panels: string[];
  craftTab: string | null;
  placing: { kind: string; turn: number } | null;
  placed: { kind: string; turn: number }[];
  workbenches: number;
  planks: number;
  slip: string;
}

async function read(page: Page): Promise<Seen> {
  return page.evaluate(() => {
    const { session, app } = (window as unknown as { portage: { session: any; app: any } }).portage;
    const game = session.game;
    const count = (itemId: string): number => [...game.players[0].backpack, ...game.canoe.cargo]
      .filter((stack: any) => stack.itemId === itemId).reduce((sum: number, stack: any) => sum + stack.count, 0);
    const prompt = app.lastModel?.hud?.prompt;
    return {
      panels: [...session.panels.stack], craftTab: session.panels.craftTab ?? null, placing: session.placing,
      placed: (game.placed ?? []).map((thing: any) => ({ kind: thing.kind, turn: thing.turn })),
      workbenches: game.keyItems.workbench ?? 0, planks: count('plank'),
      slip: [prompt?.text ?? '', prompt?.also?.text ?? ''].join(' | '),
    };
  });
}

/**
 * On Home Knoll on foot, the crew carrying `kinds`, a saw and a log, the player on open ground found by the rules'
 * own check, facing north with the ghost's spot ahead. The camera turned to look on from the side.
 */
async function stage(page: Page, kinds: string[]): Promise<void> {
  await page.evaluate(async (things) => {
    const sim = await import('/src/sim/index.ts');
    const { session } = (window as unknown as { portage: { session: any } }).portage;
    const game = session.game;
    const player = game.players[0];
    for (const kind of things) game.keyItems[kind] = (game.keyItems[kind] ?? 0) + 1;
    if (!game.tools.includes('saw')) game.tools.push('saw');
    player.backpack.push({ itemId: 'log', count: 2 });
    const middle = { x: player.position.x, z: player.position.z };
    for (let ring = 8; ring <= 60; ring += 2) {
      for (let step = 0; step < 24; step += 1) {
        const x = middle.x + Math.sin((step / 24) * Math.PI * 2) * ring;
        const z = middle.z - Math.cos((step / 24) * Math.PI * 2) * ring;
        const standZ = z + 2.2;
        Object.assign(player, { mode: 'foot', position: { x, y: sim.terrainHeight(x, standZ), z: standZ }, heading: 0 });
        if (sim.placeRefusal(game, player, 'workbench', x, z, 0) !== null) continue;
        if (sim.placeRefusal(game, player, 'workbench', x, z, Math.PI / 4) !== null) continue;
        if (sim.placeRefusal(game, player, 'workbench', x + 2.5, z, 0) !== null) continue;
        if (sim.placedBlocked(game, x, standZ)) continue;
        return;
      }
    }
    throw new Error('no open ground on Home Knoll');
  }, kinds);
  await page.waitForTimeout(300);
}

test('a workbench carried is set down by the keys, F at it opens its card and Make saws a plank, H takes it up', async ({ page }) => {
  const problems = await open(page, '?shot=island&live=1');
  await stage(page, ['workbench']);
  expect((await read(page)).workbenches).toBe(1);

  // Tab, the workbench's tile among the key items, Set down: the inventory closes and the ghost walks ahead.
  await tap(page, 'Tab');
  expect((await read(page)).panels).toEqual(['inventory']);
  await page.locator('.iw-item-pick[data-detail^="key:workbench"]').click();
  await page.locator('.iw-tile-menu button', { hasText: 'Set down' }).click();
  await page.waitForTimeout(300);
  let seen = await read(page);
  expect(seen.panels).toEqual([]);
  expect(seen.placing).toEqual({ kind: 'workbench', turn: 0 });
  expect(seen.slip).toContain('Set down the workbench');
  await expect(page.locator('body')).toContainText('Set down the workbench');
  await picture(page, 'ashore-1-ghost');

  // R turns it an eighth of a turn; F sets it down.
  await tap(page, 'KeyR');
  expect((await read(page)).placing?.turn).toBeCloseTo(Math.PI / 4);
  await tap(page, 'KeyF');
  seen = await read(page);
  expect(seen.placing).toBeNull();
  expect(seen.placed.map((thing) => thing.kind)).toEqual(['workbench']);
  expect(seen.workbenches).toBe(0);
  await picture(page, 'ashore-2-set-down');

  // F at it: the crafting panel on the bench's card. Make saws a log into two planks.
  await tap(page, 'KeyF');
  seen = await read(page);
  expect(seen.panels).toEqual(['crafting']);
  expect(seen.craftTab).toBe('bench');
  const before = seen.planks;
  await page.locator('.iw-panel-crafting .iw-entry').filter({ hasText: 'Plank' }).first().getByRole('button', { name: 'Make', exact: true }).click();
  await page.waitForTimeout(300);
  expect((await read(page)).planks).toBe(before + 2);
  await picture(page, 'ashore-3-crafting-at-bench');
  await tap(page, 'Escape');

  // H by it: taken up, carried again.
  expect((await read(page)).slip).toContain('Take up the workbench');
  await tap(page, 'KeyH');
  seen = await read(page);
  expect(seen.placed).toEqual([]);
  expect(seen.workbenches).toBe(1);
  expect(problems).toEqual([]);
});

test('over the landing the ghost is refused, its slip says why, and F sets nothing down; Esc puts it away', async ({ page }) => {
  await open(page, '?shot=island&live=1');
  await stage(page, ['forge']);
  // Past the canoe's bow, facing it: the landing is kept clear, and the canoe is solid.
  await page.evaluate(() => {
    const { session } = (window as unknown as { portage: { session: any } }).portage;
    const game = session.game;
    const player = game.players[0];
    const canoe = game.canoe;
    const ahead = { x: canoe.position.x + Math.sin(canoe.heading) * 4, z: canoe.position.z - Math.cos(canoe.heading) * 4 };
    Object.assign(player, { position: { x: ahead.x, y: player.position.y, z: ahead.z }, heading: canoe.heading + Math.PI });
    session.startPlacing('forge');
  });
  await page.waitForTimeout(400);
  const seen = await read(page);
  expect(seen.placing?.kind).toBe('forge');
  expect(seen.slip).toMatch(/Not on|Something is in the way|Set it down on land/);
  await picture(page, 'ashore-4-refused');
  await tap(page, 'KeyF');
  expect((await read(page)).placed).toEqual([]);
  await tap(page, 'Escape');
  const after = await read(page);
  expect(after.placing).toBeNull();
  expect(after.panels).toEqual([]);
});
