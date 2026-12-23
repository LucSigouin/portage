// Every staged shot (`?shot=`) stands where its name says on the lake country. The old shots named points of the
// island valley, and the day the map changed four of them put a canoe on a hillside (`beacon`, `upgraded`, `night`,
// `storm`): nobody saw it until a builder looked at a picture. These checks would have: an afloat shot is on water
// of its own lake with room round it, a shot ashore is on dry clear ground of its own place.
import { describe, expect, it } from 'vitest';
import { ChaseCamera } from '../../src/client/camera.ts';
import type { CameraSubject } from '../../src/client/camera.ts';
import { parseDebugParameters, SHOT_NAMES } from '../../src/client/debug/parameters.ts';
import type { ShotName } from '../../src/client/debug/parameters.ts';
import { BEACON_SHOT_AWAY, BEACON_SHOT_BACK, BEACON_SHOT_BOW_OFF, EYE_CLEARANCE_METRES, PLACE_SHOT_METRES, addIdleCrew, placeSight, stageShot } from '../../src/client/debug/staging.ts';
import { clearOfFog, inFog, offLanding, openWater } from '../../src/client/debug/waters.ts';
import { ISLAND_IDS, ISLANDS_BY_ID, TUNING } from '../../src/data/index.ts';
import type { IslandId, RegionId } from '../../src/data/index.ts';
import { countryRegion, placeAt, placeLanding, shoreGap } from '../../src/sim/country.ts';
import { bodyBlocked, groundHeight, selectTimeOfDay, terrainHeight } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { openWater as testOpenWater } from '../country-support.ts';

function staged(name: ShotName, ask: Parameters<typeof stageShot>[2] = {}): GameState {
  const state = stageShot(name, undefined, ask).state;
  if (!state) throw new Error(`${name} stages a game`);
  return state;
}

/** A bearing's difference from another, the short way round, radians, never negative. */
function turn(from: number, to: number): number {
  return Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));
}

/** The afloat shots, and the lake each one's name and quest put it on. */
const AFLOAT: [ShotName, RegionId][] = [['play', 'shallows'], ['gate', 'shallows'], ['drawfalls', 'reach'], ['fishhookfalls', 'narrows'], ['storm', 'reach'], ['night', 'narrows'], ['upgraded', 'reach'], ['beacon', 'fog']];
/** The shots ashore, and the place each stands at. */
const ASHORE: [ShotName, IslandId][] = [
  ['island', 'home_knoll'], ['inventory', 'home_knoll'], ['crafting', 'home_knoll'], ['builder', 'home_knoll'], ['pause', 'home_knoll'],
  ['quests', 'steeple_rock'], ['map', 'steeple_rock'], ['dialogue', 'orchard_hill'], ['jar', 'home_knoll'], ['notebook', 'home_knoll'], ['lore', 'home_knoll'],
];

