// One Caddie page. Keep the chosen comparisons inside the phone's HTML.
// On the Mac the same page also reads the original neighbouring JPEGs.
const fs = require('node:fs');
const path = require('node:path');
const { image } = require('./build.cjs');
const { roundOf } = require('./rounds.cjs');
const folder = path.resolve(process.argv[2]);
const file = (name) => path.join(folder, name);
const read = (name) => JSON.parse(fs.readFileSync(file(name + '.passes.json'), 'utf8'));
const passes = read('passes');
const sources = fs
  .readdirSync(folder)
  .filter((f) => f.endsWith('.passes.json') && f !== 'passes.passes.json')
  .sort();
const bySeries = new Map();
for (const { name, steps } of passes.series) for (const step of steps) bySeries.set(step, name);
function subject(s, f, index) {
  const p = f.tag.replace(/\d+(far)?$/, '');
  const id = s.id.toLowerCase();
  if (p === 'stable') return f.tag === 'stable40' ? 'Rack and granite' : 'Map overview';
  if (p === 'limbArt' && roundOf(f.tag) === 40) return 'Birches';
  const special = {
    birchArt: 'Birches',
    sapwoodArt: 'Birches',
    coppiceArt: 'Birches',
    pinionArt: 'Pines',
    limbArt: 'Pines',
    juniperArt: 'Juniper',
    bushArt: 'Juniper',
    gnawArt: 'Beaver',
    waderArt: 'Heron',
    heronArt: 'Heron',
    jayArt: 'Canada jay',
    gullArt: 'Gulls',
    ledgeArt: 'Gulls',
    hareArt: 'Snowshoe hare',
    migrationArt: 'Moose',
    bull: 'Moose',
    elkArt: 'Moose',
    sip: 'Moose',
    diverArt: 'Loons',
    divers: 'Loons',
    letterArt: 'Message jars',
    jarArt: 'Message jars',
    flashArt: 'Lightning',
    baseArt: 'Landmark grass',
    depthArt: 'Near shadows',
    ridgeArt: 'High trails',
    chute: 'Otter slides',
    spillArt: 'Beaver dam',
    shoal: 'Heron Marsh',
  };
  if (special[p]) return special[p];
  if (
    /^(In the wild|Motion checks|Flight|Calling|Jay|Raven|Loon|Gull|Young gull|Loon chick|Heron|Bull moose|River otter|Red squirrel|Beaver|Moose|Hare)$/.test(
      s.group,
    )
  ) {
    const species = {
      squirrel: 'Red squirrel',
      raven: 'Raven',
      jay: 'Canada jay',
      loonchick: 'Loon chick',
      loon: 'Loons',
      otter: 'Otter',
      beaver: 'Beaver',
      moose: 'Moose',
      hare: 'Snowshoe hare',
      heron: 'Heron',
      gull: 'Gulls',
    };
    for (const [key, name] of Object.entries(species)) if (id.includes(key)) return name;
  }
  return (
    bySeries.get(index) ||
    {
      'Field views': 'Map overview',
      Landmarks: 'Map overview',
      'Forest edges': 'Forest edge',
      'Cliff checks': 'Cliff faces',
    }[s.group] ||
    s.group
  );
}
const pics = [],
  seen = new Map(),
  catalog = [],
  books = [],
  allFrames = new Map();
