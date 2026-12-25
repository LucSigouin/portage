// One timeline across the local map, animal and plant books. Store each
// selected camera angle only once, including the immediate predecessor
// even when the previous tour stop used an entirely different angle.
const fs = require('node:fs');
const path = require('node:path');
const { render, image } = require('./build.cjs');
function combine(output, inputs) {
  const folder = path.dirname(output);
  const shots = [],
    steps = [],
    originals = [],
    seen = new Set();
  for (const input of inputs) {
    const book = JSON.parse(fs.readFileSync(path.join(folder, input + '.passes.json'), 'utf8'));
    const chosen = new Map();
    for (const [i, k] of book.tour) {
      const scene = book.shots[i];
      const frame = scene.frames[k];
      if (!k || /Base$/.test(frame.tag) || seen.has(frame.tag)) continue;
      seen.add(frame.tag);
      if (!chosen.has(i)) chosen.set(i, new Set());
      chosen.get(i).add(k);
    }
    for (const [i, keys] of chosen) {
      const scene = book.shots[i];
      const frames = [], sources = [];
      for (const [k, f] of scene.frames.entries()) {
        if (!keys.has(k) && !keys.has(k + 1)) continue;
        if (keys.has(k)) {
          const at = fs.statSync(path.join(folder, scene.id + '-' + f.tag + '.jpg')).mtimeMs;
          steps.push({ at, tag: f.tag, shot: shots.length, frame: frames.length });
        }
        sources.push(f);
        frames.push({ ...f, width: scene.tall ? 784 : 680, quality: scene.tall ? 78 : 70 });
      }
      originals.push(sources);
      shots.push({ ...scene, frames });
    }
  }
  // Retaking an earlier angle can invert the file timestamps. Preserve
  // the positions of each numbered series in the tour, in pass order.
  const seriesSlots = new Map();
  steps.sort((a, b) => a.at - b.at);
  for (const [i, { tag }] of steps.entries()) {
    const match = tag.match(/^(.+?)(\d+)$/);
    if (!match) continue;
    const key = match[1];
    if (!seriesSlots.has(key)) seriesSlots.set(key, []);
    seriesSlots.get(key).push({ i, number: Number(match[2]) });
  }
  for (const slots of seriesSlots.values()) {
    const ordered = slots.slice().sort((a, b) => a.number - b.number).map(({ i }) => steps[i]);
    slots.forEach(({ i }, k) => { steps[i] = ordered[k]; });
  }
  const tour = steps.map(({ shot, frame }) => [shot, frame]);
  // Caddie's local viewer caps a self-contained page at 20 MiB. Keep
  // the latest studies sharp, and reduce the previews of older cameras
  // as the timeline grows. Original JPEGs and subject sheets stay intact.
  if (tour.length > 390) {
    const recent = new Set(tour.slice(-60).map(([i]) => i));
    // Use fixed tiers so an update can reuse the cached previews. Both
    // halves of a comparison must be encoded at the same resolution.
    const tiers = [
      [520, 592, 560, 73, 66],
      [609, 528, 488, 70, 64],
      [778, 464, 424, 67, 62],
      [812, 400, 368, 64, 60],
      [1000, 368, 332, 61, 57],
      [1250, 336, 298, 59, 53],
      [1344, 316, 278, 58, 52],
      [Infinity, 298, 258, 56, 49],
    ];
    const [, tall, wide, portraitQuality, landscapeQuality] = tiers.find(([limit]) => tour.length <= limit);
    for (const [i, shot] of shots.entries()) {
      if (recent.has(i)) continue;
      for (const frame of shot.frames) {
        frame.width = shot.tall ? tall : wide;
        frame.quality = shot.tall ? portraitQuality : landscapeQuality;
      }
    }
  }
  // Fine details can disappear in a smaller preview. Restore the
  // source study's encodings for that entire camera, preserving the
  // same framing on either side. render still rejects any duplicate.
  for (const [i, scene] of shots.entries()) {
    const encoded = new Set(scene.frames.map(frame => image(folder, scene, frame)));
    if (encoded.size !== scene.frames.length) scene.frames = originals[i];
  }
  // A series can use a different camera on each step. Keep references into
  // the main timeline, so switching series never copies the embedded images.
  const names = {
    cook: 'First Fire',
    stitch: 'Crew clothing',
    tailor: 'Garment fit',
    visage: 'Portraits',
    skinLight: 'Portrait light',
    chute: 'Otter slides',
    locks: 'Hair and fur',
    lodgeArt: 'Nests and stumps',
    weatherInk: 'Sky and light',
    jarArt: 'Message jars',
    clayArt: 'Clay banks',
    sedgeArt: 'Sedge',
    chartArt: 'Map table',
    millArt: 'Machinery',
    heapArt: 'Scrap heap',
    rainArt: 'Rain',
    sprigArt: 'Young trees',
    redArt: 'Red squirrel',
    elkArt: 'Moose anatomy',
    croakArt: 'Raven',
    branchArt: 'Branch structure',
    carryArt: 'Carry trails',
    juniperArt: 'Creeping juniper',
    ridgeArt: 'High trails',
    cliffArt: 'Creek cliffs',
    coppiceArt: 'Young birches',
    creekArt: 'Cold Creek',
    veinArt: 'Granite seams',
    boleArt: 'Branch collars',
    sapwoodArt: 'Birch foliage',
    dryArt: 'Drying Rocks',
    rackArt: 'Drying rack',
    marshArt: 'Trout Dam',
    whistleArt: 'Whistle Rock',
    limbArt: 'Pine silhouettes',
    bushArt: 'Juniper shoots',
    ledgeArt: 'Colony portraits',
    guardArt: 'Trapper stroke',
    letterArt: 'Bottles on shore',
    coastArt: 'Gull Rock and The Cairn',
    bluffArt: 'Cliff plants',
    rimArt: 'Forest edge',
    pinionArt: 'Pine trunks',
    gneissArt: 'Granite',
    vistaArt: 'Treeline',
    foamArt: 'Waterfalls',
    blazeArt: 'Portage signs',
    spillArt: 'Beaver dam',
    jayArt: 'Jay plumage',
    gullArt: 'Gull colony',
    stackArt: 'Trail cairns',
    hareArt: 'Snowshoe hare',
    soilArt: 'Timber and soil',
    otterArt: 'Otter',
    shadeArt: 'Trail shadows',
    restArt: 'Canoe rests',
    vergeArt: 'Trail edges',
    gnawArt: 'Beaver',
    waderArt: 'Wading herons',
    duckArt: 'Loon chick',
    migrationArt: 'Moose routes',
    coastPaint: 'Landings',
    shelfArt: 'Ridges',
    crownArt: 'Forest crowns',
    rimBarrier: 'Forest boundary',
    inkwash: 'Trail details',
    shoal: 'Heron Marsh',
    sip: 'Moose waterline',
    diverArt: 'Loon family',
    bull: 'Bull moose',
    bluejay: 'Canada jay',
    enamel: 'Camp details',
    wade: 'Submerged legs',
    ascent: 'Steep trails',
    grove: 'Plant clusters',
    contour: 'Dad’s switchback',
    cragArt: 'Granite outcrops',
    birchArt: 'Birches',
    footing: 'Uphill footing',
    heronArt: 'Heron',
    divers: 'Loons',
    floorpaint: 'Ground cover',
    boom: 'Log boom',
    granite: 'Cliff faces',
    hero: 'Landmark trees',
    canopy: 'Canopy',
    floor: 'Forest floor',
    woodland: 'Hare and squirrel',
    river: 'Otter and beaver',
    moose: 'Moose',
    corvid: 'Jay and raven',
    seabird: 'Gulls',
    ripple: 'Water contact',
    bank: 'Waterline',
    song: 'Bird poses',
    water: 'Wading birds',
  };
  const series = [];
  for (const [prefix, name] of Object.entries(names)) {
    const steps = tour.flatMap(([i, k], step) =>
      shots[i].frames[k].tag.replace(/\d+(far)?$/, '') === prefix ? [step] : [],
    );
    if (steps.length > 1) series.push({ name, steps });
  }
  const book = {
    series,
    label: 'Every pass',
    multi: true,
    shots,
    tour,
    review: 'Scores apply to the revisions reviewed. Later passes await a fresh review.',
    checks: 'See individual studies for clearance checks.',
    log: [
      'Round 40 · Drying Rocks 6.5, drying rack 7.5, Trout Dam 7. Check the seams, sleeves and ferns.',
      'Distant birches 23 · 8.3 enlarged, estimated 9.3 at 250 m.',
      'Map · 7.5 overall from 65 views before round 40. Variation 6.7.',
      'Whistle Rock 21 · 7.6 close, 8.6 in play. Check long seams and paint.',
      'Pines 17 · 5 close, 7 in play. Forced distant drawing 2 at pass 18 and 6 at pass 20.',
      'Whistle Rock 11 · 5.5 close, 8 in play. Pine silhouettes 10 · 7 close, 8.5 in play.',
      'Juniper 10 · 7.8 close, 8.6 in play. Colony portraits 14 · 7 close, 8.5 in play.',
      'Colony portraits 10 · 6 close, 8 from the canoe. Trapper stroke 4 · 8.2 close, 6.8 across the canoe.',
      'Bottles 15 · 8.7 close. Distant detail 7.2 at 30 m under extreme zoom.',
      'High country · 8 overall from 65 views. Check Gull Rock, The Cairn and Tower Landing.',
      'Birch 11 · 7.6 close, 8.7 in play. Pine 16 · 7.4 close, 8.5 in play.',
      'Moose 40 · 7.5 close, 8.5 in play. Beaver 52 · 8 close, 8.5 in play.',
      'Granite 10 · 6 close, 8 in play. Juniper 26 · model 5 close, 7 in play.',
      'Cold Creek 20 · 7.3 close, 8.7 in play. High trail 21 · 7.8 close, 8.5 in play.',
      'Young birch 10 · 6.5 close, 8 in play. The cleared area scores 8.5 in play.',
      'Cold Creek · 7.1 close, 8.6 in play. The paddle clears the crest.',
      'Ridge 12 · 8.4, trail 7.6. Juniper 10 · 6.5 close, 8.3 in play.',
      'Headlands · 7.8 overall. Cold Creek, Fire Tower Ridge and birches need work.',
      'Heron 52 · 9.2 close, 9.5 in play, 6.7 under forced low detail.',
      'Pines 20 · 8.1 close, 9 in play. Granite 13 · 8.3 close, 8.8 in play.',
      'Forest edge 20 · Juniper 5.5, fern 7.8. Redraw the leaves.',
      'Heron 42 · 8.5 close, 7.5 in play. Check zoom.',
      'Granite 8 · 8.4 close, 9 in play. The forced boulder overlap is blocked in play.',
      'Treeline 10 · Trees 7.8, land 8.1, boundary 6.9. Break up the edge.',
      'Gull 31 · 8.6 adult, 8.8 young, 8 flight, 9 in play.',
      'Portage signs 12 · 9.5 lake, 8.8 edge, 8 post.',
      'Falls 37 · Draw 8.3, Fishhook 8.8 in play. Refine the foam.',
      'Gulls 25 · 18 perched birds on granite, both feet within 0.81 mm.',
      'Falls 19 · Draw 7.8, Fishhook 8.3 in play. Review the impact. ',
      'Dam 20 · 6.8 close, 8 in play. Check grass and waterline.',
      'Cairns 15 · 8.3 close, 9.3 in play. Refine the hatching.',
      'Dam 10 · 5.1 close, 6.7 in play. Too many straight trunks.',
      'Gulls 16 · 8.5 adult, 8 young, 7.7 flying. Watch the shoulder.',
      'Jay 12 · 8.2 close, 8.9 in play. Watch the shoulder.',
      'Hare 25 · 8.3 close, 8.9 in play. Check the ears.',
      'Cairns 10 · 7.6 close, 8.7 in play. All 20 entrances checked.',
      'Otter 26 · 8.2 close, 9 in play. Check the wet edge.',
      'Beaver 39 · 8.6 close, 8.1 from the canoe. The branch can still hide the face.',
      'Hare 15 · 7.5 close, 8.4 in play. Refine paws and contact.',
      'Beaver 24 · 8.2 close, 5.8 before dawn from the canoe. Improve the wake and silhouette.',
      'Otter 15 · 6.5 close, 8 in play. Refine the webs, shoulder and resting pose.',
      'Herons 27 · 9.1 close, 9.4 in play. Refine the cheek seam and shoulder feathers.',
      'Trail shadows 10 · Rests 9, shadows 8.5 in four views. Improve the shade beneath ground cover.',
      'Trail edges 10 · 8.9. Watch the repeated shrubs.',
      'Beaver 15 · 7.5 close, 7.8 in play. Work on paws, fur and bite.',
      'One comparison per visual change, in capture order. Choose a subject for its saved angles.'],
  };
  render(output, book);
}
if (require.main === module) combine(process.argv[2], process.argv.slice(3));
module.exports = { combine };
