// Shared by bench.mjs and atlas.mjs: start the dev server as a child, open the game with ?bench=1 in one headless
// page, run the bench's verbs, take pictures and measure them. Headless only: it never opens a window.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const GAME = join(HERE, '..', 'game');

/** A port nobody listens on now, from the system. The tools start their own server there unless told a port or a URL. */
export async function freePort() {
  const { createServer } = await import('node:net');
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** The comment block at the top of a script (its usage), from the script's own file. */
export function usageOf(scriptUrl) {
  const lines = readFileSync(fileURLToPath(scriptUrl), 'utf8').split('\n');
  const head = [];
  for (const line of lines) {
    if (!line.startsWith('//')) break;
    head.push(line.replace(/^\/\/ ?/, ''));
  }
  return head.join('\n');
}

/**
 * Refuse what a script does not know, before it starts anything or deletes anything: an unknown `--flag`, a value
 * flag with no value, a word that belongs to no flag, and `--help` (or `-h`) all print the usage and exit 2.
 * `known` = { values: names that take a value, flags: bare names, usage: the words to print }.
 */
export function refuseUnknown(argv, known) {
  const values = new Set(known.values ?? []);
  const flags = new Set(known.flags ?? []);
  const refuse = (why) => {
    if (why) console.error(why);
    console.error(known.usage ?? '');
    process.exit(2);
  };
  for (let at = 0; at < argv.length; at += 1) {
    const word = argv[at];
    if (word === '--help' || word === '-h') refuse(null);
    if (!word.startsWith('--')) refuse(`not a flag: ${word}`);
    const name = word.slice(2);
    if (flags.has(name)) continue;
    if (!values.has(name)) refuse(`unknown flag: ${word}`);
    if (argv[at + 1] === undefined || argv[at + 1].startsWith('--')) refuse(`${word} needs a value`);
    at += 1;
  }
}

/** The arguments after the script's name: `--name value` and bare `--flag`. With `known`, anything else is refused (`refuseUnknown`). */
export function readArguments(argv = process.argv.slice(2), known = null) {
  if (known) refuseUnknown(argv, known);
  const value = (name, fallback = null) => {
    const at = argv.indexOf(`--${name}`);
    return at >= 0 && argv[at + 1] !== undefined && !argv[at + 1].startsWith('--') ? argv[at + 1] : fallback;
  };
  const flag = (name) => argv.includes(`--${name}`);
  return { value, flag };
}

/**
 * The dev server, as this process's child: it dies with the script. With no `port`, on a free one, so it is always
 * this checkout's own server and never another worker's. With a `port` that answers already, that server is used and
 * left alone (said on stderr: it may be another checkout's).
 */
export async function startServer(port = null, { quiet = false } = {}) {
  if (port === null || port === undefined || !Number.isFinite(Number(port)) || Number(port) <= 0) port = await freePort();
  const base = `http://localhost:${port}`;
  const answers = async () => {
    try {
      const response = await fetch(`${base}/index.html`);
      return response.ok;
    } catch {
      return false;
    }
  };
  if (await answers()) {
    if (!quiet) console.error(`using the server already up on ${base}: not started by this script, so it may serve another checkout`);
    return { base, stop: () => {}, log: () => '', own: false };
  }
  const vite = join(GAME, 'node_modules', '.bin', 'vite');
  if (!existsSync(vite)) throw new Error(`no vite at ${vite}: run npm ci in game/`);
  const child = spawn(vite, ['--port', String(port), '--strictPort'], { cwd: GAME, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (chunk) => { log += chunk; });
  child.stderr.on('data', (chunk) => { log += chunk; });
  const stop = () => { try { child.kill('SIGTERM'); } catch { /* gone already */ } };
  process.on('exit', stop);
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { stop(); process.exit(130); });
  for (let tries = 0; tries < 160; tries += 1) {
    if (child.exitCode !== null) throw new Error(`the dev server stopped:\n${log}`);
    if (await answers()) {
      if (!quiet) console.error(`dev server up on ${base} (pid ${child.pid}), stopped when this script ends`);
      return { base, stop, log: () => log, own: true };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  stop();
  throw new Error(`the dev server did not answer on ${port}:\n${log}`);
}

/** One headless browser and one page. `gpu`: draw on the real graphics card. */
export async function openBrowser({ gpu = true, width = 1280, height = 720 } = {}) {
  const args = ['--mute-audio'];
  if (gpu) args.push('--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist');
  const browser = await chromium.launch({ headless: true, args });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const problems = { console: [], page: [], driver: new Set() };
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // The graphics driver's own chatter is not a page fault.
    if (text.includes('GL Driver Message') || text.includes('GPU stall due to ReadPixels')) problems.driver.add(text.slice(0, 160));
    else problems.console.push(text.slice(0, 600));
  });
  page.on('pageerror', (error) => problems.page.push(error.message.slice(0, 600)));
  return { browser, page, problems };
}

/** `--look soft` (and `--setting full|middle|phone` with it): the page's look switches, added to the bench's address. */
export function lookParameters(value) {
  const look = value('look');
  const setting = value('setting');
  return `${look ? `&look=${encodeURIComponent(look)}` : ''}${setting ? `&soft=${encodeURIComponent(setting)}` : ''}`;
}

/** Open the game with the bench and wait until `window.__bench` answers. */
export async function openBench(page, base, extra = '') {
  await page.goto(`${base}/?bench=1${extra}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__bench?.ready === true && window.portage?.loop && window.portage.worldView?.softReady !== false, null, { timeout: 120_000 });
  // Two frames, so the lobby has drawn once.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

/** Run one verb in the page. Throws with the page's own message when the verb throws. */
export async function runVerb(page, verb, args = []) {
  const reply = await page.evaluate(async ({ verb, args }) => {
    try {
      return { ok: true, value: await window.__bench.call(verb, args) };
    } catch (error) {
      return { ok: false, message: String(error?.message ?? error) };
    }
  }, { verb, args });
  if (!reply.ok) throw new Error(`${verb}(${args.map((arg) => JSON.stringify(arg)).join(', ')}): ${reply.message}`);
  return reply.value;
}

/** One argument of a script line: a number, true/false, JSON, or the text. */
function parseValue(text) {
  const trimmed = text.trim();
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed === 'true' || trimmed === 'false') return trimmed === 'true';
  if (/^[[{"]/.test(trimmed)) return JSON.parse(trimmed);
  return trimmed;
}

/**
 * A script: `verb:arg,arg; verb; ...`. An argument that starts with `{` or `[` is JSON and takes the rest of the line.
 * `shot:<file>`, `keys:<code>:<ms>,...`, `wait:<ms>`, `mark:<note>` and `viewer:<id>` are the command line's own.
 */
export function parseScript(script) {
  const lines = [];
  for (const raw of script.split(';').map((part) => part.trim()).filter(Boolean)) {
    const colon = raw.indexOf(':');
    const verb = colon < 0 ? raw : raw.slice(0, colon).trim();
    const rest = colon < 0 ? '' : raw.slice(colon + 1);
    if (verb === 'shot' || verb === 'keys' || verb === 'mark' || verb === 'wait' || verb === 'viewer') {
      lines.push({ verb, args: [rest.trim()] });
      continue;
    }
    if (rest.trim() === '') {
      lines.push({ verb, args: [] });
      continue;
    }
    const args = [];
    let left = rest;
    while (left.trim() !== '') {
      const trimmed = left.trimStart();
      if (/^[[{]/.test(trimmed)) {
        args.push(JSON.parse(trimmed));
        break;
      }
      // `goto:lake:shallows` keeps its colon: only commas split arguments.
      const comma = trimmed.indexOf(',');
      if (comma < 0) {
        args.push(parseValue(trimmed));
        break;
      }
      args.push(parseValue(trimmed.slice(0, comma)));
      left = trimmed.slice(comma + 1);
    }
    lines.push({ verb, args });
  }
  return lines;
}

/** Hold keys for that long, in order: `KeyW:2000,KeyD:600`. */
export async function holdKeys(page, keys) {
  for (const hold of keys.split(',').map((part) => part.trim()).filter(Boolean)) {
    const [code, milliseconds] = hold.split(':');
    await page.keyboard.down(code);
    await page.waitForTimeout(Number(milliseconds) || 100);
    await page.keyboard.up(code);
  }
}

/** Save a picture of the page. JPEG for `.jpg`, PNG otherwise. */
export async function takePicture(page, file, quality = 86) {
  mkdirSync(dirname(file), { recursive: true });
  const jpeg = /\.jpe?g$/i.test(file);
  return page.screenshot({ path: file, type: jpeg ? 'jpeg' : 'png', ...(jpeg ? { quality } : {}) });
}

/**
 * Measure a picture in the page: its mean and spread of brightness (0 to 255), and a 160 x 90 grid of it for
 * comparing two pictures. Black: mean under 8. Blank: spread under 3 (one flat colour). With `thumb`, also a
 * 384 x 216 JPEG copy (base64).
 */
export const GRID = { width: 160, height: 90 };
export async function measurePicture(page, buffer, { thumb = false } = {}) {
  const base64 = Buffer.from(buffer).toString('base64');
  return page.evaluate(async ({ data, grid, thumb }) => {
    const image = new Image();
    image.src = `data:image/jpeg;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = grid.width;
    canvas.height = grid.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, grid.width, grid.height);
    const pixels = context.getImageData(0, 0, grid.width, grid.height).data;
    const values = [];
    for (let index = 0; index < pixels.length; index += 4) values.push(Math.round(0.299 * pixels[index] + 0.587 * pixels[index + 1] + 0.114 * pixels[index + 2]));
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const spread = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
    let small = null;
    if (thumb) {
      const copy = document.createElement('canvas');
      copy.width = 384;
      copy.height = 216;
      copy.getContext('2d').drawImage(image, 0, 0, 384, 216);
      small = copy.toDataURL('image/jpeg', 0.72).split(',')[1];
    }
    return { mean: Math.round(mean * 10) / 10, spread: Math.round(spread * 10) / 10, grid: values, thumb: small };
  }, { data: base64, grid: GRID, thumb });
}

/** Mean difference of two measured grids, 0 to 255. */
export function gridDifference(first, second) {
  if (!first || !second) return 255;
  let sum = 0;
  for (let index = 0; index < first.grid.length; index += 1) sum += Math.abs(first.grid[index] - second.grid[index]);
  return sum / first.grid.length;
}

/**
 * How many cells of the grid changed by more than 24 of 255 between two pictures. A small thing added to a scene
 * (a part on the canoe) changes some tens of cells; the same moment drawn twice changes none.
 */
export function changedCells(first, second) {
  if (!first || !second) return first?.grid.length ?? 0;
  let count = 0;
  for (let index = 0; index < first.grid.length; index += 1) if (Math.abs(first.grid[index] - second.grid[index]) > 24) count += 1;
  return count;
}

/** What is wrong with a picture, or null: black, blank, or the same as the one before it (under 6 cells changed). */
export function pictureFault(measure, previous) {
  if (measure.mean < 8) return `black (mean brightness ${measure.mean})`;
  if (measure.spread < 3) return `blank (one flat colour, spread ${measure.spread})`;
  if (previous) {
    const changed = changedCells(measure, previous);
    if (changed < 6) return `the same as the picture before it (${changed} of ${measure.grid.length} cells changed, mean difference ${gridDifference(measure, previous).toFixed(2)})`;
  }
  return null;
}

/**
 * Show one entry of the asset viewer's catalogue (`/viewer.html?thing=<id>`, `game/src/viewer`) in the page, the way a
 * click on its list does, and wait until it is drawn. The page leaves the game: `openBench` brings it back.
 */
export async function showViewerThing(page, base, id) {
  const onViewer = await page.evaluate(() => Boolean(window.viewer?.probe)).catch(() => false);
  if (!onViewer) {
    await page.goto(`${base}/viewer.html?thing=${encodeURIComponent(id)}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.viewer?.probe().frames > 0, null, { timeout: 120_000 });
  }
  const probe = await page.evaluate(async (thing) => {
    const known = window.viewer.probe().ids;
    if (!known.includes(thing)) return { failure: `no viewer entry ${thing}` };
    window.viewer.open(thing);
    const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await frames();
    for (let tries = 0; tries < 40 && window.viewer.probe().thing !== thing; tries += 1) await frames();
    await frames();
    const { thing: shown, failure, triangles, drawCalls } = window.viewer.probe();
    return { thing: shown, failure, triangles, drawCalls };
  }, id);
  if (probe.failure) throw new Error(`viewer:${id}: ${probe.failure}`);
  return probe;
}
