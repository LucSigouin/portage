/** The spoken trip plan uses the real MP3 and real in-game controls in a sandboxed save slot. */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
type Lake = Window & { portage: { session: Session }; tom?: HTMLMediaElement };

test.use({
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

async function land(page: Page) {
  test.setTimeout(65000);
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes('/lore/')) (window as Lake).tom = this;
      return play.call(this);
    };
  });
  await page.goto(BASE + '/?shot=island&live=1&seed=3');
  await page.waitForFunction(() => (window as Lake).portage?.session.game && !document.querySelector('#loading'), undefined, { timeout: 35000 });
  await page.evaluate(() => {
    const session = (window as Lake).portage.session;
    session.newGame(0, 'voyageur');
    session.frozen = false;
  });
  await expect(page.locator('.iw-trip-card')).toBeVisible();
  expect(await page.evaluate(() => {
    const session = (window as Lake).portage.session;
    return [session.paused, session.game?.players[0]?.mode, session.panels.stack.length];
  })).toEqual([false, 'foot', 0]);
}

const paused = (page: Page) => page.evaluate(() => (window as Lake).tom?.paused);
const ink = (page: Page) => page.evaluate(() => CSS.highlights?.get('iw-trip-ink')?.values().next().value?.toString());

test('Tom follows the same page from the loose sheet into K and stops on other pages, mute and close', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const requests: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/lore/')) requests.push(request.url()); });
  await land(page);
  const fold = page.locator('.iw-trip-fold');
  const listen = page.locator('[data-trip-reading]');
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('[data-note="trip_plan"] p')).toHaveCount(2);
  await expect(page.locator('[data-note="trip_plan"] p').last()).toContainText('use a bucket');
  expect(requests).toHaveLength(0);

  await listen.click();
  await expect.poll(() => page.evaluate(() => (window as Lake).tom?.currentTime)).toBeGreaterThan(0.25);
  expect(await ink(page)).toBeUndefined();
  await page.keyboard.press('k');
  await expect(page.locator('.iw-trip-book')).toBeVisible();
  await expect(listen).toHaveAccessibleName('Pause Tom’s reading');
  expect(await paused(page)).toBe(false);
  await listen.focus();
  await page.keyboard.press('Space');
  await expect.poll(() => paused(page)).toBe(true);
  const at = await page.evaluate(() => (window as Lake).tom!.currentTime);
  await expect(listen).toHaveAccessibleName('Resume Tom’s reading');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window as Lake).tom!.currentTime)).toBeGreaterThan(at);
  await page.evaluate(() => {
    const levels = (window as Lake).portage.session.settings.audio;
    levels.master = 0.5;
    levels.effects = 0.5;
    (window as Lake).tom!.currentTime = 8.9;
  });
  expect(await ink(page)).toBeUndefined();
  await expect.poll(() => page.evaluate(() => (window as Lake).tom!.volume)).toBe(0.25);
  await page.evaluate(() => { (window as Lake).portage.session.settings.audio.effects = 0; });
  await expect(listen).toBeDisabled();
  expect(await paused(page)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(listen).toHaveCount(0);
  await page.evaluate(() => {
    const session = (window as Lake).portage.session;
    session.settings.audio.effects = 0.75;
    session.game!.bottlesFound.push('bottle_01');
  });
  await page.keyboard.press('k');
  await expect(page.locator('[data-note="bottle_01"]')).toBeVisible();
  await page.locator('[data-note-row="trip_plan"] button').click();
  await listen.click();
  await expect.poll(() => paused(page)).toBe(false);
  await page.locator('[data-turn="later"]').click();
  await expect.poll(() => paused(page)).toBe(true);
  expect(await ink(page)).toBeUndefined();
  await page.locator('[data-turn="earlier"]').click();
  await listen.click();
  await page.keyboard.press('Escape');
  await expect.poll(() => paused(page)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('the short landscape screen', () => {
  test.use({ hasTouch: true, viewport: { width: 654, height: 313 } });

  test('leaves the shore usable at every UI scale, follows the reading and goes quiet when hidden or walking', async ({ page }) => {
    await land(page);
    const fold = page.locator('.iw-trip-fold');
    const listen = page.locator('[data-trip-reading]');
    for (const scale of [0.75, 1, 1.5]) {
      await page.evaluate((value) => { (window as Lake).portage.session.settings.accessibility.uiScale = value; }, scale);
      await page.waitForFunction((value) => Number(document.documentElement.style.getPropertyValue('--iw-scale')) === value, scale);
      for (const expanded of [true, false]) {
        await fold.tap();
        await expect(fold).toHaveAttribute('aria-expanded', String(expanded));
        const issues = await page.evaluate(() => {
          const card = document.querySelector('.iw-trip-card')!;
          const box = card.getBoundingClientRect();
          const problems = [];
          if (box.left < innerWidth * 0.6 || box.right > innerWidth || box.bottom > innerHeight) problems.push('shore');
          for (const el of document.querySelectorAll('.iw-first-camp,.iw-shore-actions,.iw-prompt,.iw-notes,.iw-vitals,.iw-hotbar')) {
            const b = el.getBoundingClientRect();
            if (b.right > box.left && b.left < box.right && b.top < box.bottom && b.bottom > box.top) problems.push(el.className);
          }
          for (const el of card.querySelectorAll('button')) {
            const b = el.getBoundingClientRect();
            if (b.width < 44 || b.height < 44 || b.right > box.right || b.bottom > box.bottom) problems.push(el.className);
          }
          for (const el of document.querySelectorAll('.iw-shore-actions button')) {
            const b = el.getBoundingClientRect();
            if (b.width < 44 || b.height < 44 || b.left < 0 || b.right > innerWidth || b.bottom > innerHeight) problems.push(el.className);
          }
          return problems;
        });
        expect(issues).toEqual([]);
      }
    }
    await listen.tap();
    await expect.poll(() => page.evaluate(() => (window as Lake).tom?.currentTime)).toBeGreaterThan(0.25);
    expect(await ink(page)).toBeUndefined();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => paused(page)).toBe(true);
    await page.evaluate(() => {
      Reflect.deleteProperty(document, 'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(listen).toHaveAccessibleName('Resume Tom’s reading');
    expect(await ink(page)).toBeUndefined();
    await listen.tap();
    await expect.poll(() => paused(page)).toBe(false);
    await page.keyboard.down('w');
    await expect(page.locator('.iw-trip-card')).toHaveCount(0);
    await page.keyboard.up('w');
    await expect.poll(() => paused(page)).toBe(true);
    await page.keyboard.press('k');
    await listen.tap();
    await expect.poll(() => paused(page)).toBe(false);
    await page.evaluate(() => { (window as Lake).tom!.currentTime = 22.1; });
    expect(await ink(page)).toBeUndefined();
    await page.evaluate(() => {
      const voice = (window as Lake).tom!;
      voice.currentTime = voice.duration - 0.2;
    });
    await expect(listen).toHaveAccessibleName('Hear Tom read the trip plan again');
    await listen.tap();
    await expect.poll(() => page.evaluate(() => (window as Lake).tom!.currentTime)).toBeLessThan(3);
    await page.getByRole('button', { name: 'Close', exact: true }).tap();
    await expect.poll(() => paused(page)).toBe(true);
    expect(await ink(page)).toBeUndefined();
  });
});

async function pickUpFirstJar(page: Page) {
  await page.evaluate(async () => {
    const { newGame, standOn, teleportToNode } = await import('/tests/support.ts' as string);
    const game = newGame();
    standOn(game, 'home_knoll');
    teleportToNode(game, 'home_knoll.bottle');
    (window as Lake).portage.session.adoptGame(game);
  });
  await page.keyboard.press('f');
}

test('picking up a jar starts Tom, who keeps reading after the card closes', async ({ page }) => {
  await land(page);
  await pickUpFirstJar(page);
  const listen = page.locator('[data-trip-reading="bottle_01"]');
  await expect(listen).toHaveAccessibleName('Pause narration');
  const progress = () => page.evaluate(() => {
    const media = (window as Lake).tom;
    return media && !media.paused && media.currentSrc.endsWith('/bottle_01.mp3') ? media.currentTime : 0;
  });
  await expect.poll(progress).toBeGreaterThan(0.1);
  const levels = await page.evaluate(() => (window as Lake).portage.session.settings.audio);
  expect(await page.evaluate(() => (window as Lake).tom!.volume)).toBeCloseTo(levels.master * levels.effects, 6);
  await page.keyboard.press('Escape');
  await expect(listen).toHaveCount(0);
  const at = await progress();
  await expect.poll(progress).toBeGreaterThan(at + 0.25);
  await page.keyboard.press('k');
  await expect(listen).toHaveAccessibleName('Pause narration');
  await listen.click();
  await expect.poll(() => paused(page)).toBe(true);
  await listen.click();
  await page.keyboard.press('Escape');
  await expect(listen).toHaveCount(0);
  await page.evaluate(() => {
    (window as Lake).portage.session.game!.events.push({ type: 'quest_started', questId: 'first_haul' });
  });
  const resumed = await progress();
  await expect.poll(progress).toBeGreaterThan(resumed + 0.25);
  // Let the single track run across the break into the brother's reply before the queued quest starts.
  await page.evaluate(() => {
    const media = (window as Lake).tom!;
    media.currentTime = media.duration - 5;
  });
  await expect.poll(() => page.evaluate(() => {
    const media = (window as Lake).tom!;
    return media.currentSrc.endsWith('/bottle_01.mp3') && !media.paused && media.duration - media.currentTime < 3;
  })).toBe(true);
  await page.evaluate(() => {
    const media = (window as Lake).tom!;
    media.currentTime = media.duration - 0.2;
  });
  await expect.poll(() => page.evaluate(() => (window as Lake).tom!.currentSrc)).toMatch(/quest_first_haul\.mp3$/);
});

test('closing the jar with the button starts the reading if the browser required a gesture', async ({ page }) => {
  await land(page);
  await page.evaluate(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.endsWith('/bottle_01.mp3')) {
        HTMLMediaElement.prototype.play = play;
        return Promise.reject(new DOMException('Needs a gesture', 'NotAllowedError'));
      }
      return play.call(this);
    };
  });
  await pickUpFirstJar(page);
  const listen = page.locator('[data-trip-reading="bottle_01"]');
  await expect(listen).toHaveText('Try again');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(listen).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const media = (window as Lake).tom;
    return media && media.currentSrc.endsWith('/bottle_01.mp3') && !media.paused && media.currentTime > .25;
  })).toBe(true);
  await page.keyboard.press('k');
  await expect(listen).toHaveAccessibleName('Pause narration');
});