describe('the staged shots stand on the lake country', () => {
  it('names every shot here: a new one is given its place', () => {
    const known = [...AFLOAT.map(([name]) => name), ...ASHORE.map(([name]) => name), 'lobby', 'cast', 'settings', 'place', 'at', 'portage', 'animals', 'fishing', 'bank', 'tom', 'fire', 'plane', 'ending'];
    expect([...SHOT_NAMES].sort()).toEqual(known.sort());
  });

  it('animals is afloat at first light, facing the moose\'s marsh (look/animals)', () => {
    const state = staged('animals');
    expect(state.canoe.beached).toBe(false);
    expect(terrainHeight(state.canoe.position.x, state.canoe.position.z)).toBeLessThan(0);
    expect(Math.abs(selectTimeOfDay(state).hour - 6.5)).toBeLessThan(0.01);
  });

  it.each(AFLOAT)('%s is afloat on open water of the %s', (name, regionId) => {
    const state = staged(name);
    const lead = state.players[0];
    const canoe = state.canoe.position;
    expect(lead.mode).toBe('canoe');
    expect(state.canoe.beached).toBe(false);
    expect(terrainHeight(canoe.x, canoe.z)).toBeLessThan(0);
    expect(countryRegion(canoe.x, canoe.z)).toBe(regionId);
    // Room to turn the longest canoe round and for the camera to stand behind it over water: a shot settles for
    // a few seconds under the paddle, so the staged point's own room (60 m and more in an open lake) is not kept whole.
    expect(-shoreGap(canoe.x, canoe.z)).toBeGreaterThanOrEqual(10);
  });

  it('the beacon shot is on the Fog clear of every bank, its bow to the tower and the line to the tower clear', () => {
    const state = staged('beacon');
    const canoe = state.canoe;
    // 30 m off the landing, where it stood first, was inside a bank of fog off The Beacon's old seat: the picture was
    // grey edge to edge. Off The Cairn's (the lore's, on the top of the lake) it is not, so that is no longer pinned.
    expect(inFog('fog', canoe.position.x, 1, canoe.position.z)).toBe(false);
    const water = clearOfFog('the_beacon', BEACON_SHOT_BACK, BEACON_SHOT_BOW_OFF, 12, BEACON_SHOT_AWAY);
    expect(water?.sightClear).toBe(true);
    // A second of settling drifts it a little from the staged point.
    expect(Math.hypot(canoe.position.x - water!.x, canoe.position.z - water!.z)).toBeLessThan(10);
    const middle = ISLANDS_BY_ID.the_beacon.center;
    const bearing = Math.atan2(middle.x - canoe.position.x, -(middle.z - canoe.position.z));
    // The tower is ahead, a little right of the bow (0.22 staged, a second of settling on it): dead ahead, the
    // canoe's own mast covered it in the picture; past 0.4 it would leave a 16:9 frame's middle third.
    expect(turn(canoe.heading, bearing)).toBeGreaterThan(0.1);
    expect(turn(canoe.heading, bearing)).toBeLessThan(0.4);
    // The eye astern is over water and out of the fog too.
    const eye = { x: canoe.position.x - Math.sin(canoe.heading) * BEACON_SHOT_BACK, z: canoe.position.z + Math.cos(canoe.heading) * BEACON_SHOT_BACK };
    expect(shoreGap(eye.x, eye.z)).toBeLessThan(0);
    expect(inFog('fog', eye.x, 2, eye.z)).toBe(false);
    // Near enough that a tower 60 m over the water stands a good tenth of the picture tall.
    expect(Math.hypot(middle.x - canoe.position.x, middle.z - canoe.position.z)).toBeLessThan(300);
  });

  it('the island shot\'s eye stands clear of every tree and rock (straight behind, it stood inside a spruce)', () => {
    const shot = stageShot('island');
    const lead = shot.state!.players[0];
    const camera = shot.camera!;
    const yaw = lead.heading + (camera.yawOffset ?? 0);
    const flat = camera.distance! * Math.cos(camera.pitch!);
    const eye = { x: lead.position.x - Math.sin(yaw) * flat, z: lead.position.z + Math.cos(yaw) * flat };
    expect(bodyBlocked(eye.x, eye.z, EYE_CLEARANCE_METRES)).toBe(false);
    // The fault it cures is real on this ground: straight behind the figure, something solid is within reach of the eye.
    const behind = { x: lead.position.x - Math.sin(lead.heading) * flat, z: lead.position.z + Math.cos(lead.heading) * flat };
    expect(bodyBlocked(behind.x, behind.z, EYE_CLEARANCE_METRES)).toBe(true);
    expect(camera.yawOffset).not.toBe(0);
  });

  it.each(ASHORE)('%s is on foot on dry clear ground of %s', (name, placeId) => {
    const lead = staged(name).players[0];
    expect(lead.mode).toBe('foot');
    expect(lead.islandId).toBe(placeId);
    expect(placeAt(lead.position.x, lead.position.z)).toBe(placeId);
    expect(lead.position.y).toBe(groundHeight(lead.position.x, lead.position.z));
    expect(terrainHeight(lead.position.x, lead.position.z)).toBeGreaterThanOrEqual(0);
    expect(bodyBlocked(lead.position.x, lead.position.z)).toBe(false);
  });
});

