import { expect, test } from '@playwright/test';

const base = process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220';
const print = /\/last-light(?:-[^/]+)?\.(?:mp4|webm)(?:\?.*)?$/;
test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(90_000);

test('Last Light replays from the ending, keeps its own captions and gives the card back', async ({ page }) => {
  const errors: string[] = [], media: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', r => { if (r.resourceType() === 'media' && print.test(r.url())) media.push(r.url()); });
  await page.goto(base + '/?shot=ending');
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 45_000 });
  const replay = page.getByRole('button', { name: 'Watch Last Light' });
  await expect(replay).toBeVisible();
  expect(media).toEqual([]);
  await replay.click();
  const film = page.getByRole('dialog', { name: /Last Light/ });
  await expect(film).toBeVisible();
  const movie = film.locator('video.fl-print');
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15000 }).toBeGreaterThan(.1);
  await page.keyboard.press('Space');
  await expect.poll(() => movie.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  expect(media.length).toBeGreaterThan(0);
  const seek = (sec: number) => film.locator('.fl-seek').evaluate((range: HTMLInputElement, time) => {
    range.value = String(time);
    range.dispatchEvent(new Event('input', { bubbles: true }));
  }, sec);
  for (const [time, words] of [[5, 'couldn’t make it'], [10, 'last voicemail'], [24, 'losing dad'],
    [36, 'dad’s old canoe'], [41, 'How did you'], [45, 'big bro'], [60, 'good idea']] as const) {
    await seek(time);
    await expect(film.locator('.fl-caption')).toContainText(words);
    await expect(film).not.toContainText(/August|five days|5 days/i);
  }
  await page.keyboard.press('c');
  await expect(film.locator('.fl-caption')).toBeHidden();
  await seek(67);
  await page.keyboard.press('Space');
  await expect(film).toHaveCount(0, { timeout: 12000 });
  await expect(replay).toBeVisible();
  await expect(page.getByRole('button', { name: 'Listen to the ending' })).toBeVisible();
  await replay.click();
  await page.keyboard.press('Escape');
  await expect(film).toHaveCount(0);
  await expect(replay).toBeVisible();
  expect(errors).toEqual([]);
});

test('the credits remain reachable if neither ending format loads', async ({ page }) => {
  const requested = new Set<string>();
  await page.route(print, route => {
    if (route.request().resourceType() !== 'media') return route.continue();
    requested.add(route.request().url().split('?')[0].split('.').pop()!);
    return route.abort('failed');
  });
  await page.goto(base);
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 45_000 });
  await page.getByRole('button', { name: 'Credits', exact: true }).click();
  const replay = page.getByRole('button', { name: 'Watch Last Light' });
  await replay.click();
  await expect(page.locator('.fl-gate')).toContainText('couldn’t load', { timeout: 15000 });
  expect([...requested].sort()).toEqual(['mp4', 'webm']);
  await page.getByRole('button', { name: 'Back to credits' }).click();
  await expect(replay).toBeVisible();
  await expect(page.getByRole('button', { name: 'Watch First Light' })).toBeVisible();
});
