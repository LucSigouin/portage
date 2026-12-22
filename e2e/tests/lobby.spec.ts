/**
 * Two menus in a real browser. The lake or Tom's keepsakes, a single WebGL context ready for play,
 * and Continue opens the most recent journey without a new film or a change to the saved canoe.
 *
 * Needs the dev server on http://localhost:5220, or PORTAGE_URL.
 */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { GameState } from '../../game/src/sim/index.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5220';
/** A real journey saved 47 minutes in, with a hull upgrade and attachments. */
const LIVE = readFileSync(new URL('../../game/tests/fixtures/lake-seed7-min047.json', import.meta.url), 'utf8');
const LAKE = '.iw-kettle-lake';
const DESK = '[data-kettle-desk]';
const SIZES: [number, number][] = [[1920, 1080], [1366, 768]];

test.use({
  viewport: { width: 1366, height: 768 },
  reducedMotion: 'no-preference',
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(90_000);

type LobbyWindow = typeof window & {
  contexts: unknown[];
  portage: {
    session: { slot: number | null; game: GameState | null; backdrop: GameState; settings: { audio: { master: number } } };
    worldView: { frameCount: number; showingLake: boolean; state: GameState; canoe: { attachmentsKey: string }; probe(): { drawingWidth: number } };
  };
};

/** Put journeys in storage before the game reads them. Count every 3D context the page makes. */
async function openLobby(page: Page, saves: string[]): Promise<string[]> {
  const problems: string[] = [];
  page.on('console', (message) => {
    if ((message.type() === 'error' || message.type() === 'warning') && !message.text().includes('GL Driver Message')) problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  await page.addInitScript((slots) => {
    slots.forEach((text, slot) => {
      const key = `portage.save.${slot}`;
      if (localStorage.getItem(key) === null) localStorage.setItem(key, text);
    });
    const made: unknown[] = [];
    (window as LobbyWindow).contexts = made;
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      const context = (original as (...parts: unknown[]) => unknown).call(this, type, ...rest);
      if (context && /webgl/.test(type) && !made.includes(context)) made.push(context);
      return context;
    } as typeof original;
  }, saves);
  await page.goto(BASE);
  await page.waitForFunction(() => (window as LobbyWindow).portage?.worldView?.probe().drawingWidth > 0);
  await page.evaluate(() => document.fonts.ready);
  const title = page.getByRole('heading', { name: 'Portage', exact: true });
  await expect(title).toBeVisible();
  await expect(title).toHaveAccessibleDescription('Tom hasn’t come home. Follow the jars he left at each camp.');
  await expect(page.locator('.iw-lobby canvas, [class*="preview"], [class*="pv-"]')).toHaveCount(0);
  expect(await page.evaluate(() => (window as LobbyWindow).contexts.length)).toBe(1);
  return problems;
}

const frameCount = (page: Page) => page.evaluate(() => (window as LobbyWindow).portage.worldView.frameCount);

async function expectPlaying(page: Page): Promise<void> {
  await expect(page.locator(LAKE)).toBeVisible();
  await expect(page.locator(LAKE + ' video')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Animated scenery' })).toBeChecked();
  const first = await frameCount(page);
  await expect.poll(() => frameCount(page)).toBeGreaterThan(first + 1);
}

async function expectStill(page: Page): Promise<void> {
  await expect(page.locator(LAKE)).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Animated scenery' })).not.toBeChecked();
  await page.waitForTimeout(200);
  const first = await frameCount(page);
  await page.waitForTimeout(300);
  expect(await frameCount(page)).toBe(first);
}

/** The art covers the viewport. Menu labels fit and every action is reachable at its centre. */
async function checkMenu(page: Page): Promise<void> {
  const size = page.viewportSize()!;
  const desk = await page.locator(DESK).count();
  for (const layer of desk ? [DESK] : [LAKE, '#world canvas']) {
    const art = page.locator(layer);
    expect(await art.boundingBox()).toEqual({ x: 0, y: 0, ...size });
  }
  await expect(page.getByRole('button', { name: 'Feedback' }).locator('.iw-n')).toHaveText('A bug, an idea, anything');
  const issues = await page.locator('.iw-lobby-col').evaluate((menu) => {
    const issues: string[] = [];
    const controls = [...menu.querySelectorAll<HTMLElement>('button, input, h1')].filter(node => !node.closest('dialog'));
    for (const [index, control] of controls.entries()) {
      const name = control.getAttribute('aria-label') ?? control.innerText;
      const box = control.getBoundingClientRect();
      if (!box.width || !box.height || box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) issues.push(name);
      if (control.matches('button:enabled, input:enabled')) {
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        if (!control.contains(hit) && hit?.closest('label')?.control !== control) issues.push(`covered: ${name}`);
      }
      const range = document.createRange();
      range.selectNodeContents(control);
      for (const line of range.getClientRects()) {
        if (line.left < 0 || line.top < 0 || line.right > innerWidth || line.bottom > innerHeight) issues.push(`clipped: ${name}`);
      }
      for (const other of controls.slice(index + 1)) {
        // Rotated paper corners can share a bounding box. Check the actual hit targets above.
        if (control.hasAttribute('data-keepsake') && other.hasAttribute('data-keepsake')) continue;
        const b = other.getBoundingClientRect();
        if (b.left < box.right && b.right > box.left && b.top < box.bottom && b.bottom > box.top) {
          issues.push(`${name} overlaps ${other.getAttribute('aria-label') ?? other.innerText}`);
        }
      }
    }
    return issues;
  });
  expect(issues).toEqual([]);
}

const saved = (page: Page) => page.evaluate(() => Object.keys(localStorage)
  .filter(key => key.startsWith('portage.save.')).sort().map(key => localStorage.getItem(key)));

/** The fullest canoe there is, as a save: the long hull, everything built, the sail up, the lantern lit. */
const fullestSave = (page: Page): Promise<string> => page.evaluate(async () => {
  const sim = await import('/src/sim/index.ts' as string);
  const store = await import('/src/save/index.ts' as string);
  const data = await import('/src/data/index.ts' as string);
  const state = sim.createGame(7);
  state.flags.wren_heard = true;
  Object.assign(state.canoe, { finish: 'bell', hullTier: 3, attachments: [...data.ATTACHMENT_IDS], sailRaised: true, lanternLit: true, rainProgress: 0.5 });
  return store.serialize(state, Date.now());
});

async function expectDesk(page: Page): Promise<void> {
  const desk = page.locator(DESK);
  await expect(desk).toBeVisible();
  await expect(page.locator(LAKE)).toHaveCount(0);
  await expect(desk.locator('video, [data-kettle-switch="motion"]')).toHaveCount(0);
  const compass = desk.locator('img.iw-trip-compass');
  await expect(compass).toBeVisible();
  await compass.evaluate((image: HTMLImageElement) => image.decode());
}

async function inspectKeepsakes(page: Page, keyboard: boolean): Promise<void> {
  const desk = page.locator(DESK);
  const print = desk.locator('button[data-keepsake="photo"] img');
  await expect(print).toBeVisible();
  await expect(print).toHaveAttribute('src', /\/trip\/red-canoe\.jpg$/);
  await print.evaluate((image: HTMLImageElement) => image.decode());
  const thumbnail = await print.boundingBox();
  const dialog = page.locator('dialog.iw-keepsake[open]');
  await expect(dialog).toHaveCount(0);
  for (const item of ['trip', 'photo']) {
    const button = desk.locator(`button[data-keepsake="${item}"]`);
    if (keyboard) await button.press(item === 'trip' ? 'Enter' : 'Space');
    else await button.click();
    await expect(dialog).toBeVisible();
    if (item === 'trip') {
      await expect(dialog.locator('[data-trip-reading="trip_plan"]')).toBeVisible();
      await expect(dialog).toContainText('setup run');
      await expect(dialog).toContainText('use a bucket');
    } else {
      const photo = dialog.locator('img');
      await expect(photo).toBeVisible();
      await photo.evaluate((image: HTMLImageElement) => image.decode());
      expect(await photo.getAttribute('src')).toBe(await print.getAttribute('src'));
      expect((await photo.boundingBox())!.width).toBeGreaterThan(thumbnail!.width);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(button).toBeFocused();
  }
}

for (const [width, height] of SIZES) {
  test(`the compass desk opens both keepsakes before the first journey (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const problems = await openLobby(page, []);
    await expectDesk(page);
    await checkMenu(page);
    await inspectKeepsakes(page, width === 1366);
    expect(await saved(page)).toEqual([]);
    expect(problems).toEqual([]);
  });

  test(`the lake and Continue show the latest canoe (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const saves = [LIVE];
    if (width === 1366) {
      // A newer slot beats the first slot. Make it with the game's own serializer.
      await page.goto(BASE);
      saves.push(await fullestSave(page));
    }
    const latest = saves.length - 1;
    const { hullTier, attachments, lanternLit, sailRaised } = (JSON.parse(saves[latest]!) as { state: GameState }).state.canoe;
    expect(hullTier).toBeGreaterThan(1);
    expect(attachments.length).toBeGreaterThan(0);

    const problems = await openLobby(page, saves);
    await expectPlaying(page);
    const finish = JSON.parse(saves[latest]!).state.canoe.finish ?? 'pines';
    const drawn = await page.evaluate(() => {
      const world = (window as LobbyWindow).portage.worldView;
      return { active: world.showingLake, key: world.canoe.attachmentsKey, canoe: world.state.canoe };
    });
    expect(drawn.active).toBe(true);
    expect(drawn.key).toBe([hullTier, finish, attachments.join(',')].join(':'));
    expect(drawn.canoe).toMatchObject({ hullTier, attachments, lanternLit, sailRaised });
    const canoe = await page.evaluate(() => (window as LobbyWindow).portage.session.backdrop.canoe);
    expect(canoe).toMatchObject({ hullTier, attachments, lanternLit, sailRaised });
    await checkMenu(page);
    const sound = page.getByRole('switch', { name: 'Game sound' });
    const volume = () => page.evaluate(() => (window as LobbyWindow).portage.session.settings.audio.master);
    const initial = await volume();
    expect(initial).toBeGreaterThan(0);
    await sound.click();
    await expect.poll(volume).toBe(0);
    await sound.press('Space');
    await expect.poll(volume).toBe(initial);
    const resume = page.getByRole('button', { name: 'Continue' });
    await expect(resume).toBeEnabled();
    await expect(resume.locator('.iw-n')).toContainText(`Slot ${latest + 1}: day `);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.locator('.iw-panel-settings')).toBeVisible();
    await expect(page.locator('.iw-lobby')).toHaveJSProperty('inert', true);
    await expect(page.locator('dialog.iw-keepsake[open]')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.iw-panel-settings')).toHaveCount(0);
    await expect(page.locator('.iw-lobby')).toHaveJSProperty('inert', false);
    expect(await saved(page)).toEqual(saves);

    await resume.click();
    await expect(page.locator('.iw-lobby')).toBeHidden();
    await expect(page.locator('.iw-cinema')).toHaveCount(0);
    const continued = await page.evaluate(() => {
      const { session } = (window as LobbyWindow).portage;
      const { hullTier, attachments, lanternLit, sailRaised } = session.game!.canoe;
      return { slot: session.slot, finish: session.game!.canoe.finish ?? 'pines', hullTier, attachments, lanternLit, sailRaised, contexts: (window as LobbyWindow).contexts.length };
    });
    expect(continued).toEqual({ slot: latest, finish, hullTier, attachments, lanternLit, sailRaised, contexts: 1 });
    expect(problems).toEqual([]);
  });
}

for (const [reason, saves] of [['No saved game yet', []], ['This save cannot be read.', ['not a save at all {"version":4']]] as const) {
  test(`${reason} New Game is the first action and the slot stays untouched`, async ({ page }) => {
    const problems = await openLobby(page, [...saves]);
    await expectDesk(page);
    await checkMenu(page);
    const status = page.getByRole('button', { name: 'Continue' });
    await expect(status).toBeDisabled();
    await expect(status.locator('.iw-n')).toHaveText(reason);
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('button', { name: 'New Game' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.iw-panel-save_slots')).toBeVisible();
    expect(await saved(page)).toEqual(saves);
    expect(problems).toEqual([]);
  });
}

test('saving returns to the lake and deleting the last slot restores the compass', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await openLobby(page, [LIVE]);
  const motion = page.getByRole('switch', { name: 'Animated scenery' });
  await expectStill(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.iw-lobby')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Save and quit to the lobby/ }).click();
  await page.getByRole('button', { name: 'Save and quit', exact: true }).click();
  await expectStill(page);
  await page.getByRole('button', { name: 'New Game', exact: true }).click();
  await page.locator('.iw-panel-save_slots').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expectDesk(page);
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await expect(motion).toHaveCount(0);
  expect(await saved(page)).toEqual([]);
  expect(problems).toEqual([]);
});

test('reduced motion holds the lake until asked, and mute restores the chosen volume', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await openLobby(page, [LIVE]);
  const motion = page.getByRole('switch', { name: 'Animated scenery' });
  const sound = page.getByRole('switch', { name: 'Game sound' });
  await expect(motion).not.toBeChecked();
  await expectStill(page);
  await motion.focus();
  await page.keyboard.press('Enter');
  await expectPlaying(page);
  await page.keyboard.press('Space');
  await expectStill(page);
  await page.keyboard.press('ArrowLeft');
  await expect(sound).toBeFocused();

  await page.getByRole('button', { name: 'Settings' }).click();
  const master = page.locator('[data-setting="audio.master"]');
  await master.fill('0.35');
  await expect(page.locator('.iw-row', { hasText: 'Master volume' }).locator('output')).toHaveText('35%');
  await master.press('Escape');
  // The panel closes on the next draw. The lobby cannot take focus while it is covered.
  await expect(page.locator('.iw-panel-settings')).toHaveCount(0);
  await expect(page.locator('.iw-lobby')).toHaveJSProperty('inert', false);
  await sound.focus();
  await expect(sound).toBeFocused();
  const volume = () => page.evaluate(() => (window as LobbyWindow).portage.session.settings.audio.master);
  await expect.poll(volume).toBe(0.35);
  await page.keyboard.press('Space');
  await expect.poll(volume).toBe(0);
  await page.keyboard.press('Enter');
  await expect.poll(volume).toBe(0.35);
  await expectStill(page);
  expect(problems).toEqual([]);
});
