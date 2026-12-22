/** The loon is unlocked in the running game. Only Apply changes the boat. */
import { expect, test } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
type Lake = typeof window & { portage: { session: Session; app: { snapCamera: boolean } } };

test.use({
  viewport: {width:1280,height:720},
  launchOptions: {args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']},
});

test('watch a delivery, try two finishes, apply Loon and see it on the fitted canoe', async ({ page }) => {
  test.setTimeout(100_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + '/?shot=play&live=1&seed=3');
  await page.waitForFunction(() => (window as Lake).portage?.session.game && !document.querySelector('#loading'), undefined, {timeout:40_000});
  await page.evaluate(() => {
    const { session, app } = (window as Lake).portage;
    const game = session.game!;
    game.time = 18.5 * 60 + 55;
    const position = { x:-529, y:0, z:586 };
    Object.assign(game.canoe, { position, hullTier:3, waterLevel:0, attachments:['mast_sail','cargo_rack','flag','canopy'], beached:false });
    Object.assign(game.players[0], { mode:'canoe', seat:0, islandId:null, position:{...position} });
    session.frozen = session.tripPlan = false;
    app.snapCamera = true;
  });
  await page.waitForFunction(() => (window as Lake).portage.session.game!.flags.loon_seen);
  await page.evaluate(() => {
    const game = (window as Lake).portage.session.game!;
    const { x, z, heading } = game.canoe.lastBeached;
    Object.assign(game.canoe, { position:{x,y:0,z}, beached:true, heading, speed:0 });
    game.players[0].position = {x,y:0,z};
  });
  const choice = (id: string) => page.locator('[data-finish=' + id + ']');
  const paint = () => page.locator('.iw-paint-tab').click();
  const preview = page.locator('.iw-boat-picture canvas');
  const view = () => preview.evaluate((node: HTMLCanvasElement) => node.toDataURL());
  const apply = page.locator('.iw-paint-apply');
  await page.keyboard.press('b');
  await paint();
  await expect(preview).toBeVisible({ timeout: 20_000 });
  const pines = await view();
  await choice('pilot').click();
  await expect(apply).toBeDisabled();
  await expect(page.locator('.iw-paint-hint')).toContainText('Plane Bay');
  expect((await view()) !== pines).toBe(true);
  await choice('loon').click();
  await expect(apply).toBeEnabled();
  const loon = await view();
  expect(loon !== pines).toBe(true);
  const current = () => page.evaluate(() => (window as Lake).portage.session.game!.canoe.finish ?? 'pines');
  expect(await current()).toBe('pines');
  await apply.click();
  await expect.poll(current).toBe('loon');
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await page.keyboard.press('b');
  await paint();
  await expect(choice('loon')).toHaveAttribute('aria-pressed','true');
  expect((await view()) === loon).toBe(true);
  await page.setViewportSize({width:988,height:554});
  await expect(apply).toBeInViewport();
  await expect(choice('pilot')).toBeInViewport();
  expect(errors).toEqual([]);
});
