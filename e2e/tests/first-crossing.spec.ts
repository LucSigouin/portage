import { expect, test } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';
import { boardAtPutIn, skipOpening, waitForLobby } from './put-in.ts';

test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

test('learn the shortcuts on the paddle to First Fire', async ({ page }, testInfo) => {
  test.setTimeout(140_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220');
  await waitForLobby(page);
  await page.getByRole('button', { name: 'New Game', exact: true }).click();
  await page.getByRole('button', { name: 'New game here' }).first().click();
  await page.locator('.cs-start').click();
  await skipOpening(page);
  await boardAtPutIn(page);
  await expect(page.locator('.iw-hint')).toContainText('Hold W');
  const cue = page.locator('.iw-crossing');
  const key = cue.locator('kbd');
  await page.keyboard.down('w');
  await expect(key).toHaveText('Q', { timeout: 12_000 });
  await page.keyboard.press('q');
  await page.keyboard.up('w');
  await expect(cue).toHaveCount(0);
  for (const [label, name, panel] of [['M', 'Map', 'map'], ['J', 'Quests', 'quest_log'], ['Tab', 'Pack', 'inventory']]) {
    await expect(key).toHaveText(label, { timeout: 18_000 });
    await expect(page.locator('.iw-shortcut.iw-guided')).toHaveAccessibleName(name);
    if (panel === 'map') await page.screenshot({ path: testInfo.outputPath('crossing.jpg') });
    await page.keyboard.press(label);
    await expect(page.locator('.iw-panel-' + panel)).toBeVisible();
    await expect(cue).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.iw-panel-' + panel)).toHaveCount(0);
    await expect(cue).toHaveCount(0);
  }
  await expect(page.locator('.iw-prompt')).toContainText('Land', { timeout: 20_000 });
  await expect(cue).toHaveCount(0);
  await page.keyboard.press('f');
  // The canoe may be outside boarding range on a different seed.
  await expect.poll(() => page.evaluate(() => {
    const { session } = (window as Window & { portage: { session: Session } }).portage;
    const player = session.game!.players[0];
    return [player.mode, player.islandId];
  })).toEqual(['foot', 'home_knoll']);
  await expect(cue).toHaveCount(0);
  expect(errors).toEqual([]);
});
