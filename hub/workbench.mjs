// Portage workbench: the debrief page. Every step so far, in point form, made for a phone first.
//
// HOW TO
//   Build:   node hub/workbench.mjs --out <folder>     writes <folder>/workbench.html and <folder>/workbench/
//   The hub build (hub/build.mjs) calls buildWorkbench(hub/site), so the page ships with the hub as workbench.html.
//   Public:  node hub/workbench.mjs --out <folder> --public
//            The copy for portage.sigouin.net/workbench (deploy/deploy.sh builds it into the game's folder).
//            It keeps only links that leave the folder: the reports and the hub stay on the home network.
//   Words:   node hub/workbench.mjs --words <file> --out <folder>
//            Another page in the same shape, from its own words file. Without --words: hub/workbench.json.
//
// KEEPING IT CURRENT
//   Edit hub/workbench.json only: the words and the numbers. Its "_how" lines explain the shape. Then rebuild.
//   The template, page styles and scripts are under src/. The viewer supplies the shared navigation styles.
//
// WHAT IT WRITES (all inside the folder it is given)
//   workbench.html          the page: static HTML and CSS, reads with scripts off, asks nothing of another site
//   workbench/fonts/        the game's two faces, copied from game/src/interface/fonts/
//   workbench/pics/         each picture as JPEG, about 800 px wide for a phone and about 1600 px, made with sips
//   workbench/workbench.js  the shared entries script plus src/workbench.js, as a file so a strict security policy runs it
//
// PICTURES
//   A "src" that starts with shots/ is already in the site and is used as it is. In any other folder it is
//   copied in from the hub's last build (hub/site/shots/).
//   Any other "src" is a path from the portage folder. In a git worktree the main checkout is tried as well.
//   A picture that is missing is left off the page with a warning. It never stops the build.
//
// No dependencies. Nothing here moves by itself: the pen lines are drawn once, as pictures.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeHtml } from './src/markdown.mjs';

const HUB = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HUB, '..');
const FONTS = join(ROOT, 'game/src/interface/fonts');

const STATES = ['done', 'running', 'next'];
/** The only words on the page that are not in workbench.json. */
const LABELS = {
  ask: 'The ask',
  now: 'Now',
  run: 'The run',
  steps: 'The steps',
  asked: 'You asked',
  built: { done: 'Built', running: 'Building', next: 'To build' },
  proof: 'Proof',
  snags: 'Snags',
  report: 'Read the report',
  calls: 'Your calls',
  wrong: 'What went wrong',
  numbers: 'Earlier development figures',
  left: 'Earlier follow-ups',
  hours: 'hours',
  yours: 'Earlier playtest questions',
  links: 'Links',
};
const PHONE_WIDTH = 800;
const FULL_WIDTH = 1600;

const read = (path) => readFileSync(path, 'utf8');
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!(key in values)) throw new Error(`workbench: the template asks for {{${key}}} and the build has no value for it.`);
  return values[key];
});

// ---------------------------------------------------------------- the words

function checkWords(words) {
  const fault = (text) => { throw new Error(`workbench.json: ${text}`); };
  const text = (value, where) => { if (typeof value !== 'string' || value === '') fault(`${where} must be a line of text.`); };
  const list = (value, where) => { if (!Array.isArray(value)) fault(`${where} must be a list.`); return value; };
  for (const key of ['title', 'subtitle', 'updated', 'ask']) text(words[key], `"${key}"`);
  list(words.now, '"now"').forEach((row, at) => { text(row.label, `now[${at}].label`); text(row.value, `now[${at}].value`); });
  list(words.steps, '"steps"').forEach((step, at) => {
    const where = `steps[${at}]`;
    text(step.title, `${where}.title`);
    text(step.when, `${where}.when`);
    if (!STATES.includes(step.state)) fault(`${where}.state is "${step.state}". It must be one of: ${STATES.join(', ')}.`);
    for (const key of ['built', 'proof', 'snags']) list(step[key], `${where}.${key}`).forEach((line) => text(line, `a line of ${where}.${key}`));
    list(step.pictures, `${where}.pictures`).forEach((picture) => { text(picture.src, `${where} picture src`); text(picture.alt, `${where} picture alt`); });
    for (const key of ['asked', 'report']) if (typeof step[key] !== 'string') fault(`${where}.${key} must be text. Leave it "" when there is none.`);
  });
  for (const key of ['calls', 'snags', 'yours']) list(words[key], `"${key}"`).forEach((line) => text(line, `a line of "${key}"`));
  list(words.numbers, '"numbers"').forEach((row, at) => { text(row.label, `numbers[${at}].label`); text(row.value, `numbers[${at}].value`); });
  list(words.left, '"left"').forEach((row, at) => { text(row.what, `left[${at}].what`); text(row.hours, `left[${at}].hours`); });
  list(words.links, '"links"').forEach((row, at) => { text(row.title, `links[${at}].title`); text(row.href, `links[${at}].href`); });
}

