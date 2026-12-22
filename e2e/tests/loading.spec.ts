/** A real delay and a failed entry module. The lake and the retry link must work without the game. */
import { expect, test } from '@playwright/test';

const base = (process.env.PORTAGE_URL ?? 'http://localhost:5220').replace(/\/$/, '') + '/';
const entry = /\/(?:src\/main\.ts|assets\/index-[\w-]+\.js)(?:\?.*)?$/;
test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(90_000);

test('the loading lake waits for real work and hands input to the compass desk after its first frame', async ({ page }) => {
  let resume!: () => void;
  const gate = new Promise<void>((resolve) => { resume = resolve; });
  await page.route(entry, async (route) => {
    await gate;
    await route.continue();
  });
  type Boot = Window & { steps: [string, number, boolean][] };
  await page.addInitScript(() => {
    const steps = (window as Boot).steps = [] as Boot['steps'];
    window.addEventListener('portage-boot', (event) => {
      const card = event.target as HTMLElement;
      steps.push([card.dataset.step!, Number(card.dataset.progress), document.getElementById('interface')!.inert]);
    }, true);
  });
  const loading = page.locator('#loading');
  try {
    await page.goto(base, { waitUntil: 'commit' });
    await expect(loading).toHaveAttribute('data-paint', '', { timeout: 15_000 });
    await expect(loading.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '22');
    await page.keyboard.press('Enter');
    await expect(page.locator('.iw-lobby-col')).toHaveCount(0);
  } finally {
    resume();
  }
  await loading.waitFor({ state: 'detached', timeout: 55_000 });
  await expect(page.locator('.iw-trip-compass')).toBeVisible();
  expect(await page.evaluate(() => (window as Boot).steps)).toEqual([
    ['code', 45, true], ['world', 72, true], ['interface', 84, true], ['frame', 95, true], ['ready', 100, false],
  ]);
  await page.keyboard.press('Enter');
  await expect(page.locator('.iw-panel-save_slots')).toBeVisible();
});

test('a broken bundle offers a working retry while the main menu is unavailable', async ({ page }) => {
  await page.route(entry, (route) => route.abort('failed'), { times: 1 });
  await page.goto(base);
  await expect(page.getByRole('alert')).toContainText('couldn’t start');
  await page.getByRole('link', { name: 'Try again' }).click();
  await expect(page.locator('.iw-trip-compass')).toBeVisible({ timeout: 55_000 });
  await expect(page.locator('#loading')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New Game', exact: true })).toBeEnabled();
});
