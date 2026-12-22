import { expect, test } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const base = process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220';
type Lake = Window & { portage: { session: Session } };

test.use({
  viewport: { width: 1366, height: 768 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

test('review past arrivals, return to the same jar, then make a knife from a cargo plank', async ({ page }, info) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + '/?shot=play&live=1&seed=3');
  await page.waitForFunction(() => (window as Lake).portage?.session.game && !document.querySelector('#loading'), undefined, { timeout: 45_000 });
  const key = (s: string) => page.keyboard.press(s);
  const snap = async (name: string) => page.screenshot({ path: info.outputPath(name + '.jpg') });
  await page.evaluate(() => {
    const { session } = (window as Lake).portage;
    const game = session.game!;
    game.reachedPlaces = ['island:home_knoll', 'island:steeple_rock', 'landmark:steeple_rock:steeple'];
    game.bottlesFound = ['bottle_01'];
    game.tools = ['bailing_can'];
    game.canoe.cargo = [{ itemId: 'plank', count: 2 }];
    game.players[0].backpack = [{ itemId: 'stone', count: 2 }, { itemId: 'fiber', count: 2 }];
    session.handleIntent({ type: 'change_setting', setting: 'accessibility.arrivalCards', value: 'off' });
  });
  await key('k');
  const notebook = page.locator('.iw-nb-book');
  const open = (name: string) => notebook.getByRole('button', { name, exact: true }).click();
  await expect(notebook.locator('.iw-nb-recipe')).toContainText('1 × Plank');
  await snap('notebook');
  await open('Places');
  const card = notebook.locator('.iw-arrival-card');
  await expect(card).toContainText('The Bell');
  await expect(card.locator('.iw-arrival-art svg')).toBeVisible();
  await expect(notebook).not.toContainText('Whistle Rock');
  await expect(notebook.locator('[data-trip-reading]')).toHaveCount(0);
  await open('First Fire');
  await expect(card).toContainText('First Fire');
  await snap('arrivals');
  await page.setViewportSize({ width: 985, height: 545 });
  await open('Bell Dock');
  await expect(card).toContainText('A fly-in fishing outpost');
  await snap('small-card');
  await open('Notes');
  await expect(notebook.locator('[data-note=bottle_01]')).toBeVisible();
  await key('Escape');
  await key('c');
  const knife = page.locator('li.iw-entry').filter({ hasText: 'Stone knife' }).first();
  await expect(knife).toContainText('Plank 2/1');
  await snap('wood');
  await knife.getByRole('button', { name: 'Make', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as Lake).portage.session.game!.tools)).toContain('stone_knife');
  expect(await page.evaluate(() => (window as Lake).portage.session.game!.canoe.cargo.find(s => s.itemId === 'plank')?.count)).toBe(1);
  expect(errors).toEqual([]);
});

test('plays the recorded discovery cue once when the waiting banner reaches the screen', async ({ page }) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const w = window as any;
    w.discoveries = 0;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      if (!this.loop && this.buffer && Math.abs(this.buffer.duration - 1.34) < .03) w.discoveries++;
      return start.apply(this, args);
    };
  });
  await page.goto(base + '/?shot=inventory&live=1');
  await page.waitForFunction(() => (window as Lake).portage?.session.game && !document.querySelector('#loading'), undefined, { timeout: 45000 });
  const cue = page.waitForResponse(r => /discovery[^/]*\.mp3/.test(r.url()));
  await page.keyboard.press('Shift');
  expect((await cue).ok()).toBe(true);
  await page.evaluate(() => {
    const { app, session } = (window as any).portage;
    app.arrivals.clear();
    session.game.events.push({ type: 'place_reached', placeId: 'island:home_knoll' });
  });
  await page.waitForFunction(() => (window as any).portage.app.arrivals.pending === 1);
  const count = () => page.evaluate(() => (window as any).discoveries);
  expect(await count()).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.iw-arrival-card')).toBeVisible({ timeout: 15000 });
  expect(await count()).toBe(1);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(2100);
  expect(await count()).toBe(1);
  expect(errors).toEqual([]);
});
