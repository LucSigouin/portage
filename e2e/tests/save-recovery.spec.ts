import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const base = process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(120_000);

async function open(page: Page) {
  await page.goto(base);
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 45_000 });
  await expect(button(page, 'New Game')).toBeVisible();
}

async function bailAndPause(page: Page) {
  await button(page, 'New Game').click();
  await button(page, 'New game here').first().click();
  await page.locator('.cs-card[data-character="trapper"]').click();
  await page.locator('.cs-start').click();
  await page.locator('dialog.iw-cinema').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.iw-put-in[data-phase="inspect"]').waitFor();
  await page.keyboard.press('f');
  await page.locator('.iw-put-in[data-phase="ready"]').waitFor();
  await page.keyboard.press('r');
  await page.locator('.iw-put-in[data-phase="sight"]').waitFor();
  await page.keyboard.press('Escape');
}

test('a failed quit keeps the live canoe, and retry writes it before closing', async ({ page }, info) => {
  await open(page);
  await bailAndPause(page);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('portage.save.')) throw new DOMException('Storage full', 'QuotaExceededError');
      write.call(this, key, value);
    };
    Object.assign(window, { restoreWrites: () => { Storage.prototype.setItem = write; } });
  });
  await button(page, 'Save and quit to the lobby').click();
  await button(page, 'Save and quit').click();
  await expect(page.getByRole('alertdialog', { name: 'Could not save' })).toBeVisible();
  await expect(button(page, 'Quit without saving')).toBeVisible();
  await page.screenshot({ path: info.outputPath('retry.png') });
  await button(page, 'Retry').click();
  await expect(button(page, 'Retry')).toBeVisible();
  await button(page, 'Cancel').click();
  await expect(button(page, 'Export save')).toBeVisible();
  await button(page, 'Save and quit to the lobby').click();
  await button(page, 'Save and quit').click();
  await expect(button(page, 'Retry')).toBeVisible();
  await page.evaluate(() => (window as unknown as { restoreWrites(): void }).restoreWrites());
  await button(page, 'Retry').click();
  await expect(button(page, 'Continue')).toBeEnabled();
  await open(page);
  await button(page, 'Continue').click();
  await expect(page.locator('.iw-put-in[data-phase="sight"]')).toBeVisible();
});

test('blocked storage is labelled before play, and a downloaded save survives a reload', async ({ page }, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
  });
  await open(page);
  await expect(page.getByText('Saves vanish on reload')).toBeVisible();
  await page.screenshot({ path: info.outputPath('lobby.png') });
  await bailAndPause(page);
  await expect(page.locator('.iw-pause-note')).toContainText('reload or close');
  await page.screenshot({ path: info.outputPath('temporary.png') });
  const downloading = page.waitForEvent('download');
  await button(page, 'Export save').click();
  const file = info.outputPath('backup.json');
  await (await downloading).saveAs(file);
  await button(page, 'Return to the lobby').click();
  await expect(page.getByRole('alertdialog')).toContainText('reload or close');
  await button(page, 'Return to lobby').click();
  await expect(button(page, 'Continue')).toBeEnabled();
  await expect(button(page, 'Continue')).toContainText('Saves vanish on reload');
  await open(page);
  await expect(button(page, 'Continue')).toBeDisabled();
  await button(page, 'New Game').click();
  await expect(page.locator('.iw-panel-save_slots')).toContainText('reload or close');
  await page.screenshot({ path: info.outputPath('slots.png') });
  const choosing = page.waitForEvent('filechooser');
  await button(page, 'Import save into slot 1').click();
  await (await choosing).setFiles(file);
  await button(page, 'Load').click();
  await expect(page.locator('.iw-put-in[data-phase="sight"]')).toBeVisible();
});

test('a real reload restores a late flyover, then dismissal survives the next reload', async ({ page }, info) => {
  // Start from the game's held plane scene and seed a slot two seconds before the card.
  await page.goto(base.replace(/\/$/, '') + '/?shot=plane');
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 45_000 });
  await page.evaluate(() => {
    const game = (window as unknown as { portage: { session: { game: { time: number; version: number; flags: Record<string, boolean> } } } }).portage.session.game;
    const state = { ...game, events: [], beaconLitAt: game.time - 52, flags: { ...game.flags, plane_passed: true } };
    localStorage.setItem('portage.save.0', JSON.stringify({ version: game.version, savedAt: Date.now(), state }));
  });
  await open(page);
  await button(page, 'Continue').click();
  const card = page.locator('.iw-panel-credits');
  const film = page.getByRole('dialog', { name: /Last Light/ });
  await expect(film).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Escape');
  await expect(film).toHaveCount(0);
  await expect(card).toBeVisible();
  await page.screenshot({ path: info.outputPath('late-card.png') });
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await page.reload();
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 45_000 });
  await button(page, 'Continue').click();
  await expect(page.locator('.iw-hud')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Resume')).toBeVisible();
});
