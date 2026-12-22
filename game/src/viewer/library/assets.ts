import { thumbnail } from './thumbnail.ts';
import { NOTE_ORDER, noteOf } from '../../data/bottles.ts';
import { FINISH_IDS, FINISHES } from '../../data/finishes.ts';
import { NPCS, WEATHER, CREW_MARKS } from '../../data/index.ts';
import { PLACES } from '../../data/places.ts';
import { brushStroke } from '../../interface/arrival.ts';
import { INSTRUMENTS } from '../../interface/instruments.ts';
import { DRAWN_KEY_SIGNS } from '../../interface/keycaps.ts';
import { LOBBY_ART } from '../../interface/kettle.ts';
import { glintIcon } from '../../interface/mapmarks.ts';
import { originalIcons, ICON, SEAL, logotype, toqueIcon, waterGauge } from '../../interface/icons.ts';
import { illustrations } from '../../interface/illustrations.ts';
import { BUCKET_ICON, STOW_ICON } from '../../interface/inventoryicons.ts';
import { marginDrawing } from '../../interface/map-sketch.ts';
import { mapSymbol, mapTools, shorePack } from '../../interface/mapicons.ts';
import { stamp } from '../../interface/paint.ts';
import { RANGER_SKETCH, PILOT_SKETCH } from '../../interface/pilot-sketch.ts';
import { originalPlaceInk, placeInk } from '../../interface/place-ink.ts';
import { brush, check, landscape, questSeal } from '../../interface/quest-ink.ts';
import { BUILDER_ICON, PACK_ICON, PAINT_ICON, STATION_KIND_ICON } from '../../interface/stationicons.ts';
import { BARK, SPRAY, paintSprays } from '../../look/art/sprays.ts';
import { catalogue } from '../catalogue.ts';
import type { Model } from './models.ts';
import { models } from './models.ts';
import type { Sound } from './sounds.ts';
import { sounds } from './sounds.ts';

export const groups = {
  hull: 'Canoes', attachment: 'Attachments', crew: 'Characters', animal: 'Wildlife', camp: 'Camp gear',
  landmark: 'Landmarks', island: 'Islands', prop: 'Trees & rocks', node: 'Gathering spots',
  icon: 'Item icons', interface: 'Interface', map: 'Maps & places', flora: 'Plants', upgrade: 'Upgrade art',
  scene: 'Images & video', font: 'Fonts', voice: 'Recordings', effects: 'Sound effects', ambience: 'Ambience', music: 'Music',
};
export type Group = keyof typeof groups;
export type Kind = '3D model' | 'Drawing' | 'Image' | 'Audio' | 'Video' | 'Font';
export interface Asset {
  id: string;
  name: string;
  group: Group;
  kind: Kind;
  source: string;
  description?: string;
  model?: Model;
  sound?: Sound;
  svg?: string;
  url?: string;
  thumb?: string;
  webm?: string;
  captions?: string;
}
// The review book always compares against the original drawings. The published library
// uses the beta artwork and the game site's own copies of the public media.
const published = import.meta.env.VITE_PORTAGE_GAME !== undefined;
const publicBase = import.meta.env.VITE_PORTAGE_GAME ?? import.meta.env.BASE_URL;
const files = import.meta.glob<string>(['../../interface/**/*.{webp,jpg,jpeg,png,svg,woff2,mp4,webm,vtt}', '../../audio/**/*.{mp3,wav,ogg}'],
  { eager: true, query: '?url&no-inline', import: 'default' });
declare const __PORTAGE_PUBLIC_MEDIA__: string[];
const title = (text: string) => text.replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase());
const assets: Asset[] = models.map(model => ({
  model, id: model.id, name: model.name, description: model.description, source: model.source.join('\n'),
  group: model.id.split('/')[0] as Group, kind: '3D model', thumb: thumbnail(model.id),
}));

