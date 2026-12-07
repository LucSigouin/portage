// Portage hub: one static site with everything in the project, for opening from another computer.
//
// HOW TO
//   Rebuild:  node /Users/ls/Claude-Workspace/portage/hub/build.mjs
//   Words:    node /Users/ls/Claude-Workspace/portage/hub/build.mjs --words
//             (after a change to hub.json, workbench.json, a report or a report page: it leaves the game and the
//             thumbnails as they are, so it takes seconds and needs no test lock)
//   Check:    node /Users/ls/Claude-Workspace/portage/hub/check.mjs     (exit 1 = something is broken)
//   Serve:    python3 /Users/ls/Claude-Workspace/portage/hub/serve.py   (not `python3 -m http.server`: it drops requests under load)
//             (start it from a CNVS shell node, page 3, never as a background process)
//   Open:     http://100.110.210.9:5230/ (Tailscale, never changes) or the Mac's current network address on port 5230
//             (that one changes when the Mac moves: update "addresses" in hub.json)
//
// KEEPING IT CURRENT
//   Edit hub/hub.json only: the status lists and the links. Its "_how" lines explain the shape. Then rebuild and check.
//   The server keeps running through a rebuild. Reload the page.
//
// WHAT THE BUILD DOES (everything it writes lands in hub/site/, nothing else is touched)
//   game/          the game, built with its own vite, relative base so it works under a sub-path
//   shots/         thumbnails, downscaled to JPEG with sips
//   docs/          every hub.json link that has "from": that markdown file rendered to HTML
//   pages/         every hub.json link that has "page": that finished HTML page, with its pictures as JPEGs
//   index.html     the hub page: hub.json poured into src/hub.html with src/style.css inlined
//   workbench.html the debrief page for a phone: workbench.json poured into src/workbench.html (see workbench.mjs)
//   feedback.html  the feedback page: feedback.json poured into src/feedback.html (see feedback.mjs)
//
// No dependencies of its own. It borrows vite from each project's node_modules.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { escapeHtml, firstHeading, renderMarkdown } from './src/markdown.mjs';
import { buildWorkbench } from './workbench.mjs';
import { buildFeedback } from './feedback.mjs';

const HUB = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HUB, '..');
const SITE = join(HUB, 'site');
const SCRATCH = resolve(ROOT, 'scratch');

/** The vite projects to build. `pages` are the entry pages, relative to the project folder. */
const APPS = [
  { from: 'game', to: 'game', pages: ['index.html', 'audio-lab.html'] },
];

/** Where thumbnails come from. Every matching PNG becomes shots/<name>. */
const PICTURES = [
  { folder: join(SCRATCH, 'client/shots'), match: /^([a-z]+)\.png$/, name: (found) => `game-${found[1]}.jpg` },
];
const THUMBNAIL_LONG_SIDE = 480;

/** Dev server ports named in the reports, and the hub copy each one maps to. */
const DEV_PORTS = { 5220: 'game/' };

const startedAt = Date.now();
const say = (text) => console.log(`[hub] ${text}`);
const read = (path) => readFileSync(path, 'utf8');
const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!(key in values)) throw new Error(`The template asks for {{${key}}} and the build has no value for it.`);
  return values[key];
});
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Remove one of the site's own folders. Refuses anything outside hub/site/. */
function clearSiteFolder(name) {
  const target = join(SITE, name);
  if (relative(SITE, target).startsWith('..')) throw new Error(`Refusing to remove ${target}: not inside hub/site/.`);
  rmSync(target, { recursive: true, force: true });
}

// ---------------------------------------------------------------- hub.json

const hub = JSON.parse(read(join(HUB, 'hub.json')));
const allLinks = hub.sections.flatMap((section) => section.groups.flatMap((group) => group.links));
for (const link of allLinks) {
  for (const field of ['title', 'href', 'see']) {
    if (typeof link[field] !== 'string' || link[field] === '') {
      throw new Error(`hub.json: a link is missing "${field}": ${JSON.stringify(link).slice(0, 120)}`);
    }
  }
}

// ---------------------------------------------------------------- vite apps

