import { CAMP_NAMES, CAMP_STATIONS } from '../../data/camp.ts';
import { CAST, characterOf, HULL_TIERS } from '../../data/index.ts';
import { FINISHES, FINISH_IDS } from '../../data/finishes.ts';
import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import { inkMaterial } from '../../look/b2/palette.js';
import { makeHullShape } from '../../look/b2/canoe.js';
import { stowedCamp } from '../../look/art/stow.js';
import { WING_DRAWINGS } from '../../look/world/pollinators.ts';
import { Builder, THIN } from '../../look/b2/geo.js';
import { CAMP_ART, campPack } from '../../look/camp-pieces.ts';
import { familyWagon } from '../../look/art/wagon.ts';
import { gravelTrack, timberBridge } from '../../look/landing-road.ts';
import { canonicalBuild } from '../canonical.ts';
import { catalogue } from '../catalogue.ts';
import { canoeSubject, finish, nodeSubject } from '../subjects.ts';
import { fitDistance } from '../stage.ts';
import type { Control, Entry, Options, Subject } from '../types.ts';

export type Model = Pick<Entry, 'id' | 'name' | 'description' | 'controls' | 'build' | 'source' | 'guide'>;

function fromWorkshop(entry: Entry): Model {
  if (entry.id.startsWith('crew/player-')) {
    const seat = Number(entry.id.slice(-1)) - 1;
    const cast = CAST[characterOf({ id: seat })];
    return { ...entry, name: cast.name, description: cast.line + ' ' + entry.name + '.',
      build(options) {
        const pose = options.pose ?? 'stand';
        if (!['stand', 'walk', 'sleep'].includes(pose)) return entry.build(options);
        canonicalBuild();
        return canoeSubject({ tier: 2, aboard: [], shown: [seat], attachments: [], portrait: true,
          walking: pose === 'walk', asleep: pose === 'sleep' ? [seat] : [] });
      },
    };
  }
  if (entry.group === 'hull') {
    const paint: Control = { key: 'finish', label: 'Paint', default: 'pines',
      choices: FINISH_IDS.map(value => ({ value, label: FINISHES[value].name })) };
    return { ...entry, controls: [...entry.controls, paint] };
  }
  return entry;
}

function piece(id: string, name: string, file: string, make: () => ReturnType<typeof campPack>): Model {
  return { id, name, source: ['src/look/' + file + '.ts'], description: '', controls: [],
    build() {
      canonicalBuild();
      const mesh = make();
      return finish(mesh, { dispose: () => mesh.geometry.dispose() });
    },
  };
}

// One still pose from the same triangles the pollinator batch writes in flight.
function insect(key: keyof typeof WING_DRAWINGS) {
  const drawing = WING_DRAWINGS[key];
  const angle = key === 'firefly' ? 0 : key === 'darner' ? .12 : .46;
  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new Float32BufferAttribute(drawing.flatMap(({ vertex: [x,y,z] }) =>
    [x * Math.cos(angle), y + Math.abs(x) * Math.sin(angle), z]), 3));
  mesh.setAttribute('normal', new Float32BufferAttribute(drawing.flatMap(() => [0,1,0]), 3));
  mesh.setAttribute('aInfo', new Float32BufferAttribute(drawing.flatMap(({ glow }) => [THIN, glow, 0, 0]), 4));
  mesh.setAttribute('aColor', new Float32BufferAttribute(drawing.flatMap(({ colour }) =>
    [colour >> 16, colour >> 8 & 255, colour & 255].map(channel => channel / 255)), 3));
  mesh.setAttribute('aTex', new Float32BufferAttribute(new Float32Array(drawing.length * 4), 4));
  return new Mesh(mesh, inkMaterial);
}

export const models: Model[] = [
  ...catalogue().filter(entry => !entry.flat).map(fromWorkshop),
  ...CAMP_STATIONS.map(station => piece('camp/' + station, CAMP_NAMES[station], 'camp-pieces', () => {
    const builder = new Builder(2901);
    CAMP_ART[station](builder);
    return builder.mesh();
  })),
  piece('camp/pack', 'Camp pack', 'camp-pieces', campPack),
  piece('camp/stowed', 'Stowed camp', 'art/stow', () =>
    stowedCamp(makeHullShape(HULL_TIERS[2].dimensions), 3, { crowded: false, seaChest: false, table: false, fishing: false })),
  ...(['orange','ivory','darner','firefly'] as const).map((key,i) =>
    piece('animal/' + key, ['Orange butterfly','Ivory butterfly','Darner dragonfly','Firefly'][i], 'world/pollinators', () => insect(key))),
  piece('landmark/wagon', 'Family wagon', 'art/wagon', familyWagon),
  piece('landmark/bridge', 'Timber bridge', 'landing-road', timberBridge),
  piece('landmark/track', 'Gravel track', 'landing-road', gravelTrack),
  ...(['hatchet', 'office'] as const).map(key => ({
    id: 'node/' + key, name: key === 'office' ? 'Signal hut office' : 'Hatchet pickup',
    description: '', source: ['src/look/art/quest-props.ts'],
    controls: [{ key: 'state', label: 'State', default: 'fresh', choices: [{ value: 'fresh', label: 'Fresh' }, { value: 'used', label: 'Used up' }] }],
    build(options: Options) { canonicalBuild(); return nodeSubject(key, options.state === 'used'); },
  })),
];

export function initialView(id: string, subject: Subject, aspect: number) {
  const group = id.split('/')[0];
  const angles: Record<string, number[]> = {
    hull: [247, 24], crew: [200, 7], animal: [238, 12], island: [211, 37], prop: [207, 10],
    'landmark/red_canoe': [226, 22], 'landmark/wagon': [34, 14], 'landmark/bush_plane': [220, 17],
    'landmark/fire_tower': [219, 9], 'landmark/track': [191, 58], 'landmark/bridge': [238, 28],
  };
  const [yaw, pitch] = (group === 'animal' && Object.hasOwn(WING_DRAWINGS, id.slice(7)) ? [15, 57] : angles[id]) ?? angles[group] ?? [211, 19];
  return { yaw, pitch, distance: 1.27 * fitDistance(subject, aspect), aim: 'centre' as const };
}
