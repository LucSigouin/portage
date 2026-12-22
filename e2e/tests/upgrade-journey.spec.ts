/** Exercise the ordinary lobby, quest log, boat key and disk save, without any debug URL switches. */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { give, standOn } from '../../game/tests/support.ts';
import { waitForLobby } from './put-in.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://127.0.0.1:5220';
test.use({
  viewport: { width: 1366, height: 768 },
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

test('Continue an old trip, inspect a quest fitting, build a firebox and keep it after reloading', async ({ page }) => {
  test.setTimeout(180_000);
  // Change only the test browser's starting supplies, active errand and distance from the canoe.
  const file = new URL('../../game/tests/fixtures/preworkshop-v9-seed7-min047.json', import.meta.url);
  const save = JSON.parse(readFileSync(file, 'utf8'));
  standOn(save.state, 'steeple_rock');
  give(save.state, 'stone', 2, 'cargo');
  give(save.state, 'clay', 4, 'cargo');
  save.state.quests.odile_garden_afloat.status = 'active';
  await page.addInitScript(text => {
    if (!localStorage.getItem('portage.save.0')) localStorage.setItem('portage.save.0', text);
  }, JSON.stringify(save));

  const resume = async () => {
    await waitForLobby(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.locator('.iw-vitals')).toBeVisible();
  };
  await page.goto(BASE + '/');
  await resume();
  await page.keyboard.press('KeyJ');
  const garden = page.locator('.iw-panel-quest_log .iw-entry').filter({ hasText: 'A garden afloat' });
  await garden.getByRole('button', { name: 'Canoe builder' }).click();
  await expect(page.locator('[data-upgrade=planter]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-upgrade=firebox]').click();
  await page.locator('.iw-study-actions .iw-fit').click();
  await expect(page.locator('[data-boat-tab=firebox]')).toBeVisible({ timeout: 12_000 });
  await expect(page.locator('.iw-camp-tab')).toContainText('1 packed');
  await page.keyboard.press('KeyB');
  await expect(page.locator('.iw-panel-canoe_builder')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Save and quit to the lobby' }).click();
  await page.getByRole('button', { name: 'Save and quit', exact: true }).click();
  await waitForLobby(page);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('portage.save.0')!).state);
  expect(kept.canoe.attachments).toContain('firebox');
  expect(kept.canoe.attachments).not.toContain('workbench');
  expect(kept.camp).toContainEqual(expect.objectContaining({ station: 'bench', position: null }));
  await page.reload();
  await resume();
  await page.keyboard.press('KeyB');
  await page.locator('[data-boat-tab=firebox]').click();
  await expect(page.locator('.iw-boat-station .iw-entry')).toHaveCount(8);
});