// The beta pages use the same masthead as the model viewer.
export const siteCss = () => read(join(ROOT, 'game/src/viewer/site.css'));
export function siteHeader(current) {
  const logo = read(join(ROOT, 'game/public/favicon.svg')).trim();
  const links = [['viewer/', 'Asset Viewer'], ['workbench', 'Workbench'], ['feedback', 'Feedback']];
  const menu = links.map(([url, name]) => `<a href="${url}"${current === name ? ' aria-current="page"' : ''}>${name}</a>`).join('');
  return `<header class="site-head" id="top"><div><a class="brand" href="./">${logo}Portage</a>
    <nav aria-label="Beta pages">${menu}</nav><a class="play" href="./">Play beta</a></div></header>`;
}

// ---------------------------------------------------------------- pictures

function pixelSize(file) {
  const told = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const width = Number(/pixelWidth: (\d+)/.exec(told)?.[1]);
  const height = Number(/pixelHeight: (\d+)/.exec(told)?.[1]);
  if (!width || !height) throw new Error('sips could not read its size');
  return { width, height };
}

let mainCheckout;
/** The portage folders a picture path may start from: this one, and in a git worktree the main checkout too. */
function pictureRoots() {
  if (mainCheckout === undefined) {
    mainCheckout = null;
    try {
      const shared = execFileSync('git', ['-C', ROOT, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (shared.endsWith('/.git') && dirname(shared) !== ROOT) mainCheckout = dirname(shared);
    } catch { /* not a git checkout: only this folder is tried */ }
  }
  return mainCheckout ? [ROOT, mainCheckout] : [ROOT];
}

/** One picture, ready for the page, or null (with a warning) when it cannot be had. */
function preparePicture(picture, out, warn) {
  try {
    if (picture.src.startsWith('shots/')) {
      let path = picture.src;
      if (!existsSync(join(out, path))) {
        const built = join(HUB, 'site', picture.src);
        if (!existsSync(built)) { warn(`picture left off: ${picture.src} is not in ${out} or in ${join(HUB, 'site')}`); return null; }
        path = `workbench/pics/${picture.src.slice('shots/'.length)}`;
        copyFileSync(built, join(out, path));
      }
      return { alt: picture.alt, phone: path, full: path, phoneWidth: 0, ...pixelSize(join(out, path)) };
    }
    const source = pictureRoots().map((root) => resolve(root, picture.src)).find((file) => existsSync(file));
    if (!source) { warn(`picture left off: ${picture.src} was not found from ${pictureRoots().join(' or ')}`); return null; }
    const size = pixelSize(source);
    const name = slug(picture.src.replace(/^(\.\.\/)+/, '').replace(/\.\w+$/, ''));
    const make = (wide, quality) => {
      const width = Math.min(wide, size.width);
      const path = `workbench/pics/${name}-${width}.jpg`;
      const target = join(out, path);
      // An unchanged picture is not made twice.
      if (!existsSync(target) || statSync(target).mtimeMs < statSync(source).mtimeMs) {
        execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(quality), '--resampleWidth', String(width), source, '--out', target], { stdio: ['ignore', 'ignore', 'pipe'] });
      }
      return { path, width };
    };
    const phone = make(PHONE_WIDTH, 68);
    const full = make(FULL_WIDTH, 74);
    return { alt: picture.alt, phone: phone.path, full: full.path, phoneWidth: phone.width, width: full.width, height: Math.round(size.height * full.width / size.width) };
  } catch (error) {
    warn(`picture left off: ${picture.src} could not be made (${String(error.message).split('\n')[0]})`);
    return null;
  }
}