test('a jar keeps its place into the book and each loose page plays its own recording', async ({ page }, info) => {
  const requests: string[] = [];
  page.on('request', request => { if (request.url().includes('/lore/')) requests.push(request.url()); });
  await land(page);
  await page.evaluate(() => {
    const session = (window as Lake).portage.session;
    session.tripPlan = false;
    const game = session.game!;
    game.bottlesFound.push('bottle_01', 'bottle_15');
    game.flags.pilot_log = game.flags.pilot_tin = true;
    game.keyItems.dads_tin = 1;
    session.showNote('bottle_01');
  });
  const listen = page.locator('.iw-panel-notebook [data-trip-reading]');
  await expect(listen).toHaveAttribute('data-trip-reading', 'bottle_01');
  expect(requests).toHaveLength(0);
  await listen.click();
  const playing = async (id: string) => {
    await expect.poll(() => page.evaluate(() => {
      const voice = (window as Lake).tom;
      return voice && !voice.paused && voice.currentTime > .1 && voice.currentSrc.split('/').pop();
    })).toBe(id + '.mp3');
  };
  await playing('bottle_01');
  await expect(page.locator('.iw-nb-reaction')).toContainText('I thought that was just Dad.');
  const body = page.locator('.iw-nb-card .iw-nb-body');
  await body.evaluate(node => node.scrollTop = node.scrollHeight);
  const pos = await body.evaluate(node => node.scrollTop);
  await page.evaluate(() => { (window as Lake).tom!.currentTime = 7.8; });
  await expect.poll(() => page.evaluate(() => (window as Lake).tom!.currentTime)).toBeGreaterThan(8);
  expect(await body.evaluate(node => node.scrollTop)).toBe(pos);
  await expect(page.locator('[data-reading-active]')).toHaveCount(0);
  expect(await ink(page)).toBeUndefined();
  await page.screenshot({ path: info.outputPath('jar.png') });
  await page.getByRole('button', { name: /^Notebook/ }).click();
  await expect(page.locator('.iw-nb-book')).toBeVisible();
  expect(await paused(page)).toBe(false);
  expect(await page.evaluate(() => (window as Lake).tom!.currentTime)).toBeGreaterThan(7.8);
  for (const id of ['bottle_15', 'pilot_log', 'pilot_tin', 'dads_line']) {
    await page.locator('[data-note-row="' + id + '"] button').click();
    await expect.poll(() => paused(page)).toBe(true);
    expect(await ink(page)).toBeUndefined();
    await expect(listen).toHaveAttribute('data-trip-reading', id);
    await listen.click();
    await playing(id);
    expect(await ink(page)).toBeUndefined();
  }
  await page.screenshot({ path: info.outputPath('book.png') });
  await page.keyboard.press('Escape');
  await expect.poll(() => paused(page)).toBe(true);
});

