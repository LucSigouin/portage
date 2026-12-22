/**
 * Run the production export with the OpenGame dev SDK and a local TLS Worker.
 * game: opengame dev . --build --port 5239
 * relay: npm run dev -- --local-protocol https
 * e2e: PORTAGE_OG_TEST=1 npm test -- opengame.spec.ts
 */
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { skipOpening, waitForLobby } from './put-in.ts';

const base = 'http://127.0.0.1:5239/';
test.skip(process.env.PORTAGE_OG_TEST !== '1', 'Requires local OpenGame and TLS Wrangler');
test.use({
  viewport: { width: 1152, height: 720 },
  launchOptions: { args: [
    '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist',
    '--no-proxy-server', '--ignore-certificate-errors',
    '--host-resolver-rules=MAP portage.sigouin.net:443 127.0.0.1:8791',
  ] },
});
test.setTimeout(150_000);

async function start(page: Page, guest?: Page) {
  await page.getByRole('button', { name: 'New game here' }).first().click();
  await page.locator('.iw-panel-character_select .cs-start').click();
  if (guest) {
    await expect(page.getByRole('dialog', { name: /First Light/ })).toBeVisible();
    // Give the waiting guest time for several requests to board.
    await page.waitForTimeout(2200);
    await expect(guest.locator('.iw-panel-crew_join .iw-crew-status')).toContainText('Waiting for the host', { timeout: 1000 });
  }
  await skipOpening(page);
}

test('an SDK link seats a friend in a different profile, including on reload', async ({ browser, page: host }, info) => {
  const guest = await browser.newPage({ viewport: { width: 1000, height: 625 } });
  const errors: string[] = [];
  const sockets: string[] = [];
  for (const page of [host, guest]) {
    page.on('pageerror', error => errors.push(error.message));
    page.on('websocket', ws => sockets.push(ws.url()));
  }
  try {
    await host.goto(base);
    await waitForLobby(host);
    await host.getByRole('button', { name: 'Host a crew' }).click();
    const card = host.locator('.iw-panel-crew_host');
    await card.getByLabel('Your name').fill('River');
    await card.getByRole('button', { name: 'Open a room' }).click();
    await expect(card.locator('.iw-code')).toBeVisible({ timeout: 15_000 });
    const code = (await card.locator('.iw-code').innerText()).replace('-', '');
    const invite = new URL(await card.locator('#iw-invite-link').inputValue());
    expect(invite.origin).toBe(new URL(base).origin);
    expect(invite.searchParams.get('join')).toBe(code);
    expect(invite.searchParams.has('invite')).toBe(false);
    await guest.goto(invite.href);
    await expect(guest.locator('.iw-panel-crew_join .iw-crew-status')).toContainText('Waiting for the host', { timeout: 30_000 });
    await expect(card.locator('.iw-crew-status')).toContainText('One friend');
    await host.screenshot({ path: info.outputPath('crew.png') });
    await card.getByRole('button', { name: 'New Game' }).click();
    await start(host, guest);
    for (const page of [host, guest]) {
      await expect(page.locator('.iw-crew .iw-mate')).toHaveCount(2, { timeout: 25_000 });
      await expect(page.locator('.iw-crew')).toContainText('River');
      await expect(page.locator('.iw-crew')).toContainText('dev');
    }
    await guest.screenshot({ path: info.outputPath('joined.png') });
    await guest.reload();
    await expect(guest.locator('.iw-crew .iw-mate')).toHaveCount(2, { timeout: 30_000 });
    await expect(host.locator('.iw-crew .iw-mate:not(.iw-away)')).toHaveCount(2);
    expect(sockets).toContain('wss://portage.sigouin.net/relay/room/' + code + '?role=guest');
    expect(errors).toEqual([]);
  } finally {
    await guest.close();
  }
});

test('an expired invite still allows solo play', async ({ page }) => {
  await page.goto(base + '?join=FHJKLM');
  await expect(page.locator('.iw-panel-crew_join .iw-crew-status')).toContainText('No crew with that code', { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'New Game' }).click();
  await start(page);
});

test('the full crew boards and a fifth player can return to the menu', async ({ browser, page: host }) => {
  await host.goto(base + '?og-dev-player=signed-in');
  await waitForLobby(host);
  await host.getByRole('button', { name: 'Host a crew' }).click();
  const card = host.locator('.iw-panel-crew_host');
  await card.getByRole('button', { name: 'Open a room' }).click();
  await expect(card.locator('.iw-code')).toBeVisible({ timeout: 15_000 });
  const link = await card.locator('#iw-invite-link').inputValue();
  const guests: Page[] = [];
  try {
    for (let index = 0; index < 4; index++) {
      const guest = await browser.newPage({ viewport: { width: 800, height: 450 } });
      guests.push(guest);
      await guest.goto(link);
      await expect(guest.locator('.iw-panel-crew_join .iw-crew-status')).toContainText(
        index === 3 ? 'That crew is full' : 'Waiting for the host', { timeout: 30_000 });
    }
    const extra = guests.pop()!;
    await extra.keyboard.press('Escape');
    await expect(extra.getByRole('button', { name: 'New Game' })).toBeVisible();
    await extra.close();
    await card.getByRole('button', { name: 'New Game' }).click();
    await start(host);
    for (const page of [host, ...guests]) {
      await expect(page.locator('.iw-crew .iw-mate:not(.iw-away)')).toHaveCount(4, { timeout: 25_000 });
    }
  } finally {
    await Promise.all(guests.map(page => page.close()));
  }
});

test('an unreachable relay leaves solo available', async ({ page }) => {
  await page.routeWebSocket('wss://portage.sigouin.net/**', socket => socket.close({ code: 1011 }));
  await page.goto(base);
  await waitForLobby(page);
  await page.getByRole('button', { name: 'Host a crew' }).click();
  await page.getByRole('button', { name: 'Open a room' }).click();
  await expect(page.locator('.iw-panel-crew_host .iw-crew-status')).toContainText('cannot be reached', { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'New Game' }).click();
  await start(page);
});
