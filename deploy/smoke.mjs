// Smoke test of the built game. Mode "local": serves the build from disk under a made-up origin with the site's
// security headers (sigouin-net's portage/site/_headers), so the policy is tested before anything is deployed.
// Mode "live": the real address.
// node smoke.mjs local <dist folder> <_headers file>   |   node smoke.mjs live https://portage.sigouin.net/
// Local mode also writes a note on the Feedback card and sends it, to prove the site's policy lets the send out.
// The relay is not there in local mode, so this script answers in its place, the way the relay answers a note
// it kept. Nothing leaves this computer. Live mode sends no note: a deploy of the game leaves none in the store.
// A fourth word breaks the policy on purpose, to see this test fail: `break` (no scripts), `break-send` (no sends).
// A copy of the game built for a folder of a site: SMOKE_BASE=/<folder>/ is the path it is served under in local mode.
// SMOKE_KEYS=portage. also watches every name the page reads or writes in browser storage: each must start
// with that, and there must be some. SMOKE_TITLE="Portage" is the title the page must have.
// Without them: the site's root (/), and storage and the title are not looked at.
import { readFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from '../e2e/node_modules/@playwright/test/index.mjs';
const [mode, target, headersFile, breakIt] = process.argv.slice(2);
const BASE = process.env.SMOKE_BASE ?? '/';
if (!/^\/([a-z0-9-]+\/)?$/.test(BASE)) { console.error(`SMOKE_BASE is "${BASE}". It is the site's root, /, or a folder of it, like /game/.`); process.exit(1); }
const KEYS = process.env.SMOKE_KEYS ?? '';
const TITLE = process.env.SMOKE_TITLE ?? '';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.vtt': 'text/vtt',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png',
};
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const problems = [];
const offOrigin = [];
/** Notes the page sent to the stand-in for the relay (local mode). */
const notes = [];
/** Every name the page read or wrote in browser storage (only watched when SMOKE_KEYS is given). */
const storageNames = new Set();
if (KEYS) {
  await page.exposeFunction('smokeStorageName', (name) => { storageNames.add(String(name)); });
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      const real = Storage.prototype[method];
      Storage.prototype[method] = function watched(name, ...rest) { window.smokeStorageName?.(name); return real.call(this, name, ...rest); };
    }
    const RealChannel = window.BroadcastChannel;
    window.BroadcastChannel = class extends RealChannel { constructor(name) { window.smokeStorageName?.(name); super(name); } };
  });
}
page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()}`); });
page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
let base = target;
if (mode === 'local') {
  base = `https://portage.test${BASE}`;
  let policy = readFileSync(headersFile, 'utf8').split('\n').find((line) => line.trim().startsWith('Content-Security-Policy:')).trim().slice('Content-Security-Policy:'.length).trim();
  if (breakIt === 'break') policy = policy.replace("script-src 'self'", "script-src 'none'");
  if (breakIt === 'break-send') policy = policy.replace(/connect-src [^;]*/, "connect-src blob:");
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://portage.test') return route.abort();
    // The relay's address: /relay on the game's own host (deploy/deploy.sh builds with PORTAGE_RELAY=/relay).
    if (url.pathname === '/relay/feedback' && route.request().method() === 'POST') {
      notes.push(route.request().postData() ?? '');
      return route.fulfill({ status: 201, body: 'kept\n', headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    if (!url.pathname.startsWith(BASE)) return route.abort();
    const relative = url.pathname.slice(BASE.length) || 'index.html';
    const file = join(target, relative);
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, body: readFileSync(file), headers: { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-security-policy': policy, 'x-content-type-options': 'nosniff' } });
  });
}
page.on('request', (request) => { if (new URL(request.url()).origin !== new URL(base).origin && !request.url().startsWith('data:') && !request.url().startsWith('blob:')) offOrigin.push(request.url()); });
const canoe = () => page.evaluate(() => { const c = window.portage.session.game.canoe.position; return [c.x, c.z]; });
// 1. The lobby, then New Game by a real click.
await page.goto(base);
await page.waitForFunction(() => window.portage?.worldView?.probe?.().drawingWidth > 0, null, { timeout: 30000 });
const title = await page.title();
// The menu moves a little when its fonts arrive, so wait for them before aiming a click at it.
await page.evaluate(() => document.fonts.ready);
await page.getByText(process.env.SMOKE_CLICK ?? 'New Game', { exact: true }).click();
// The words "save slots" are also in the menu line, so look for the panel itself and ask the session what is open.
const slots = await page.locator('.iw-panel-save_slots').waitFor({ timeout: 10000 }).then(() => 1, () => 0);
const opened = await page.evaluate(() => [...window.portage.session.panels.stack].join(',') || 'none');
// Local build: the actual film must decode under this site's policy, and Escape must land on the island.
if (mode === 'local' && slots === 1) {
  await page.getByRole('button', { name: 'New game here' }).first().click();
  await page.locator('.iw-panel-character_select .cs-start').click();
  await page.waitForFunction(() => {
    const video = document.querySelector('.fl-print');
    return video && video.currentTime > 0.1 && video.videoWidth > 0;
  }, null, { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await page.locator('.iw-put-in[data-phase="inspect"]').waitFor();
  const ashore = await page.evaluate(() => {
    const p = window.portage.session.game.players[0];
    return p.mode === 'foot' && p.position.y > 0;
  });
  if (!ashore) problems.push('First Light did not end on dry ground.');
}
// 2. A game at quest 1: hold W, the canoe must move.
await page.goto(`${base}?at=quest1`);
await page.waitForFunction(() => window.portage?.session?.game != null && window.portage.worldView.probe().drawingWidth > 0, null, { timeout: 30000 });
await page.waitForTimeout(1500);
const before = await canoe();
await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); await page.keyboard.up('KeyW');
const after = await canoe();
const moved = Math.hypot(after[0] - before[0], after[1] - before[1]);
const drawing = await page.evaluate(() => { const p = window.portage.worldView.probe(); return `${p.drawingWidth}x${p.drawingHeight}`; });
const fonts = await page.evaluate(() => [...document.fonts].filter((font) => font.status === 'loaded').length);
// 3. Local only: a note written on the Feedback card gets out under the site's policy, and the card says so.
// `off` is a build made without a relay, which has nowhere to send.
let feedback = 'not tried';
if (mode === 'local') {
  await page.goto(base);
  await page.waitForFunction(() => window.portage?.worldView?.probe?.().drawingWidth > 0, null, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.iw-lobby-col .iw-mi', { hasText: 'Feedback' }).click();
  await page.locator('.iw-panel-feedback').waitFor({ timeout: 10000 });
  const box = page.locator('.iw-panel-feedback textarea');
  if (await box.count() === 0) feedback = 'off';
  else {
    await box.fill('The deploy\'s check of the site\'s policy. It goes to a stand-in on this computer.');
    await page.locator('.iw-panel-feedback button[data-primary]').click();
    feedback = await page.locator('.iw-panel-feedback [data-feedback-status]').filter({ hasText: /Sent|Could not/ }).innerText({ timeout: 25000 }).catch(() => 'no answer');
  }
}
const feedbackOk = mode !== 'local' || feedback === 'off' || (feedback === 'Sent. Thank you.' && notes.length === 1);
// Asked for only: the page's title, and every storage name under the one start.
const strayNames = [...storageNames].filter((name) => !name.startsWith(KEYS));
const titleOk = TITLE === '' || title === TITLE;
const keysOk = KEYS === '' || (storageNames.size > 0 && strayNames.length === 0);
if (process.argv.includes('--shot')) await page.screenshot({ path: process.argv[process.argv.indexOf('--shot') + 1] });
await browser.close();
console.log(`${mode}: New Game opened ${opened}, canoe moved ${moved.toFixed(1)} m in 3 s, drawing ${drawing}, fonts loaded ${fonts}, off-origin requests ${offOrigin.length}, console problems ${problems.length}${mode === 'local' ? `, a note sent under the policy: ${feedback} (${notes.length} reached the stand-in)` : ''}${TITLE ? `, title "${title}"` : ''}${KEYS ? `, ${storageNames.size} storage names (${strayNames.length} not under ${KEYS})` : ''}`);
for (const name of strayNames) console.log(`  storage name outside ${KEYS}: ${name}`);
if (KEYS && feedbackOk && notes.length === 1) console.log(`  the note's version: ${String(JSON.parse(notes[0]).version)}`);
for (const problem of problems.slice(0, 5)) console.log(`  ${problem.slice(0, 220)}`);
const ok = slots === 1 && opened === 'save_slots' && moved > 2 && fonts >= 2 && offOrigin.length === 0 && problems.length === 0 && feedbackOk && titleOk && keysOk;
console.log(ok ? 'SMOKE PASS' : 'SMOKE FAIL');
process.exit(ok ? 0 : 1);
