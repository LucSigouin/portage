import { expect, test } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';
import type { App } from '../../game/src/client/app.ts';
type Lake = Window & { portage: { session: Session; app: App } };
const url = new URL('quest-preview.html', process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220');
test.use({
  viewport: { width: 1366, height: 768 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(140_000);

test('arrive at named places and use all four instruments through the actual game controls', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(String(url));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Replay arrival')).toBeEnabled({ timeout: 60_000 });
  const f = page.frames()[1];
  const card = f.locator('.iw-arrival-card');
  const sheet = f.locator('.iw-work');
  const press = (key: string) => page.keyboard.press(key);
  const snap = async (name: string) => page.screenshot({ path: info.outputPath(name + '.png') });
  const play = async (name: string, job: string) => {
    await button(name).click();
    await expect(sheet).toHaveAttribute('data-job', job);
    await expect(sheet).toBeVisible();
    // Leave the staged panel. Re-enter it through Build or the real interaction key.
    await press('Escape');
    await expect(sheet).toHaveCount(0);
    if (job === 'radio' || job === 'patch') await f.locator('.iw-study-actions .iw-fit').click();
    else await press('f');
    await expect(sheet).toHaveAttribute('data-job', job);
    await snap(job);
  };
  await button('Replay arrival').click();
  await expect(card).toContainText('First Fire');
  await expect(card.locator('.iw-arrival-art svg')).toBeVisible();
  await expect(card).toHaveCSS('opacity', '1');
  await expect(card.locator('.iw-arrival-seal')).toBeVisible();
  await expect(card.locator('.iw-arrival-seal')).toHaveCSS('opacity', '1');
  await snap('first-fire');
  await expect(card).toHaveCount(0, { timeout: 12000 });
  await page.locator('select').selectOption({ label: 'The Fire Tower' });
  await expect(card).toContainText('The Fire Tower');
  await expect(card.locator('.iw-arrival-seal')).toBeVisible();
  await expect(card.locator('.iw-arrival-seal')).toHaveCSS('opacity', '1');
  await snap('tower');
  await play('Patch canoe', 'patch');
  await sheet.locator('.iw-work-spot').click();
  await press('Space');
  await sheet.getByRole('button', { name: 'Press bark' }).click();
  await expect(sheet).toHaveAttribute('data-ready', 'true');
  await press('Enter');
  await expect.poll(() => f.evaluate(() => (window as Lake).portage.session.game!.canoe.hullTier)).toBe(1);
  await play('Tune radio', 'radio');
  const dial = sheet.locator('.iw-work-art');
  const box = (await dial.boundingBox())!;
  // The dial on trip 3 settles near 60. Approach on the scale, then trim by key.
  await page.mouse.move(box.x + box.width * 0.48, box.y + box.height * 0.36);
  await page.mouse.down();
  await page.mouse.move(box.x + (box.width * 302) / 460, box.y + box.height * 0.37, { steps: 7 });
  await page.mouse.up();
  await press('ArrowRight');
  await expect(sheet).toContainText('Click, click, click');
  await snap('tuned');
  await sheet.getByRole('button', { name: 'Tune & fit radio' }).click();
  await expect.poll(() => f.evaluate(() => (window as Lake).portage.session.game!.canoe.attachments)).toContain('radio');
  await play('Take bearing', 'sight');
  const compass = (await dial.boundingBox())!;
  await page.mouse.click(compass.x + (compass.width * 186) / 460, compass.y + (compass.height * 54) / 196);
  await expect(sheet).toHaveAttribute('data-ready', 'true');
  await press('Enter');
  await expect.poll(() => f.evaluate(() => (window as Lake).portage.session.game!.keyItems.beacon_bearing)).toBe(1);
  await play('Raise cargo', 'winch');
  for (let n = 0; n < 3; n++) await sheet.locator('.iw-work-spot').click();
  for (let n = 0; n < 3; n++) await press('Space');
  await expect(sheet).toContainText('clear of the water');
  await page.waitForTimeout(300);
  await snap('raised');
  await sheet.getByRole('button', { name: 'Take cargo' }).click();
  await expect.poll(() => f.evaluate(() => (window as Lake).portage.session.game!.statistics.cachesHauled)).toBe(1);
  await button('Jar rewards').click();
  await expect(f.locator('.iw-journal')).toContainText('15% less energy');
  await expect(f.locator('.iw-journal')).toContainText('18 jars');
  await snap('jars');
  expect(errors).toEqual([]);
});