async function buildApp({ from, to, pages }) {
  const folder = join(ROOT, from);
  // Each project's own vite, so the build matches what its dev server runs.
  const vite = await import(pathToFileURL(join(folder, 'node_modules/vite/dist/node/index.js')).href);
  const input = Object.fromEntries(pages.map((page) => [page.replace(/\.html$/, ''), join(folder, page)]));
  await vite.build({
    root: folder,
    base: './',
    // Load the project's config by plain import. The default loader writes a temp file into the project.
    configLoader: 'native',
    logLevel: 'warn',
    // The bundles hold three.js. Their size is known, so the size warning is turned off here.
    build: { outDir: join(SITE, to), emptyOutDir: true, chunkSizeWarningLimit: 4000, rollupOptions: { input } },
  });
  say(`${to}/ built from ${from}/ with vite ${vite.version} (${pages.join(', ')})`);
}

// ---------------------------------------------------------------- thumbnails

function makeThumbnails() {
  clearSiteFolder('shots');
  mkdirSync(join(SITE, 'shots'), { recursive: true });
  let count = 0;
  for (const { folder, match, name } of PICTURES) {
    for (const file of readdirSync(folder).sort()) {
      const found = match.exec(file);
      if (!found) continue;
      execFileSync('sips', [
        '-Z', String(THUMBNAIL_LONG_SIDE), '-s', 'format', 'jpeg', '-s', 'formatOptions', '72',
        join(folder, file), '--out', join(SITE, 'shots', name(found)),
      ], { stdio: ['ignore', 'ignore', 'inherit'] });
      count++;
    }
  }
  say(`shots/ ${count} thumbnails`);
}

// ---------------------------------------------------------------- docs

/** Links inside a doc: dev-server addresses go to the hub copy, web links stay, Mac file paths become plain text. */
function rewriteDocLink(href) {
  const local = /^https?:\/\/(?:localhost|127\.0\.0\.1):(\d+)\/?(.*)$/.exec(href);
  if (local) return DEV_PORTS[local[1]] ? `../${DEV_PORTS[local[1]]}${local[2]}` : null;
  return /^https?:\/\//.test(href) ? href : null;
}

function buildDocs(css) {
  clearSiteFolder('docs');
  mkdirSync(join(SITE, 'docs'), { recursive: true });
  const template = read(join(HUB, 'src/doc.html'));
  let count = 0;
  for (const link of allLinks.filter((each) => each.from)) {
    if (!/^docs\/[\w-]+\.html$/.test(link.href)) throw new Error(`hub.json: "${link.title}" has "from", so its href must be docs/<name>.html, not ${link.href}`);
    const source = resolve(ROOT, link.from);
    if (!existsSync(source)) throw new Error(`hub.json: "${link.title}" is built from ${source}, which does not exist.`);
    const markdown = read(source);
    writeFileSync(join(SITE, link.href), fill(template, {
      css,
      name: escapeHtml(hub.name),
      title: escapeHtml(firstHeading(markdown) ?? link.title),
      source: escapeHtml(source),
      body: renderMarkdown(markdown, { rewriteLink: rewriteDocLink }),
    }));
    count++;
  }
  say(`docs/ ${count} pages`);
}

// ---------------------------------------------------------------- report pages

/** Pictures on a report page: sharp enough to read the game's small lettering, light enough for a phone. */
const PAGE_PICTURE_LONG_SIDE = 1920;
const PAGE_PICTURE_QUALITY = 85;

