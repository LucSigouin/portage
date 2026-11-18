// Builds the beta's map viewer: the country room alone, read-only, for https://sigouin.net/portage-beta/viewer.
//   node deploy/build-beta-viewer.mjs <beta's built folder> <scratch folder>
// It builds game/viewer.html of the checkout this script sits in, as the beta (PORTAGE_CHANNEL=beta), with its files
// addressed under /portage-beta/ like the game's, into the scratch folder. Then it adds those files to the beta's built
// folder (the game's, from deploy/deploy-beta.sh), so they are tested, uploaded and hash-checked with the game.
// A file already there is never replaced: the same name with other bytes stops the build, and index.html (the game's
// page) is never touched. The page stays viewer.html, which Cloudflare Pages serves at /portage-beta/viewer.
// VITE_PORTAGE_GAME says it is a published copy and where the beta game is; VITE_PORTAGE_COUNTRY=only makes it the
// country room alone (game/src/viewer/rooms.ts). A build has no pin code: the pins load only on the dev server.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'game');
const BASE = '/portage-beta/';
const TITLE = 'Portage beta: the map';
const [distArgument, scratchArgument] = process.argv.slice(2);
if (!distArgument || !scratchArgument) {
  console.error('Say where: node deploy/build-beta-viewer.mjs <beta\'s built folder> <scratch folder>');
  process.exit(1);
}
const dist = resolve(distArgument);
const scratch = resolve(scratchArgument);
if (!existsSync(join(dist, 'index.html'))) {
  console.error(`${dist} has no index.html: build the beta game into it first.`);
  process.exit(1);
}

process.env.VITE_PORTAGE_GAME = BASE;
process.env.VITE_PORTAGE_COUNTRY = 'only';
process.env.PORTAGE_CHANNEL = 'beta';
const { build } = await import(join(GAME, 'node_modules/vite/dist/node/index.js'));
await build({
  root: GAME,
  base: BASE,
  logLevel: 'warn',
  build: { outDir: scratch, emptyOutDir: true, rollupOptions: { input: join(GAME, 'viewer.html') } },
});
const page = join(scratch, 'viewer.html');
if (!existsSync(page)) {
  console.error('The build made no viewer.html.');
  process.exit(1);
}
if (existsSync(join(scratch, 'index.html'))) {
  console.error('The viewer build made an index.html: it would stand in for the beta game\'s page.');
  process.exit(1);
}
const html = readFileSync(page, 'utf8');
if (!html.includes('<title>Portage workshop: assets</title>')) {
  console.error('viewer.html has another title than "Portage workshop: assets": look at the rename below.');
  process.exit(1);
}
writeFileSync(page, html.replace('<title>Portage workshop: assets</title>', `<title>${TITLE}</title>`));

const files = [];
const walk = (folder) => {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) walk(path);
    else files.push(path);
  }
};
walk(scratch);
// Every name is checked before one file is copied, so a clash leaves the beta's folder as the game built it.
const toAdd = [];
let shared = 0;
for (const file of files) {
  const name = relative(scratch, file);
  const target = join(dist, name);
  if (!existsSync(target)) {
    toAdd.push([file, target]);
  } else if (readFileSync(target).equals(readFileSync(file))) {
    shared += 1;
  } else {
    console.error(`The viewer and the game both have ${name}, with other bytes. Nothing of the viewer was added.`);
    process.exit(1);
  }
}
for (const [file, target] of toAdd) {
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file, target);
}
const added = toAdd.length;
console.log(`built the beta's map viewer: viewer.html and ${files.length - 1} more files, ${added} added to ${dist}, ${shared} the game already had`);
