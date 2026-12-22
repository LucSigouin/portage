/**
 * The contracts between the client core and the parts the art round builds.
 *
 * The client core owns time, input, the session, the panels and the camera
 * pose. It never touches Three.js or the DOM. Three things plug into it:
 *
 * - `WorldView`: the 3D look. Owns the renderer, the scene, materials and
 *   post-processing. Draws the state it is given through the camera it is given.
 * - `GameInterface`: the DOM UI. Draws the interface model it is given and
 *   reports clicks as typed intents.
 * - `AudioEngine`: the sound. Shipped by `src/audio/`.
 *
 * The game has a crew of one to four players. This screen plays one of them,
 * the local player (`Session.localPlayerId`): the keys drive them, the
 * interface model is built for them, and the sound and the toasts get their
 * events plus the crew-wide ones. The world view gets every event, and reads
 * the players through `crewOf(state)` in `look/crew.ts`.
 *
 * A game can be shared (`src/net/`). The host's session steps it and sends it
 * out; a guest's session steps nothing and shows what the host says, a beat
 * behind and smoothed (`Session.guest`). Either way the three parts below get
 * the same things in the same order: a state, the frame's events, the local
 * player. On a guest the state is a new object most frames, and `step` 1 of
 * the frame is "ask the host's link" instead of "step the simulation".
 *
 * None of them holds game rules or changes game state. To swap the greybox
 * for the real thing, implement the interface and pass it to `createApp` in
 * `src/main.ts`. Nothing else changes.
 *
 * ## One frame, in order
 *
 * 1. The session steps the simulation (unless paused) and drains its events once.
 * 2. `audio.handleEvents(ownEvents)`, then `audio.update(state, frameSeconds, localPlayerId)`.
 * 3. `worldView.sync(state, frame)`, then `worldView.handleEvents(events)`.
 * 4. `worldView.render(cameraPose)`. While the built view holds the screen (`builtview.ts`), the pose is its one
 *    still pose, worked out once from `worldView.canoeBounds()`.
 * 5. `gameInterface.update(model)`.
 *
 * ## Conventions (from the rules engine)
 *
 * Metres, seconds, radians. Y up, water rest level y = 0, north is -z, east
 * is +x. A bearing is 0 at north and grows clockwise; for Three.js use
 * `object.rotation.y = -heading`. Canoe space: origin at the hull centre on
 * the waterline, bow toward -z, starboard +x.
 */
import type { AudioEngine } from '../audio/index.ts';
import type { NodeId } from '../data/index.ts';
import type { Settings } from '../settings/index.ts';
import type { CampFootprint } from '../sim/camp.ts';
import type { GameEvent, GameState, ShoreView, Vector3 } from '../sim/index.ts';
import type { CanoeBounds } from './builtview.ts';
import type { CameraPose, CameraSurface } from './camera.ts';
import type { InterfaceIntent } from './intents.ts';
import type { InterfaceModel } from './viewmodels/types.ts';

export type { CameraPose } from './camera.ts';
export type { CanoeBounds } from './builtview.ts';
export type { InterfaceIntent, InterfaceSound, OpenablePanelId, SettingId, SettingValue } from './intents.ts';
export type { PanelId, ScreenId, SettingsTabId } from './panels.ts';
export type * from './viewmodels/types.ts';

/** Timing for one frame. */
export interface FrameInfo {
  /** The saved canoe at Kettle Lake. Absent behind the first-visit journal and during play. */
  lake?: 'moving' | 'still';
  postcard?: boolean;
  /** Close animals visible in the play camera, for the local expedition journal. */
  onSight?: (animal: import('./expedition.ts').Species) => void;
  /** Local wildlife lives in the view, outside the shared game clock and saves. */
  onStartle?: (animal: 'squirrel' | 'hare', x: number, z: number) => void;
  /** Local interaction at the first canoe, in simulation time. */
  shore?: ShoreView;
  /** Bearing toward the fire when sitting on shore. */
  fireFacing?: number;
  fireSeats?: number;
  /** Film clock for the visible part of the arrival, before the simulation starts. */
  landingSeconds?: number;
  /** Real seconds since the last frame, clamped. Use it for effects that run while paused. */
  frameSeconds: number;
  /**
   * The gap this frame was meant to have, in seconds: what the screen and the frame-rate cap allow.
   * 1/60 on a 60 Hz screen, 1/144 on a 144 Hz screen drawing every frame, 1/30 under a 30 cap.
   * Absent means 1/60.
   */
  dueSeconds?: number;
  /** Seconds the simulation advanced this frame. 0 while paused. */
  simulatedSeconds: number;
  /** Real seconds since the app started. For idle motion: flags, smoke, the lobby. */
  elapsedSeconds: number;
  /**
   * True while the simulation is frozen: a full panel, the pause menu, a hidden tab.
   * Never true while two or more players are playing: then panels open over a world that runs on.
   */
  paused: boolean;
  /**
   * The renderer can do less work when a menu covers the play view.
   * Keep rendering the world behind the held map and conversations.
   */
  panelOpen: boolean;
  /** Short zoom on a newly built piece, before the camera returns. */
  inspectingBuild?: boolean;
  /** Optional guidance follows the local player's settings. */
  hints?: boolean;
  /** Nearby sources of missing materials the player or crew pinned. */
  pinnedNodes?: ReadonlySet<NodeId>;
  stillHints?: boolean;
  /** Keep shoreline movement quiet, independent of the arrival card style. */
  reduceMotion?: boolean;
  shoreCampOpen?: boolean;
  /** Show the temporary unpack preview outside Shore camp while the landing tip is active. */
  offerUnpack?: boolean;
  /** Chalk footprints for the open plan, shared by the view and the camera. */
  campFootprints?: CampFootprint[];
  /**
   * Where the tracked quest sends the crew next, in world space, for a mark
   * in the view. Null in the lobby, when its next step has no place, or when
   * the place is not charted yet (`selectTrackedQuestTarget`).
   */
  trackedQuestTarget: Vector3 | null;
}

