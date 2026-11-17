/**
 * The last act in the browser (wave 7): Tom on Whistle Rock answers a real F, and once Dad's fire is lit the ending card
 * waits for the plane to pass over it and go on (`data/lastact.ts`), then opens with ending A's words.
 *
 *   PORTAGE_URL=http://localhost:5262 npm --prefix <worktree>/e2e test -- lastact.spec.ts
 */
import { expect as baseExpect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5220';

test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(180_000);
const expect = baseExpect.configure({ timeout: 20_000 });

async function open(page: Page, shot: string, problems: string[]): Promise<void> {
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  await page.goto(`${BASE}/?shot=${shot}&live=1`);
  await page.waitForFunction(() => (window as unknown as { portage?: { session: { game: unknown } } }).portage?.session.game != null, null, { timeout: 120_000 });
}

const read = (page: Page) => page.evaluate(() => {
  const { session } = (window as unknown as { portage: { session: any } }).portage;
  const game = session.game;
  return {
    panels: [...session.panels.stack] as string[],
    since: game.beaconLitAt === undefined ? null : game.time - game.beaconLitAt,
    planePassed: game.flags.plane_passed === true,
    tomFound: game.flags.tom_found === true,
    dialogue: game.players[0].dialogue?.npcId ?? null,
  };
});

test('Tom answers a real F on Whistle Rock, by the red canoe', async ({ page }) => {
  const problems: string[] = [];
  await open(page, 'tom', problems);
  await expect(page.getByText('Talk to Tom')).toBeVisible();
  await page.keyboard.press('KeyF');
  await expect.poll(async () => (await read(page)).dialogue).toBe('tom');
  // The staged crew found him already, so he gives his short word: fire first.
  await expect(page.getByText('Fire first. The cairn, top shore. I will keep the loon company.')).toBeVisible();
  expect(problems).toEqual([]);
});

test('the ending card waits for the plane, then tells ending A', async ({ page }) => {
  const problems: string[] = [];
  // Staged 3 s before the plane is over the fire.
  await open(page, 'plane', problems);
  const first = await read(page);
  expect(first.panels).toEqual([]);
  expect(first.planePassed).toBe(false);
  await expect.poll(async () => (await read(page)).planePassed, { timeout: 30_000 }).toBe(true);
  // The plane has passed and the card is not up yet: it waits for the plane to go on.
  expect((await read(page)).panels).toEqual([]);
  await expect.poll(async () => (await read(page)).panels, { timeout: 40_000 }).toEqual(['credits']);
  expect((await read(page)).since!).toBeGreaterThanOrEqual(54);
  const card = page.locator('.iw-panel-credits');
  await expect(card.getByText('The fire is lit. The plane rocked its wings.')).toBeVisible();
  await expect(card.getByText('Tom is alive on Whistle Rock, his ankle splinted with a paddle shaft.')).toBeVisible();
  await expect(card.getByText('The lakes are still yours. Close this to keep paddling.')).toBeVisible();
  expect(problems).toEqual([]);
});