function pictureHtml(picture) {
  const two = picture.phone !== picture.full;
  // A phone is handed the small one outright. Wider screens choose by their own sharpness.
  const source = two ? `<source media="(max-width: 720px)" srcset="${escapeHtml(picture.phone)}">` : '';
  const choose = two ? ` srcset="${escapeHtml(picture.phone)} ${picture.phoneWidth}w, ${escapeHtml(picture.full)} ${picture.width}w" sizes="(min-width: 1100px) 34rem, 92vw"` : '';
  return `<figure class="pic"><a class="frame" href="${escapeHtml(picture.full)}"><picture>${source}`
    + `<img src="${escapeHtml(picture.full)}"${choose} width="${picture.width}" height="${picture.height}" loading="lazy" decoding="async" alt="${escapeHtml(picture.alt)}">`
    + `</picture></a><figcaption aria-hidden="true">${escapeHtml(picture.alt)}</figcaption></figure>`;
}

// ---------------------------------------------------------------- the page

const lines = (items, kind) => `<ul class="${kind}">${items.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`;

function nowHtml(rows) {
  return rows.map((row) => `      <div><dt>${escapeHtml(row.label)}</dt><dd>${
    row.href ? `<a class="go" href="${escapeHtml(row.href)}">${escapeHtml(row.value)}</a>` : escapeHtml(row.value)}</dd></div>`).join('\n');
}

function stepHtml(step, at, pictures, latest) {
  const part = (label, body) => `<div class="part"><h4 class="over">${label}</h4>${body}</div>`;
  const parts = [
    step.asked ? part(LABELS.asked, `<blockquote>${escapeHtml(step.asked)}</blockquote>`) : '',
    step.built.length ? part(LABELS.built[step.state], lines(step.built, 'dabs')) : '',
    step.proof.length ? part(LABELS.proof, lines(step.proof, 'dabs good')) : '',
    step.snags.length ? part(LABELS.snags, lines(step.snags, 'dabs bad')) : '',
  ].join('');
  const [, version, title] = /^(\d+\.\d+\.\d+) · (.+)$/.exec(step.title) ?? [];
  const heading = title ? `<span class="version">v${escapeHtml(version)}</span>${escapeHtml(title)}` : escapeHtml(step.title);
  return `<li class="step is-${step.state}" id="step-${at + 1}"><details${latest ? ' open' : ''}>`
    + `<summary><span class="when">${escapeHtml(step.when)}</span><span class="entry-title">${heading}</span>`
    + `<span class="entry-state">${step.state === 'done' ? '#' + (at + 1) : step.state}</span></summary>`
    + `<div class="body"><div class="parts">${parts}`
    + (step.report ? `<a class="btn" href="${escapeHtml(step.report)}">${LABELS.report}</a>` : '')
    + '</div>'
    + (pictures.length ? `<div class="pics" aria-label="Screenshots">${pictures.map(pictureHtml).join('')}</div>` : '')
    + '</div></details></li>';
}

const ledgerHtml = (rows, name, value) => rows.map((row) => `<div><dt>${escapeHtml(row[name])}</dt><dd>${escapeHtml(row[value])}</dd></div>`).join('');

/**
 * Build the page into `out`. Returns what it did, warnings included.
 * `words` is for the tests: the page is made from that instead of hub/workbench.json.
 * `publicCopy` leaves off every report and link that does not leave the folder (see "Public" at the top).
 */
