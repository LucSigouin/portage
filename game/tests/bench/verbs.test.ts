/**
 * The bench's verbs, on a whole app with a fake world view (`fake.ts`): every id `list()` gives is passed to its
 * verb, on every entry, and the moment it lands on is checked through `state()`, the way an agent reads it.
 */
import { describe, expect, it } from 'vitest';
import {
  ATTACHMENTS, CHARACTER_IDS, ISLANDS_BY_ID, ITEMS, ITEM_IDS, PLACES, QUEST_LIST, STATIONS, WEATHER_KINDS,
} from '../../src/data/index.ts';
import type { ItemId, QuestId, StationId } from '../../src/data/index.ts';
import { NODES, NODE_TYPES } from '../../src/data/index.ts';
import { COUNTRY } from '../../src/data/country.ts';
import { PANEL_RULES, SETTINGS_TABS } from '../../src/client/panels.ts';
import { CARDS, list, placeIds } from '../../src/bench/catalog.ts';
import { verbIds } from '../../src/bench/bench.ts';
import { questStep } from '../../src/bench/play.ts';
import { SCENE_NAMES } from '../../src/bench/scenes.ts';
import { fakeBench } from './fake.ts';

interface Read {
  summary: string;
  where?: { place: string | null; mode: string; x: number; z: number };
  time?: { clock: string; hour: number };
  weather?: { kind: string };
  screen: { screen: string; top: string | null; tripPlan?: boolean; arrival?: string; builtView?: unknown; vote?: string; settingsTab?: string; confirm?: string; pickScreen?: string };
  pack?: { backpack: string[]; cargo: string[]; tools: string[]; keyItems: string[] };
  quests?: { id: string; step: number }[];
  character?: string | null;
  errors: string[];
  near?: { kind: string; metres: number }[];
}

/** Metres from a point to a segment of a trail. */
function distanceToSegment(point: { x: number; z: number }, from: { x: number; z: number }, to: { x: number; z: number }): number {
  const along = { x: to.x - from.x, z: to.z - from.z };
  const share = Math.max(0, Math.min(1, ((point.x - from.x) * along.x + (point.z - from.z) * along.z) / (along.x ** 2 + along.z ** 2 || 1)));
  return Math.hypot(point.x - (from.x + along.x * share), point.z - (from.z + along.z * share));
}

describe('list() is read from the game\'s own tables', () => {
  it('has every place, item, station, part, quest, weather and character, once each', () => {
    const listed = list();
    expect(listed.places.map((place) => place.id)).toEqual(placeIds());
    expect(listed.places).toHaveLength(PLACES.length);
    expect(listed.items.map((item) => item.id)).toEqual(ITEM_IDS);
    expect(listed.stations.map((station) => station.id)).toEqual(Object.keys(STATIONS));
    expect(listed.canoeParts.attachments.map((part) => part.id)).toEqual(Object.keys(ATTACHMENTS));
    expect(listed.quests.map((quest) => quest.id).sort()).toEqual(QUEST_LIST.map((quest) => quest.id).sort());
    expect(listed.weathers).toEqual(WEATHER_KINDS);
    expect(listed.characters.map((character) => character.id)).toEqual(CHARACTER_IDS);
    expect(listed.scenes).toEqual(expect.arrayContaining(['lake-noon', 'forest', 'home-camp', 'storm', 'map-open']));
    for (const key of Object.keys(listed)) {
      const values = (listed as unknown as Record<string, unknown>)[key];
      if (Array.isArray(values) && typeof values[0] === 'string') expect(new Set(values).size, key).toBe(values.length);
    }
  });

  it('has a screen for every panel of the game (each survivor\'s talk and each settings tab) and every card', () => {
    const screens = list().screens;
    for (const panel of Object.keys(PANEL_RULES)) {
      if (panel === 'dialogue') expect(screens.filter((screen) => screen.startsWith('dialogue:')).length).toBeGreaterThan(0);
      else expect(screens).toContain(panel);
    }
    for (const tab of SETTINGS_TABS) expect(screens).toContain(`settings:${tab}`);
    for (const card of CARDS) expect(screens).toContain(card);
  });

  it('gives every quest its steps, from given to done', () => {
    for (const quest of list().quests) {
      const definition = QUEST_LIST.find((entry) => entry.id === quest.id)!;
      expect(quest.steps.map((entry) => entry.step)).toEqual(Array.from({ length: definition.objectives.length + 1 }, (_, step) => step));
    }
  });
});

