/**
 * The Ink & Wash world view: B2's look (cel washes, an ink pen pass, paper
 * tooth, drawn detail) on the real game. It reads the `GameState` and the
 * shared world functions and draws them. It holds no rule, never writes to
 * the state, and owns no clock: every motion comes from `state.time` and the
 * `FrameInfo`.
 *
 * The frame: mirrored scene -> reflection; world -> colour (4x multisampled);
 * world -> ink buffer (normals, 11-bit ink ids, line wobble); composite ->
 * pen lines, foam, paper; then the heroes (the crew and the canoe) on their
 * own, at the window's full size with every stroke; marks on top. See LOOK.md.
 */
import { Wilderness } from './wilderness.ts';
import * as THREE from 'three';
import { dadAtCairn } from '../sim/lastact.ts';
import { HULL_TIERS, ISLANDS, ISLANDS_BY_ID, NODES_BY_ID, NODES_BY_ISLAND, NODE_IDS, NPCS, NPC_IDS, START, spotPosition } from '../data/index.ts';
import type { IslandDefinition, NodeDefinition, NodeTypeId } from '../data/index.ts';
import { PUT_IN } from '../data/putin.ts';
import { TUNING } from '../data/tuning.ts';
import type { Settings } from '../settings/index.ts';
import { bearingBetween, islandCharted, nodeYaw, regionAt, selectTimeOfDay, terrainHeight, waterRoughnessAt, waveHeight } from '../sim/index.ts';
import type { GameEvent, GameState } from '../sim/index.ts';
import { chooseNodeAction } from '../sim/interact.ts';
import { isWildNodeId } from '../sim/gathering.ts';
import { BELL_PIER } from '../sim/index.ts';
import { troutRings } from './animals/trout.ts';
import type { CameraPose, CanoeBounds, FrameInfo, StageName, WorldView } from '../client/contracts.ts';
import { parseDebugParameters } from '../client/debug/parameters.ts';
import { crewOf } from './crew.ts';
import { createAnimals } from './animals/index.ts';
import { cabinMaterial, cutawayMaterial, depotMaterial, GU, mistMaterial } from './b2/palette.js';
import { DEPOT_FRAME } from './art/places/depot.js';
import { Depot } from './world/depot.ts';
import { bellAt, bellRings } from './bell.ts';
import { createPost, heroPen } from './b2/post.js';
import type { Post } from './b2/post.js';
import { DEFAULT_PEN, PENS } from './b2/pens.js';
import type { PenName } from './b2/pens.js';
import { createSky } from './b2/sky.js';
import { createWater } from './b2/water.js';
import type { Water } from './b2/water.js';
import { WAVES, setShoreMap } from './b2/waves.js';
import { CanoeView } from './canoe.ts';
import { CampView } from './camp.ts';
import { FishingView } from './fishing.ts';
import { CrossingShore } from './crossing-shore.ts';
import { CampSites } from './camp-sites.ts';
import type { FigureReport } from './canoe.ts';
import { nodeDetail, disposeCloseArt, CloseArt } from './close-art.ts';
import { questProp } from './art/quest-props.ts';
import type { QuestProp } from './art/quest-props.ts';
import { buildCharacter } from './characters.ts';
import { BushPlane } from './bush-plane.ts';
import { SignalFire } from './signal-fire.ts';
import { bankColourAt, mistDensity, paletteAt, rainInkAt } from './daylight.ts';
import type { Rgb } from './daylight.ts';
import { Effects } from './effects.ts';
import { heroMargin, heroWindow, heroWindows } from './hero-windows.ts';
import type { HeroWindow } from './hero-windows.ts';
import { disposeLandmarks, landmarkGeometry, landmarkInk } from './landmarks.ts';
import { LAMP_SLOTS, LampGlows, lampsOf, poolLamps } from './lamps.ts';
import type { Lamp } from './lamps.ts';
import { LakeScene } from './kettle-lake.ts';
import { canoePieceTime } from './lobby.ts';
import { atTheShore } from '../client/viewmodels/shore.ts';
import { Marks } from './marks.ts';
import type { Anchor, FieldGuide } from './marks.ts';
import { NODE_MARK_HEIGHT, disposeNodes, nodeGeometry } from './nodes.ts';
import { nodeMaterial } from './world/spent.ts';
import { PingBeams } from './pings.ts';
import { floraFor } from './presets.ts';
import { dressPutIn, PUT_IN_REACH } from './put-in.ts';
import { buildIslandProps, buildShoreForest, disposePropLibrary, instancedMesh } from './props.ts';
import { FOREST_NEAR, buildForest } from './forest.ts';
import type { Forest } from './forest.ts';
import type { IslandProps } from './props.ts';
import { RAIN_SHED_SHARE, Rain } from './rain.ts';
import { hearthFit } from '../beta/art/camp.ts';
import { LocalShadows, shadowSize } from './shadows.ts';
import {
  CHIP_TEST_MILLISECONDS, FIRST_WARM_UP_FRAMES, FrameLadder, HATCH_BY_SHADOWS, WARM_UP_FRAMES, WATER_CELL_BY_DETAIL, climbTo, drawingPixelRatio, fitMilliseconds,
  fittingRung, forestForm, frameMilliseconds, openingQuality, fixedPixelRatio, qualityCeiling, shedNote, topFitMilliseconds, windowPixelRatio,
} from './quality.ts';
import type { ForestForm, LadderChange, Quality } from './quality.ts';
import { readRendererName } from './graphics-card.ts';
import type { RendererNameSource } from './graphics-card.ts';
import { hashText, scatterIsland } from './scatter.ts';
import { waveUniforms } from './surface.ts';
import { bakeShoreMap, shoreMapTexture } from './shoremap.ts';
import { FALLS } from '../data/falls.ts';
import { buildFalls } from './falls.ts';
import { GATE } from '../data/gate.ts';
import { buildGate } from './gate.ts';
import { FINE_GROUND } from './world/distance.ts';
import { buildGround, cameraGround, GROUND_BOX, TILE_SIZE, NEAR_CELLS } from './ground.ts';
import type { Ground } from './ground.ts';
import { trailFloor } from './trail-floor.ts';
import { Understory } from './world/understory.ts';
import { buildIslandDressing, disposeTerrainMaterials } from './terrain.ts';
import { MIST_STRENGTH, THINNEST_MIST, easeWeather, lampShareAt, lowMistAt, rainVelocity, starsAt, stormBearing, weatherGoals, wetFor } from './weather.ts';
import type { WeatherLook } from './weather.ts';

/** Draw distances, metres from an island's shoreline. Each pair is (switch on, switch off): the gap stops flicker at the edge. */
const ISLAND_DRAWN = 1700;
/** The camps whose smoke stands over the trees to steer by: the first one, and Bell Dock at the end of the first crossing. */
const SMOKE_GUIDES: ReadonlySet<string> = new Set([START.islandId, 'steeple_rock']);
const FULL_TREES = [650, 700] as const;
const SMALL_PROPS = [220, 250] as const;
const NODES_DRAWN = [320, 340] as const;
/** The mirror only needs what is close: beyond this an island reflects as bare ground. */
const REFLECTED_PROPS = 380;
/** Metres past the pen's last line in fog before a thing is left out of the pen's buffer (`hideInFog`). */
const INK_FOG_MARGIN = 40;
/** Share of the sheet's width left as bare paper in the lobby (B2's 0.4). */
const LOBBY_BARE_PAPER = 0.4;
/** How far the eye picks out loot, metres. */
const LOOT_SIGHT = 70;

interface NodeGroup {
  detail: CloseArt;
  definitions: NodeDefinition[];
  floats: boolean;
}

interface IslandView {
  definition: IslandDefinition;
  group: THREE.Group;
  props: IslandProps;
  nodes: THREE.Group;
  nodeGroups: NodeGroup[];
  survivors: THREE.Group;
  /** Metres from the camera to the shoreline, at the last cull. */
  distance: number;
}

/** What `probe()` reports. */
export interface LookProbe {
  /** Size of the world's drawing in pixels. */
  drawingWidth: number;
  drawingHeight: number;
  /** Size of the canvas in pixels: the window's own. The heroes are drawn at this size. */
  canvasWidth: number;
  canvasHeight: number;
  hero: {
    /** The hero windows of the last frame, in canvas pixels from the bottom left. Empty when no hero is on screen, or with `?hero=0`. */
    windows: HeroWindow[];
    /** Hero colour buffer pixels drawn per canvas pixel of the last hero window: 1 at the window's size. 0 when the heroes are not drawn apart. */
    pixelsPerCanvasPixel: number;
    /** Ink texels per canvas pixel in the hero's ink buffer, each way. */
    inkScale: number;
    /** Fine strokes on the heroes: 1 on. */
    fine: number;
    /** How many crew figures are in the picture. */
    crew: number;
    /** Each crew figure in the picture, by player id: its seat, what it is drawn doing, what it wears. */
    figures: FigureReport[];
    /** Metres of world the window's height covers at the local player's depth: what the pen's thinning goes by. */
    span: number;
    /** The share of its full width the pen keeps on the local player's figure: 1 with the camera all the way in, less as the figure gets small (the game's pen thins from 6 m of world). */
    pen: number;
    /** The local player's figure on the page, in CSS pixels from the top left. Null when off screen. */
    subject: { x: number; y: number; width: number; height: number } | null;
  };
  /** The weather as drawn: the rules' weather, eased, and what it turned into. */
  weather: {
    /** 0 dry, 0.6 steady rain, 1 a full storm. */
    rain: number;
    storm: number;
    /** Fog weather, 0 to 1. */
    veil: number;
    overcast: number;
    visibility: number;
    /** Metres a second, the way it blows toward. */
    wind: [number, number];
    /** How near the next weather is, 0 to 1. */
    ahead: number;
    stars: number;
    /** The share of lamp light that shows: 0 in daylight, 1 at night. */
    lampShare: number;
    wet: number;
    /** Rain strokes drawn now, and how far the rain has fallen (metres, inside its box). */
    strokes: number;
    fallen: [number, number, number];
    /** Lamps throwing a pool (of four slots), and glows drawn. */
    pools: number;
    glows: number;
  };
  /**
   * The frame-rate ladder: every change this session, the best rung it may still climb to, and the seconds of frames it has seen (the clock of `changes[].at`).
   * `chipTest`: what the test at load found, or null if it did not run (`&chiptest=0`, `&rung=`, `&hold=1`): the rung it started on, how long it took,
   * and each rung it timed with that rung's frame, all in milliseconds.
   */
  ladder: { changes: LadderChange[]; bestAllowed: number; seconds: number; chipTest: ChipTest | null };
  /** Rungs shed by the frame-rate ladder, and what the look draws now. */
  rung: number;
  quality: Quality;
  shed: string;
  paintTime: number;
  /** 0, always, unless `?boil=1`. */
  lineBoil: number;
  /** Height of the canoe's waterline datum as drawn, and as the rules engine has it. */
  canoeDrawnHeight: number;
  canoeSimHeight: number;
  /** Height of the water at the canoe: as the graphics card draws it, and as the rules engine has it. */
  waterDrawnAtCanoe: number;
  waterSimAtCanoe: number;
  islandsDrawn: number;
  /** Puffs of smoke in the air, or about to rise: a gathering or a craft makes three. A build makes none. */
  puffs: number;
  /** Columns of light standing: one for each ping the crew has on the map. */
  beams: number;
  /** The pen's sample the picture is drawn with: 'calm-hull' (`DEFAULT_PEN`) unless `?pen=` or `setPen` picked another (`b2/pens.js`). */
  penName: PenName;
  /** The trees drawn: the forest over all the dry land, or the shore's stands (software drawing, the ladder's floor, `?forest=`). */
  forest: ForestForm;
}