export function buildWorkbench(out, { words = JSON.parse(read(join(HUB, 'workbench.json'))), say = (text) => console.log(`[workbench] ${text}`), publicCopy = false } = {}) {
  const folder = resolve(out);
  const warnings = [];
  const warn = (text) => { warnings.push(text); say(`WARNING: ${text}`); };
  checkWords(words);

  if (publicCopy) {
    const leaves = (href) => /^[a-z]+:/i.test(href);
    const links = words.links.filter((link) => leaves(link.href));
    const reports = words.steps.filter((step) => step.report && !leaves(step.report)).length;
    say(`public copy: ${reports} reports and ${words.links.length - links.length} links stay on the home network`);
    words = { ...words, links, steps: words.steps.map((step) => ({ ...step, report: leaves(step.report) ? step.report : '' })) };
  }

  mkdirSync(join(folder, 'workbench/fonts'), { recursive: true });
  mkdirSync(join(folder, 'workbench/pics'), { recursive: true });
  const fonts = readdirSync(FONTS).filter((name) => name.endsWith('.woff2'));
  for (const name of fonts) copyFileSync(join(FONTS, name), join(folder, 'workbench/fonts', name));
  writeFileSync(join(folder, 'workbench/workbench.js'), read(join(HUB, 'src/entries.js')) + read(join(HUB, 'src/workbench.js')));

  let shown = 0;
  let asked = 0;
  const steps = words.steps.map((step, at) => {
    const pictures = step.pictures.map((picture) => preparePicture(picture, folder, warn)).filter(Boolean);
    shown += pictures.length;
    asked += step.pictures.length;
    return stepHtml(step, at, pictures, at === words.steps.length - 1);
  });

  // A report or link that goes nowhere in this folder is worth a line, never a failure: the hub builds those pages.
  const local = [...words.steps.map((step) => step.report), ...words.links.map((link) => link.href)]
    .filter((href) => href && !href.startsWith('#') && !/^[a-z]+:/i.test(href) && !existsSync(join(folder, href.replace(/[?#].*$/, ''))));
  if (local.length) warn(`${local.length} links point at pages that are not in ${folder} (${local.slice(0, 3).join(', ')}${local.length > 3 ? ', ...' : ''}). The hub build makes them.`);

  const html = fill(read(join(HUB, 'src/workbench.html')), {
    css: `${siteCss()}\n${read(join(HUB, 'src/workbench.css')).trim()}`,
    title: escapeHtml(words.title),
    subtitle: escapeHtml(words.subtitle),
    updated: escapeHtml(words.updated),
    ask: escapeHtml(words.ask),
    now: nowHtml(words.now),
    header: siteHeader('Workbench'),
    count: String(steps.length),
    steps: steps.reverse().join('\n'),
    calls: lines(words.calls, 'ticks'),
    wrong: lines(words.snags, 'dabs bad'),
    numbers: ledgerHtml(words.numbers, 'label', 'value'),
    left: ledgerHtml(words.left, 'what', 'hours'),
    yours: lines(words.yours, 'boxes'),
    links: words.links.map((link) => `<li><a href="${escapeHtml(link.href)}">${escapeHtml(link.title)}</a></li>`).join(''),
    ...Object.fromEntries(Object.entries(LABELS).filter(([, label]) => typeof label === 'string').map(([key, label]) => [`label_${key}`, label])),
  });
  writeFileSync(join(folder, 'workbench.html'), html);
  say(`workbench.html ${words.steps.length} steps, ${shown} of ${asked} pictures, ${fonts.length} fonts, ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB of HTML: ${folder}`);
  return { file: join(folder, 'workbench.html'), warnings, pictures: shown };
}

// ---------------------------------------------------------------- run

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flag = process.argv.indexOf('--out');
  const wordsFlag = process.argv.indexOf('--words');
  if (flag < 0 || !process.argv[flag + 1] || (wordsFlag >= 0 && !process.argv[wordsFlag + 1])) {
    console.error('Say where to build: node hub/workbench.mjs --out <folder> [--public] [--words <file>]');
    process.exit(1);
  }
  const wordsFile = wordsFlag >= 0 ? resolve(process.argv[wordsFlag + 1]) : join(HUB, 'workbench.json');
  buildWorkbench(process.argv[flag + 1], { words: JSON.parse(read(wordsFile)), publicCopy: process.argv.includes('--public') });
}
