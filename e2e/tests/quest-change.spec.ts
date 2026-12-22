import { expect, test } from '@playwright/test';
import type { App } from '../../game/src/client/app.ts';

const base = process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220';
type Lake = Window & { portage: { app: App } };

test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test('finishing the knife behind the crafting menu · ' + reducedMotion, async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion });
    await page.goto(base + '/?at=quest2&seed=3');
    const notes = page.locator('.iw-notes');
    await expect(notes).toContainText('An edge first', { timeout: 45_000 });
    await page.evaluate(() => {
      const game = (window as Lake).portage.app.session.game!;
      game.players[0].backpack = [
        { itemId: 'stone', count: 2 }, { itemId: 'driftwood', count: 3 }, { itemId: 'fiber', count: 4 },
      ];
    });
    await page.keyboard.press('c');
    const knife = page.locator('.iw-entry').filter({ has: page.getByText('Stone knife', { exact: true }) });
    await knife.getByRole('button', { name: 'Make', exact: true }).click();
    await expect(notes.locator('.iw-quest-finished')).toContainText('An edge first');
    await expect(notes).toBeHidden();
    const receipts = page.locator('.iw-toasts');
    await expect(receipts.locator('.iw-haul')).toContainText('Rope');
    await expect(receipts).not.toContainText(/New quest:|Done:|Quest complete:|Ready to hand in:/);
    const stamp = notes.locator('.iw-quest-finished');
    await expect(stamp).toHaveCSS('opacity', reducedMotion === 'reduce' ? '1' : '0');
    // Sample the short-lived ink in the page, so a slow test runner can't miss the stroke.
    const film = await notes.evaluateHandle(card => ({ frames: new Promise<string[]>(resolve => {
      const seen = new Set<string>();
      function sample() {
        if (card.getClientRects().length) {
          const tick = card.querySelector('.iw-seal-tick');
          if (tick) {
            const offset = getComputedStyle(tick).strokeDashoffset;
            if (/^0(%|px)?$/.test(offset)) seen.add('checked');
            else seen.add('drawing');
          }
          const title = card.querySelector('.iw-quest-new h3');
          if (title && getComputedStyle(title).opacity === '1'
            && card.querySelector('.iw-quest-band')?.textContent?.includes('New quest')) {
            seen.add(title.querySelector('em')!.textContent!);
          }
          if (!card.querySelector('.iw-quest-fold')) return resolve([...seen]);
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }) }));
    await page.keyboard.press('Escape');
    await expect(notes.locator('.iw-quest-fold')).toHaveCount(0, { timeout: 15000 });
    expect(await film.evaluate(record => record.frames)).toEqual(reducedMotion === 'reduce'
      ? ['checked', 'Stop the leak'] : ['drawing', 'checked', 'Stop the leak']);
    await expect(notes.locator('.iw-mission')).toHaveCount(1);
    await expect(notes.locator('.iw-mission')).toContainText('Stop the leak');
    await expect(notes.locator('.iw-quest-band')).toContainText('Tracked quests');
  });
}
