// A top-down picture of one lake layout, in the ink and wash look: the game's own paper map as SVG.
//
//   node game/tools/lake-preview.mjs --layout c --out /abs/path/c.svg [--game]
//
// It draws only what the paper map's list holds (src/interface/papermap.ts), with the game's own ink layers
// (src/interface/paperink.ts): the tool and the game share both, so what the tool shows is what the map panel
// shows. With --game, the list is the game's (a tent at each place's camp); without it, a tent at every slot of
// the layout. 1100 x 1500 units, north at the top. No scripts, no words, no letters, no numbers on it.
import { writeFileSync } from 'node:fs';
import { LAKE_LAYOUTS_BY_ID } from '../src/data/lakes.ts';
import { gamePaperMap, paperMap } from '../src/interface/papermap.ts';
import { PAPER_COLOUR, paperInk } from '../src/interface/paperink.ts';

const argument = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && process.argv[at + 1] ? process.argv[at + 1] : fallback;
};
const layout = LAKE_LAYOUTS_BY_ID[argument('layout', '')];
const out = argument('out', '');
if (!layout || !out) {
  console.error('Usage: node lake-preview.mjs --layout <a|b|c> --out <file.svg> [--game]');
  process.exit(1);
}

const map = process.argv.includes('--game') ? gamePaperMap() : paperMap(layout);
const layers = paperInk(map);
const width = map.eastX - map.westX;
const height = map.southZ - map.northZ;

const parts = [];
parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${map.westX} ${map.northZ} ${width} ${height}" width="${width / 2}" height="${height / 2}">`);
const softs = [...new Set(layers.map((layer) => layer.soften).filter((soften) => soften))];
parts.push(`<defs>${softs.map((soften, index) => `<filter id="soft${index}" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${(soften / 2).toFixed(2)}"/></filter>`).join('')}</defs>`);
parts.push(`<rect x="${map.westX}" y="${map.northZ}" width="${width}" height="${height}" fill="${PAPER_COLOUR}"/>`);
for (const layer of layers) {
  const attributes = [
    `d="${layer.d}"`,
    `fill="${layer.fill ?? 'none'}"`,
    layer.fillRule ? `fill-rule="${layer.fillRule}"` : '',
    layer.stroke ? `stroke="${layer.stroke}" stroke-width="${layer.width?.toFixed(2) ?? 1}" stroke-linecap="round" stroke-linejoin="round"` : '',
    layer.dash ? `stroke-dasharray="${layer.dash.map((dash) => dash.toFixed(1)).join(' ')}"` : '',
    layer.opacity !== undefined ? `opacity="${layer.opacity}"` : '',
    layer.soften ? `filter="url(#soft${softs.indexOf(layer.soften)})"` : '',
  ].filter(Boolean);
  if (layer.d) parts.push(`<path ${attributes.join(' ')}/>`);
}
parts.push('</svg>');

const svg = parts.join('\n');
// The list holds no text, the layers no word: nothing drawn here can name a place. Checked on the way out.
for (const banned of ['<text', '<tspan', '<script', '<title', '<desc', 'font']) {
  if (svg.includes(banned)) { console.error(`The picture has ${banned} in it.`); process.exit(1); }
}
writeFileSync(out, `${svg}\n`);
console.log(`${out}: ${(svg.length / 1024).toFixed(0)} KB, ${layers.length} layers, ${map.trees.length} trees, ${map.tents.length} tents, ${map.trails.length} trails`);