/** The longer side of a picture in pixels, as sips reads it. */
function longSide(file) {
  const facts = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8' });
  const sides = [...facts.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((found) => Number(found[1]));
  if (sides.length !== 2) throw new Error(`report page: sips could not read the size of ${file}.`);
  return Math.max(...sides);
}

/**
 * A hub.json link with "page" is a finished HTML page in scratch that brings its own pictures (a review page).
 * It lands at the link's href: pages/<name>/<the page's own file name>. Each picture it names comes along as a JPEG.
 * Each page it links to in its own folder comes along the same way. A named file that is missing stops the build.
 */
function copyPages() {
  clearSiteFolder('pages');
  let pages = 0;
  let pictures = 0;
  for (const link of allLinks.filter((each) => each.page)) {
    const source = resolve(ROOT, link.page);
    const sourceFolder = dirname(source);
    if (!/^pages\/[\w-]+\/[\w-]+\.html$/.test(link.href) || basename(link.href) !== basename(source)) {
      throw new Error(`hub.json: "${link.title}" has "page", so its href must be pages/<name>/${basename(source)}, not ${link.href}`);
    }
    const targetFolder = dirname(join(SITE, link.href));
    mkdirSync(targetFolder, { recursive: true });
    const waiting = [basename(source)];
    const copied = new Set();
    while (waiting.length > 0) {
      const name = waiting.shift();
      if (copied.has(name)) continue;
      copied.add(name);
      const file = join(sourceFolder, name);
      if (!existsSync(file)) throw new Error(`hub.json: "${link.title}" needs ${file}, which does not exist.`);
      let html = read(file).replace(/\b(src|href)="([^"#][^"]*)"/g, (whole, attribute, path) => {
        if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return whole; // a web address or a data: picture stays as it is
        const named = resolve(sourceFolder, path);
        if (relative(sourceFolder, named).startsWith('..')) throw new Error(`report page: ${file} names "${path}", which is outside its own folder.`);
        if (!existsSync(named)) throw new Error(`report page: ${file} names "${path}", which is missing.`);
        if (/^[\w-]+\.html$/.test(path)) {
          waiting.push(path);
          return whole;
        }
        if (!/\.(?:png|jpe?g)$/i.test(path)) throw new Error(`report page: ${file} names "${path}". A report page may name pictures (png, jpg) and pages beside it, nothing else.`);
        const picture = path.replace(/\.\w+$/, '.jpg');
        const target = join(targetFolder, picture);
        if (!existsSync(target)) {
          mkdirSync(dirname(target), { recursive: true });
          // sips -Z also enlarges a small picture, so it is asked only to shrink.
          const shrink = longSide(named) > PAGE_PICTURE_LONG_SIDE ? ['-Z', String(PAGE_PICTURE_LONG_SIDE)] : [];
          execFileSync('sips', [
            ...shrink, '-s', 'format', 'jpeg', '-s', 'formatOptions', String(PAGE_PICTURE_QUALITY),
            named, '--out', target,
          ], { stdio: ['ignore', 'ignore', 'inherit'] });
          pictures++;
        }
        return `${attribute}="${picture}"`;
      });
      // The workbench is the way back: a report page has no navigation of its own.
      html = html.replace(/<body([^>]*)>/, '<body$1><p style="margin:0;padding:8px 16px;font:14px system-ui,sans-serif"><a href="../../workbench.html" style="color:inherit">&larr; Portage workbench</a></p>');
      const left = (html.match(/localhost|127\.0\.0\.1|file:\/\//g) ?? []).length;
      if (left) say(`WARNING: ${link.href.replace(/[^/]+$/, name)} still holds ${left} localhost or file:// mentions`);
      writeFileSync(join(targetFolder, name), html);
      pages++;
    }
  }
  say(`pages/ ${pages} pages, ${pictures} pictures`);
}

// ---------------------------------------------------------------- hub page

function keysHtml(keys) {
  const lines = keys.map((line) => {
    const cut = line.indexOf(':');
    if (cut < 0) return `<li>${escapeHtml(line)}</li>`;
    const names = line.slice(0, cut).split(',').map((name) => `<kbd>${escapeHtml(name.trim())}</kbd>`).join('');
    return `<li>${names} ${escapeHtml(line.slice(cut + 1).trim())}</li>`;
  });
  return `<ul class="keys" aria-label="Keys">${lines.join('')}</ul>`;
}

const linkKind = (link) => (link.thumb ? 'shot' : link.keys ? 'feature' : 'row');

function shotHtml(link) {
  const href = escapeHtml(link.href);
  const also = (link.also ?? []).map((extra) => `<a href="${escapeHtml(extra.href)}">${escapeHtml(extra.title)}</a>`).join(' · ');
  // One link holds the picture and the title, so a keyboard or screen reader meets each target once.
  return `<li><a class="card" href="${href}"><span class="pic"><img src="${escapeHtml(link.thumb)}" alt="" width="480" height="270" loading="lazy"></span>`
    + `<span class="title">${escapeHtml(link.title)}</span></a>`
    + `<p class="see">${escapeHtml(link.see)}</p>`
    + (also ? `<p class="also">${also}</p>` : '')
    + '</li>';
}

const featureHtml = (link) => `<div class="feature"><div><a class="go" href="${escapeHtml(link.href)}">${escapeHtml(link.title)}</a>`
  + `<p class="see">${escapeHtml(link.see)}</p></div>${keysHtml(link.keys)}</div>`;

const rowHtml = (link) => `<li><a href="${escapeHtml(link.href)}">${escapeHtml(link.title)}</a><span class="see">${escapeHtml(link.see)}</span></li>`;

/** A group's links in hub.json order. Neighbours of the same kind share one list. */
function linksHtml(links) {
  const html = [];
  for (let at = 0; at < links.length;) {
    const kind = linkKind(links[at]);
    const run = [];
    while (at < links.length && linkKind(links[at]) === kind) run.push(links[at++]);
    if (kind === 'feature') html.push(run.map(featureHtml).join('\n'));
    if (kind === 'shot') html.push(`<ul class="shots">${run.map(shotHtml).join('\n')}</ul>`);
    if (kind === 'row') html.push(`<ul class="rows">${run.map(rowHtml).join('\n')}</ul>`);
  }
  return html.join('\n');
}

function buildHubPage(css) {
  const statusRow = (key, label, emptyText) => {
    const lines = hub.status[key] ?? [];
    const list = lines.length
      ? `<ul>${lines.map((line) => `<li>${typeof line === 'string' ? escapeHtml(line) : `<a href="${escapeHtml(line.href)}">${escapeHtml(line.text)}</a>`}</li>`).join('')}</ul>`
      : `<p class="none">${emptyText}</p>`;
    return `    <div class="row ${key}"><h3>${label}</h3>${list}</div>`;
  };
  // What Luc has to do comes first.
  const status = [
    statusRow('waiting', 'Waiting on Luc', 'Nothing.'),
    statusRow('running', 'Running now', 'Nothing.'),
    statusRow('done', 'Done', 'Nothing yet.'),
  ].join('\n');

  const sections = hub.sections.map((section) => {
    const groups = section.groups.map((group) => '<div class="group">'
      + (group.title ? `<h3>${escapeHtml(group.title)}</h3>` : '')
      + (group.note ? `<p class="note">${escapeHtml(group.note)}</p>` : '')
      + linksHtml(group.links)
      + '</div>').join('\n');
    return `  <section class="section" id="${slug(section.title)}"><h2>${escapeHtml(section.title)}</h2>`
      + (section.note ? `<p class="note">${escapeHtml(section.note)}</p>` : '')
      + `\n${groups}\n  </section>`;
  }).join('\n');

  writeFileSync(join(SITE, 'index.html'), fill(read(join(HUB, 'src/hub.html')), {
    css,
    name: escapeHtml(hub.name),
    pitch: escapeHtml(hub.pitch),
    updated: escapeHtml(hub.updated),
    nav: hub.sections.map((section) => `<a href="#${slug(section.title)}">${escapeHtml(section.title)}</a>`).join(''),
    status,
    sections,
    addresses: hub.addresses.map((address) =>
      `        <li>${escapeHtml(address.label)}: <a href="${escapeHtml(address.url)}"><code>${escapeHtml(address.url)}</code></a></li>`).join('\n'),
    rebuild: escapeHtml(hub.rebuild),
  }));
  say(`index.html ${allLinks.length} links in ${hub.sections.length} sections`);
}

// ---------------------------------------------------------------- run

// --words: see "Words" at the top.
const wordsOnly = process.argv.includes('--words');
mkdirSync(SITE, { recursive: true });
if (!wordsOnly) {
  for (const app of APPS) await buildApp(app);
  makeThumbnails();
}
const css = read(join(HUB, 'src/style.css')).trim();
buildDocs(css);
copyPages();
buildHubPage(css);
buildWorkbench(SITE, { say });
buildFeedback(SITE, { say });
say(`done in ${((Date.now() - startedAt) / 1000).toFixed(1)} s: ${SITE}`);