describe('every id list() gives goes through its verb', () => {
  it('goto: every place, survivor, lake and the bush, landing where it says', async () => {
    const { bench } = fakeBench();
    for (const id of verbIds().goto) {
      const result = await bench.goto(id) as { ok: boolean; how: string };
      const read = bench.state() as unknown as Read;
      expect(result.ok, id).toBe(true);
      expect(read.errors, id).toEqual([]);
      if (id in ISLANDS_BY_ID) {
        // An island: on foot on it, the canoe beached on its landing.
        expect(read.where?.place, id).toBe(id);
        expect(read.where?.mode, id).toBe('foot');
      }
      if (id.startsWith('lake:')) expect(read.where?.mode, id).toBe('canoe');
      if (id.startsWith('landmark:')) expect(read.where?.place, id).toBe(id.split(':')[1]);
      if (id === 'forest') expect(read.where?.mode).toBe('foot');
    }
  });

  it('goto: a point on land stands there on foot, a point on water floats there', async () => {
    const { bench } = fakeBench();
    const centre = ISLANDS_BY_ID.orchard_hill.center;
    await bench.goto({ x: centre.x + 3, z: centre.z + 3 });
    let read = bench.state() as unknown as Read;
    expect(read.where?.mode).toBe('foot');
    expect(Math.hypot(read.where!.x - centre.x - 3, read.where!.z - centre.z - 3)).toBeLessThan(5);
    await bench.goto('orchard_hill', { onWater: true });
    read = bench.state() as unknown as Read;
    expect(read.where?.mode).toBe('canoe');
  });

  it('time: every hour of the day reads back on the clock', async () => {
    const { bench } = fakeBench();
    for (let hour = 0; hour < 24; hour += 1) {
      await bench.time(hour);
      expect((bench.state() as unknown as Read).time?.clock).toBe(`${String(hour).padStart(2, '0')}:00`);
    }
  });

  it('weather: every kind is the weather after it, and holds past the 4 minutes a staged weather lasts', async () => {
    const { bench } = fakeBench();
    for (const kind of WEATHER_KINDS) {
      await bench.weather(kind);
      await bench.step(300);
      expect((bench.state() as unknown as Read).weather?.kind, kind).toBe(kind);
    }
  });

  it('give: every item lands in the pack, on the belt or among the key items', async () => {
    const { bench } = fakeBench();
    for (const itemId of ITEM_IDS) {
      await bench.clearPack({ cargo: true });
      const result = await bench.give(itemId as ItemId, 2) as { ok: boolean };
      const pack = (bench.state() as unknown as Read).pack!;
      const name = ITEMS[itemId].name;
      const held = pack.backpack.some((entry) => entry.startsWith(`${itemId} x`)) || pack.cargo.some((entry) => entry.startsWith(`${itemId} x`))
        || pack.tools.includes(itemId) || pack.keyItems.some((entry) => entry.startsWith(name));
      expect(result.ok && held, itemId).toBe(true);
    }
  });

  it('giveAll gives one of everything it can hold and names the rest', async () => {
    const { bench } = fakeBench();
    const result = await bench.giveAll() as { items: number; didNotFit: string[] };
    expect(result.items).toBe(ITEM_IDS.length);
    const pack = (bench.state() as unknown as Read).pack!;
    const held = pack.backpack.length + pack.cargo.length + pack.tools.length + pack.keyItems.length;
    expect(held + result.didNotFit.length).toBeGreaterThanOrEqual(ITEM_IDS.length - 1);
  });

  it('open: every screen and card opens as the player meets it', async () => {
    const { bench } = fakeBench();
    for (const screen of verbIds().open) {
      // A jar's own card needs that jar not yet found: a new game (the ending before it has found some).
      if (screen.startsWith('jar_card:')) await bench.reset();
      await bench.close();
      await bench.open(screen);
      const read = bench.state() as unknown as Read;
      const [name, detail] = screen.split(':');
      expect(read.errors, screen).toEqual([]);
      switch (name) {
        case 'lobby':
          expect(read.screen.screen, screen).toBe('lobby');
          expect(read.screen.top, screen).toBeNull();
          break;
        case 'play':
          expect(read.screen.screen, screen).toBe('game');
          expect(read.screen.top, screen).toBeNull();
          break;
        case 'trip_plan':
          expect(read.screen.tripPlan, screen).toBe(true);
          break;
        case 'arrival':
          expect(read.screen.arrival, screen).toBeTruthy();
          break;
        case 'jar_card':
          expect(read.screen.top, screen).toBe('notebook');
          if (detail) expect((read.screen as { notebook?: { page: string; card: boolean } }).notebook, screen).toEqual({ page: detail, card: true });
          break;
        case 'built_view':
          expect(read.screen.builtView, screen).toBeTruthy();
          break;
        case 'vote':
          expect(read.screen.vote, screen).toBeTruthy();
          break;
        case 'ending':
          expect(read.screen.top, screen).toBe('credits');
          expect(read.screen.screen, screen).toBe('game');
          break;
        case 'confirm':
          expect(read.screen.confirm, screen).toBe('quit_to_lobby');
          break;
        case 'character_select':
          expect(read.screen.top, screen).toBe('character_select');
          expect(read.screen.pickScreen, screen).toBeTruthy();
          break;
        case 'dialogue':
          expect(read.screen.top, screen).toBe('dialogue');
          expect(read.summary.length, screen).toBeGreaterThan(0);
          break;
        case 'settings':
          expect(read.screen.top, screen).toBe('settings');
          if (detail) expect(read.screen.settingsTab, screen).toBe(detail);
          break;
        default:
          expect(read.screen.top, screen).toBe(name);
      }
    }
  });

  it('spawn: every animal kind is found out and about, near the player and in front of them', async () => {
    const { bench } = fakeBench();
    for (const kind of verbIds().spawn) {
      const result = await bench.spawn(kind) as { ok: boolean; kind: string; at: { x: number; z: number } };
      const read = bench.state() as unknown as Read;
      expect(result.kind, kind).toBe(kind);
      const metres = Math.hypot(read.where!.x - result.at.x, read.where!.z - result.at.z);
      expect(metres, kind).toBeLessThan(25);
    }
  });

  it('spawn with close: a free camera 5 m from the animal, looking at it', async () => {
    const { bench } = fakeBench();
    for (const kind of verbIds().spawn) {
      const result = await bench.spawn(kind, { close: true }) as { at: { x: number; z: number }; camera: string };
      expect(result.camera, kind).toBe('close');
      const camera = (bench.state() as unknown as { camera: { mode: string; position: { x: number; z: number }; target: { x: number; z: number } } }).camera;
      expect(camera.mode, kind).toBe('free');
      expect(Math.hypot(camera.position.x - result.at.x, camera.position.z - result.at.z), kind).toBeGreaterThan(4);
      expect(Math.hypot(camera.position.x - result.at.x, camera.position.z - result.at.z), kind).toBeLessThan(6);
      expect(Math.hypot(camera.target.x - result.at.x, camera.target.z - result.at.z), kind).toBeLessThan(1);
    }
  });

  it('build: the firebox is aboard and other stations are ashore (the hands need none)', async () => {
    const { bench } = fakeBench();
    await bench.quest('the_beacon', 4);
    for (const station of verbIds().build as StationId[]) {
      const result = await bench.build(station) as { ok: boolean; piece?: string };
      expect(result.ok, station).toBe(true);
      if (station !== 'hands' && station !== 'fire') expect(bench.host.app.session.game!.camp.some(p => p.station === station && p.position)).toBe(true);
      if (station === 'fire') expect((bench.state() as unknown as { canoe: { parts: string[] } }).canoe.parts, station).toContain(ATTACHMENTS[result.piece as keyof typeof ATTACHMENTS].name);
    }
  });

  it('character: every one of the cast', async () => {
    const { bench } = fakeBench();
    for (const who of CHARACTER_IDS) {
      await bench.character(who);
      expect((bench.state() as unknown as Read).character).toBe(who);
    }
  });

  it('scene: every named scene runs and lands', async () => {
    const { bench } = fakeBench();
    for (const name of SCENE_NAMES) {
      const result = await bench.scene(name) as { ok: boolean; where: string };
      expect(result.ok, name).toBe(true);
      expect((bench.state() as unknown as Read).errors, name).toEqual([]);
    }
    await bench.scene('map-open');
    expect((bench.state() as unknown as Read).screen.top).toBe('map');
    await bench.scene('storm');
    expect((bench.state() as unknown as Read).weather?.kind).toBe('storm');
  });

  it('meters: each of hunger, thirst and energy reads back as set; an unknown key or a word is refused and sets nothing', async () => {
    const { bench } = fakeBench();
    await bench.goto('home_knoll');
    await bench.pause();
    const meters = (): Record<string, number> => (bench.state() as unknown as { meters: Record<string, number> }).meters;
    await bench.meters({ hunger: 11, thirst: 22, energy: 33 });
    expect(meters()).toMatchObject({ hunger: 11, thirst: 22, energy: 33 });
    await bench.meters({ thirst: 70 });
    expect(meters()).toMatchObject({ hunger: 11, thirst: 70, energy: 33 });
    await bench.meters({ energy: 250, hunger: -5 });
    expect(meters()).toMatchObject({ hunger: 0, energy: 100 });
    await expect(bench.meters({ health: 0 } as never)).rejects.toThrow(/no meter health/);
    await expect(bench.meters({ nonsense: 1, thirst: 5 } as never)).rejects.toThrow(/no meter nonsense/);
    await expect(bench.meters({ thirst: 'full' } as never)).rejects.toThrow(/number/);
    await expect(bench.call('meters', [[]])).rejects.toThrow();
    expect(meters().thirst).toBe(70);
  });

  it('goto a carry: the canoe on the shoulders, on that trail, the share of the way asked', async () => {
    const { bench } = fakeBench();
    const carries = list().carries;
    expect(carries.map((carry) => carry.id)).toEqual(['c-p1', 'c-p2', 'c-p3', 'c-p4', 'c-p5', 'c-p6']);
    for (const carry of carries) {
      const result = await bench.goto(carry.id, { along: 0.3 }) as { how: string };
      expect(result.how, carry.id).toContain(`over ${carry.id}`);
      const read = bench.state() as unknown as { where: { mode: string; x: number; z: number }; canoe: { carried?: boolean; portagedBy?: unknown[] } } & Read;
      expect(read.where.mode, carry.id).toBe('portage');
      const game = (bench.host.app.session.game)!;
      expect(game.canoe.portagedBy, carry.id).toEqual([game.players[0].id]);
      const link = COUNTRY.links.find((entry) => entry.id === carry.id)!;
      const path = link.kind === 'portage' ? link.path : [];
      const nearest = Math.min(...path.slice(1).map((to, index) => distanceToSegment(read.where, path[index], to)));
      expect(nearest, carry.id).toBeLessThan(4);
      await bench.step(2);
      expect(bench.host.app.session.game!.canoe.portagedBy, `${carry.id} still carried after 2 s of play`).toEqual([game.players[0].id]);
      const onFoot = await bench.goto(carry.id, { carry: false }) as { how: string };
      expect(onFoot.how).toContain('on foot');
      expect(bench.host.app.session.game!.canoe.portagedBy).toEqual([]);
      expect(bench.host.app.session.game!.players[0].mode).toBe('foot');
    }
  });

  it('hold: every tool is drawn in the hand, given first if not owned; none empties the hand', async () => {
    const { bench } = fakeBench();
    await bench.reset();
    await bench.goto('home_knoll');
    const held = (): unknown => (bench.state() as unknown as { pack: { selectedTool: string | null } }).pack.selectedTool;
    for (const tool of verbIds().hold) {
      const result = await bench.hold(tool as never) as { ok: boolean };
      expect(result.ok, tool).toBe(true);
      expect(held(), tool).toBe(tool);
    }
    await bench.hold('none');
    expect(held()).toBeNull();
    await expect(bench.hold('canoe' as never)).rejects.toThrow();
  });

  it('ground: one node of every kind, each reached by goto and framed by the look camera', async () => {
    const { bench } = fakeBench();
    const ground = list().ground;
    expect(ground.map((thing) => thing.type).sort()).toEqual(Object.keys(NODE_TYPES).filter((type) => NODES.some((node) => node.typeId === type)).sort());
    for (const thing of ground) {
      await bench.goto(thing.node);
      const looked = await bench.camera({ mode: 'look', at: thing.node, distance: 3 }) as { pose: { position: { x: number; z: number }; target: { x: number; z: number } } };
      const node = NODES.find((entry) => entry.id === thing.node)!;
      expect(Math.hypot(looked.pose.target.x - node.position.x, looked.pose.target.z - node.position.z), thing.node).toBeLessThan(0.01);
      expect(Math.hypot(looked.pose.position.x - node.position.x, looked.pose.position.z - node.position.z), thing.node).toBeCloseTo(3, 3);
    }
    await expect(bench.camera({ mode: 'look', at: 'nowhere' })).rejects.toThrow();
  });

  it('quest at step 0 shows the game\'s own "New quest" note, as play does', async () => {
    const { bench } = fakeBench();
    for (const quest of QUEST_LIST.slice(0, 3)) {
      await bench.quest(quest.id as QuestId, 0);
      const messages = (bench.state() as unknown as { messages: { text: string }[] }).messages.map((entry) => entry.text);
      expect(messages, quest.id).toContain(`New quest: ${quest.name}`);
    }
  });

  it('camera, hud, pause, step and speed answer and change what they say', async () => {
    const { bench } = fakeBench();
    await bench.goto('home_knoll');
    for (const options of [{ mode: 'play' as const }, { mode: 'orbit' as const, pitch: 0.6, distance: 20 }, { mode: 'top' as const, height: 80 }, { mode: 'free' as const, x: 0, y: 50, z: 0, tx: 10, ty: 0, tz: 10 }]) {
      const result = await bench.camera(options) as { mode: string; pose: { position: { y: number } } | null };
      expect(result.mode).toBe(options.mode);
      if (options.mode === 'free') expect(result.pose?.position.y).toBe(50);
    }
    await bench.hud('off');
    expect((bench.state() as unknown as { screen: { hudShown: boolean } }).screen.hudShown).toBe(false);
    await bench.pause();
    const before = (bench.state() as unknown as { sim: { tick: number } }).sim.tick;
    await bench.step(2);
    const after = (bench.state() as unknown as { sim: { tick: number; held: boolean } }).sim;
    expect(after.tick - before).toBeGreaterThanOrEqual(115);
    expect(after.held).toBe(true);
    await bench.speed(8);
    expect((bench.state() as unknown as { sim: { speed: number } }).sim.speed).toBe(8);
  });

  it('play: the bot plays a new game by its own inputs for that long, and the moment shows where it got to', async () => {
    const { bench } = fakeBench();
    const read = (): { minutes: number; x: number; z: number } => {
      const moment = bench.state() as unknown as { sim: { playedMinutes: number }; where: { x: number; z: number } };
      return { minutes: moment.sim.playedMinutes, x: moment.where.x, z: moment.where.z };
    };
    expect((await bench.play(0)).ok).toBe(true);
    const start = read();
    const played = await bench.play(180) as { ok: boolean; seconds: number };
    expect(played.ok).toBe(true);
    expect(played.seconds).toBeGreaterThanOrEqual(180);
    const later = read();
    expect(later.minutes).toBeGreaterThanOrEqual(3);
    expect(Math.hypot(later.x - start.x, later.z - start.z)).toBeGreaterThan(2);
    await expect(bench.play(-1)).rejects.toThrow();
  });
});

describe('quest(): every step of every quest, the way play gets there', () => {
  for (const quest of QUEST_LIST) {
    it(`${quest.id}: steps 0 to ${quest.objectives.length}`, async () => {
      const { bench } = fakeBench();
      for (let step = 0; step <= quest.objectives.length; step += 1) {
        const result = await bench.quest(quest.id as QuestId, step) as { ok: boolean; step: number; how: string[] };
        expect(result.ok, `${quest.id} ${step}: ${result.how.join('; ')}`).toBe(true);
        const game = bench.host.app.session.game!;
        // Given with a step already done counts: play carries a step done before the quest was given.
        expect(questStep(game, quest.id as QuestId), `${quest.id} ${step}`).toBeGreaterThanOrEqual(step);
        if (step === quest.objectives.length) expect(game.quests[quest.id as QuestId].status, `${quest.id} done`).toBe('completed');
        else expect(['active', 'ready'], `${quest.id} ${step} open`).toContain(game.quests[quest.id as QuestId].status);
        expect((bench.state() as unknown as Read).errors).toEqual([]);
      }
    });
  }
});
