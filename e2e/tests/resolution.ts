import type { Page } from '@playwright/test';

/** Opt in for shots that exercise the reduced-resolution world and full-size heroes. */
export async function setDynamicResolution(page: Page, value: boolean): Promise<void> {
  await page.evaluate((enabled) => {
    const { session } = (window as unknown as { portage: { session: { handleIntent(intent: unknown): void } } }).portage;
    session.handleIntent({ type: 'change_setting', setting: 'graphics.dynamicResolution', value: enabled });
  }, value);
}
