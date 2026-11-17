/**
 * The portage in two browsers (stage 6, `game/src/sim/portage.ts`): two players carry one canoe over the first
 * portage's trail, by the road players take. Luc hosts a crew from the lobby, Sam opens the invite link, and every
 * message crosses the relay (never the `?host=` tab rooms). The host's game is staged at the trail head (the canoe
 * beached, both ashore beside it); everything after is real keys: Sam lifts with H and leads with W, Luc takes hold
 * with H, Sam sets it down with H. Then Sam lifts again and closes his window: the host sets the canoe down at once.
 *
 * Needs the dev server and the local relay (`relay/`, `npm run dev`, port 8791):
 *   PORTAGE_URL=http://localhost:5262 npm --prefix <worktree>/e2e test -- portage.spec.ts --global-timeout=300000
 */
import { expect as baseExpect, test } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5220';
const SMALL = { width: 800, height: 450 };

test.use({
  viewport: SMALL,
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(300_000);
const expect = baseExpect.configure({ timeout: 15_000 });

/** The first portage of the lake country (`COUNTRY.links`, `c-p1`): its first two points, from the lake up the trail. */
const TRAIL = [{ x: -58, z: 781.2 }, { x: -134.7, z: 759.2 }] as const;
const UP_THE_TRAIL = Math.atan2(TRAIL[1].x - TRAIL[0].x, -(TRAIL[1].z - TRAIL[0].z));

const profile = (browser: Browser): Promise<BrowserContext> => browser.newContext({ viewport: SMALL });

async function arrive(context: BrowserContext, address: string, problems: string[], who: string): Promise<Page> {
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`${who} console error: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`${who} pageerror: ${error.message}`));
  await page.goto(address);
  await page.waitForFunction(() => (window as unknown as { portage?: unknown }).portage !== undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.iw-lobby-col .iw-mi').first().waitFor();
  return page;
}

const inGame = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => (window as unknown as { portage: { session: any } }).portage.session.screen === 'game', undefined, { timeout: 30_000 });

async function hostCrew(page: Page, name: string): Promise<string> {
  await page.getByRole('button', { name: 'Host a crew' }).click();
  const card = page.locator('.iw-panel-crew_host');
  await expect(card).toBeVisible();
  await card.getByLabel('Your name').fill(name);
  await card.getByRole('button', { name: 'Open a room' }).click();
  await expect(card.locator('.iw-code')).toBeVisible();
  const code = (await card.locator('.iw-code').innerText()).replace('-', '');
  await card.getByRole('button', { name: 'New Game' }).click();
  await page.locator('.iw-panel-save_slots').getByRole('button', { name: 'New game here' }).first().click();
  await page.locator('.iw-panel-character_select .cs-start').click();
  await inGame(page);
  return code;
}

async function joinByLink(context: BrowserContext, code: string, name: string, problems: string[]): Promise<Page> {
  const page = await arrive(context, `${BASE}/?invite=${code}`, problems, name);
  const card = page.locator('.iw-panel-crew_join');
  await expect(card).toBeVisible();
  await card.getByLabel('Your name').fill(name);
  await card.getByRole('button', { name: 'Join', exact: true }).click();
  await page.locator('.iw-panel-character_select .cs-start').click();
  await inGame(page);
  return page;
}

async function leave(page: Page): Promise<void> {
  await page.goto('about:blank');
  await page.close();
}

const localId = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as { portage: { session: any } }).portage.session.localPlayerId);

/** The carry as this window's game has it: who holds the canoe, where it is, whether it rests on the ground, each mode. */
function carry(page: Page): Promise<{ by: number[]; x: number; z: number; beached: boolean; modes: string[] }> {
  return page.evaluate(() => {
    const game = (window as unknown as { portage: { session: any } }).portage.session.game;
    return {
      by: [...(game.canoe.portagedBy ?? [])], x: game.canoe.position.x, z: game.canoe.position.z, beached: game.canoe.beached,
      modes: game.players.map((player: any) => player.mode),
    };
  });
}

/**
 * On the host: the canoe beached at the trail head with its bow up the trail, a dry hull, a clear sky, and every player
 * ashore beside its hull, facing up the trail. The host's next state takes it to Sam.
 */
function stageTrailHead(host: Page): Promise<void> {
  return host.evaluate(([head, heading]) => {
    const game = (window as unknown as { portage: { session: any } }).portage.session.game;
    game.canoe.position = { x: head.x, y: 0, z: head.z };
    game.canoe.heading = heading;
    game.canoe.speed = 0;
    game.canoe.beached = true;
    game.canoe.waterLevel = 0;
    game.weather.secondsRemaining = 99999;
    game.players.forEach((player: any, index: number) => {
      const x = head.x + Math.cos(heading) * (0.8 + 0.7 * index);
      const z = head.z + Math.sin(heading) * (0.8 + 0.7 * index);
      Object.assign(player, { mode: 'foot', seat: null, islandId: null, position: { x, y: 0, z }, heading });
      delete player.gait;
    });
  }, [TRAIL[0], UP_THE_TRAIL] as const);
}

const promptText = (page: Page): Promise<string> => page.locator('.iw-prompt').innerText();


async function tap(page: Page, code: string): Promise<void> {
  await page.keyboard.press(code);
  await page.waitForTimeout(200);
}

test('two browsers carry one canoe up the first portage, by the lobby and the relay', async ({ browser }) => {
  const problems: string[] = [];
  const contexts: BrowserContext[] = [];
  const open = async (): Promise<BrowserContext> => {
    const context = await profile(browser);
    contexts.push(context);
    return context;
  };

  const luc = await arrive(await open(), `${BASE}/`, problems, 'Luc');
  const code = await hostCrew(luc, 'Luc');
  const sam = await joinByLink(await open(), code, 'Sam', problems);
  const samId = await localId(sam);
  const lucId = await localId(luc);

  // Both in the host's game and connected before it is staged.
  await expect.poll(() => luc.evaluate(() => (window as any).portage.session.game.players.filter((player: any) => player.connected).length)).toBe(2);
  await luc.waitForTimeout(1000);
  await stageTrailHead(luc);
  // Sam's screen hears it: ashore by a beached canoe, the slip offers the portage key beside boarding.
  await expect.poll(async () => (await carry(sam)).modes[samId]).toBe('foot');
  await expect.poll(() => promptText(sam)).toContain('Carry the canoe');

  // Sam lifts and leads.
  await tap(sam, 'KeyH');
  await expect.poll(async () => (await carry(luc)).by).toEqual([samId]);
  await expect.poll(() => promptText(sam)).toContain('Set the canoe down');
  // Luc takes hold: two under it.
  await expect.poll(() => promptText(luc)).toContain('Take hold of the canoe');
  await tap(luc, 'KeyH');
  await expect.poll(async () => (await carry(luc)).by).toEqual([samId, lucId]);
  await expect.poll(() => promptText(luc)).toContain('Let go of the canoe');

  // Sam walks up the trail for three seconds with the canoe; the host's canoe goes with Sam.
  const start = await carry(luc);
  const clock = (page: Page): Promise<number> => page.evaluate(() => (window as unknown as { portage: { session: any } }).portage.session.game.playedSeconds);
  const startClock = await clock(luc);
  // Sam's camera looks up the trail, as a drag of the mouse would turn it: W walks the way the camera looks.
  await sam.evaluate((yaw) => { (window as any).portage.app.camera.yaw = yaw; }, UP_THE_TRAIL);
  await sam.keyboard.down('KeyW');
  // Until the host's canoe has gone three metres: on a busy machine the frames, and so the steps, come slower.
  await expect.poll(async () => {
    const now = await carry(luc);
    return Math.hypot(now.x - start.x, now.z - start.z);
  }, { timeout: 60_000 }).toBeGreaterThan(3);
  await sam.keyboard.up('KeyW');
  await sam.waitForTimeout(500);
  const carried = await carry(luc);
  const seconds = (await clock(luc)) - startClock;
  expect(carried.by).toEqual([samId, lucId]);
  expect(carried.modes).toEqual(['portage', 'portage']);
  expect(carried.beached).toBe(false);
  // By the game's own clock, never faster than two carry (1.9 m a second), let alone a walk's 2.6.
  const moved = Math.hypot(carried.x - start.x, carried.z - start.z);
  expect(moved / seconds).toBeLessThan(1.9 * 1.05);

  // Sam sets it down: it rests beached on the trail, both on foot, on both screens.
  await expect.poll(() => promptText(sam), { timeout: 45_000 }).toContain('Set the canoe down');
  await tap(sam, 'KeyH');
  await expect.poll(async () => (await carry(luc)).by).toEqual([]);
  // Sam's own screen, a beat behind the host and slower on a busy machine.
  await expect.poll(async () => (await carry(sam)).by, { timeout: 45_000 }).toEqual([]);
  const down = await carry(luc);
  expect(down.beached).toBe(true);
  expect(down.modes).toEqual(['foot', 'foot']);

  // Sam lifts again and closes his window: the host sets the canoe down at once, where it is.
  await expect.poll(() => promptText(sam), { timeout: 45_000 }).toContain('Carry the canoe');
  await tap(sam, 'KeyH');
  await expect.poll(async () => (await carry(luc)).by).toEqual([samId]);
  const before = await carry(luc);
  await leave(sam);
  await expect.poll(async () => (await carry(luc)).by).toEqual([]);
  const after = await carry(luc);
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.5);
  expect(after.beached).toBe(true);
  expect(after.modes[lucId]).toBe('foot');

  expect(problems).toEqual([]);
  for (const context of contexts) await context.close();
});
