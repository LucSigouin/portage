/** Start several strides outside interaction range. Use the ordinary
 * keyboard and panels from there, including the return to the boat. */
import { expect, test } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
type Lake = typeof window & { portage: { session: Session; app: { snapCamera: boolean } } };

test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

const walks = {
  pilot_log: {
    islandId: 'fire_tower_ridge', position: { x: 583.12, y: 31.14, z: -429.28 }, heading: -2.1784,
    prompt: 'Read the ranger’s log', clue: 'Fishhook Carry',
  },
  pilot_tin: {
    islandId: 'plane_bay', position: { x: 933.72, y: 1.39, z: -346.49 }, heading: -.9392,
    prompt: 'Open the pilot’s tin', clue: 'Pilot paint unlocked',
  },
};

for (const reverse of [false, true]) {
  test(reverse ? 'open the tin before visiting Tower Landing' : 'follow the log from Tower Landing to the plane', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    if (reverse) await page.setViewportSize({ width: 985, height: 545 });
    await page.goto(BASE + '/?shot=play&live=1&seed=3');
    await page.waitForFunction(() => (window as Lake).portage?.session.game && !document.querySelector('#loading'), undefined, { timeout: 40_000 });
    const key = (s: string) => page.keyboard.press(s);
    const pages = ['pilot_log', 'pilot_tin'] as (keyof typeof walks)[];
    const jars = await page.evaluate(() => (window as Lake).portage.session.game!.bottlesFound.length);
    for (const id of reverse ? pages.reverse() : pages) {
      const walk = walks[id];
      await page.evaluate(({ islandId, heading, position }) => {
        const { session, app } = (window as Lake).portage;
        const game = session.game!;
        Object.assign(game.players[0], { mode: 'foot', islandId, heading, position });
        game.canoe.waterLevel = 0;
        app.snapCamera = true;
      }, walk);
      const prompt = page.locator('.iw-prompt');
      await expect(prompt.filter({ hasText: walk.prompt })).toHaveCount(0);
      await page.keyboard.down('w');
      try {
        await expect(prompt).toContainText(walk.prompt, { timeout: 12_000 });
      } finally {
        await page.keyboard.up('w');
      }
      await key('f');
      const note = page.locator('[data-note=' + id + ']');
      await expect(note).toContainText(walk.clue);
      await expect(note.locator('svg')).toBeInViewport();
      expect(await page.locator('.iw-nb-body').evaluate(el => el.clientHeight >= el.scrollHeight - 1)).toBe(true);
      await key('Escape');
      await expect(note).toHaveCount(0);
      await key('k');
      await expect(page.locator('.iw-nb-current')).toHaveAttribute('data-note-row', id);
      await expect(page.locator('.iw-nb-book')).toContainText(jars + ' of 27 jars');
      await expect(note).toContainText(walk.clue);
      await key('Escape');
      await expect(note).toHaveCount(0);
    }
    await page.evaluate(() => {
      const game = (window as Lake).portage.session.game!;
      const { x, z, heading } = game.canoe.lastBeached;
      Object.assign(game.canoe, { position: { x, y: 0, z }, beached: true, heading, speed: 0 });
      Object.assign(game.players[0], { mode: 'canoe', position: { x, y: 0, z }, islandId: null });
    });
    await key('b');
    await page.locator('.iw-paint-tab').click();
    await page.locator('[data-finish=pilot]').click();
    await page.locator('.iw-paint-apply').click();
    await expect.poll(() => page.evaluate(() => (window as Lake).portage.session.game!.canoe.finish)).toBe('pilot');
    expect(errors).toEqual([]);
  });
}
