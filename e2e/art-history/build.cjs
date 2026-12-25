// Local Caddie sheets. Original captures stay outside the game and deploy trees.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const font = fs.readFileSync(
  path.join(__dirname, '../../game/src/interface/fonts/im-fell-english-latin-400-normal.woff2'),
  'base64',
);
const escape = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const identifier = /^[a-zA-Z0-9_-]+$/;
function image(folder, scene, frame) {
  const { id } = scene,
    { tag, width, quality } = frame;
  if (!Number.isInteger(width) || width < 1 || !Number.isInteger(quality) || quality < 1 || quality > 100)
    throw Error('Invalid frame size or quality');
  if (!identifier.test(id) || !identifier.test(tag)) throw Error('Invalid scene or pass identifier');
  const file = path.join(folder, id + '-' + tag + '.jpg');
  const hash = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if (frame.hash && frame.hash !== hash) throw Error('Archived capture has changed: ' + file);
  frame.hash = hash;
  const cache = path.join(folder, 'mobile', width + '-' + quality);
  const src = path.join(cache, hash + '.webp');
  if (!fs.existsSync(src)) {
    fs.mkdirSync(cache, { recursive: true });
    const tmp = src + '.' + process.pid;
    execFileSync('cwebp', ['-quiet', '-m', '4', '-q', String(quality), '-resize', String(width), '0', file, '-o', tmp]);
    fs.renameSync(tmp, src);
  }
  return 'data:image/webp;base64,' + fs.readFileSync(src, 'base64');
}
function atomic(file, data) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}
function render(manifest, book) {
  const folder = path.dirname(manifest);
  const { shots, tour = [], label = 'Every map pass', review, checks, log = [], multi = false } = book;
  let count = 0;
  const data = shots.map((scene) => {
    const frames = scene.frames.map((frame) => ({ ...frame, src: image(folder, scene, frame) }));
    if (frames.length < 2 || ['hash', 'src'].some((key) => new Set(frames.map((f) => f[key])).size !== frames.length))
      throw Error('Need distinct renders for ' + scene.id);
    count += frames.length;
    return { ...scene, frames };
  });
  if (!data.length) throw Error('No matching before/after pairs');
  if (['hash', 'src'].some((key) => new Set(tour.map(([i, k]) => data[i].frames[k][key])).size !== tour.length))
    throw Error('Duplicate tour render');
  const tokens = {
    MULTI: String(multi),
    'Every map pass': JSON.stringify(label).slice(1, -1).replaceAll("'", '\\u0027').replaceAll('<', '\\u003c'),
    PASSLIST: JSON.stringify(tour),
    SERIESDATA: JSON.stringify(book.series ?? []).replaceAll('<', '\\u003c'),
    FONTDATA: font,
    REVIEW: escape(review),
    CHECKS: escape(checks),
    LOGCOUNT: count,
    LOGDATA: log.map((s) => '<p>' + escape(s) + '</p>').join(''),
    // Original hashes, camera data and encoder settings stay in the manifest.
    // Leave the card's byte budget for the two sides of each comparison.
    CAPTURES: JSON.stringify(data, ['id', 'name', 'group', 'tall', 'frames', 'tag', 'title', 'note', 'review', 'src']).replaceAll('<', '\\u003c'),
  };
  const html = fs
    .readFileSync(path.join(__dirname, 'history.html'), 'utf8')
    .replace(
      /MULTI|Every map pass|PASSLIST|SERIESDATA|FONTDATA|REVIEW|CHECKS|LOGCOUNT|LOGDATA|CAPTURES/g,
      (key) => tokens[key],
    );
  const bytes = Buffer.byteLength(html);
  if (bytes >= 20 * 1024 * 1024) throw Error('Page exceeds 20 MiB. Split the book before adding more captures.');
  const output = manifest.replace(/\.passes\.json$/, '.html');
  if (output === manifest) throw Error('Expected name.passes.json');
  atomic(manifest, JSON.stringify(book, null, 2) + '\n');
  atomic(output, html);
  console.log(path.basename(output), data.length, count, bytes);
}
// Append only to existing fixed-camera series. Choose a changed view for
// the tour and reject unchanged submissions before replacing the sheet.
function append(manifest, book, tag, title, note, preferred) {
  if (!identifier.test(tag) || !title || !note) throw Error('Expected tag, title and caption');
  const folder = path.dirname(manifest);
  const changed = [];
  for (const [i, scene] of book.shots.entries()) {
    const { id, frames } = scene;
    if (frames.some((f) => f.tag === tag)) throw Error('Already recorded: ' + tag);
    if (!fs.existsSync(path.join(folder, id + '-' + tag + '.jpg'))) continue;
    if (scene.camera && JSON.stringify(scene.camera) !== JSON.stringify(readCameras(folder, tag)[id]?.camera))
      throw Error('Camera changed for ' + id);
    const { quality, width } = frames.at(-1);
    const n = String(book.multi || !book.tour?.length ? frames.length : book.tour.length).padStart(2, '0');
    const frame = { tag, title: n + ' · ' + title, note, quality, width };
    const src = image(folder, scene, frame);
    if (frames.some((f) => f.hash === frame.hash || image(folder, scene, { ...f, quality, width }) === src)) continue;
    changed.push([i, frames.length]);
    frames.push(frame);
  }
  if (!changed.length) throw Error('No distinct frames for ' + tag);
  const selected = preferred ? changed.find(([i]) => book.shots[i].id === preferred) : changed[0];
  if (!selected) throw Error('Featured view is missing or unchanged: ' + preferred);
  if (book.tour?.length) book.tour.push(selected);
}
// Bootstrap from two runs of capture.mjs. Subsequent passes may render
// only the changed locations. A camera move starts a different series.
function start(manifest, first, tag, title, note, preferred) {
  if (fs.existsSync(manifest)) throw Error('Workbench already exists');
  const folder = path.dirname(manifest);
  if (![first, tag].every((t) => t && identifier.test(t))) throw Error('Expected two capture tags');
  const captures = readCameras(folder, first);
  const shots = Object.entries(captures).map(([id, { camera }]) => ({
    id,
    name: id,
    group: 'Field views',
    camera,
    frames: [{ tag: first, title: 'Start', note: 'Original render.', width: 880, quality: 74 }],
  }));
  const book = { review: 'Pending', checks: 'Pending', shots, tour: [] };
  append(manifest, book, tag, title, note, preferred);
  book.shots = shots.filter((s) => s.frames.length > 1);
  const index = preferred ? book.shots.findIndex((s) => s.id === preferred) : 0;
  book.tour = [
    [index, 0],
    [index, 1],
  ];
  render(manifest, book);
}
function readCameras(folder, tag) {
  return JSON.parse(fs.readFileSync(path.join(folder, tag + '.capture.json'), 'utf8'));
}
if (require.main === module) {
  const [, , manifest, ...args] = process.argv;
  if (args[0] === '--start') return start(manifest, ...args.slice(1));
  const book = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  if (args.length) append(manifest, book, ...args);
  render(manifest, book);
}
module.exports = { render, append, start, image };