function preview(shot, frame) {
  const key = frame.hash + '-' + frame.width + '-' + frame.quality;
  if (!seen.has(key)) {
    seen.set(key, pics.length);
    pics.push(image(folder, shot, frame).split(',')[1]);
  }
  return seen.get(key);
}
const atlas = [];
for (const name of sources) {
  const key = name.split('.')[0],
    book = read(key),
    bookId = books.length;
  const label = { index: 'Map studies', atlas: 'Map atlas', wildlife: 'Mammals', birds: 'Birds' }[key] || book.label;
  books.push({ label, review: book.review, checks: book.checks, log: book.log });
  for (const s of book.shots) {
    const tags = [];
    for (const f of s.frames) {
      if (!/^[a-zA-Z0-9_-]+$/.test(s.id) || !/^[a-zA-Z0-9_-]+$/.test(f.tag)) throw Error('Invalid filename');
      if (!fs.existsSync(file(s.id + '-' + f.tag + '.jpg'))) throw Error('Missing ' + s.id + '-' + f.tag);
      tags.push(f.tag);
      if (!allFrames.has(f.tag)) allFrames.set(f.tag, { title: f.title, note: f.note, review: f.review });
    }
    const shot = catalog.length;
    catalog.push({ book: bookId, id: s.id, name: s.name, group: s.group, tags });
    if (key === 'atlas') {
      const before = s.frames[0],
        after = s.frames.at(-1);
      const pair = [before, after].map((f) => preview(s, { ...f, width: 282, quality: 52 }));
      atlas.push({
        item: s.name,
        shot,
        tag: after.tag,
        pair,
        from: before.tag,
        round: roundOf(after.tag),
        title: s.group,
        note: after.note,
      });
    }
  }
}
const entries = passes.tour.map(([i, k], n) => {
  const s = passes.shots[i],
    f = s.frames[k],
    prev = s.frames[k - 1];
  const shot = catalog.findIndex(
    (a) => a.id === s.id && a.tags.some((t, j) => t === f.tag && j > 0 && a.tags[j - 1] === prev.tag),
  );
  if (shot < 0) throw Error('No matching original for ' + f.tag);
  // Reserve space for the full-build gallery. Keep both sides of a
  // recorded pass at the same resolution and verify the originals.
  const pair = [prev, f].map((frame) =>
    preview(s, frame.width > 400 ? { ...frame, width: 380, quality: 59 } : frame),
  );
  if (pair[0] === pair[1]) throw Error('No change in ' + f.tag);
  return {
    item: subject(s, f, n),
    shot,
    tag: f.tag,
    from: prev.tag,
    pair,
    round: roundOf(f.tag),
    title: f.title,
    note: f.note,
    review: f.review,
  };
});
if (new Set(entries.map((e) => e.pair[1])).size !== entries.length) throw Error('Duplicate pass');
const captures = readPairs();
function readPairs() {
  const source = JSON.parse(fs.readFileSync(file('item-pairs.json'), 'utf8'));
  if (source.round !== Math.max(...entries.map((e) => e.round)))
    throw Error('Update item pairs for the latest build');
  const result = [];
  for (const name of new Set(entries.map((e) => e.item))) {
    const origin = source.pairs[name];
    if (!origin || origin.frames.length !== 2) throw Error('Missing item pair for ' + name);
    const [before, after] = origin.frames;
    if (!before.hash || !after.hash || before.hash === after.hash)
      throw Error('Need two distinct captures for ' + name);
    const pair = origin.frames.map((f) => preview(origin, f));
    if (pics[pair[0]] === pics[pair[1]]) throw Error('Indistinguishable item previews for ' + name);
    const last = entries
      .filter((e) => e.item === name)
      .sort((a, b) => a.round - b.round)
      .at(-1);
    const shot = catalog.length;
    catalog.push({
      id: origin.id,
      book: catalog[last.shot].book,
      name,
      group: 'Full build',
      tags: [before.tag, after.tag],
    });
    result.push({
      item: name,
      pair,
      shot,
      from: before.tag,
      tag: after.tag,
      round: source.round,
      title: 'Latest build',
      note: 'Drag the divider to compare with the original.',
    });
  }
  return result;
}
const data = {
  captures,
  entries,
  atlas,
  catalog,
  books,
  notes: Object.fromEntries([...allFrames].filter(([tag]) => !entries.some((e) => e.tag === tag))),
  pics,
};
const template = fs.readFileSync(path.join(__dirname, 'report.html'), 'utf8');
const font = fs.readFileSync(
  path.join(__dirname, '../../game/src/interface/fonts/im-fell-english-latin-400-normal.woff2'),
  'base64',
);
const html = template
  .replace('FONTDATA', font)
  .replace('REPORTDATA', () => JSON.stringify(data).replaceAll('<', '\\u003c'));
const size = Buffer.byteLength(html);
console.log(
  size,
  'bytes',
  books.length,
  'books',
  catalog.length,
  'cameras',
  entries.length,
  'passes',
  atlas.length,
  'atlas views',
  pics.length,
  'previews',
);
console.log([...new Set(entries.map((e) => e.item))].sort().join(', '));
if (size >= 20 * 1024 * 1024) throw Error('Phone size limit exceeded');
fs.writeFileSync(file('report.html.tmp'), html);
fs.renameSync(file('report.html.tmp'), file('report.html'));