const draw = (group: Group, key: string, name: string, svg: string, file: string, description = '') => {
  assets.push({ group, id: group + '/' + key, name, svg, kind: 'Drawing', source: 'src/interface/' + file + '.ts', description });
};
const items = new Map(catalogue().map(entry => [entry.id, entry]));
for (const [key, art] of Object.entries(illustrations)) {
  const item = items.get('icon/' + key);
  draw('icon', key, item?.name ?? items.get('attachment/' + key)?.name ?? title(key), art, 'illustrations', item?.description);
}
for (const [file, set] of Object.entries({
  instruments: INSTRUMENTS,
  kettle: LOBBY_ART,
  arrival: { arrival_stroke: brushStroke(PLACES[0].id) },
  icons: { ...(published ? ICON : originalIcons), portage_logo: logotype('Portage'), seal: SEAL, water: waterGauge(.65, false), ...Object.fromEntries(CREW_MARKS.map((mark, i) => ['toque_' + (i+1), toqueIcon(mark.toque)])) },
  stationicons: { builder: BUILDER_ICON, pack: PACK_ICON, paint: PAINT_ICON, hands: STATION_KIND_ICON.hands, bed: STATION_KIND_ICON.bed },
  inventoryicons: { bucket: BUCKET_ICON, stow: STOW_ICON },
  'quest-ink': { landscape, brush, check, questSeal },
  'pilot-sketch': { ranger: RANGER_SKETCH, pilot: PILOT_SKETCH },
})) {
  for (const [key, svg] of Object.entries(set)) draw('interface', file + '-' + key, title(key), svg, file);
}
for (const [sign, svg] of Object.entries(DRAWN_KEY_SIGNS)) draw('interface', 'key-' + sign, 'Key ' + sign, svg, 'keycaps');
CREW_MARKS.forEach((mark,i) => draw('map', 'glint-' + i, 'Player ' + (i+1) + ' marker', glintIcon(mark.coat), 'mapmarks'));
for (const id of FINISH_IDS) draw('interface', 'finish-' + id, FINISHES[id].name + ' paint', stamp(id), 'paint', FINISHES[id].legend);
for (const place of PLACES) draw('map', place.id, place.name, (published ? placeInk : originalPlaceInk)(place.id), 'place-ink', place.line);
for (const weather of Object.values(WEATHER)) for (const night of [false, true]) {
  const time = night ? 'night' : 'day';
  draw('map', weather.id + '-' + time, weather.name + ' ' + time, marginDrawing(weather.id, night), 'map-sketch');
}
for (const [key, svg] of Object.entries({ ...mapTools, shorePack })) draw('map', key, title(key), svg, 'mapicons');
for (const kind of ['player', 'canoe', 'respawn', 'quest', 'survivor', 'crew', 'carry'] as const) {
  draw('map', 'pin-' + kind, title(kind) + ' pin', mapSymbol({ kind, label: kind, left: 0, top: 0 }), 'mapicons');
}

for (const [name, index] of Object.entries({ ...SPRAY, bark: BARK, shoots: BARK+1, twigs: BARK+2, sprigs: BARK+3 })) {
  assets.push({ id: 'flora/' + name, group: 'flora', name: title(name), kind: 'Image',
    source: 'src/look/art/sprays.ts', get url() { return plant(index); } });
}
let atlas: HTMLCanvasElement;
const plants = new Map<number, string>();
function plant(index: number) {
  if (!plants.has(index)) {
    atlas ??= paintSprays().image as HTMLCanvasElement;
    const piece = document.createElement('canvas');
    const size = piece.width = piece.height = atlas.width / 4;
    piece.getContext('2d')!.drawImage(atlas, -size * (index % 4), size * (1 + Math.floor(index / 4)) - atlas.height);
    plants.set(index, piece.toDataURL());
  }
  return plants.get(index)!;
}

