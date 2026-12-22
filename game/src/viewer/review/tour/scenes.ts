import type { App } from '../../../client/app.ts';
import { addIdleCrew, beachAt, floatAt, gameAfterQuest, setClock, setWeather, stageShot, teleport } from '../../../client/debug/staging.ts';
import { offLanding } from '../../../client/debug/waters.ts';
import { carryAt } from '../../../client/debug/portagestage.ts';
import { CAMP_LAYOUTS, HULL_TIERS, ISLANDS_BY_ID, TUNING } from '../../../data/index.ts';
import { bearingBetween, drainEvents, islandLanding, PUT_IN } from '../../../sim/index.ts';
import { footway, onWay, trailSigns } from '../../../sim/footways.ts';
import { drawPostcard } from '../../../interface/postcard.ts';

export const scenes = [
  ['stroke', 'The paddle and the wake', 'Watch the water peel away from the blade with each stroke.', 8],
  ['marsh', 'First light at Trout Dam', 'Look along the reeds as the mist lifts. A quiet approach brings wildlife into view.', 9],
  ['storm', 'A storm rolls in', 'Watch the bands of dark water move with the gusts.', 8],
  ['rest', 'Time to rest', 'A low energy warning now tells you when to rest your paddle. The speed line shows when you stop.', 7],
  ['camp', 'A seat by the fire', 'Rest beside the ring at First Fire and notice what the last crew left behind.', 8],
  ['steer', 'Finding First Fire', 'The steering hint follows the bow. Watch it change as the canoe turns toward the landing.', 8],
  ['repair', 'The last leak', 'Two pitch and three bark seal the seams. Watch the water drop as the repair takes hold.', 6],
  ['builder', 'Fitting the canoe', 'Each section counts the parts on board. A check marks a complete set.', 7],
  ['paint', 'North Wind', 'The host can name a beached canoe, preview a finish and apply it here.', 8],
  ['trail', 'The Diggings', 'Follow the new signs from the landing up the switchbacks to the hoist.', 8],
  ['carry', 'On the portage', 'Watch the crew carry the hull together along the trail.', 7],
  ['fish', 'The Hourglass mark', 'Two small ivory fish appear on the stern after the crew carries the canoe past the trail marker.', 6],
  ['journal', 'Our trip', 'The notebook keeps landings in order, along with favourite camps and trip totals.', 8],
  ['guide', 'The field guide', 'A first sighting adds a sketch, a place and a day to the notebook.', 8],
  ['card', 'A postcard from the lake', 'Press P during play for a clean picture signed with the place and day.', 8],
] as const;
export type Scene = typeof scenes[number][0];