/**
 * What the world is being shown for.
 * - `lobby`: the backdrop behind the title. The state is a game nobody plays.
 * - `game`: live play, and staged still shots of it.
 * - `credits`: the Beacon is lit and the credits are up.
 */
export type StageName = 'lobby' | 'game' | 'credits';

/**
 * The 3D look.
 *
 * It reads positions from the `GameState` and heights from the shared world
 * functions in `src/sim/index.ts` (`waveHeight` with `WAVE_TABLE`,
 * `terrainHeight`, `attachmentTransformForHull`), so the canoe sits on the
 * water it draws. It never calls `step` or `dispatch` and never writes to
 * the state. It does not own a clock: all motion comes from `state.time` and
 * the `FrameInfo`.
 */
export interface WorldView {
  /** Create the renderer and scene inside `container`. Called once. */
  mount(container: HTMLElement): void;
  /** The container changed size. `pixelRatio` is the device pixel ratio. */
  resize(width: number, height: number, pixelRatio: number): void;
  /** Apply render scale, shadows and water detail. Called at start and on every change. */
  applyGraphicsSettings(graphics: Settings['graphics']): void;
  /** Switch what the scene is dressed for. Called when the screen changes. */
  showStage(stage: StageName): void;
  /** Once per frame: move everything to where `state` says it is. */
  sync(state: GameState, frame: FrameInfo): void;
  /** Once per frame, after `sync`: one-shot effects such as splashes and puffs. */
  handleEvents(events: readonly GameEvent[]): void;
  /** Once per frame, last: draw through this camera. */
  render(camera: CameraPose): void;
  /**
   * How big the canoe is as drawn at the last `sync`, with everything bolted onto it: a box in canoe space, and
   * the frame's shape. The built view frames the canoe with it. Optional: without it the bare hull is framed.
   */
  canoeBounds?(): CanoeBounds | null;
  /** For the frame-rate read-out: the ladder's rung and the world's render scale (its drawing against the canvas), one line. */
  ladderNote?(): string;
  /** The frame's shape right now, width over height. The lobby's camera asks every frame, so a window pulled to a new shape is followed at once. Optional. */
  viewAspect?(): number;
  /** The close terrain triangles, which can cut across a steep slope. */
  readonly cameraGround?: CameraSurface['drawn'];
  dispose(): void;
}

/**
 * The DOM UI.
 *
 * It renders the `InterfaceModel` and nothing else: every label, count and
 * "needs 3 more plank" arrives ready-made, and every button carries the
 * intent to send back. It holds no game rules and no panel logic. Which
 * panel is open, what Esc does and what pauses the game live in the session.
 */
export interface GameInterface {
  /** Whether the scenery switch permits the lake to run behind the menu. */
  lakeMoving?(): boolean;
  /** Build the UI inside `root`. `emit` takes every intent the player produces. Called once. */
  mount(root: HTMLElement, emit: (intent: InterfaceIntent) => void): void;
  /** Once per frame: show this model. Expect a new object every time; diff as needed. */
  update(model: InterfaceModel): void;
  dispose(): void;
}

/**
 * The sound engine: `AudioEngine` from `src/audio/index.ts`, made with
 * `createAudioEngine()`. The app calls, per frame, `handleEvents(events)`
 * then `update(state, frameSeconds, localPlayerId)`; `setScene` when the screen, the pause
 * state or the credits change; `setVolumes` at start and on every settings
 * change; `playInterface` for UI sounds; `suspend` and `resume` with the
 * tab's visibility. `unlock()` is called from the first key press or click.
 */
export type { AudioEngine, SoundEvent } from '../audio/index.ts';

/** An `AudioEngine` that makes no sound. For tests, and for a browser with no WebAudio. */
export function createSilentAudio(): AudioEngine {
  return {
    unlock: async () => {},
    setVolumes: () => {},
    handleEvents: () => {},
    update: () => {},
    playDiscovery: () => {},
    playInterface: () => {},
    setScene: () => {},
    suspend: () => {},
    resume: () => {},
    dispose: () => {},
  };
}
