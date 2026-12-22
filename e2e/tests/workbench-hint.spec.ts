/** The workbench tip shares the bottom of the screen with Board / Carry. */
import { expect, test } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
type Lake = typeof window & { portage: { session: Session } };

test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

test('the canoe prompt clears both a workbench location and a wrapped supply tip', async ({ page }) => {
  test.setTimeout(60_000);
  await page.routeWebSocket(BASE.replace(/^http/, 'ws') + '/**', () => {});
  await page.goto(BASE + '/?shot=play&seed=3&live=1');
  await page.waitForFunction(() => (window as Lake).portage?.session.game && !document.querySelector('#loading'));
  await page.evaluate(async () => {
    const { session } = (window as Lake).portage;
    const { gameAfterQuest, floatAt } = await import('/src/client/debug/staging.ts' as string);
    const { landingBerth } = await import('/src/sim/index.ts' as string);
    const game = gameAfterQuest(3, 'a_proper_edge');
    const { x, z, heading } = landingBerth('the_boathouse', 1);
    floatAt(game, x, z, heading);
    game.canoe.beached = true;
    game.players[0].backpack = [];
    game.canoe.cargo = [];
    game.camp = [{ owner: 0, station: 'bench', islandId: 'cabin_roofs', position: { x: -64, z: 809 }, heading: 0 }];
    session.game = game;
    session.frozen = session.tripPlan = false;
    await document.fonts.ready;
  });
  await page.keyboard.press('f');
  const hint = page.locator('.iw-hint');
  const geometry = () => hint.evaluate((el) => {
    const prompt = document.querySelector('.iw-prompt')!.getBoundingClientRect();
    const tip = el.getBoundingClientRect();
    return { gap: tip.top - prompt.bottom, height: tip.height };
  });
  await expect(page.locator('.iw-prompt')).toContainText('Board the canoe');
  await expect(hint).toContainText('Workbench at Chopping Block');
  const short = await geometry();
  expect(short.gap).toBeGreaterThan(0);

  // The longer key label wraps the real supply tip onto a second line.
  await page.evaluate(() => {
    const { session } = (window as Lake).portage;
    session.game!.camp = [];
    session.settings.controls.keyBindings.canoeBuilder = ['NumpadMultiply'];
  });
  await expect(hint).toContainText('Num Multiply');
  const wrapped = await geometry();
  expect(wrapped.height).toBeGreaterThan(short.height);
  expect(wrapped.gap).toBeGreaterThan(0);
});