test('a missing file leaves the page readable and can be retried', async ({ page }) => {
  await land(page);
  await page.route('**/lore/trip_plan.mp3', route => route.fulfill({ status: 404 }));
  const button = page.locator('[data-trip-reading]');
  await button.click();
  await expect(button).toHaveText('Try again');
  await expect(page.locator('[data-note="trip_plan"]')).toContainText('setup run');
  await page.unroute('**/lore/trip_plan.mp3');
  await button.click();
  await expect.poll(() => page.evaluate(() => (window as Lake).tom?.currentTime)).toBeGreaterThan(.1);
});

test('the quest log switches between local readings without overlapping audio', async ({ page }, info) => {
  await land(page);
  await page.evaluate(() => {
    const session = (window as Lake).portage.session;
    session.tripPlan = false;
    session.game!.quests.first_haul.status = 'active';
  });
  await page.keyboard.press('j');
  const choices = page.locator('.iw-journal [data-trip-reading]');
  await expect(choices.nth(1)).toBeVisible();
  await choices.first().click();
  await expect.poll(() => page.evaluate(() => (window as Lake).tom?.currentTime)).toBeGreaterThan(.1);
  const first = await page.evaluateHandle(() => (window as Lake).tom!);
  await choices.nth(1).click();
  await expect(choices.first()).toHaveAttribute('data-state', 'start');
  await expect(choices.nth(1)).toHaveAttribute('data-state', 'playing');
  const id = await choices.nth(1).getAttribute('data-trip-reading');
  await expect.poll(() => first.evaluate(media => media.currentSrc.split('/').pop())).toBe(id + '.mp3');
  await page.screenshot({ path: info.outputPath('quests.png') });
  await page.keyboard.press('Escape');
  await expect.poll(() => paused(page)).toBe(true);
});