const notes = new Map<string, string>(NOTE_ORDER.map(id => [id, noteOf(id).text]));
for (const npc of Object.values(NPCS)) for (const line of Object.values(npc.nodes)) notes.set(npc.id + '_' + line.id, line.text);
function media(path: string, url: string) {
  const file = path.split('/').pop()!;
  const key = file.split('.')[0];
  const kind = /\.mp3$|\.wav$|\.ogg$/.test(path) ? 'Audio' : /\.mp4$|\.webm$/.test(path) ? 'Video' : path.endsWith('.woff2') ? 'Font' : 'Image';
  // Alternative encodings and subtitles travel with the film they belong to.
  const local = path.replace('src/', '../../');
  const stem = local.replace(/\.[^.]+$/, '');
  if (path.endsWith('.vtt') || (path.endsWith('.webm') && files[stem + '.mp4'])) return;
  const group = kind === 'Audio' ? (path.startsWith('public/lore/') || key === 'tom' ? 'voice' : 'effects')
    : kind === 'Font' ? 'font' : path.includes('/upgrades/') ? 'upgrade' : path.includes('/shortcuts/') ? 'interface'
    : path.includes('/held/') || key === 'chart' ? 'map' : 'scene';
  let name = title(key);
  if (group === 'font') name = (key.startsWith('im') ? 'IM Fell English' : 'Kalam') + (key.includes('italic') ? ' Italic' : key.includes('700') ? ' Bold' : ' Regular');
  if (kind === 'Video') {
    const trailer = path === 'public/trailer.mp4';
    const webm = files[stem + '.webm'];
    const captions = trailer ? publicBase + 'trailer.en.vtt' : files[stem + '.en.vtt'];
    const thumb = trailer ? publicBase + 'trailer.jpg' : files[stem + '.jpg'] ?? files[local.replace(file, 'frame.jpg')];
    const source = [path, webm && path.replace('.mp4', '.webm'), captions && path.replace('.mp4', '.en.vtt')].filter(Boolean).join('\n');
    assets.push({ id: path, name, group, kind, url, source, thumb, webm, captions });
    return;
  }
  if (key === 'frame') name = path.includes('first-light') ? 'First light poster' : 'Last light poster';
  if (key === 'trailer' && kind === 'Image') name = 'Trailer poster';
  if (key.startsWith('fit-')) name = title(key.slice(4).replace(/-on$/, ' fitted').replace(/-bare$/, ' unfitted'));
  assets.push({ id: path, name, group, kind, url, source: path, description: notes.get(key) });
}
for (const [path, url] of Object.entries(files)) media(path.replace('../../', 'src/'), url);
for (const path of __PORTAGE_PUBLIC_MEDIA__) media('public/' + path, publicBase + path);
for (const sound of sounds) {
  const id = [sound.section, sound.group, sound.name].join('/').toLowerCase().replace(/[^a-z0-9/]+/g, '-');
  assets.push({ id, name: sound.name, group: sound.section, sound, kind: 'Audio', source: 'src/audio/lab/catalogue.ts', description: sound.group });
}

// Open on a cross-section of the collection, keeping variants together in the category views.
const highlights = [
  'hull/ribbed_canoe', 'animal/moose', 'landmark/farmhouse', 'crew/tom', 'landmark/bush_plane',
  'prop/spruce-1', 'icon/hatchet', 'landmark/red_canoe', 'animal/loon', 'camp/pack',
  'landmark/wagon', 'node/birch', 'crew/odile', 'landmark/fire_tower', 'map/clear-day', 'animal/beaver',
  'landmark/lean_to', 'icon/message_bottle', 'crew/tink', 'landmark/forge_hearth',
];
export const byId = new Map(assets.map(a => [a.id, a]));
export const ordered = assets;
export const featured = [...new Set([...highlights.flatMap(id => byId.get(id) ?? []), ...assets])];
export const normalize = (word: string) => word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const terms = new Map(assets.map(a => [a.id, normalize([a.name, a.kind, groups[a.group], a.id, a.source, a.description].join(' '))]));
export function matching(query: string) {
  const words = normalize(query).split(' ');
  return (asset: Asset) => words.every(word => terms.get(asset.id)!.includes(word));
}
