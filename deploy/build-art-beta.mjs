// Build a standalone Portage beta in a new staging directory. No uploads.
// node deploy/build-art-beta.mjs <new-folder> [path-to-current-portage-site]
import {cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {build} from '../game/node_modules/vite/dist/node/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const game = join(root, 'game');
assert(process.argv[2], 'Supply a new staging folder');
const output = resolve(process.argv[2]);
const base = resolve(process.argv[3] || join(root, '../personal/sigouin-net/portage/site'));
assert(!existsSync(output), 'Use a fresh folder to avoid overwriting existing work');
assert(existsSync(join(base, '_headers')));
const read = name => readFileSync(join(output, name), 'utf8');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const original = readFileSync(join(game, 'art-comparisons.html'), 'utf8');
const ids = [...original.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]);
assert.equal(new Set(ids).size, 118);
assert.equal(ids.length, 118);
cpSync(base, output, {recursive:true, filter: path => !path.split('/').at(-1).startsWith('.')});

// Retain the previously served asset URLs for existing sessions, as well as
// the public viewer, Workbench, feedback history and policy.
process.env.PORTAGE_RELAY = '/relay';
await build({ root: game, base: '/', mode: 'beta', logLevel: 'warn',
  build: { outDir: output, emptyOutDir: false } });
const entry = read('index.html').match(/src="\/(assets\/index-[\w-]+\.js)"/)[1];
const js = read(entry);
assert(/1\.0\.931 · [a-f0-9]{7,12}/.test(js) && js.includes('/art-comparisons'));
assert(js.includes('/relay') && !js.includes('wss://portage.sigouin.net/relay'));
assert.equal((js.match(/version:`1\.0\.\d+`/g) || []).length, 16);
for (const name of ['trailer.mp4','trailer.html','trailer.jpg','trailer.en.vtt','workbench.html','feedback.html','viewer/index.html','404.html']) {
  assert.equal(hash(readFileSync(join(output,name))), hash(readFileSync(join(base,name))), name);
}

// Extract the original bytes into cacheable same-origin files. The 40 MB
// self-contained book stays intact on disk. Turn sheets load on demand.
const dir = 'assets/art';
mkdirSync(join(output,dir), {recursive:true});
function asset(bytes, ext) {
  const name = dir + '/' + hash(bytes).slice(0,24) + '.' + ext;
  writeFileSync(join(output, name), bytes);
  return '/' + name;
}
const extensions = {'image/webp':'webp','image/svg+xml':'svg','image/png':'png','image/jpeg':'jpg','font/woff2':'woff2'};
let html = original.replace(/data:([\w+/-]+);base64,([a-zA-Z\d+/=]+)/g, (_, mime, data) => {
  assert(extensions[mime], mime);
  return asset(Buffer.from(data,'base64'), extensions[mime]);
});
// Network images can report their dimensions before their pixels arrive.
// Keep the still pair visible until both rotation sheets have loaded.
assert(html.includes('turns.some(atlas=>!atlas.naturalWidth)'));
html = html.replace('turns.some(atlas=>!atlas.naturalWidth)', 'turns.some(atlas=>!atlas.complete||!atlas.naturalWidth)');
html = html.replace(/<script>([\s\S]*?)<\/script>/, (_, source) => '<script src="' + asset(source,'js') + '"></script>')
  .replaceAll('<img draggable="false"', '<img loading="lazy" decoding="async" draggable="false"')
  .replace('Concepts only · Game art unchanged','<a href="/">Play the beta</a> · Some studies are for preview only');
assert(!/base64,|<script>|localhost|127\.0\.0\.1|file:\/\/|\/Users\//.test(html));
assert.equal((html.match(/data-turn="/g) || []).length,110);
assert.equal((html.match(/<section id=/g) || []).length,118);
writeFileSync(join(output,'art-comparisons.html'), html);
if (!read('_headers').includes('\n/art-comparisons\n')) {
  writeFileSync(join(output,'_headers'), read('_headers') + '\n/art-comparisons\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n');
}

// Use the exact illustrated guide images reviewed in the book, without the
// superseded full-canoe annotation rings. Preserve the old game source.
let guides = 0;
for (const section of html.split('<section id="').slice(1)) {
  const id = section.split('"')[0];
  const after = [...section.matchAll(/<img [^>]*?src="\/(assets\/art\/\w+\.webp)"/g)][1]?.[1];
  if (id.startsWith('public/upgrades/fit-') || /^attachment\/(planter|firebox|rain_catcher)$/.test(id)) {
    assert(after, id);
    const name = id.startsWith('public/') ? id.slice(7) : 'upgrades/' + id.slice(11) + '.webp';
    assert(existsSync(join(output,name)), name);
    cpSync(join(output, after), join(output,name));
    guides++;
  }
}
assert.equal(guides, 19);
console.log({entry, guides, comparisons:ids.length, files:readdirSync(join(output,dir)).length, html:Buffer.byteLength(html), output});