describe('the place shot (?shot=place&id=)', () => {
  it.each(ISLAND_IDS)('stands the player at %s, facing its camp, by day, no sheet open', (placeId) => {
    const shot = stageShot('place', undefined, { placeId });
    const state = shot.state;
    if (!state) throw new Error('the place shot stages a game');
    expect(shot.panel).toBeNull();
    const lead = state.players[0];
    expect(lead.mode).toBe('foot');
    expect(lead.islandId).toBe(placeId);
    expect(placeAt(lead.position.x, lead.position.z)).toBe(placeId);
    expect(terrainHeight(lead.position.x, lead.position.z)).toBeGreaterThanOrEqual(0);
    expect(bodyBlocked(lead.position.x, lead.position.z)).toBe(false);
    // 8 m from what it looks at, give or take the 6 m it may step aside to stand clear of a solid; never on top of it.
    const sight = placeSight(placeId);
    const away = Math.hypot(sight.x - lead.position.x, sight.z - lead.position.z);
    expect(away).toBeGreaterThan(1.5);
    expect(away).toBeLessThanOrEqual(PLACE_SHOT_METRES + 6);
    expect(turn(lead.heading, Math.atan2(sight.x - lead.position.x, -(sight.z - lead.position.z)))).toBeLessThan(0.01);
    // By day: between 8 in the morning and 4 in the afternoon.
    const hour = (state.time % TUNING.time.daySeconds) / TUNING.time.hourSeconds;
    expect(hour).toBeGreaterThan(8);
    expect(hour).toBeLessThan(16);
    expect(state.weather.kind).toBe('clear');
    expect(lead.dialogue).toBeNull();
    // The canoe is on the place's own landing.
    expect(state.canoe.beached).toBe(true);
    expect(state.canoe.lastBeached.islandId).toBe(placeId);
  });

  it('on a hillside the figure stands uphill of the camp, not below it looking into the slope', () => {
    const below: string[] = [];
    for (const placeId of ISLAND_IDS) {
      const lead = stageShot('place', undefined, { placeId }).state!.players[0];
      const sight = placeSight(placeId);
      const drop = terrainHeight(sight.x, sight.z) - terrainHeight(lead.position.x, lead.position.z);
      // 1.2 m is the step the rule allows; the 6 m a figure may step aside for a solid can cost a little more on a
      // slope, and a camp on the very top of its hill has no higher ground: 2.5 m is the most a figure is below.
      if (drop > 2.5) below.push(`${placeId} ${drop.toFixed(1)}`);
    }
    expect(below).toEqual([]);
  });

  it('looks at the camp where there is one', () => {
    const camp = ISLANDS_BY_ID.orchard_hill.camp;
    if (!camp) throw new Error('Orchard Hill has a camp');
    const sight = placeSight('orchard_hill');
    expect(placeAt(sight.x, sight.z)).toBe('orchard_hill');
  });

  it('without an id it is Home Knoll', () => {
    expect(staged('place').players[0].islandId).toBe('home_knoll');
  });
});

describe('the point shot (?shot=at&x=&z=&h=)', () => {
  it('on water it is afloat at the very point, facing as asked', () => {
    const water = openWater('reach');
    const state = staged('at', { point: { x: water.x, z: water.z, heading: 1.25 } });
    expect(state.players[0].mode).toBe('canoe');
    expect(state.canoe.position.x).toBe(water.x);
    expect(state.canoe.position.z).toBe(water.z);
    expect(state.canoe.heading).toBe(1.25);
    expect(state.canoe.beached).toBe(false);
  });

  it('held still, it is in the region of the point and not the new game\'s (the review\'s point by the Narrows, and afloat on it)', () => {
    // The review's point: -132, -50 said "THE SHALLOWS" where the country answers the Narrows.
    expect(countryRegion(-132, -50)).toBe('narrows');
    const high = staged('at', { point: { x: -132, z: -50, heading: 0 } });
    expect(high.players[0].regionId).toBe(countryRegion(high.players[0].position.x, high.players[0].position.z));
    expect(high.players[0].regionId).toBe('narrows');
    const afloat = staged('at', { point: { ...openWater('narrows'), heading: 0 } });
    expect(afloat.players[0].mode).toBe('canoe');
    expect(afloat.players[0].regionId).toBe('narrows');
    // Every other shot too, and everyone in a staged crew: where they are is the region they carry.
    for (const name of SHOT_NAMES) {
      const state = stageShot(name).state;
      if (!state) continue;
      addIdleCrew(state, 3, null);
      for (const player of state.players) expect(player.regionId, name).toBe(countryRegion(player.position.x, player.position.z));
    }
  });

  it('on land it is on foot within 4 m of the point, facing as asked', () => {
    const middle = ISLANDS_BY_ID.orchard_hill.center;
    const state = staged('at', { point: { x: middle.x, z: middle.z, heading: 2 } });
    const lead = state.players[0];
    expect(lead.mode).toBe('foot');
    expect(Math.hypot(lead.position.x - middle.x, lead.position.z - middle.z)).toBeLessThanOrEqual(4);
    expect(lead.heading).toBe(2);
    expect(lead.islandId).toBe('orchard_hill');
    expect(bodyBlocked(lead.position.x, lead.position.z)).toBe(false);
  });

  it('without a point it is open water of the Shallows', () => {
    const state = staged('at');
    expect(state.players[0].mode).toBe('canoe');
    expect(countryRegion(state.canoe.position.x, state.canoe.position.z)).toBe('shallows');
  });
});

