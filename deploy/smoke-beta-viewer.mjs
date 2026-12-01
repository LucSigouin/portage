// Smoke test of the beta's map viewer, the country room at /portage-beta/viewer (deploy/build-beta-viewer.mjs).
// Mode "local": serves the beta's built folder from disk under a made-up origin with the headers sigouin.net's
// _headers file gives each path, so the security policy is tested before anything is deployed. Mode "live": the real
// address.
//   node smoke-beta-viewer.mjs local <beta's built folder> <_headers file> [break]
//   node smoke-beta-viewer.mjs live https://sigouin.net/portage-beta/
// It passes when: the page answers with the site's policy and a no-transform block of its own (Cloudflare must not
// add scripts to it); the title is the beta map's; the country is drawn (the picture is not one flat colour); the
// keys fly the camera and the address keeps it, so a reload reopens the same view; a click on the ground names the
// spot and opens no panel; no word on the page names pins and nothing asks for the pin endpoint; every link stays
// under /portage-beta/ and answers; no console error or warning, no policy violation, nothing off the site.
// A fourth word breaks it on purpose, to see it fail: `break` (no scripts), `blank` (WebGL draws nothing),
// `pin` (a pin word put on the page). SMOKE_SHOT=<file.png> also saves a picture of the page at the end.
import { readFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from '/Users/ls/Claude-Workspace/personal/portage/e2e/node_modules/@playwright/test/index.mjs';

const [mode, target, headersFile, breakIt] = process.argv.slice(2);
const BASE = '/portage-beta/';
const PAGE = `${BASE}viewer`;
const TITLE = 'Portage beta: the map';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
if (mode !== 'local' && mode !== 'live') {
  console.error('node smoke-beta-viewer.mjs local <built folder> <_headers file> [break|blank|pin]   |   live https://sigouin.net/portage-beta/');
  process.exit(1);
}

/** Cloudflare Pages' _headers: blocks of a path (a trailing * matches the rest) and indented `Name: value` lines. */
function readHeaders(file) {
  const blocks = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) blocks.push({ path: line.trim(), headers: {} });
    else if (blocks.length > 0) {
      const at = line.indexOf(':');
      blocks.at(-1).headers[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim();
    }
  }
  return blocks;
}
const matches = (pattern, path) => (pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : pattern === path);