test('new quests play their own recording on completion and on accepting an NPC offer', async ({ page }) => {
  await land(page);
  // A real interaction unlocks audio. No Listen button is needed.
  await page.locator('.iw-trip-fold').click();
  expect(await paused(page)).toBeUndefined();
  await page.evaluate(async () => {
    const { newGame, standOn } = await import('/tests/support.ts' as string);
    const game = newGame();
    standOn(game, 'home_knoll');
    (window as Lake).portage.session.adoptGame(game);
  });
  const playing = () => page.evaluate(() => {
    const media = (window as Lake).tom;
    return media && !media.paused && media.currentTime > 0 ? media.currentSrc.split('/').pop() : null;
  });
  await expect.poll(playing).toBe('quest_first_haul.mp3');
  await page.keyboard.press('j');
  const listen = page.locator('[data-trip-reading="quest_first_haul"]');
  await expect(listen).toHaveAttribute('data-state', 'playing');
  await listen.click();
  await expect.poll(() => paused(page)).toBe(true);
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const { standOn } = await import('/tests/support.ts' as string);
    const { NPCS, ISLANDS_BY_ID, spotPosition } = await import('/src/data/index.ts' as string);
    const { dispatch } = await import('/src/sim/index.ts' as string);
    const game = (window as Lake).portage.session.game!;
    standOn(game, 'orchard_hill');
    game.flags.odile_gave_welcome = true;
    const spot = spotPosition(ISLANDS_BY_ID.orchard_hill, NPCS.odile.spot);
    Object.assign(game.players[0].position, { x: spot.x, z: spot.z + 1 });
    if (!dispatch(game, { type: 'talk', npcId: 'odile' }).ok) throw Error('Could not reach Odile');
  });
  await page.getByText('Can I help with the apples?').click();
  await expect(page.getByText('Six apples. Done.')).toBeVisible();
  // Every page of a talk speaks for itself (feedback 65), and the quest it began waits behind it.
  await expect.poll(playing).toBe('odile_windfall_offer.mp3');
  await page.getByText('Six apples. Done.').click();
  await expect.poll(playing).toBe('odile_hub.mp3');
  await expect(page.locator('.iw-voice')).toContainText('+1 next');
  await page.keyboard.press('Escape');
  await expect.poll(playing).toBe('quest_odile_windfall.mp3');
  await expect(page.locator('.iw-panel-dialogue')).toHaveCount(0);
  expect(await playing()).toBe('quest_odile_windfall.mp3');
  await page.evaluate(() => { (window as Lake).portage.session.settings.audio.effects = 0; });
  await expect.poll(() => paused(page)).toBe(true);
});
