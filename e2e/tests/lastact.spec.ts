/**
 * Talk to Tom on Whistle Rock, then finish the last quest with Dad. The plane passes over the fire,
 * Last Light plays automatically, and the ending card follows the film.
 *
 *   PORTAGE_URL=http://localhost:5262 npm --prefix <worktree>/e2e test -- lastact.spec.ts
 */
import { expect as baseExpect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5220';
type Lake = Window & { portage: { session: Session; app: { snapCamera: boolean } } };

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
  await page.waitForFunction(() => (window as Lake).portage?.session.game != null, null, { timeout: 120_000 });
  // The first staged frame is visible under the loading card before keys reach the game.
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 45_000 });
}

const read = (page: Page) => page.evaluate(() => {
  const { session } = (window as Lake).portage;
  const game = session.game!;
  return {
    panels: [...session.panels.stack] as string[],
    since: game.beaconLitAt === undefined ? null : game.time - game.beaconLitAt,
    planePassed: game.flags.plane_passed === true,
    finalQuest: game.quests.the_beacon.status,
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
  await expect(page.getByText('Light Dad’s fire at the cairn, top shore. I’ll keep the loon company.')).toBeVisible();
  expect(problems).toEqual([]);
});

test('finishing Bring him home plays Last Light after the flyover and leads into the ending card', async ({ page }) => {
  const problems: string[] = [];
  await open(page, 'tom', problems);
  // Tom has been found. Arrive at the cairn with supplies, leaving the actual quest turn-in to the player.
  await page.evaluate(async () => {
    const { session, app } = (window as Lake).portage;
    const { ISLANDS_BY_ID, NPCS, spotPosition } = await import('/src/data/index.ts' as string);
    const { beachAt, teleport } = await import('/src/client/debug/staging.ts' as string);
    const game = session.game!;
    beachAt(game, 'the_beacon');
    const { x, z } = spotPosition(ISLANDS_BY_ID.the_beacon, NPCS.dad.spot);
    teleport(game, 'the_beacon', x, z + 1.2);
    game.players[0].heading = 0;
    game.canoe.cargo = [{ itemId: 'smoked_fish', count: 6 }, { itemId: 'clean_water', count: 6 }];
    app.snapCamera = true;
  });
  await expect(page.getByText('Light Dad’s signal fire', { exact: true })).toBeVisible();
  expect((await read(page)).finalQuest).toBe('active');
  await page.keyboard.press('KeyF');
  await expect.poll(async () => (await read(page)).finalQuest).toBe('completed');
  await page.locator('.iw-answers').getByRole('button', { name: /I remember, Dad/ }).click();
  await expect.poll(async () => (await read(page)).panels).toEqual([]);
  const first = await read(page);
  expect(first.since).not.toBeNull();
  expect(first.planePassed).toBe(false);
  await expect(page.locator('.iw-cinema')).toHaveCount(0);
  await expect.poll(async () => (await read(page)).planePassed, { timeout: 100_000 }).toBe(true);
  // The plane has passed and the card is not up yet: it waits for the plane to go on.
  expect((await read(page)).panels).toEqual([]);
  await expect.poll(async () => (await read(page)).panels, { timeout: 40_000 }).toEqual(['credits']);
  expect((await read(page)).since!).toBeGreaterThanOrEqual(54);
  await expect(page.getByRole('dialog', { name: /Last Light/ })).toBeVisible();
  await expect.poll(() => page.locator('video.fl-print').evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(.2);
  await page.getByRole('button', { name: 'Skip to credits' }).click();
  await expect(page.locator('.iw-cinema')).toHaveCount(0);
  const card = page.locator('.iw-panel-credits');
  await expect(card.getByText('At the Cairn, you remembered Dad’s words and lit the signal fire.')).toBeVisible();
  await expect(card.getByText('Tom is alive on Whistle Rock, his ankle splinted with a paddle shaft.')).toBeVisible();
  await expect(card.getByText('The lakes are still yours. Close this to keep paddling.')).toBeVisible();
  expect(problems).toEqual([]);
});
