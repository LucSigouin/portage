// Fails if any file in a built folder holds a word only the country room's pins have: the pin panel
// (game/src/viewer/pins.ts), the dev server's pin endpoint (game/src/viewer/pinbook.ts, the `portage-pins` plugin
// in game/vite.config.ts) or the pin words on screen. The pins are the dev server's alone; a published copy has none.
//   node deploy/check-pin-words.mjs <built folder> [more folders...]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const PIN_WORDS = [
  '__pins', 'Save pin', 'Delete for good', 'mountPins', 'answerPins', 'pictureReady', 'trash/',
  'Pins dropped in the Portage', 'What to fix or add here', 'New pin', 'drop a pin', 'let go of a pin', 'the ground to pin it',
  'Pins are dropped', 'Pins are on the dev server',
];

const folders = process.argv.slice(2);
if (folders.length === 0) {
  console.error('Say which built folder to check: node deploy/check-pin-words.mjs <folder>');
  process.exit(1);
}
const files = [];
const walk = (folder) => {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) walk(path);
    else files.push(path);
  }
};
for (const folder of folders) walk(folder);
const found = [];
for (const file of files) {
  const text = readFileSync(file, 'latin1');
  for (const word of PIN_WORDS) if (text.includes(word)) found.push(`${relative(folders[0], file)}: "${word}"`);
}
console.log(`pin words: ${files.length} files, ${found.length} found`);
for (const line of found) console.log(`  ${line}`);
if (files.length === 0) {
  console.log('PIN WORDS FAIL: no files to check');
  process.exit(1);
}
console.log(found.length === 0 ? 'PIN WORDS PASS' : 'PIN WORDS FAIL');
process.exit(found.length === 0 ? 0 : 1);