/** What the chip test at load found. */
export interface ChipTest {
  /** The rung the game started on. */
  rung: number;
  /** How long the test took, milliseconds, the first frame's shader compiling left out. */
  took: number;
  /** Each rung it timed, and that rung's frame in milliseconds, drawn back to back. */
  timed: [rung: number, milliseconds: number][];
}

const setColour = (target: THREE.Color, value: Rgb): void => void target.setRGB(value[0], value[1], value[2]);

/** A node is used up when nothing is left to pick up and no action is ready. */
function depleted(state: GameState, node: NodeDefinition): boolean {
  const nodeState = state.nodes[node.id];
  return nodeState !== undefined && nodeState.leftover.length === 0
    && nodeState.readyAt.every((readyAt) => readyAt === null || readyAt > state.time);
}

/** The most rules steps between two frames of one game: a second of them. More is a cut (a line that stalled, a guest's view snapped ahead). */
const CARRY_ON_STEPS = 60;

/**
 * True when `state` is the game `previous` was, a moment on: the picture carries on, nothing is cut. A host's game
 * is one object for as long as it is played. A guest's view of it is a new object on most frames (placed between two
 * of the host's states, with the guest's own figure where its own walk has it), and is still the same game.
 */
export function carriesOn(previous: GameState | null, state: GameState): boolean {
  if (previous === state) return true;
  if (previous === null || previous.seed !== state.seed) return false;
  const steps = state.tick - previous.tick;
  return steps >= 0 && steps <= CARRY_ON_STEPS;
}

const MORNING_SUN = new THREE.Vector3(0.82, 0.169, 0.67).normalize();
const MORNING_LIGHT = new THREE.Vector3(0.9, 0.56, 0.45).normalize();

