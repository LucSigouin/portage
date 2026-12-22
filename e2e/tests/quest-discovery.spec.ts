import { expect, test } from '@playwright/test';
import type { Session } from '../../game/src/client/session.ts';
import { waitForLobby, skipOpening } from './put-in.ts';

const base = process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220';
type Lake = Window & { portage: { session: Session; app: { snapCamera: boolean } } };
test.use({
  viewport: { width: 1280, height: 720 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});
test.setTimeout(120_000);

test('a new journey keeps the requests secret until an actual conversation', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(base);
  await waitForLobby(page);
  await page.getByRole('button', { name: 'New Game', exact: true }).click();
  await page.getByRole('button', { name: 'New game here' }).first().click();
  await page.locator('.cs-card[data-character="trapper"]').click();
  await page.locator('.cs-start').click();
  await skipOpening(page);
  const press = (key: string) => page.keyboard.press(key);
  const log = page.locator('.iw-journal');
  await press('j');
  await expect(log).toBeVisible();
  const leads = log.locator('details.iw-leads');
  await expect(leads.locator('summary')).toContainText('Undiscovered side quests 15');
  await expect(leads.locator('ul')).toBeHidden();
  const summary = leads.locator('summary');
  for (let i = 0; i < 12 && !await summary.evaluate(el => el === document.activeElement); i++) await press('ArrowDown');
  await expect(summary).toBeFocused();
  await page.screenshot({ path: info.outputPath('folded-log.jpg'), quality: 92 });
  await press('Enter');
  await expect(leads.locator('ul')).toBeVisible();
  await expect(log).toContainText('???');
  await expect(log).toContainText('Find Odile');
  await expect(log).not.toContainText(/Windfall|Hot work|Bring Odile|Crew perk|Every jar/);
  await page.screenshot({ path: info.outputPath('first-log.png') });
  await log.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(page.locator('.iw-panel-map .iw-chart')).toBeVisible();
  await press('Escape');
  await expect(page.locator('.iw-panel-map')).toHaveCount(0);
  await expect(log).toHaveCount(0);

  // Move to her shore. The offer, acceptance and hand-in all go through the UI.
  await page.evaluate(async () => {
    const { session, app } = (window as Lake).portage;
    const { ISLANDS_BY_ID, NPCS, spotPosition } = await import('/src/data/index.ts' as string);
    const { gameAfterQuest, beachAt } = await import('/src/client/debug/staging.ts' as string);
    const { groundHeight } = await import('/src/sim/index.ts' as string);
    const { grantItems } = await import('/src/sim/inventory.ts' as string);
    const s = gameAfterQuest(3, 'bail_out');
    beachAt(s, 'orchard_hill');
    const { x, z } = spotPosition(ISLANDS_BY_ID.orchard_hill, NPCS.odile.spot);
    s.players[0].position = { x: x + 1, y: groundHeight(x + 1, z), z };
    if (grantItems(s, s.players[0], [{ itemId: 'apple', count: 2 }]).length) throw Error('Apples did not fit');
    session.game = s;
    session.frozen = session.tripPlan = false;
    app.snapCamera = true;
  });
  await expect(page.locator('.iw-prompt')).toContainText('Talk to Odile');
  await press('j');
  await expect(log).not.toContainText('Windfall');
  await log.getByRole('button', { name: 'Pin Stone knife', exact: true }).click();
  await expect(log.getByRole('button', { name: 'Unpin Stone knife' })).toBeVisible();
  await press('Escape');
  await expect(page.locator('[data-pin="recipe:stone_knife"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('guide.png') });
  const talk = (name: string) => page.locator('.iw-answers').getByRole('button', { name }).click();
  await press('f');
  await talk('I have been eating cattails.');
  await talk('Thank you.');
  await talk('Can I help with the apples?');
  await expect(page.locator('.iw-answers')).toContainText('2 extra cargo slots');
  await page.screenshot({ path: info.outputPath('offer.png') });
  await page.locator('.iw-panel-dialogue').getByRole('button', { name: 'Leave' }).click();
  await expect(page.locator('.iw-panel-dialogue')).toHaveCount(0);
  await press('j');
  await expect(log).toContainText('Windfall');
  await expect(log).not.toContainText(/Something sweet|A garden afloat|Hot work/);
  await press('Escape');
  await expect(log).toHaveCount(0);
  await press('f');
  await talk('Can I help with the apples?');
  await talk('Six apples. Done.');
  await talk('I brought your apples.');
  await talk('Glad to help.');
  await talk('I should get back on the water.');
  await expect(page.locator('.iw-panel-dialogue')).toHaveCount(0);
  await press('j');
  await expect(log).toContainText('Something sweet');
  await expect(log).toContainText('A garden afloat');
  await expect(log).toContainText('Earned · 2 extra cargo slots');
  await expect(log).not.toContainText('Hot work');
  await page.screenshot({ path: info.outputPath('followups.png') });
  await press('Escape');
  await expect(log).toHaveCount(0);
  await press('Tab');
  await expect(page.locator('.iw-panel-inventory')).toContainText(/Canoe cargo \d+ \/ 10/);
  expect(errors).toEqual([]);
});

for (const crew of [1, 4]) {
  test('the radio checklist and two build pins clear the crew meters with ' + crew + ' aboard', async ({ page }, info) => {
    await page.goto(base + '/?shot=play&live=1&seed=3&crew=' + crew);
    await expect(page.locator('.iw-vitals')).toBeVisible({ timeout: 45_000 });
    await page.evaluate(async () => {
      const game = (window as Lake).portage.session.game!;
      const { MAIN_QUESTS } = await import('/src/data/index.ts' as string);
      for (const q of MAIN_QUESTS) {
        if (q.id === 'voices') break;
        game.quests[q.id as keyof typeof game.quests].status = 'completed';
      }
      game.quests.voices.status = 'active';
      game.players[0].trackedQuestIds = ['voices'];
      game.pinnedBuilds = [{ piece: 'radio', by: 0 }, { piece: 'winch', by: 0 }];
    });
    const notes = page.locator('.iw-notes');
    await expect(notes).toContainText('Three clicks');
    await expect(notes.locator('[data-pin]')).toHaveCount(2);
    if (crew === 4) await expect(page.locator('.iw-crew')).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({ path: info.outputPath('radio-' + crew + '.png') });
    const bottom = (await notes.boundingBox())!;
    const top = (await page.locator(crew === 4 ? '.iw-crew' : '.iw-vitals').boundingBox())!;
    expect(bottom.y + bottom.height).toBeLessThan(top.y);
  });
}
