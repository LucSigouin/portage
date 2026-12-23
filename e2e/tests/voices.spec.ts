/**
 * Everything read out loud, on the real page with the real recordings, muted at the browser (feedback 65 and 66):
 * a talk speaks as it opens and as it moves on, a crewmate's jar and talk are heard here too, and the card at the top
 * right pauses and mutes for this player alone, with no menu opened.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5220';
const SHOTS = process.env.PORTAGE_SHOTS ?? '';
type Lake = Window & { portage: { session: Session }; tom?: HTMLMediaElement; asked: string[]; finished: string[] };

test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] } });
test.setTimeout(90_000);

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    (window as unknown as Lake).asked = [];
    (window as unknown as Lake).finished = [];
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes('/lore/')) {
        const lake = window as unknown as Lake;
        if (lake.tom !== this) {
          this.addEventListener('ended', () => lake.finished.push(this.src.split('/').at(-1)!), true);
          lake.tom = this;
        }
        lake.asked.push(this.src.split('/').at(-1)!.replace('.mp3', ''));
      }
      return play.call(this);
    };
  });
  await page.goto(`${BASE}/?${query}`);
  await page.waitForFunction(() => (window as unknown as Lake).portage?.session.game && !document.querySelector('#loading'), undefined, { timeout: 45_000 });
  await page.mouse.click(640, 300);
  return errors;
}
const asked = (page: Page) => page.evaluate(() => (window as unknown as Lake).asked);
const voice = (page: Page) => page.evaluate(() => { const { tom } = window as unknown as Lake; return tom ? { paused: tom.paused, muted: tom.muted, volume: tom.volume, time: tom.currentTime } : null; });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

test('a talk speaks by itself, moves on with the answers, and stops when the player leaves', async ({ page }) => {
  const errors = await open(page, 'shot=dialogue&live=1');
  const card = page.locator('.iw-voice');
  // The staged talk was open before the page was: close it and talk again.
  await page.evaluate(() => {
    const { session } = (window as unknown as Lake).portage;
    const npcId = session.game!.players[0]!.dialogue!.npcId;
    session.handleIntent({ type: 'close_panel' });
    session.dispatch({ type: 'talk', npcId });
  });
  await expect(card).toBeVisible();
  await expect.poll(async () => (await voice(page))?.time ?? 0).toBeGreaterThan(0.2);
  const first = (await asked(page)).at(-1)!;
  const speaker = await page.locator('.iw-panel-dialogue h2').textContent();
  await expect(card.locator('b')).toHaveText(speaker!);
  await expect(page.locator('.iw-panel-dialogue [data-trip-reading]')).toHaveAccessibleName(/^Pause/);
  await shot(page, 'voice-talk');
  // The player's recording plays in full before Odile's next page.
  const moved = await page.evaluate(() => {
    const { session } = (window as unknown as Lake).portage;
    const before = session.game!.players[0]!.dialogue!.nodeId;
    session.dispatch({ type: 'choose_dialogue_option', optionIndex: 0 });
    return session.game!.players[0]!.dialogue?.nodeId !== before;
  });
  expect(moved).toBe(true);
  expect(first).toBe('odile_meet');
  await expect.poll(async () => (await asked(page)).slice(-2), { timeout: 15_000 })
    .toEqual(['reply_odile_meet_1', 'odile_welcome']);
  expect(await page.evaluate(() => (window as unknown as Lake).finished)).toContain('reply_odile_meet_1.mp3');
  await expect(card.locator('b')).toHaveText(speaker!);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  expect((await voice(page))!.paused).toBe(true);
  expect(errors).toEqual([]);
});

test('a crewmate\'s jar and talk are heard here, one after the other, and the card pauses and mutes for this player', async ({ page }) => {
  const errors = await open(page, 'shot=crew&crew=2&cast=mix&live=1');
  const card = page.locator('.iw-voice');
  await page.evaluate(() => {
    const { session } = (window as unknown as Lake).portage;
    session.game!.players[1]!.name = 'Ike';
    session.game!.events.push(
      { type: 'bottle_found', bottleId: 'bottle_02', playerId: 1 }, { type: 'spoken', npcId: 'odile', nodeId: 'meet', playerId: 1 });
  });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Ike found it');
  await expect(card).toContainText('+1 next');
  expect(await page.evaluate(() => (window as unknown as Lake).portage.session.panels.stack)).toEqual([]);
  await expect.poll(async () => (await voice(page))?.time ?? 0).toBeGreaterThan(0.2);
  await shot(page, 'voice-crew');

  await card.locator('[data-voice="pause"]').click();
  await expect.poll(async () => (await voice(page))!.paused).toBe(true);
  await expect(card).toContainText('Paused');
  await card.locator('[data-voice="pause"]').click();
  await expect.poll(async () => (await voice(page))!.paused).toBe(false);

  await card.locator('[data-voice="mute"]').click();
  await expect.poll(async () => voice(page)).toMatchObject({ paused: false, muted: true, volume: 0 });
  expect(await page.evaluate(() => (window as unknown as Lake).portage.session.settings.audio.voices)).toBe(false);
  await shot(page, 'voice-muted');
  await card.locator('[data-voice="mute"]').click();
  await expect.poll(async () => voice(page)).toMatchObject({ paused: false, muted: false });
  expect((await voice(page))!.volume).toBeGreaterThan(0);
  // The buttons took no key from the game.
  expect(await page.evaluate(() => document.activeElement?.closest('.iw-voice'))).toBeNull();

  // The jar ends: the talk that waited is next.
  await page.evaluate(() => { const { tom } = window as unknown as Lake; tom!.currentTime = tom!.duration - 0.1; });
  await expect.poll(async () => (await asked(page)).at(-1), { timeout: 15_000 }).toBe('odile_meet');
  await expect(card).toContainText('Talking with Ike');
  await page.evaluate(() => { const { tom } = window as unknown as Lake; tom!.currentTime = tom!.duration - 0.1; });
  await expect(card).toBeHidden({ timeout: 15_000 });
  expect(errors).toEqual([]);
});