export function showGame(app: App, doc: Document, id: Scene, print: HTMLElement) {
  const s = app.session;
  s.settings.controls.cameraAutoCentre = false;
  if (s.input.autoPaddle) s.input.autoPaddleKeyInInventory('KeyQ');
  const marsh = id === 'marsh' || id === 'card' || id === 'guide' || id === 'journal';
  const state = marsh ? stageShot('animals', 3).state! :
    id === 'carry' ? stageShot('portage', 3).state! : gameAfterQuest(3, null);
  const player = state.players[0];
  const boat = state.canoe;
  let pitch = .27, distance = 7, offset = 0;
  let forward = false;
  const hide = ['stroke', 'marsh', 'storm', 'trail', 'carry', 'fish', 'card'].includes(id);
  doc.getElementById('interface')!.style.visibility = hide ? 'hidden' : '';
  app.debugSource = null;
  setWeather(state, 'clear');
  if (!marsh) setClock(state, 11);
  if (id === 'stroke' || id === 'storm') {
    const p = offLanding(id === 'storm' ? 'steeple_rock' : 'home_knoll', 85);
    floatAt(state, p.x, p.z, p.heading);
    boat.hullTier = 2;
    boat.waterLevel = 0;
    boat.name = 'North Wind';
    state.flags.hourglass_fish = true;
    setClock(state, id === 'storm' ? 16 : 17.5);
    if (id === 'storm') {
      setWeather(state, 'storm');
      state.weather.windDirection = p.heading + .85;
      state.weather.windTurn = 0;
    }
    offset = id === 'storm' ? .45 : 1.08;
    pitch = id === 'storm' ? .32 : .24;
    distance = id === 'storm' ? 9 : 5.6;
    forward = true;
  } else if (id === 'rest' || id === 'fish') {
    const p = offLanding('home_knoll',75);
    floatAt(state,p.x,p.z,p.heading);
    boat.hullTier = 2;
    boat.name = 'North Wind';
    boat.waterLevel = 0;
    state.flags.hourglass_fish = true;
    state.quests.bail_out.status = 'completed';
    if (id === 'rest') {
      player.energy = 7;
      distance = 7;
    } else {
      offset = .91;
      pitch = .08;
      distance = 3.85;
    }
  } else if (id === 'steer') {
    const {shore} = islandLanding('home_knoll');
    const x = (shore.x + PUT_IN.canoe.x) / 2, z = (shore.z + PUT_IN.canoe.z) / 2;
    floatAt(state,x,z,bearingBetween(x,z,shore.x,shore.z) - .56);
    Object.assign(boat.lastBeached, PUT_IN.canoe, {islandId: null});
    state.quests.bail_out.progress = [1,0];
    boat.waterLevel = 2;
    distance = 8;
  } else if (id === 'camp') {
    beachAt(state,'home_knoll');
    state.reachedPlaces = ['island:home_knoll'];
    state.quests.bail_out.status = 'completed';
    const ring = CAMP_LAYOUTS.home_knoll!.landmarks.find(site => site.kind === 'campfire')!;
    teleport(state,'home_knoll',ring.x + 1.8,ring.z);
    player.heading = -Math.PI / 2;
    player.energy = 45;
    setClock(state,18);
    distance = 4.7;
    pitch = .36;
    offset = 1.12;
  } else if (id === 'repair' || id === 'builder' || id === 'paint') {
    boat.hullTier = id === 'repair' ? 0 : 2;
    beachAt(state,'home_knoll');
    if (id === 'repair') {
      boat.waterLevel = 34;
      boat.cargo = HULL_TIERS[1].cost.map(({itemId,count}) => ({itemId,count}));
    } else {
      boat.attachments = ['cargo_rack','flag','figurehead'];
      boat.name = 'North Wind';
      state.flags.hourglass_fish = true;
      state.flags.loon_seen = true;
    }
  } else if (id === 'trail') {
    beachAt(state,'quarry_face');
    const site = ISLANDS_BY_ID.quarry_face;
    const path = footway(site);
    const sign = trailSigns(site)[1];
    const at = onWay(path,sign.at - 9);
    teleport(state,site.id,at.x,at.z);
    player.heading = Math.atan2(at.dx,-at.dz);
    pitch = .38;
    distance = 6;
    forward = true;
  } else if (id === 'carry') {
    const point = {...boat.position, heading:boat.heading};
    addIdleCrew(state,2,'mix');
    carryAt(state,point);
    // The screenshot helper places idle figures. A moving carry requires
    // every participant to be connected and actively under the hull.
    for (const member of state.players) {
      member.mode = 'portage';
      member.connected = true;
    }
    offset = Math.PI / 2;
    pitch = .31;
    distance = 7;
    forward = true;
  } else if (marsh) {
    boat.hullTier = 1;
    boat.waterLevel = 0;
    state.time += 3 * TUNING.time.daySeconds;
    state.statistics.distancePaddled = 2840;
    state.statistics.distanceWalked = 643;
    state.bottlesFound = ['bottle_01','bottle_02','bottle_03','bottle_04'];
    state.discoveredIslands = ['home_knoll','birch_islet','cabin_roofs','orchard_hill','heron_marsh'];
    state.reachedPlaces = state.discoveredIslands.map(place => 'island:' + place);
    state.reachedPlaces.splice(4,0,'landmark:orchard_hill:farmhouse');
    distance = 6;
    pitch = .2;
    forward = id === 'marsh' || id === 'card';
  }
  drainEvents(state);
  s.adoptGame(state);
  app.frame(0);
  const heading = player.mode === 'canoe' ? boat.heading : player.heading;
  const aspect = doc.documentElement.clientWidth / doc.documentElement.clientHeight;
  const extra = aspect < .95 && ['stroke','carry','camp'].includes(id) ? Math.min(1.7,1 / aspect) : 1;
  app.camera.setOrbit({yaw:heading + offset, pitch, distance:distance*extra});
  const act = s.handleIntent.bind(s);
  if (id === 'journal' || id === 'guide') {
    const book = s.expedition.book;
    book.fish = 5;
    book.favourites = ['island:home_knoll'];
    book.sightings = [
      {kind:'jay',day:1,where:'First Fire'}, {kind:'loon',day:2,where:'Birch Point'},
      {kind:'moose',day:4,where:'Trout Dam'}, {kind:'heron',day:4,where:'Trout Dam'},
    ];
    act({type:'open_panel',panel:'notebook'});
    act({type:'notebook_page',page:'trip_plan',journal:id === 'journal' ? 'trip' : 'wildlife'});
  }
  if (id === 'builder' || id === 'paint' || id === 'repair') {
    act({type:'open_panel',panel:'canoe_builder'});
    act({type:'select_boat_tab',tab:id === 'paint' ? 'paint' : 'builder'});
  }
  if (id === 'camp') {
    act({type:'use_station',station:'fire'});
    act({type:'toggle_fire_rest'});
  }
  if (forward) s.keyDown(id === 'carry' ? 'KeyA' : 'KeyW');
  if (id === 'steer') { s.keyDown('KeyQ'); s.keyUp('KeyQ'); }
  app.frame(0);
  let triggered = false;
  return (seconds:number) => {
    if (id === 'steer' && seconds > 1.6 && !triggered) {
      s.keyDown('KeyD');
      triggered = true;
    }
    if (id === 'steer' && triggered) {
      const {shore} = islandLanding('home_knoll');
      const aim = bearingBetween(boat.position.x,boat.position.z,shore.x,shore.z);
      if (Math.cos(aim - boat.heading) > .998 || seconds > 3) s.keyUp('KeyD');
    }
    if (id === 'repair' && !triggered && seconds > 1.7) {
      act({type:'command',command:{type:'upgrade_hull'}});
      triggered = true;
    }
    if (id === 'card' && seconds > 2 && !triggered) {
      triggered = true;
      app.postcard = true;
      try {
        app.frame(0);
        print.replaceChildren(drawPostcard(doc.querySelector('#world canvas'),state,0));
        print.hidden = false;
      } finally { app.postcard = false; }
    }
    if (id === 'trail' && seconds > 3.2) s.keyUp('KeyW');
    if (id === 'carry' && seconds > 3) s.keyUp('KeyA');
    if (id === 'builder' && !triggered && seconds > 3) {
      act({type:'preview_upgrade',upgrade:{id:'figurehead',view:'on'}});
      triggered = true;
    }
    if (id === 'paint' && !triggered && seconds > 3) {
      act({type:'select_boat_tab',tab:'paint',preview:'loon'});
      triggered = true;
    }
  };
}
