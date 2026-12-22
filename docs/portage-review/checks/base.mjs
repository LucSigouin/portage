// Serve a fresh game build with Vite preview on port 5639 before running browser probes.
// Set PORTAGE_PORT to choose a different local port. Each run gets a new scratch folder.
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(new URL('../../../e2e/package.json', import.meta.url))(
  '@playwright/test',
);
const port = Number(process.env.PORTAGE_PORT || 5639);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid local port');

export const browser = await chromium.launch({
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
export const R = mkdtempSync(join(tmpdir(), 'portage-replay-')),
  base = 'http://127.0.0.1:' + port + '/';
mkdirSync(join(R, 'shots'));
console.log('Results', R);
export async function pageFor(width = 1600, height = 900) {
  let page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('ERROR', e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) console.log('HTTP', r.status(), r.url());
  });
  page.setDefaultTimeout(20000);
  return page;
}
export async function load(p, s = '') {
  await p.goto(base + s, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!window.portage && !document.getElementById('loading'), null, {
    timeout: 45000,
  });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(500);
}
export async function shot(p, id, ms = 350) {
  await p.waitForTimeout(ms);
  console.log(
    id,
    await p.evaluate(() => [
      portage.session.screen,
      portage.session.shore?.phase,
      portage.session.panels.stack,
      document.body.innerText.slice(0, 160),
    ]),
  );
  await p.screenshot({ type: 'jpeg', quality: 93, path: R + '/shots/' + id + '.jpg' });
}
export async function start(p) {
  await p.getByRole('button', { name: 'New Game', exact: true }).click();
  await p.getByRole('button', { name: 'New game here' }).first().click();
  await p.locator('.cs-card[data-character="trapper"]').click();
  await p.locator('.cs-start').click();
  await p.locator('dialog.iw-cinema').waitFor();
}
export async function skip(p) {
  await p.keyboard.press('Escape');
  await p.locator('.iw-put-in[data-phase="inspect"]').waitFor();
}
