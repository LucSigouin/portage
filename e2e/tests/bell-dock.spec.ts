/** Place the boat in open water facing Bell Dock. The landing, walk
 * along the boards and return to the canoe all use live player input. */
import { expect, test } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
type Lake = typeof window & { portage: { session: Session; app: { snapCamera: boolean } } };

test.use({
  viewport: { width: 1366, height: 768 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] },
});

test('see the dock in evening fog, walk to the bell and paddle away with Bell paint', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + '/?shot=play&live=1&seed=4');
  await page.waitForFunction(() => (window as Lake).portage?.session.game && !document.querySelector('#loading'), undefined, { timeout: 40_000 });
  await page.evaluate(() => {
    const { app, session } = (window as Lake).portage;
    const g = session.game!;
    const position = { x: -298.08, y: 0, z: 419.59 }, heading = -2.618314;
    Object.assign(g.canoe, { position, heading, waterLevel: 0, hullTier: 1, beached: false, speed: 0, attachments: ['flag', 'cargo_rack'] });
    Object.assign(g.players[0], { mode: 'canoe', seat: 0, position: { ...position }, islandId: null, heading });
    Object.assign(g.weather, { kind: 'fog', secondsRemaining: 240, nextKind: 'clear', stormLevel: 0, windSpeed: 0, windTarget: 0 });
    g.time = 21 * 60 - 5;
    app.snapCamera = true;
  });
  const until = async (key: string, condition: () => boolean) => {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(condition, undefined, { timeout: 30_000 });
    } finally {
      await page.keyboard.up(key);
    }
  };
  const press = (key: string) => page.keyboard.press(key);
  const mode = () => page.evaluate(() => (window as Lake).portage.session.game!.players[0].mode);
  await until('w', () => (window as Lake).portage.session.game!.canoe.beached);
  await expect(page.locator('.iw-prompt')).toContainText('Land');
  await press('f');
  await expect.poll(mode).toBe('foot');
  const player = () => page.evaluate(() => (window as Lake).portage.session.game!.players[0]);
  expect((await player()).position.y).toBeCloseTo(.647, 2);
  expect((await player()).islandId).toBe('steeple_rock');
  await until('w', () => (window as Lake).portage.session.game!.players[0].position.z >= 466);
  expect((await player()).position.y).toBeGreaterThan(2);
  expect(await page.evaluate(() => (window as Lake).portage.session.game!.flags.wren_heard)).toBe(true);
  await until('s', () => !!document.querySelector('.iw-prompt')?.textContent?.includes('Board the canoe'));
  await press('f');
  await expect.poll(mode).toBe('canoe');
  await press('b');
  await page.locator('.iw-paint-tab').click();
  await page.locator('[data-finish=bell]').click();
  await page.locator('.iw-paint-apply').click();
  await expect.poll(() => page.evaluate(() => (window as Lake).portage.session.game!.canoe.finish)).toBe('bell');
  await press('Escape');
  await until('s', () => (window as Lake).portage.session.game!.canoe.position.z < 428);
  expect(await page.evaluate(() => (window as Lake).portage.session.game!.canoe.beached)).toBe(false);
  expect(errors).toEqual([]);
});