describe('where the shots find their water', () => {
  it.each(['shallows', 'reach', 'narrows', 'fog'] as RegionId[])('open water of the %s is the tests\' own point, with a long run ahead', (regionId) => {
    const water = openWater(regionId);
    const same = testOpenWater(regionId);
    expect({ x: water.x, z: water.z, room: water.room }).toEqual(same);
    expect(countryRegion(water.x, water.z)).toBe(regionId);
    // 50 m down its heading is still water with 20 m of room.
    expect(-shoreGap(water.x + Math.sin(water.heading) * 50, water.z - Math.cos(water.heading) * 50)).toBeGreaterThanOrEqual(20);
  });

  it.each(ISLAND_IDS)('off the landing of %s is water, bow to the place', (placeId) => {
    const water = offLanding(placeId, 30);
    expect(water.room).toBeGreaterThan(0);
    expect(terrainHeight(water.x, water.z)).toBeLessThan(0);
    expect(water.heading).toBe(placeLanding(placeId).bearing);
  });
});

describe('the address of a staged shot', () => {
  it('reads a place by its id and refuses one that is no place', () => {
    expect(parseDebugParameters('?shot=place&id=orchard_hill')).toMatchObject({ shot: 'place', placeId: 'orchard_hill', sandbox: true });
    expect(parseDebugParameters('?shot=place&id=atlantis').placeId).toBeNull();
    expect(parseDebugParameters('?shot=place').placeId).toBeNull();
  });

  it('reads a point with a bearing, and wants both x and z', () => {
    expect(parseDebugParameters('?shot=at&x=-40.5&z=1085&h=1.57')).toMatchObject({ shot: 'at', point: { x: -40.5, z: 1085, heading: 1.57 }, sandbox: true });
    expect(parseDebugParameters('?shot=at&x=12&z=-7').point).toEqual({ x: 12, z: -7, heading: 0 });
    expect(parseDebugParameters('?shot=at&x=12').point).toBeNull();
    expect(parseDebugParameters('?shot=at&x=east&z=4').point).toBeNull();
  });

  it('reads the camera: distance, pitch, and a yaw or none', () => {
    expect(parseDebugParameters('?shot=play&cam=120,0.9').cam).toEqual({ distance: 120, pitch: 0.9, yaw: null });
    expect(parseDebugParameters('?shot=play&cam=20,0.6,3.14').cam).toEqual({ distance: 20, pitch: 0.6, yaw: 3.14 });
    expect(parseDebugParameters('?shot=play&cam=20,0.6,-1.57').cam).toEqual({ distance: 20, pitch: 0.6, yaw: -1.57 });
    expect(parseDebugParameters('?shot=play&cam=far').cam).toBeNull();
  });
});

describe('a staged camera', () => {
  const subject: CameraSubject = { mode: 'foot', position: { x: 0, y: 0, z: 0 }, heading: 0, moving: false };
  const options = { fieldOfView: 60, autoCentre: true, reduceMotion: false };
  const flat = { ground: () => -5, water: () => -5 };
  const still = { yawDelta: 0, pitchDelta: 0, zoomDelta: 0, dragging: false };

  it('keeps the distance it was placed at, past the zoom limit, until the wheel turns', () => {
    const camera = new ChaseCamera();
    camera.update(subject, still, options, flat, 0);
    camera.setOrbit({ distance: 200, pitch: 0.9, yaw: 3.14 });
    for (let frame = 0; frame < 30; frame += 1) camera.update(subject, still, options, flat, 1 / 60);
    expect(camera.distance).toBe(200);
    expect(camera.pitch).toBe(0.9);
    expect(camera.yaw).toBeCloseTo(3.14, 6);
    // From in front, looking back: yaw 3.14 puts the camera north of a subject that faces north.
    const pose = camera.update(subject, still, options, flat, 1 / 60);
    expect(pose.position.z).toBeLessThan(-100);
    // The wheel gives the game its own limits back: 18 m on foot.
    camera.update(subject, { ...still, zoomDelta: -0.1 }, options, flat, 1 / 60);
    expect(camera.distance).toBe(18);
  });

  it('keeps it across stepping aboard', () => {
    const camera = new ChaseCamera();
    camera.update(subject, still, options, flat, 0);
    camera.setOrbit({ distance: 90 });
    camera.update({ ...subject, mode: 'canoe' }, still, options, flat, 1 / 60);
    expect(camera.distance).toBe(90);
  });
});
