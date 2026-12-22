/** Real starts go through First Light. A load, a guest joining, and a staged shot do not. */
import { expect, type Page } from '@playwright/test';
import type { GameState } from '../../game/src/sim/index.ts';

/** The first frame can already show the menu while the loading screen still owns the keyboard. */
export async function waitForLobby(page: Page): Promise<void> {
  await expect(page.locator('.iw-lobby-col .iw-mi').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#loading')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
}

export async function skipOpening(page: Page): Promise<void> {
  const film = page.getByRole('dialog', { name: /First Light/ });
  await expect(film).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(film).toHaveCount(0);
  await expect(page.locator('.iw-put-in[data-phase="inspect"]')).toBeVisible({ timeout: 15_000 });
}

/** Follow the prompts, including any changed bail binding. The canoe stays on the rocks. */
export async function bailAtPutIn(page: Page, bailKey = 'KeyR'): Promise<void> {
  const shore = page.locator('.iw-put-in');
  await expect(shore).toHaveAttribute('data-phase', 'inspect');
  await page.keyboard.press('KeyF');
  await expect(shore).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  await page.keyboard.press(bailKey);
  await expect(shore).toHaveAttribute('data-phase', 'sight', { timeout: 15_000 });
}

/** Only tests that need the paddle should leave the first island. */
export async function boardAtPutIn(page: Page, bailKey = 'KeyR'): Promise<void> {
  await bailAtPutIn(page, bailKey);
  await page.keyboard.press('KeyF');
  await expect(page.locator('.iw-shore-step')).toContainText('Board canoe');
  await page.keyboard.press('KeyF');
  await expect(page.locator('.iw-put-in')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const { session } = (window as typeof window & { portage: { session: { game: GameState } } }).portage;
    return session.game.players[0].mode;
  })).toBe('canoe');
}