const failures = [];
const problems = [];
const offOrigin = [];
const pinRequests = [];
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  document.addEventListener('securitypolicyviolation', (event) => console.error(`policy violation: ${event.violatedDirective} ${event.blockedURI}`));
});
if (breakIt === 'blank') {
  await context.addInitScript(() => {
    for (const kind of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) if (kind?.prototype[name]) kind.prototype[name] = () => {};
    }
  });
}
let site = target.endsWith('/') ? target : `${target}/`;
let blocks = [];
if (mode === 'local') {
  site = `https://portage.test${BASE}`;
  blocks = readHeaders(headersFile);
  const own = blocks.find((block) => block.path === PAGE);
  if (!own) failures.push(`_headers has no ${PAGE} block`);
  else if (!/no-transform/.test(own.headers['cache-control'] ?? '')) failures.push(`the ${PAGE} block has no "no-transform"`);
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://portage.test' || !url.pathname.startsWith(BASE)) return route.abort();
    const relative = url.pathname.slice(BASE.length) || 'index.html';
    // Cloudflare Pages serves viewer.html at /portage-beta/viewer.
    const file = join(target, extname(relative) ? relative : `${relative}.html`);
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    const headers = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' };
    for (const block of blocks) if (matches(block.path, url.pathname)) Object.assign(headers, block.headers);
    if (breakIt === 'break') headers['content-security-policy'] = headers['content-security-policy'].replace("script-src 'self'", "script-src 'none'");
    return route.fulfill({ status: 200, body: readFileSync(file), headers });
  });
}
const origin = new URL(site).origin;
const page = await context.newPage();
page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()}`); });
page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
page.on('request', (request) => {
  const url = request.url();
  if (url.includes('__pins')) pinRequests.push(url);
  if (!url.startsWith('data:') && !url.startsWith('blob:') && new URL(url).origin !== origin) offOrigin.push(url);
});

const address = new URL('viewer', site).href;
const answer = await page.goto(address);
const status = answer ? answer.status() : 0;
const answerHeaders = answer ? await answer.allHeaders() : {};
if (status !== 200) failures.push(`the page answered ${status}`);
if (!/script-src 'self'/.test(answerHeaders['content-security-policy'] ?? '')) failures.push('the page came without the site\'s security policy');
if (mode === 'live' && !/no-transform/.test(answerHeaders['cache-control'] ?? '')) failures.push(`the live page has no "no-transform" (cache-control: ${answerHeaders['cache-control'] ?? 'none'})`);
const title = await page.title();
if (title !== TITLE) failures.push(`the title is "${title}", not "${TITLE}"`);

const drew = await page.waitForFunction(() => (window.country?.probe().frames ?? 0) > 0, null, { timeout: 45000 }).then(() => true, () => false);
if (!drew) failures.push('the country room never drew a frame');
/** The `pin` break: a pin word put on the page, after each load. */
const plantPin = () => (breakIt === 'pin' ? page.evaluate(() => document.querySelector('.cr-side')?.append(Object.assign(document.createElement('p'), { textContent: 'Drop a pin here.' }))) : Promise.resolve());
if (drew) await plantPin();

/**
 * How much of the picture is the country: the share of its pixels that are plainly green or blue (ground, forest,
 * water), from a real screenshot of the canvas with the name labels hidden. The page's paper is beige and the sky
 * a pale grey, so a canvas that draws nothing scores 0 however textured the paper behind it is.
 */
async function country() {
  await page.addStyleTag({ content: '.cr-overlay { visibility: hidden !important; }' });
  const shot = (await page.locator('.cr-canvas').screenshot()).toString('base64');
  await page.evaluate(() => [...document.querySelectorAll('style')].at(-1)?.remove());
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const copy = document.createElement('canvas');
    copy.width = 200; copy.height = 125;
    const pen = copy.getContext('2d');
    pen.drawImage(image, 0, 0, 200, 125);
    const pixels = pen.getImageData(0, 0, 200, 125).data;
    let land = 0;
    for (let at = 0; at < pixels.length; at += 4) {
      const [red, green, blue] = [pixels[at], pixels[at + 1], pixels[at + 2]];
      if (Math.max(red, green, blue) - Math.min(red, green, blue) > 18 && red < Math.max(green, blue)) land += 1;
    }
    return land / (pixels.length / 4);
  }, shot);
}

let first = { frames: 0, failure: 'never drew', flight: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 } };
let flown = 0;
let kept = '';
let reopened = Infinity;
let shades = 0;
let caption = '';
let panels = 0;
let pinText = [];
let links = [];
let deadLinks = [];
if (drew) {
  await page.waitForTimeout(500);
  first = await page.evaluate(() => window.country.probe());
  if (first.failure) failures.push(`the room says it could not draw: ${first.failure}`);
  shades = await country();
  if (shades < 0.05) failures.push(`${(shades * 100).toFixed(1)}% of the picture is country: it is blank`);

  // Fly: hold W, then Shift+W, on the stage. The camera must move and frames must be drawn.
  await page.locator('.cr-stage').focus();
  await page.keyboard.down('w');
  await page.waitForTimeout(800);
  await page.keyboard.up('w');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => window.country.probe());
  flown = Math.hypot(after.flight.x - first.flight.x, after.flight.z - first.flight.z);
  if (flown < 5 || after.frames <= first.frames) failures.push(`W flew ${flown.toFixed(1)} m and drew ${after.frames - first.frames} frames`);

  // The address keeps the camera, with no room in it: a reload opens the same view.
  kept = new URL(page.url()).search;
  if (!/[?&]at=/.test(kept)) failures.push(`the address did not keep the camera (${kept || 'no query'})`);
  if (/room=/.test(kept)) failures.push(`the address names a room (${kept}): the beta's copy is the country room alone`);
  await page.reload();
  const again = await page.waitForFunction(() => (window.country?.probe().frames ?? 0) > 0, null, { timeout: 45000 }).then(() => true, () => false);
  if (again) {
    await plantPin();
    const back = await page.evaluate(() => window.country.probe().flight);
    reopened = Math.hypot(back.x - after.flight.x, back.z - after.flight.z, back.y - after.flight.y);
  }
  if (!(reopened < 0.5)) failures.push(`the reloaded link opened ${reopened.toFixed(2)} m from the view it kept`);

  // A plain click on the ground: it names the spot and opens nothing.
  const box = await page.locator('.cr-stage').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.7);
  await page.waitForTimeout(400);
  caption = (await page.locator('.cr-caption').textContent()) ?? '';
  if (!/near /.test(caption) && !/sky/.test(caption)) failures.push(`a click said "${caption}"`);
  panels = await page.locator('.cr-side textarea, .cr-side input, .cr-side button, .cr-pin, [class*="cr-pin"]').count();
  if (panels > 0) failures.push(`${panels} pin panel parts on the page`);

  // No word on the page names pins: its text, its labels and titles.
  pinText = await page.evaluate(() => {
    const words = [document.body.innerText, ...[...document.querySelectorAll('[aria-label], [title], [placeholder]')].flatMap((node) => ['aria-label', 'title', 'placeholder'].map((name) => node.getAttribute(name) ?? ''))];
    return words.flatMap((text) => text.match(/[^.\n]*\bpin(s|ned|ning)?\b[^.\n]*/gi) ?? []);
  });
  if (pinText.length > 0) failures.push(`the page names pins: ${pinText.slice(0, 3).join(' | ')}`);

  // Every link stays under /portage-beta/ and answers.
  links = [...new Set(await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((link) => link.href)))];
  for (const href of links) {
    const url = new URL(href);
    if (url.origin !== origin || !url.pathname.startsWith(BASE)) { deadLinks.push(`${href} (off the beta)`); continue; }
    const answered = await page.evaluate((link) => fetch(link).then((reply) => reply.status, () => 0), href);
    if (answered !== 200) deadLinks.push(`${href} (${answered})`);
  }
  if (links.length === 0) failures.push('the page has no links: the way back to the beta game is gone');
  if (deadLinks.length > 0) failures.push(`dead links: ${deadLinks.join(', ')}`);
  if (!links.some((href) => new URL(href).pathname === BASE)) failures.push(`no link back to the beta game (${BASE})`);
  // The picture after all that: still the country.
  const later = await country();
  if (later < 0.05) failures.push(`after flying and a reload, ${(later * 100).toFixed(1)}% of the picture is country: it is blank`);
}
if (process.env.SMOKE_SHOT && drew) await page.screenshot({ path: process.env.SMOKE_SHOT });
await browser.close();

if (pinRequests.length > 0) failures.push(`the page asked for the pin endpoint: ${pinRequests.join(', ')}`);
if (offOrigin.length > 0) failures.push(`off-site requests: ${offOrigin.join(', ')}`);
if (problems.length > 0) failures.push(`console: ${problems.join(' | ')}`);
console.log(`${mode} viewer: status ${status}, "${title}", ${first.frames} frames at first, ${(shades * 100).toFixed(0)}% of the picture country, flew ${flown.toFixed(0)} m, address ${kept || 'none'}, reload ${Number.isFinite(reopened) ? `${reopened.toFixed(2)} m off` : 'not done'}, click "${caption.slice(0, 60)}", ${links.length} links (${deadLinks.length} dead), pin words ${pinText.length}, pin panel parts ${panels}, pin requests ${pinRequests.length}, off-site ${offOrigin.length}, console problems ${problems.length}`);
for (const failure of failures) console.log(`  ${failure}`);
console.log(failures.length === 0 ? 'VIEWER PASS' : 'VIEWER FAIL');
process.exit(failures.length === 0 ? 0 : 1);
