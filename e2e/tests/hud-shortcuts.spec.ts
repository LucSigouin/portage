import { expect, test } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } });
test.setTimeout(120_000);

test('all six illustrated shortcuts open their menus and leave the quest card and quick slots clear', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto((process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220') + '/?shot=upgraded&live=1');
  const buttons = page.locator('.iw-shortcut');
  await expect(buttons).toHaveCount(6, { timeout: 45000 });
  await expect(page.locator('.iw-field-sky')).toBeVisible();
  await expect(page.locator('.iw-mission').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    const overlaps = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.iw-shortcut,.iw-hotbar,.iw-vitals,.iw-notes,.iw-prompt,.iw-hint'));
      return cards.flatMap((card, i) => {
        const a = card.getBoundingClientRect();
        return cards.slice(i + 1).filter(other => {
          const b = other.getBoundingClientRect();
          return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        }).map(other => [card.className, other.className]);
      });
    });
    expect(overlaps, String(width)).toEqual([]);
  }
  for (const [name, key, panel] of [
    ['Pack', 'Tab', 'inventory'], ['Craft', 'C', 'crafting'], ['Build', 'B', 'canoe_builder'],
    ['Map', 'M', 'map'], ['Quests', 'J', 'quest_log'], ['Notebook', 'K', 'notebook'],
  ]) {
    const button = page.getByRole('button', { name, exact: true });
    await expect(button.locator('kbd')).toHaveText(key);
    await button.locator('i svg').click();
    await expect(page.locator('.iw-panel-' + panel)).toBeVisible();
    await expect(buttons).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.iw-panel-' + panel)).toHaveCount(0);
    await expect(buttons).toHaveCount(6);
  }
  expect(errors).toEqual([]);
});
