// Rounds 1–8 predate numbered workbench updates. These boundaries reconstruct
// the original study batches. From 9 onwards use the recorded cycle entries,
// including retakes whose file dates fall in a later round.
const batches = [
  'art wash lacquer shadow relief squirrelPass shelf refine meal last birds song open lens heron canopy:10 line juvenile forager taper amber autumn pollen arch flex glade bronze songtest river:4',
  'canopy:24 moose floor leader spar forks dive wild flock feathertip redstem lace water shore twigs hero ripple:2 portage granite facing surface wildflowers river:10',
  'boom woodland hill confluence river:23 ripple:10 floorpaint corvid seabird bank footprint',
  'divers heronArt footing:5 cook',
  'ascent enamel birchArt:20 wade contour footing:15 cragArt:10 grove:9',
  'birchArt:30 cragArt:30 grove:23 bull bluejay',
  'inkwash diverArt shoal:18 lookoutLake sip stitch',
  'crownArt rimBarrier visage:10 coastPaint:4',
  'visage:15 coastPaint:10 tailor:6 shelfArt:7 skinLight',
  'visage:20 coastPaint:11 tailor:10 shelfArt:11 chute',
  'lodgeArt locks loamLake tideLake',
  'weatherInk:11 clayArt jarArt:10 sedgeArt',
  'jarArt:17 chartArt:14',
  'millArt:13 heapArt:13 rainArt:6',
  'chartArt:18 millArt:19 heapArt:19 rainArt:12 weatherInk:15 sprigArt:11',
  'sprigArt:17 flashArt migrationArt:2 sproutLake',
  'redArt:24 migrationArt:3',
  'elkArt:9 branchArt',
  'carryArt croakArt:10 elkArt:15 redArt:40',
  'croakArt:16 duckArt elkArt:22 shoal:19',
  'gnawArt:15 restArt vergeArt',
  'shadeArt waderArt:27',
  'gnawArt:24 otterArt:15 soilArt',
  'gnawArt:39 otterArt:26 hareArt:15 stackArt:10 depthArt',
  'hareArt:25 jayArt gullArt:16 spillArt:10',
  'spillArt:20 stackArt:15',
  'foamArt:19 blazeArt:10 baseArt spillArt:24',
  'foamArt:37 blazeArt:12 gullArt:31 vistaArt',
  'rimArt:12 pinionArt:14 gneissArt:8 waderArt:42',
  'rimArt:20 pinionArt:21 gneissArt:13 waderArt:52 cedarLake',
  'juniperArt:10 ridgeArt:12 creekArt:11 cliffArt:10',
  'ridgeArt:21 creekArt:20 cliffArt:12 coppiceArt',
  'bluffArt elkArt:40 gnawArt:52 stable:33',
  'boleArt veinArt sapwoodArt juniperArt:26',
  'coastArt:15',
  'coastArt:17 guardArt:4 ledgeArt:10 letterArt',
  'bushArt ledgeArt:14',
  'limbArt:10 whistleArt:11',
  'guardArt:5 ledgeArt:15 limbArt:20 whistleArt:21 stable:39',
  'limbArt:23 dryArt rackArt marshArt stable:40',
];
const limits = new Map();
for (const [i, batch] of batches.entries()) {
  for (const part of batch.split(' ')) {
    const [prefix, last] = part.split(':');
    if (!limits.has(prefix)) limits.set(prefix, []);
    limits.get(prefix).push([Number(last ?? Infinity), i + 1]);
  }
}
function roundOf(tag) {
  const [, prefix, number] = tag.match(/^(.+?)(?:(\d+)(?:far)?)?$/);
  const round = limits.get(prefix)?.find(([end]) => Number(number ?? 0) <= end)?.[1];
  if (!round) throw Error('Missing round for ' + tag);
  return round;
}
module.exports = { roundOf };