export class InkWashWorldView implements WorldView {
  private wilderness?: Wilderness;
  readonly cameraGround = cameraGround;
  protected renderer: THREE.WebGLRenderer | null = null;
  protected post: Post | null = null;
  protected water: Water | null = null;
  protected sky: ReturnType<typeof createSky> | null = null;
  protected marks: Marks | null = null;
  protected readonly scene = new THREE.Scene();
  private readonly shadows = new LocalShadows();
  protected readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 1700);
  protected readonly canoe = new CanoeView();
  private readonly camp = new CampView();
  private readonly sites = new CampSites();
  private dam?: THREE.Mesh;
  private falls: ReturnType<typeof buildFalls>[] = [];
  private readonly fieldGuide: FieldGuide = { note: null, gleam: 0, bench: null };
  private planningCamp = false;
  private inspectingBuild = false;
  private firstShore: number | null = null;
  private understory?: Understory;
  private depot?: Depot;
  private putIn?: ReturnType<typeof dressPutIn>;
  private lobbyWarmed = false;
  private lake?: LakeScene;
  private showingLake = false;
  private holdLake = false;
  private warmLobby = true;
  private measureLobby = false;
  /** The crew and the canoe: left out of the world's passes and drawn apart, at the window's size. */
  protected readonly heroes = new THREE.Group();
  /** `?hero=0` leaves them in the world, as it was: only to prove the sharpness tests can fail. */
  protected heroPass = true;
  /** `&stall=N` (or `stall(N)`) holds every frame N milliseconds: a slow spell on demand, for the ladder test. */
  protected stallMilliseconds = 0;
  protected canvasWidth = 1;
  protected canvasHeight = 1;
  protected readonly effects = new Effects();
  protected readonly glows = new LampGlows();
  private readonly porch: Lamp = { position: [0, 0, 0], reach: 9, glow: 2.1, tint: [1, .74, .43], strength: 0 };
  private readonly pier: Lamp = { position: [BELL_PIER.x, 2.07, BELL_PIER.z], reach: 7, glow: 1.65, tint: [1, .78, .5], strength: 0 };
  private bellSince = -1;
  private bellPulledAt = -Infinity;
  /** A column of light on every spot the crew has pinged (`pings.ts`). */
  protected readonly beams = new PingBeams();
  protected readonly rain = new Rain();
  /** `&rain=0` leaves the rain's strokes out (the rings, the wet and the sky stay): to prove that in rain the land changes only where a stroke is drawn. */
  protected rainStrokes = true;
  /** `?pen=<name>` (or `setPen(name)`) draws with one of the pen's samples (`b2/pens.js`). The game's own, `calm-hull`, unless asked. */
  protected penName: PenName = DEFAULT_PEN;
  protected readonly islands: IslandView[] = [];
  /** The ground under everything, drawn as tiles from the rules' heights. */
  protected ground: Ground | null = null;
  protected readonly beacon = new THREE.Group();
  /** Dad's fire at the cairn, and the plane that answers it (the last act: `signal-fire.ts`, `bush-plane.ts`). */
  protected readonly signalFire = new SignalFire();
  /** The headland's shore on the way to Bell Dock, and the line a paddler trails. */
  private crossingShore: CrossingShore | null = null;
  private rod?: FishingView;
  protected readonly plane = new BushPlane();
  protected readonly mirrorHidden: THREE.Object3D[] = [];
  /** What the pen's buffer leaves out this frame: wholly past the mist's last line (`hideInFog`). Shown again before the next pass. */
  private readonly shadowExclusions: THREE.Object3D[] = [];
  protected readonly inkHidden: THREE.Object3D[] = [];
  protected inkFog = true;
  /** Stands of trees along the lakes' shores, each with the point they are culled from. */
  protected readonly forest: { mesh: THREE.InstancedMesh; x: number; z: number; shown: boolean; distance?: number }[] = [];
  /** The forest (forest.ts): full trees on the near tiles, spires on the rest. Built the first time it is drawn. */
  protected trees: Forest | null = null;
  /** Which of the two is drawn (`forestForm`). The stands are built the first time they are wanted. */
  protected forestShown: ForestForm = 'full';
  /** Who draws the picture, as the context says: a software renderer never gets the forest. */
  protected rendererName: string | null = null;
  /** `?forest=stands` or `?forest=full`: the trees by hand, for a before and after. */
  protected forestForced: string | null = null;
  protected cullDue = true;

  // Sizing and quality
  protected width = 1;
  protected height = 1;
  protected pixelRatio = 1;
  protected graphics: Settings['graphics'] | null = null;
  protected ceiling: Quality = { weather: 1, reflection: 0.75, fine: 1, ink: 2, resolution: 1, forest: 1 };
  protected quality: Quality = { ...this.ceiling };
  protected ladder = new FrameLadder();
  /**
   * The chip test: before the first frame is shown, time the chip and start on the rung that fits.
   * `&chiptest=0` leaves it out, and so does a start rung or a pinned ladder (`&rung=`, `&hold=1`).
   */
  protected chipTestDue = false;
  protected chipTest: ChipTest | null = null;
  /** The gap the last frame was meant to have, seconds. */
  protected dueSeconds: number | undefined;
  protected readonly testPixel = new Uint8Array(4);
  /** The page's clock cannot time a frame: the ladder then climbs without asking, as it always did. */
  protected clockIsCoarse = false;
  protected boil = false;
  /** ?bench=N draws every frame N times: the graphics card's true cost, and a way to make the frame-rate test fail. */
  protected benchDraws = 1;

  // Per frame
  protected stage: StageName = 'lobby';
  protected state: GameState | null = null;
  protected frameCount = 0;
  /** Seconds of drawn motion: follows the simulation's clock, never faster than real time, still while paused. */
  protected paintTime = 0;
  protected paintSeconds = 0;
  private onStartle: FrameInfo['onStartle'];
  private onSight: FrameInfo['onSight'];
  private postcard = false;
  private readonly sight = new THREE.Vector3();
  private lastSight = -Infinity;
  protected lastStateTime = 0;
  /** The weather as drawn: the rules' weather, eased. */
  protected weather: WeatherLook | null = null;
  /** `settle()` asks the next frame to land on the rules' weather at once. */
  protected settleDue = false;
  protected readonly ready: Anchor[] = [];

  // Probe (browser tests): the water's drawn height, read back from the graphics card
  protected probeTarget: THREE.WebGLRenderTarget | null = null;
  protected probeScene: THREE.Scene | null = null;
  protected readonly probeAt = { value: new THREE.Vector2() };
  protected readonly probePoint = new THREE.Vector3();

  mount(container: HTMLElement): void {
    const renderer = this.makeRenderer();
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    renderer.setClearColor(0xe0e2d8, 1);
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    // Look-only switches, for checking the look in a browser nobody can type into.
    const switches = new URLSearchParams(window.location.search);
    this.measureLobby = ['bench', 'perf', 'shot', 'stall', 'rung', 'hold', 'fps'].some((key) => switches.has(key));
    this.rendererName = readRendererName(renderer.getContext() as unknown as RendererNameSource);
    const start = openingQuality(this.rendererName, switches);
    this.ladder = new FrameLadder({ hold: start.hold, startRung: start.startRung, ask: true });
    this.ladder.setDynamicResolution(this.graphics?.dynamicResolution ?? false);
    this.chipTestDue = start.chipTest;
    this.warmLobby = start.warmLobby;
    this.boil = switches.has('boil');
    this.benchDraws = Math.max(1, Math.min(64, Number(switches.get('bench')) || 1));
    this.heroPass = switches.get('hero') !== '0';
    this.stallMilliseconds = Math.max(0, Number(switches.get('stall')) || 0);
    this.rainStrokes = switches.get('rain') !== '0';

    // ?pen=<name> draws with one of the pen's samples. Without it, the game's pen: C (round 4). ?pen=today is the old one.
    this.penName = parseDebugParameters(window.location.search).pen;
    const post = createPost(renderer, this.camera, this.penName);
    this.post = post;
    this.rain.linkPaper(post.uniforms.uFrame, post.uniforms.uPaperLeft);
    // ?boil=1 turns B2's line boil on, on real time. It exists so the steadiness test can be seen to fail. Never on otherwise.
    post.pen.uBoil.value = this.boil ? 1 : 0;
    // ?heropen=0 keeps the full pen on a far hero, as it was. It exists so the far-figure test can be seen to fail.
    post.heroPen.value = switches.get('heropen') === '0' ? 0 : 1;
    post.bench.draws = this.benchDraws;
    post.bench.pass = switches.get('benchpass') ?? '';
    // ?hullwater=1 leaves the world's water inside the hull, as it was. It exists so the floor check can be seen to fail.
    post.hullWater.keep = switches.get('hullwater') === '1';
    // ?mirrorcull=0 shades every mirrored pixel, even where no water can show it: the mirror as it was, for a before and after.
    post.mirrorReach.cull = switches.get('mirrorcull') !== '0';
    // The pen fades only with mist beyond the clearest day's, so a clear day's lines are as they were.
    // ?penfog=0 keeps every line however thick the mist, as it was: so the fog test can be seen to fail.
    post.clearFog.value = switches.get('penfog') === '0' ? 1 : MIST_STRENGTH * mistDensity(THINNEST_MIST);
    // ?inkfog=0 draws everything into the pen's buffer, however deep in the fog: as it was, for a before and after.
    this.inkFog = switches.get('inkfog') !== '0';
    const sky = createSky();
    this.sky = sky;
    const shore = shoreMapTexture(bakeShoreMap());
    // Everything else that knows where the water is reads its roughness from the same map (b2/waves.js).
    setShoreMap(shore);
    const water = createWater(post.reflection, post.resolution, shore);
    water.uniforms.uBedGrid.value.set(GROUND_BOX.westX, GROUND_BOX.northZ, TILE_SIZE / NEAR_CELLS);
    this.water = water;
    post.linkWater(water.uniforms.uDrift);

    this.heroes.add(this.canoe.group, this.canoe.ashore);
    this.ground = buildGround();
    const trails = this.ground.trails();
    this.canoe.trailFloor = trailFloor(trails);
    if (switches.get('undergrowth') !== '0') {
      this.understory = new Understory(switches.get('animals') !== '0');
      this.ground.group.add(this.understory.mesh);
    }
    this.falls = FALLS.map(buildFalls);
    for (const fall of this.falls) this.ground.group.add(fall.group);
    this.dam = buildGate(cameraGround.height);
    this.shadows.addGroundProps(this.scene, [...trails, this.dam]);
    this.ground.group.add(this.sites.mesh, this.dam);
    this.scene.add(sky.mesh, water.mesh, this.ground.group, this.heroes, this.effects.group, this.beacon, this.glows.mesh);
    this.wilderness = new Wilderness();
    this.scene.add(this.wilderness.group, this.beams.mesh, this.plane.group, this.camp.group);
    this.scene.add(createAnimals({
      waterContacts: water.uniforms.uWildRings.value,
      submerged: water.uniforms.uWade.value,
      state: () => this.state, camera: this.camera, rung: () => this.ladder.rung,
      onStartle: (kind, x, z) => this.onStartle?.(kind, x, z),
      onDraw: list => {
        if (!this.onSight || !this.state || Math.abs(this.state.playedSeconds - this.lastSight) < .3) return;
        this.lastSight = this.state.playedSeconds;
        const eye = this.camera.position;
        for (const { id, kind, x, y, z, distance } of list) {
          if (distance > 46 || id.startsWith('sign.')) continue;
          const p = this.sight.set(x, y, z).project(this.camera);
          if (Math.abs(p.x) > .93 || Math.abs(p.y) > .93 || Math.abs(p.z) > 1) continue;
          let clear = true;
          for (let t = .15; t < 1; t += .15) {
            if (terrainHeight(eye.x + (x - eye.x) * t, eye.z + (z - eye.z) * t) > eye.y + (y - eye.y) * t + .15) {
              clear = false;
              break;
            }
          }
          if (clear) this.onSight(kind);
        }
      },
    }));
    // The forest over all the dry land, two draw calls a pass (forest.ts), or the shore's 49 stands as before stage 4
    // and nothing inland: in a browser drawing in software, on the ladder's floor, and with ?forest=stands (forestForm).
    this.forestForced = switches.get('forest');
    this.showForest(forestForm(this.rendererName, this.ladder.quality(this.ceiling).forest, this.forestForced));
    for (const definition of ISLANDS) this.islands.push(this.buildIsland(definition));
    this.crossingShore = new CrossingShore();
    this.scene.add(this.crossingShore.group);
    this.buildBeacon();
    this.marks = this.buildMarks();

    this.showStage(this.stage);
    this.resize(container.clientWidth || 1, container.clientHeight || 1, window.devicePixelRatio || 1);
    if (this.graphics) this.applyGraphicsSettings(this.graphics);
  }

  /** The renderer: no depth or multisampling of its own, the passes have theirs. */
  protected makeRenderer(): THREE.WebGLRenderer {
    return new THREE.WebGLRenderer({ antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  }

  // --- Building ---------------------------------------------------------------

  protected buildIsland(definition: IslandDefinition): IslandView {
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    // The ground under it is the tiles' (ground.ts): a place brings only what stands on it.
    group.add(buildIslandDressing(definition));

    const props = buildIslandProps(scatterIsland(definition, floraFor(definition)), hashText(definition.id));
    group.add(props.near, props.far, props.detail);

    // Landmarks: one shared mesh per kind, placed by the island table.
    for (const landmark of definition.landmarks) {
      // Both the quarry ledges and the Pointer shed can wrap around the walker.
      const material = landmark.kind === 'quarry_cut' || landmark.kind === 'cabin_roof' ? cutawayMaterial
        : landmark.kind === 'boathouse' ? depotMaterial
        : landmark.kind === 'steeple' ? cabinMaterial : landmarkInk(landmark.kind);
      const mesh = new THREE.Mesh(landmarkGeometry(landmark.kind), material);
      const spot = spotPosition(definition, landmark.spot);
      mesh.position.set(spot.x, Math.max(0, terrainHeight(spot.x, spot.z)) - 0.1, spot.z);
      mesh.rotation.y = -(landmark.bearing + definition.rotation);
      if (landmark.kind === 'campfire') {
        if (import.meta.env?.MODE === 'beta') {
          const fit = hearthFit(spot.x, spot.z, mesh.rotation.y, cameraGround.height);
          mesh.position.y = fit.y - .1;
          mesh.rotation.z = fit.roll;
        }
        this.camp.addHearth(mesh.position, SMOKE_GUIDES.has(definition.id), mesh.rotation.y);
      }
      mesh.updateMatrix();
      if (landmark.kind === 'boathouse') this.depot = new Depot(mesh.matrix.clone().multiply(DEPOT_FRAME));
      if (landmark.kind === 'steeple') {
        this.porch.position = new THREE.Vector3(.62, 1.77, 8.32).applyMatrix4(mesh.matrix).toArray();
      }
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }

    // Scavenge nodes: one instanced mesh per type on this island.
    const nodes = new THREE.Group();
    nodes.matrixAutoUpdate = false;
    const nodeGroups: NodeGroup[] = [];
    const byType = new Map<NodeTypeId | QuestProp, NodeDefinition[]>();
    for (const node of NODES_BY_ISLAND[definition.id] ?? []) {
      // Both are already drawn by the landmark at the interaction point.
      if (node.id === NODE_IDS.toolRack || node.id === NODE_IDS.quarryHoist) continue;
      const drawing = questProp(node) ?? node.typeId;
      byType.set(drawing, [...(byType.get(drawing) ?? []), node]);
    }
    for (const [typeId, definitions] of byType) {
      const floats = definitions[0].reach === 'canoe';
      const mesh = instancedMesh(nodeGeometry(typeId), definitions.map((node) => ({
        x: node.position.x,
        y: floats ? 0 : Math.max(0, terrainHeight(node.position.x, node.position.z)),
        z: node.position.z,
        yaw: nodeYaw(node.id),
        scale: 1,
      })), hashText(`${definition.id}.${typeId}`));
      if (typeId === 'office') mesh.material = nodeMaterial(cutawayMaterial);
      if (floats) mesh.frustumCulled = false;
      nodes.add(mesh);
      const detail = typeId === 'hatchet' || typeId === 'office' ? new CloseArt(mesh, 0) : nodeDetail(mesh, typeId);
      nodeGroups.push({ detail, definitions, floats });
    }
    group.add(nodes);

    // Survivors stand at their spot, facing the landing.
    const survivors = new THREE.Group();
    const landing = spotPosition(definition, definition.landing);
    for (const npcId of NPC_IDS) {
      if (npcId === 'dad' || NPCS[npcId].islandId !== definition.id) continue;
      const spot = spotPosition(definition, NPCS[npcId].spot);
      const figure = buildCharacter(npcId);
      figure.position.set(spot.x, terrainHeight(spot.x, spot.z), spot.z);
      figure.rotation.y = -bearingBetween(spot.x, spot.z, landing.x, landing.z);
      survivors.add(figure);
    }
    group.add(survivors);
    this.scene.add(group);
    return { definition, group, props, nodes, nodeGroups, survivors, distance: 0 };
  }

  /** Dad's signal fire: flames and smoke over the signal wood at the cairn, drawn once it is lit. */
  protected buildBeacon(): void {
    const node = NODES_BY_ID[NODE_IDS.beaconLamp];
    this.beacon.add(this.signalFire.group);
    this.beacon.position.set(node.position.x, Math.max(0, terrainHeight(node.position.x, node.position.z)), node.position.z);
    this.beacon.visible = false;
  }

  protected buildMarks(): Marks {
    const names = ISLANDS.map((island) => ({ id: island.id, text: island.name, x: island.center.x, y: island.peakHeight + 8, z: island.center.z }));
    const survivors = NPC_IDS.map((npcId) => {
      const spot = spotPosition(ISLANDS_BY_ID[NPCS[npcId].islandId], NPCS[npcId].spot);
      return { text: npcId === 'dad' ? 'Dad’s Fire' : NPCS[npcId].name, reunion: npcId === 'dad', x: spot.x, y: terrainHeight(spot.x, spot.z) + 2.05, z: spot.z };
    });
    return new Marks(names, survivors);
  }

  // --- Sizing and quality -----------------------------------------------------

  resize(width: number, height: number, pixelRatio: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = pixelRatio;
    this.applyQuality();
  }

  /**
   * Render scale 1 draws the world at the screen's full size (the heroes always are). Shadows set the hatching in
   * the shade (the look's only shadow), water detail sets the wave mesh and
   * the reflection, and the quality preset sets the pen's anti-aliasing and
   * the fine strokes. The frame-rate ladder then sheds below that if it must.
   */
  applyGraphicsSettings(graphics: Settings['graphics']): void {
    // New settings are a new ceiling: the ladder starts over, and every rung gets a fresh try.
    if (this.graphics && JSON.stringify(this.graphics) !== JSON.stringify(graphics)) this.ladder.reset();
    this.graphics = graphics;
    this.ladder.setDynamicResolution(graphics.dynamicResolution);
    this.ceiling = qualityCeiling(graphics);
    GU.uHatch.value = HATCH_BY_SHADOWS[graphics.shadows];
    this.water?.setDetail(WATER_CELL_BY_DETAIL[graphics.waterDetail]);
    this.applyQuality();
  }

  /** Size everything for a rung: the ladder's own, or one the chip test is timing. */
  protected applyQuality(rung = this.ladder.rung): void {
    const { renderer, post, water } = this;
    if (!renderer || !post || !water) return;
    this.quality = this.ladder.quality(this.ceiling, rung);
    this.showForest(forestForm(this.rendererName, this.quality.forest, this.forestForced));
    // Only dynamic resolution lets the ladder reduce the world below the selected scale.
    const windowRatio = windowPixelRatio(this.width, this.height, this.pixelRatio);
    const scale = this.graphics?.renderScale ?? 1;
    const worldRatio = this.graphics?.dynamicResolution
      ? drawingPixelRatio(this.width, this.height, this.pixelRatio, scale, this.quality.resolution)
      : fixedPixelRatio(this.width, this.height, this.pixelRatio, scale);
    renderer.setPixelRatio(windowRatio);
    renderer.setSize(this.width, this.height, true);
    const canvas = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.canvasWidth = canvas.x;
    this.canvasHeight = canvas.y;
    const worldWidth = worldRatio === windowRatio ? canvas.x : Math.max(1, Math.floor(this.width * worldRatio));
    const worldHeight = worldRatio === windowRatio ? canvas.y : Math.max(1, Math.floor(this.height * worldRatio));
    post.setSize(worldWidth, worldHeight, Math.max(0.25, this.quality.reflection), this.quality.ink, canvas.x, canvas.y, this.quality.fine);
    water.uniforms.uReflect.value = this.quality.reflection > 0 ? 1 : 0;
    this.rain.resize(canvas.x, canvas.y);
    this.lake?.invalidate();
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  /** Draw the forest or the stands, building the one wanted the first time. The other is kept, hidden, for a climb back. */
  protected showForest(form: ForestForm): void {
    if (form === 'full' && !this.trees) {
      this.trees = buildForest();
      this.trees.update(this.camera.position);
      this.scene.add(this.trees.group);
    }
    if (form === 'stands' && this.forest.length === 0) {
      for (const stand of buildShoreForest()) {
        this.scene.add(stand.mesh);
        this.forest.push({ ...stand, shown: false });
      }
    }
    this.forestShown = form;
    if (this.trees) this.trees.group.visible = form === 'full';
    for (const stand of this.forest) {
      stand.shown = form === 'stands' && (stand.distance ?? 0) < ISLAND_DRAWN;
      stand.mesh.visible = stand.shown;
    }
  }

  /** The lobby and the credits get B2's wider margin of bare paper round the painting. */
  showStage(stage: StageName): void {
    if (stage !== 'lobby') this.lobbyWarmed = false;
    // A game begins: the work is not the lobby's, so the ladder finds its level again.
    if (stage === 'game' && this.stage !== 'game') this.ladder.find();
    this.stage = stage;
    if (!this.post) return;
    this.post.uniforms.uFrame.value = stage === 'game' ? 0.013 : 0.03;
    // The lobby leaves the left of the sheet unpainted, for the title and the menu.
    this.post.uniforms.uPaperLeft.value = stage === 'lobby' ? LOBBY_BARE_PAPER : 0;
  }

  // --- Per frame --------------------------------------------------------------

  sync(state: GameState, frame: FrameInfo): void {
    const lake = this.stage === 'lobby' && frame.lake !== undefined;
    if (this.showingLake !== lake) {
      this.showingLake = lake;
      this.lobbyWarmed = false;
      this.cullDue = this.settleDue = true;
      this.state = null;
      if (lake && !this.lake) {
        this.lake = new LakeScene();
        this.scene.add(this.lake.border);
      }
      if (this.lake) {
        this.lake.border.visible = lake;
        this.lake.invalidate();
      }
      if (this.post && lake) {
        this.post.uniforms.uFrame.value = -.085;
        this.post.uniforms.uPaperLeft.value = 0;
      } else this.showStage(this.stage);
    }
    this.holdLake = false;
    if (lake && this.lake) {
      this.holdLake = !this.lake.advance(state, this.width / this.height, frame.frameSeconds, frame.lake === 'moving');
      if (this.holdLake) return;
      state = this.lake.state;
    } else if (this.lobbyWarmed && !this.measureLobby && this.stage === 'lobby') return;
    // Paint time follows the simulation's clock, capped at real time: a paused game is perfectly still,
    // a fast replay or a night's sleep does not make the water race.
    const jumped = !carriesOn(this.state, state);
    this.paintSeconds = jumped || frame.paused ? 0 : Math.max(0, Math.min(frame.frameSeconds, state.time - this.lastStateTime));
    this.paintTime = frame.landingSeconds ?? (this.paintTime + this.paintSeconds);
    this.onSight = frame.onSight;
    this.postcard = frame.postcard === true;
    this.onStartle = this.paintSeconds > 0 ? frame.onStartle : undefined;
    this.lastStateTime = state.time;
    this.state = state;
    if (jumped) this.cullDue = true;
    this.frameCount += 1;
    GU.uTime.value = this.paintTime;
    GU.uBreeze.value = frame.reduceMotion ? 0 : 1;
    if (this.post && this.boil) this.post.pen.uBoilTime.value = frame.elapsedSeconds;
    this.dueSeconds = frame.dueSeconds;
    // Re-evaluate distance detail on the camera cut itself. A held
    // inspection must not shed plants, change reflections or be timed
    // as normal play while the player is looking at the new piece.
    const inspecting = !!frame.inspectingBuild;
    if (inspecting !== this.inspectingBuild) {
      this.cullDue = true;
      this.inspectingBuild = inspecting;
    }
    if (!lake && !inspecting && this.ladder.note(frame.frameSeconds, frame.dueSeconds)) {
      this.applyQuality();
      console.info(`Portage look: frames ran long, rung ${this.ladder.rung}, ${shedNote(this.ceiling, this.quality)}`);
    }

    this.syncLight(state, jumped || this.frameCount <= 1 || this.settleDue);
    this.syncPutIn(state, !!frame.shore);
    this.settleDue = false;
    this.syncWaves(state);
    if (lake) this.lake?.light();
    // In the lobby the canoe's own pieces hold still: a raised sail does not breathe and a flag does not wave behind the menu.
    const dips = this.canoe.sync(state, crewOf(state), this.paintSeconds, canoePieceTime(this.stage, this.paintTime), lake || this.stage !== 'lobby', jumped, frame.shore, frame.reduceMotion, frame.fireFacing, frame.fireSeats);
    this.camp.sync(state, this.canoe, this.paintTime * GU.uBreeze.value);
    this.syncFieldGuide(state, frame, jumped);
    this.syncLamps(state);
    this.beams.sync(state);
    this.syncWake(state, dips);
    this.syncNodes(state, frame.pinnedNodes);
    this.effects.update(this.paintSeconds);
    this.crossingShore?.sync(state, this.paintTime * GU.uBreeze.value);
    this.signalFire.sync(state);
    this.beacon.visible = this.signalFire.burning;
    this.plane.sync(state, crewOf(state).local.position);
  }

  private syncPutIn(state: GameState, opening: boolean): void {
    const { x, z } = crewOf(state).local.position;
    const distance = Math.hypot(x - PUT_IN.edge.x, z - PUT_IN.edge.z);
    const nearby = this.stage === 'game' && distance < PUT_IN_REACH;
    if (nearby && !this.putIn) {
      this.putIn = dressPutIn(distance, (x, z) => {
        if (GU.uBreeze.value) this.water?.ring(x, z, .8, 1.25);
      });
      this.scene.add(this.putIn.group);
    }
    if (this.putIn) this.putIn.group.visible = nearby;
    if (this.stage !== 'game') return;
    if (this.post) this.post.uniforms.uFrame.value = opening ? -0.018 : 0.013;
    // At first light the sun lines up with the reflection in the final shot. Ease back
    // into the time-of-day palette as the sun rises or the crew crosses the bay.
    // Subtract in simulation seconds so the exact spawn time counts as dawn.
    // Dividing first can place the very first frame just before sunrise.
    const hours = (state.time - PUT_IN.hour * TUNING.time.hourSeconds) / TUNING.time.hourSeconds;
    if (distance >= 82 || hours < 0 || hours >= 1.55) return;
    const strength = (1 - THREE.MathUtils.smoothstep(distance, 12, 82))
      * (1 - THREE.MathUtils.smoothstep(hours, 0.17, 1.55));
    GU.uSunDir.value.lerp(MORNING_SUN, strength).normalize();
    GU.uLightDir.value.lerp(MORNING_LIGHT, strength).normalize();
    GU.uSunGlow.value += (1.26 - GU.uSunGlow.value) * strength * (1 - GU.uOvercast.value);
  }

  private syncFieldGuide(state: GameState, frame: FrameInfo, jumped: boolean): void {
    const local = crewOf(state).local;
    const guide = this.fieldGuide;
    if (jumped && !state.discoveredIslands.includes('home_knoll')) this.firstShore = null;
    this.planningCamp = !!frame.shoreCampOpen;
    this.sites.sync(state, local, frame);
    const spot = this.sites.marker;
    guide.bench = spot ? { ...spot, y: terrainHeight(spot.x, spot.z) + .43 } : null;
    guide.note = null;
    guide.reading = false;
    guide.gleam = 0;
    if (frame.hints === false || local.mode !== 'foot' || local.islandId !== 'home_knoll'
      || state.bottlesFound.includes('bottle_01')) return;
    const { x, z } = NODES_BY_ID['home_knoll.bottle'].position;
    const distance = Math.hypot(x - local.position.x, z - local.position.z);
    if (distance > 59) return;
    guide.note = { x, y: terrainHeight(x, z) + .66, z };
    guide.reading = distance <= TUNING.foot.nodeRange || frame.panelOpen;
    if (guide.reading) return;
    if (this.firstShore !== null && !frame.stillHints) {
      const t = (this.paintTime - this.firstShore) / 1.8;
      if (t >= 0 && t < 1) guide.gleam = Math.sin(Math.PI * t) ** 2;
    }
  }

  /** The time-of-day palette and the weather's mist. */
  protected syncLight(state: GameState, snap: boolean): void {
    const inFog = regionAt(crewOf(state).local.position.x, crewOf(state).local.position.z).fogWall;
    const goal = weatherGoals(state.weather, inFog);
    if (!this.weather) this.weather = { ...goal };
    const look = this.weather;
    easeWeather(look, goal, this.paintSeconds, snap);

    const hour = selectTimeOfDay(state).hour;
    // The light flattens before the first wave breaks. The storm
    // itself (including the water) still follows the simulation.
    const gathering = look.aheadStorm * look.ahead;
    const palette = paletteAt(hour, Math.max(look.overcast, gathering * .61), Math.max(look.storm, gathering * .24));
    setColour(GU.uLight.value, palette.light);
    setColour(GU.uShadowTint.value, palette.shadowTint);
    setColour(GU.uPaper.value, palette.paper);
    setColour(GU.uFogColor.value, palette.fog);
    setColour(GU.uSkyTop.value, palette.skyTop);
    setColour(GU.uSkyLow.value, palette.skyLow);
    setColour(GU.uCloud.value, palette.cloud);
    setColour(GU.uCloudLight.value, palette.cloudLight);
    setColour(GU.uSunColor.value, palette.sun);
    setColour(GU.uFarTint.value, palette.farTint);
    setColour(GU.uWaterDeep.value, palette.waterDeep);
    setColour(GU.uWaterMid.value, palette.waterMid);
    setColour(GU.uWaterPale.value, palette.waterPale);
    setColour(GU.uInkBlue.value, palette.inkBlue);
    setColour(GU.uFoam.value, palette.foam);
    GU.uSunGlow.value = palette.sunGlow;
    GU.uOvercast.value = look.overcast;
    GU.uLightDir.value.set(...palette.lightDirection);
    GU.uSunDir.value.set(...palette.sunDirection);
    GU.uFogDensity.value = MIST_STRENGTH * mistDensity(look.visibility);
    GU.uStars.value = starsAt(hour, look);
    GU.uDark.value = lampShareAt(hour, look);
    const bell = bellAt(state.time, !GU.uBreeze.value, this.paintTime - this.bellPulledAt);
    this.bellSince = bell.since;
    this.porch.strength = Math.max(bell.porch, look.storm * .92, look.veil * .8);
    GU.uBell.value.set(bell.shutters, bell.panes, bell.swing, this.porch.strength);
    GU.uWet.value = wetFor(look);
    GU.uRain.value = look.rain;
    GU.uVeil.value = MIST_STRENGTH * look.veil;
    GU.uLowMist.value.set(MIST_STRENGTH * lowMistAt(hour, look), this.paintTime * GU.uBreeze.value);
    GU.uWeatherDetail.value = this.quality.weather;

    // The wind: its speed, and the way it blows. A dead calm keeps the last heading.
    const windSpeed = Math.hypot(look.windX, look.windZ);
    if (windSpeed > 0.05) GU.uWind.value.set(look.windX / windSpeed, look.windZ / windSpeed, windSpeed);
    else GU.uWind.value.z = windSpeed;
    // What is coming stands upwind, in its own colour, as high as it is near.
    const coming = look.aheadStorm + look.aheadRain + look.aheadFog + look.aheadClear;
    GU.uAhead.value.set(-GU.uWind.value.x, -GU.uWind.value.y, look.ahead, coming > 0 ? look.aheadFog / coming : 0);
    const squall = GU.uSquall.value;
    const heading = stormBearing(state.weather, Math.atan2(squall.x, -squall.y));
    // The advancing shadow follows the existing warning in the upwind sky.
    squall.set(Math.sin(heading), -Math.cos(heading), gathering, state.time);
    GU.uAheadRain.value = look.aheadStorm + .47 * look.aheadRain;
    setColour(GU.uAheadColor.value, bankColourAt(hour, look.aheadStorm, look.aheadRain, look.aheadFog, look.aheadClear));

    const pen = rainInkAt(hour, look.overcast, look.storm);
    this.rain.sync(look.rain, look.storm, rainVelocity(look), this.paintSeconds, pen.ink, pen.strength, this.quality.weather > 0 ? 1 : RAIN_SHED_SHARE);
  }

  /** The lights: a pool from each of the nearest four, a glow on every one that burns. */
  protected syncLamps(state: GameState): void {
    const lamps = lampsOf(state, this.stage === 'lobby' ? { lantern: null, firebox: null } : this.canoe.lights());
    const subject = crewOf(state).local.position;
    this.pier.strength = Math.max(this.porch.strength, GU.uDark.value);
    if (this.pier.strength > 0) lamps.push(this.pier);
    const pools = poolLamps(lamps, subject.x, subject.z);
    // The two outposts cannot be in view together. Lend the distant
    // signal fire's pool to Wren and leave the local camp's pool lit.
    if (this.porch.strength > 0 && Math.hypot(this.porch.position[0] - subject.x, this.porch.position[2] - subject.z) < 280) {
      pools[2] = this.porch;
      lamps.push(this.porch);
    }
    if (GU.uBreeze.value && GU.uDark.value > 0 && pools[3] && pools[3] !== this.pier) {
      const time = this.paintTime;
      pools[3].strength *= 1 + .046 * Math.sin(6 * time) + .031 * Math.cos(8.94 * time);
    }
    for (let slot = 0; slot < LAMP_SLOTS; slot += 1) {
      const lamp = pools[slot];
      GU.uLamp.value[slot].set(lamp?.position[0] ?? 0, lamp?.position[1] ?? 0, lamp?.position[2] ?? 0, lamp && lamp.strength > 0 ? lamp.reach : 0);
      GU.uLampTint.value[slot].set(lamp?.tint[0] ?? 0, lamp?.tint[1] ?? 0, lamp?.tint[2] ?? 0, lamp?.strength ?? 0);
    }
    this.glows.sync(lamps);
  }

  /** The water surface: the rules engine's wave table at this moment, and the storm. */
  protected syncWaves(state: GameState): void {
    waveUniforms(state.time).forEach((wave, index) => GU.uWave.value[index].set(...wave));
    GU.uStorm.value = state.weather.stormLevel;
  }

  protected syncWake(state: GameState, dips: readonly { x: number; z: number; strength: number; size: number }[]): void {
    const water = this.water;
    if (!water) return;
    for (const dip of dips) water.ring(dip.x, dip.z, dip.strength, dip.size);
    const rings = water.uniforms.uShoreRings.value;
    for (const ring of rings) ring.w = 0;
    if (GU.uBreeze.value) {
      const { x, z } = crewOf(state).local.position;
      if (Math.abs(x + 530) < 170 && Math.abs(z - 590) < 170) troutRings(state.time, state.lodgeAlarms, rings);
      else bellRings(this.bellSince, rings);
    }
    if (this.paintSeconds <= 0) return;
    const canoe = state.canoe;
    const forwardX = Math.sin(canoe.heading);
    const forwardZ = -Math.cos(canoe.heading);
    // The leading end changes when backing water. Keep left and right
    // in hull coordinates so the two ribbons never cross.
    const reach = HULL_TIERS[canoe.hullTier].dimensions.length * (canoe.speed < 0 ? -.5 : .5);
    const afloat = !canoe.beached && canoe.portagedBy.length === 0 && this.stage !== 'lobby';   // a carried canoe is over land: no wake
    water.update(
      this.paintSeconds, canoe.position.x + forwardX * reach, canoe.position.z + forwardZ * reach, forwardX, forwardZ,
      afloat ? Math.abs(canoe.speed) : 0, 0, 0, this.canoe.halfBeam(state) * 0.45, this.canoe.wakePull,
    );
  }

  /** A spruce with a hatchet selected offers logs. Show gum only when F would actually yield it. */
  private markSupply(state: GameState, node: NodeDefinition, pinned: boolean): void {
    const { x, z } = node.position;
    const ground = node.reach === 'canoe' ? 0 : Math.max(0, terrainHeight(x, z));
    // A pinned tree is read on the trunk. The higher canopy mark sits
    // behind the compass when looking from First Fire toward the spruce.
    const trunk = pinned && (node.typeId === 'spruce' || node.typeId === 'birch');
    const height = trunk ? 2 : node.id === NODE_IDS.signalHut ? 3.55 : NODE_MARK_HEIGHT[node.typeId];
    const gum = node.typeId === 'spruce' && (state.nodes[node.id]?.leftover.length
      ? state.nodes[node.id].leftover.some(item => item.itemId === 'spruce_gum')
      : node.actions[chooseNodeAction(state, crewOf(state).local, node)?.actionIndex ?? -1]?.lootTableId === 'spruce_gum');
    this.ready.push({ x, y: ground + height, z, typeId: node.typeId, pinned, gum });
  }

  /** Used-up nodes wash out; floating ones ride the waves; the loot in sight is listed for the marks. */
  protected syncNodes(state: GameState, pinned?: ReadonlySet<string>): void {
    const refresh = this.frameCount % 12 === 1;
    const local = crewOf(state).local;
    const player = local.position;
    if (refresh) {
      this.ready.length = 0;
      const rack = NODES_BY_ID[NODE_IDS.toolRack];
      GU.uFittings.value.w = depleted(state, rack) ? 1 : 0;
      if (this.depot && !GU.uFittings.value.w && Math.hypot(rack.position.x - player.x, rack.position.z - player.z) < LOOT_SIGHT) {
        this.ready.push({ ...this.depot.nail, typeId: 'cache', pinned: pinned?.has(rack.id) });
      }
      // Only the selected wild source gets a tag. Leave the surrounding forest clear.
      if (pinned) for (const id of pinned) {
        if (isWildNodeId(id)) this.markSupply(state, NODES_BY_ID[id], true);
      }
    }
    for (const island of this.islands) {
      if (!island.nodes.visible || !island.group.visible) continue;
      for (const group of island.nodeGroups) {
        if (refresh) {
          group.definitions.forEach((node, index) => {
            const spent = depleted(state, node);
            group.detail.spent(index, spent);
            const distance = Math.hypot(node.position.x - player.x, node.position.z - player.z);
            if (!spent && distance < LOOT_SIGHT) this.markSupply(state, node, pinned?.has(node.id) ?? false);
          });
          group.detail.commit();
        }
        if (group.floats) {
          group.definitions.forEach((node, index) => {
            const { x, z } = node.position;
            const height = waveHeight(x, z, state.time, waterRoughnessAt(x, z, state.weather.stormLevel)) - 0.05;
            group.detail.elevation(index, height);
          });
        }
      }
    }
    if (refresh) this.ready.sort((first, second) => Math.hypot(first.x - player.x, first.z - player.z) - Math.hypot(second.x - player.x, second.z - player.z));
  }

  // --- Effects ----------------------------------------------------------------

  handleEvents(events: readonly GameEvent[]): void {
    const state = this.state;
    const water = this.water;
    if (!state || !water) return;
    const canoe = state.canoe.position;
    const player = crewOf(state).local.position;
    const splash = (x: number, z: number): void => {
      water.ring(x, z, 1, 1.5);
      water.ring(x, z, 0.8, 0.8);
    };
    for (const event of events) {
      switch (event.type) {
        case 'bell_rung':
          this.bellPulledAt = this.paintTime;
          break;
        case 'node_depleted': {
          const node = NODES_BY_ID[event.nodeId];
          this.effects.puff(node.position.x, Math.max(0, terrainHeight(node.position.x, node.position.z)) + 0.6, node.position.z);
          break;
        }
        case 'canoe_beached':
        case 'canoe_launched':
        case 'capsized':
        case 'boarded':
          splash(canoe.x, canoe.z);
          break;
        case 'landed':
          if (event.islandId === 'home_knoll' && (event.playerId ?? 0) === crewOf(state).local.id) this.firstShore ??= this.paintTime;
          splash(player.x, player.z);
          break;
        case 'washed_ashore':
          splash(player.x, player.z);
          break;
        case 'crafted':
          this.effects.puff(player.x, player.y + 1.2, player.z, 'craft');
          break;
        case 'camp_changed':
          if ((event.playerId ?? 0) === crewOf(state).local.id) this.effects.clearCraftSmoke();
          break;
        // A build draws no puff. Whoever built it is shown the canoe, still, with the new piece on it (the client's
        // built view), and a puff would move in that picture. The old one rose a metre over the hull, behind the
        // builder panel, and played over the player's face when the panel closed.
        default:
          break;
      }
    }
  }

  // --- Drawing ----------------------------------------------------------------

  /** Switch each island's groups by distance, with a gap between on and off so nothing flickers at the edge. */
  protected cull(): void {
    const eye = this.camera.position;
    const within = (shown: boolean, distance: number, range: readonly [number, number]): boolean => distance < (shown ? range[1] : range[0]);
    this.ground?.update(eye);
    for (const { group, site } of this.falls) {
      group.visible = within(group.visible, Math.hypot(eye.x - site.x, eye.z - site.z), FINE_GROUND);
    }
    if (this.dam) this.dam.visible = within(this.dam.visible, Math.hypot(eye.x - GATE.x, eye.z - GATE.z), FINE_GROUND);
    for (const island of this.islands) {
      const { center, radiusX, radiusZ } = island.definition;
      const distance = Math.max(0, Math.hypot(center.x - eye.x, center.z - eye.z) - Math.max(radiusX, radiusZ));
      island.distance = distance;
      island.group.visible = distance < ISLAND_DRAWN;
      island.props.near.visible = within(island.props.near.visible, distance, FULL_TREES);
      island.props.far.visible = !island.props.near.visible;
      island.props.detail.visible = within(island.props.detail.visible, distance, SMALL_PROPS);
      island.nodes.visible = within(island.nodes.visible, distance, NODES_DRAWN);
      island.survivors.visible = island.nodes.visible;
      if (island.props.near.visible) for (const batch of island.props.drawings) batch.update(eye);
      if (island.nodes.visible) for (const group of island.nodeGroups) group.detail.update(eye);
    }
    for (const stand of this.forest) {
      stand.distance = Math.hypot(stand.x - eye.x, stand.z - eye.z);
      stand.shown = this.forestShown === 'stands' && stand.distance < ISLAND_DRAWN;
      stand.mesh.visible = stand.shown;
    }
  }

  render(pose: CameraPose): void {
    const { renderer, post, water, sky, marks, state } = this;
    if (!renderer || !post || !water || !sky || !marks || !state) return;
    if (this.holdLake) return;
    if (this.showingLake && this.lake) {
      pose = this.lake.pose;
    } else if (this.stage === 'lobby' && !this.measureLobby) {
      if (this.lobbyWarmed) return;
      this.lobbyWarmed = true;
      // On a CPU renderer, leave the covered scene until the game begins.
      if (!this.warmLobby) return;
    }
    const fishing = this.stage === 'game' ? crewOf(state).local.fishing : undefined;
    if (fishing && !this.rod) {
      this.rod = new FishingView();
      this.scene.add(this.rod.group);
    }
    pose = this.rod?.sync(state, fishing, water) ?? pose;
    const camera = this.camera;
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
    if (camera.fov !== pose.fieldOfView) {
      camera.fov = pose.fieldOfView;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    if (this.wilderness) {
      this.wilderness.group.visible = this.stage === 'game';
      if (this.wilderness.group.visible) this.wilderness.update(camera.position, state);
    }
    if (this.stallMilliseconds > 0) {
      const until = performance.now() + this.stallMilliseconds;
      while (performance.now() < until);
    }

    // What the last frame left out of the pen's buffer comes back before the cull, which may swap a tile's drawing.
    for (const object of this.inkHidden) object.visible = true;
    this.inkHidden.length = 0;
    const walker = crewOf(state).local;
    const subject = walker.position;
    const tracking = this.stage === 'game' && walker.mode !== 'canoe'
      && (this.planningCamp || Math.hypot(pose.target.x - subject.x, pose.target.z - subject.z) < 1.5);
    // The camp camera looks ahead to the chalk marks. Give the entire
    // placement fan some breathing room, including the player behind it.
    const aboard = this.stage === 'game' && walker.mode === 'canoe';
    const focus = this.planningCamp || aboard ? pose.target : subject;
    const aim = focus.y + (this.planningCamp || aboard ? 0 : 1.05);
    const eye = Math.hypot(focus.x - camera.position.x, aim - camera.position.y, focus.z - camera.position.z);
    GU.uWalker.value.set(focus.x, aim, focus.z, (tracking || aboard) && eye < 50 ? eye : 0);
    GU.uWorkSpace.value = tracking && this.planningCamp ? 1.8 : aboard ? .56 : 0;
    this.depot?.section(GU.uWalker.value, camera.position, GU.uWalls.value, GU.uFittings.value, GU.uWorkSpace.value);
    if (this.cullDue || this.frameCount % 10 === 1) {
      this.cullDue = false;
      this.cull();
    }
    for (const fall of this.falls) if (fall.group.visible) fall.update(this.paintTime);
    if (this.putIn?.group.visible) this.putIn.update(state, camera, subject, this.graphics?.shadows !== 'off' && !!this.quality.forest);
    sky.update(camera);
    water.follow(camera, subject.x, subject.z);
    // Island names only aboard or at the water's edge (Luc's bugfix list, line 4): `client/viewmodels/shore.ts`.
    // And only of islands on the crew's chart (round 7): the map's own rule, `sim/charted.ts`.
    const local = crewOf(state).local;
    marks.update(camera, subject, local.mode === 'canoe', this.ready, this.stage === 'game', atTheShore(local),
      (islandId) => islandCharted(state, islandId), this.fieldGuide, dadAtCairn(state));

    renderer.info.reset();
    water.renderWake(renderer);
    // Where the heroes are on the window: each gets a rectangle of the canvas, drawn at the canvas's own size.
    this.heroes.updateMatrixWorld();
    const windows = this.heroPass ? heroWindows(this.canoe.heroes(), camera, this.canvasWidth, this.canvasHeight, heroMargin(this.canvasHeight)) : [];
    // Prepare plants once per frame, then again only if a trial or its verdict changes the forest.
    let understoryFor: ForestForm | undefined;
    // Include the sun pass in the chip test and every timing of a candidate rung.
    const draw = (): void => {
      if (understoryFor !== this.forestShown) {
        this.understory?.update(subject, state.camp, this.forestShown === 'stands', state);
        understoryFor = this.forestShown;
      }
      // A timed rung can bring the forest back after turns on the stands.
      // Refresh before even the first shadow pass. Repeat draws reuse the view.
      if (this.trees?.group.visible) this.trees.update(camera.position, camera, subject);
      const size = shadowSize(this.graphics?.shadows ?? 'high', this.quality.fine, this.quality.forest);
      GU.uContact.value = size && this.canoe.bootPositions(GU.uBoots.value) ? 1 : 0;
      if (this.ground) {
        const skipped = this.shadowExclusions;
        skipped.length = 0;
        skipped.push(sky.mesh, water.mesh, this.ground.group, this.glows.mesh, this.beams.mesh, this.effects.group);
        if (this.trees) skipped.push(this.trees.group);
        this.shadows.render(renderer, this.scene, subject, size, this.trees?.near ?? null, skipped, this.understory?.mesh);
      }
      const rain = this.rainStrokes && this.rain.falling;
      const overlays = this.postcard || fishing ? (rain ? this.rain.scene : null) : (rain ? [this.rain.scene, marks.scene] : marks.scene);
      post.render(this.scene, camera, water.mesh, overlays,
        this.quality.reflection > 0, (pass) => this.beforePass(pass), this.heroPass ? this.heroes : null, windows);
    };
    if (this.chipTestDue) this.startOnFittingRung(draw);
    else if (!this.inspectingBuild && this.ladder.asking !== null) this.answerLadder(this.ladder.asking, draw);
    else return draw();
    // The timing drew frames nobody sees: the frame's own counts are the last draw's alone.
    renderer.info.reset();
    draw();
  }

  /**
   * The honest cost of a frame on a rung, in milliseconds: the frame drawn twice back to back, then the chip is
   * waited for (`frameMilliseconds`). Leaves the world sized for that rung. It all happens inside one frame, so none
   * of it is shown: the caller draws the real frame last. `again`: time it a second time and keep the quicker.
   * `warmUps`: frames drawn first and left out. The first on new buffers pays for making them.
   */
  protected frameCost(rung: number, draw: () => void, again: (milliseconds: number) => boolean = () => false, warmed: () => void = () => {}, warmUps = WARM_UP_FRAMES): number {
    const renderer = this.renderer;
    if (!renderer) return 0;
    const gl = renderer.getContext();
    const finish = (): void => {
      renderer.setRenderTarget(null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.testPixel);
    };
    this.applyQuality(rung);
    return frameMilliseconds(draw, finish, () => performance.now(), warmUps, again, warmed);
  }

  /** The chip test (S1): time the chip on the first frame, before anything is shown, and start on the best rung that fits. */
  protected startOnFittingRung(draw: () => void): void {
    this.chipTestDue = false;
    const fits = fitMilliseconds(this.dueSeconds);
    // Rung 0 fits when the ladder itself would hold it: the test's margin never takes a pixel from a machine at the line.
    const topFits = topFitMilliseconds(this.dueSeconds);
    const timed: [number, number][] = [];
    let from = 0;
    const measure = (candidate: number): number => {
      // Top quality gets a second look when it is close: a busy moment must not cost a good chip its pixels.
      // The test's very first frame compiles every shader, and the frame after it still runs long: two are left out.
      const cost = this.frameCost(candidate, draw, (first) => candidate === 0 && first > topFits && first <= topFits * 2, () => {
        if (from === 0) from = performance.now();
      }, timed.length === 0 ? FIRST_WARM_UP_FRAMES : WARM_UP_FRAMES);
      timed.push([candidate, cost]);
      return cost;
    };
    const outOfTime = (): boolean => performance.now() - from > CHIP_TEST_MILLISECONDS;
    let rung = fittingRung(measure, fits, outOfTime, this.ladder.lastRung, 0, topFits);
    // And a last look at the top if there is time: the chip may only have been busy when the test began.
    if (rung > 0 && !outOfTime() && measure(0) <= topFits) rung = 0;
    // A clock too coarse to time a frame (some private modes) proves nothing: start at the top and let the ladder judge.
    const blind = timed.some(([, cost]) => cost <= 0);
    this.clockIsCoarse = blind;
    this.ladder.startOn(blind ? 0 : rung);
    this.applyQuality();
    this.chipTest = { rung: this.ladder.rung, took: performance.now() - from, timed };
    console.info(`Portage look: chip test, top quality takes ${timed[0][1].toFixed(1)} ms a frame (${topFits.toFixed(1)} fits), starting on rung ${this.ladder.rung}, ${shedNote(this.ceiling, this.quality)}`);
  }

  /** The ladder wants the rung above: time it first, so it only climbs to a rung the chip has room for. */
  protected answerLadder(asked: number, draw: () => void): void {
    const from = performance.now();
    const fits = fitMilliseconds(this.dueSeconds);
    const timed: string[] = [];
    const measure = (rung: number): number => {
      const cost = this.frameCost(rung, draw);
      timed.push(`rung ${rung} ${cost.toFixed(1)} ms`);
      return cost;
    };
    const climbed = this.ladder.answer(this.clockIsCoarse ? asked
      : climbTo(asked, this.ladder.bestAllowed, measure, fits, () => performance.now() - from > CHIP_TEST_MILLISECONDS, topFitMilliseconds(this.dueSeconds)));
    this.applyQuality();
    console.info(`Portage look: ${climbed ? 'frames are quick again' : 'no room to climb yet'} (${timed.join(', ')}; ${fits.toFixed(1)} fits), rung ${this.ladder.rung}, ${shedNote(this.ceiling, this.quality)}`);
  }

  /** How big the canoe is as drawn, with everything bolted onto it, and the frame's shape: what the built view frames. */
  canoeBounds(): CanoeBounds | null {
    if (!this.state) return null;
    const box = this.canoe.bounds();
    if (box.isEmpty()) return null;
    // Which side of the hull the light falls on: the light's direction against the canoe's own starboard, in the world.
    const elements = this.canoe.group.matrixWorld.elements;
    const light = GU.uLightDir.value;
    const toStarboard = light.x * elements[0] + light.y * elements[1] + light.z * elements[2];
    const lit = Math.abs(toStarboard) < 0.15 ? null : toStarboard > 0 ? 'starboard' : 'port';
    return { min: { x: box.min.x, y: box.min.y, z: box.min.z }, max: { x: box.max.x, y: box.max.y, z: box.max.z }, aspect: this.width / this.height, lit };
  }

  /** The frame's shape, width over height, for the lobby's camera. */
  viewAspect(): number {
    return this.width / this.height;
  }

  /** Before each pass of the world (2 mirrored, 0 colour, 1 ink): the mirror sees less, and the ink buffer no washes of light. */
  protected beforePass(pass: number): void {
    this.glows.mesh.visible = pass !== 1;
    // A transparent wash would overwrite the pen's surface identifiers.
    mistMaterial.visible = pass !== 1;
    if (pass !== 1) {
      for (const object of this.inkHidden) object.visible = true;
      this.inkHidden.length = 0;
      this.thinForMirror(pass === 2);
    } else if (this.inkFog) {
      this.hideInFog();
    }
  }

  /**
   * The pen's lines fade with the mist past a clear day's (b2/post.js, fogFade), and past its last 1/512 none can
   * show. A place, a stand or a ground tile wholly beyond that is left out of the pen's buffer: it is not drawn
   * at four times the screen's pixels for nothing. Its fill is still drawn, as deep in the mist as before. On a
   * clear day the mist is the clear day's and nothing is left out.
   */
  protected hideInFog(): void {
    const extra = GU.uFogDensity.value - (this.post?.clearFog.value ?? 1);
    if (!(extra > 1e-6)) return;
    // ln 512 over the extra mist, and a margin for what stands a little outside its outline (the camera moves too)
    const gone = Math.log(512) / extra + INK_FOG_MARGIN;
    if (gone > ISLAND_DRAWN) return;
    const eye = this.camera.position;
    const hide = (object: THREE.Object3D): void => {
      if (!object.visible) return;
      object.visible = false;
      this.inkHidden.push(object);
    };
    for (const island of this.islands) {
      const { center, radiusX, radiusZ } = island.definition;
      if (Math.hypot(center.x - eye.x, center.z - eye.z) - Math.max(radiusX, radiusZ) > gone) hide(island.group);
    }
    for (const stand of this.forest) {
      if (!stand.mesh.boundingSphere) stand.mesh.computeBoundingSphere();
      const sphere = stand.mesh.boundingSphere!;
      if (Math.hypot(sphere.center.x - eye.x, sphere.center.z - eye.z) - sphere.radius > gone) hide(stand.mesh);
    }
    for (const mesh of this.ground?.beyond(eye, gone) ?? []) hide(mesh);
    // The forest's spires all stand past FOREST_NEAR: wholly past the pen's last line when that is nearer.
    if (this.trees && gone < FOREST_NEAR) hide(this.trees.far);
  }

  /** The mirror sees bare ground on far islands: their trees and loot would be a few pixels, at a third of the frame's draw calls. */
  protected thinForMirror(mirror: boolean): void {
    if (!mirror) {
      for (const object of this.mirrorHidden) object.visible = true;
      this.mirrorHidden.length = 0;
      return;
    }
    for (const island of this.islands) {
      if (island.distance < REFLECTED_PROPS || !island.group.visible) continue;
      for (const object of [island.props.near, island.props.far, island.props.detail, island.nodes, island.survivors]) {
        if (!object.visible) continue;
        object.visible = false;
        this.mirrorHidden.push(object);
      }
    }
    for (const stand of this.forest) {
      if (!stand.mesh.visible || (stand.distance ?? 0) < REFLECTED_PROPS + 200) continue;
      stand.mesh.visible = false;
      this.mirrorHidden.push(stand.mesh);
    }
    // The forest's spires stand past FOREST_NEAR (650 m): past the stands' REFLECTED_PROPS + 200 (580 m), unreflected.
    if (this.trees?.far.visible) {
      this.trees.far.visible = false;
      this.mirrorHidden.push(this.trees.far);
    }
  }

  /** Test hook: draw every pass `draws` times from now on (`pass` names one pass only). The same as `&bench=N&benchpass=`. */
  bench(draws: number, pass = ''): void {
    if (this.post) Object.assign(this.post.bench, { draws: Math.max(1, Math.min(64, draws)), pass });
  }

  /** Draw with one of the pen's samples (`b2/pens.js`): the game's own, or another for a before-and-after. The same as `?pen=<name>`. */
  setPen(name: PenName): void {
    if (!this.post || name === this.penName) return;
    this.post.setPen(name);
    this.penName = name;
  }

  /** Test hook: land on the rules' weather at the next frame, without easing. For a staged view that is held still. */
  settle(): void {
    this.settleDue = true;
  }

  /** Test hook: hold every frame this many milliseconds from now on. 0 lets go. The same as `&stall=N`. */
  stall(milliseconds: number): void {
    this.stallMilliseconds = Math.max(0, milliseconds);
  }

  /** Draw calls and triangles of the last frame, all passes together. */
  renderStats(): { drawCalls: number; triangles: number } {
    const info = this.renderer?.info.render;
    return { drawCalls: info?.calls ?? 0, triangles: info?.triangles ?? 0 };
  }

  /**
   * The water's drawn height at a point, worked out by the graphics card from
   * the same shader code and uniforms the water mesh uses, and read back.
   */
  protected readWaterHeight(x: number, z: number): number {
    const renderer = this.renderer;
    if (!renderer || !renderer.extensions.has('EXT_color_buffer_float')) return Number.NaN;
    if (!this.probeTarget || !this.probeScene) {
      this.probeTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false });
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
      const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: { uWave: GU.uWave, tShore: GU.tShore, uShoreMap: GU.uShoreMap, uShoreSize: GU.uShoreSize, uWaveArea: GU.uWaveArea, uStorm: GU.uStorm, uAt: this.probeAt },
        vertexShader: `${WAVES}
          uniform vec2 uAt;
          out float vHeight;
          void main(){ vHeight = waveSurface(uAt); gl_Position = vec4(0., 0., 0., 1.); gl_PointSize = 1.; }`,
        fragmentShader: 'precision highp float; in float vHeight; layout(location = 0) out vec4 oHeight; void main(){ oHeight = vec4(vHeight, 0., 0., 1.); }',
      }));
      points.frustumCulled = false;
      this.probeScene = new THREE.Scene();
      this.probeScene.add(points);
    }
    this.probeAt.value.set(x, z);
    const pixel = new Float32Array(4);
    renderer.setRenderTarget(this.probeTarget);
    renderer.render(this.probeScene, this.camera);
    renderer.readRenderTargetPixels(this.probeTarget, 0, 0, 1, 1, pixel);
    renderer.setRenderTarget(null);
    return pixel[0];
  }

  /** The read-out's line: the ladder's rung and the world's render scale (1: as sharp as the canvas; the heroes are always 1). */
  ladderNote(): string {
    const drawn = this.post?.state;
    const scale = drawn && this.canvasWidth > 0 ? drawn.w / this.canvasWidth : 1;
    return `rung ${this.ladder.rung} · world at ${scale.toFixed(2)} of the screen`;
  }

  /** Numbers for the browser tests and the console: `window.portage.worldView.probe()`. */
  probe(): LookProbe {
    const state = this.state;
    const canoe = state?.canoe.position ?? { x: 0, y: 0, z: 0 };
    const drawn = this.post?.state;
    const lastWindow = drawn?.heroWindows[drawn.heroWindows.length - 1];
    const ratio = this.canvasHeight / this.height;
    const local = this.canoe.localFigure();
    const figure = state && this.stage !== 'lobby' ? heroWindow(local, this.camera, this.canvasWidth, this.canvasHeight, 0) : null;
    // The pen on the local figure: from how much of the world the window's height covers at the figure's depth, as the shader does per pixel.
    const depth = -this.probePoint.setFromMatrixPosition(local.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse).z;
    const thinned = this.heroPass && this.post?.heroPen.value === 1;
    // Metres of world the window's height covers at the local player's depth: what the pen's thinning goes by.
    const span = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * depth;
    return {
      drawingWidth: drawn?.w ?? 0,
      drawingHeight: drawn?.h ?? 0,
      canvasWidth: this.canvasWidth,
      canvasHeight: this.canvasHeight,
      hero: {
        windows: (drawn?.heroWindows ?? []).map((window) => ({ ...window })),
        pixelsPerCanvasPixel: drawn && lastWindow ? Math.min(drawn.heroDrawnW / lastWindow.w, drawn.heroDrawnH / lastWindow.h) : 0,
        inkScale: drawn && lastWindow ? drawn.heroInkScale : 0,
        fine: drawn?.heroFine ?? 0,
        crew: this.canoe.figuresShown(),
        figures: state && this.stage !== 'lobby' ? this.canoe.figures() : [],
        span,
        pen: thinned ? heroPen(span, PENS[this.penName]?.hero) : 1,
        subject: figure && { x: figure.x / ratio, y: (this.canvasHeight - figure.y - figure.h) / ratio, width: figure.w / ratio, height: figure.h / ratio },
      },
      weather: {
        rain: this.weather?.rain ?? 0,
        storm: this.weather?.storm ?? 0,
        veil: this.weather?.veil ?? 0,
        overcast: this.weather?.overcast ?? 0,
        visibility: this.weather?.visibility ?? 0,
        wind: [this.weather?.windX ?? 0, this.weather?.windZ ?? 0],
        ahead: this.weather?.ahead ?? 0,
        stars: GU.uStars.value,
        lampShare: GU.uDark.value,
        wet: GU.uWet.value,
        strokes: this.rainStrokes ? this.rain.drawn : 0,
        fallen: [...this.rain.fallen],
        pools: GU.uLamp.value.filter((lamp) => lamp.w > 0).length,
        glows: this.glows.mesh.count,
      },
      ladder: {
        changes: this.ladder.changes.map((change) => ({ ...change })), bestAllowed: this.ladder.bestAllowed, seconds: this.ladder.seconds,
        chipTest: this.chipTest && { ...this.chipTest, timed: this.chipTest.timed.map(([rung, milliseconds]) => [rung, milliseconds]) },
      },
      rung: this.ladder.rung,
      quality: { ...this.quality },
      shed: shedNote(this.ceiling, this.quality),
      paintTime: this.paintTime,
      lineBoil: this.post?.pen.uBoil.value ?? 0,
      canoeDrawnHeight: this.canoe.group.matrixWorld.elements[13],
      canoeSimHeight: canoe.y,
      waterDrawnAtCanoe: this.readWaterHeight(canoe.x, canoe.z),
      waterSimAtCanoe: state ? waveHeight(canoe.x, canoe.z, state.time, waterRoughnessAt(canoe.x, canoe.z, state.weather.stormLevel)) : 0,
      islandsDrawn: this.islands.filter((island) => island.group.visible).length,
      puffs: this.effects.active,
      beams: this.beams.beams.length,
      penName: this.penName,
      forest: this.forestShown,
    };
  }

  dispose(): void {
    this.wilderness?.dispose();
    this.putIn?.dispose();
    this.trees?.dispose();
    this.understory?.dispose();
    this.shadows.dispose();
    this.camp.dispose();
    this.crossingShore?.dispose();
    this.rod?.dispose();
    this.canoe.dispose();
    this.effects.dispose();
    this.glows.dispose();
    this.beams.dispose();
    this.rain.dispose();
    this.marks?.dispose();
    this.water?.dispose();
    this.post?.dispose();
    this.probeTarget?.dispose();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    disposeLandmarks();
    disposeCloseArt();
    disposeNodes();
    disposePropLibrary();
    this.ground?.dispose();
    disposeTerrainMaterials();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
    this.renderer = null;
  }
}
