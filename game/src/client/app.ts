/**
 * The app: wires the session, the camera and the toasts to a world view, a
 * UI and a sound engine, and runs one frame at a time. No DOM in here, so
 * the whole frame can run in a test with fakes; `main.ts` adds the browser.
 */
import { FIXED_STEP, bearingBetween, eventsFor, playerOf, selectTrackedQuestTarget, standingDrop } from '../sim/index.ts';
import type { GameState } from '../sim/index.ts';
import { duskClicks, nearRadio, radioHearsTom } from '../sim/signals.ts';
import { hourOfDay } from '../sim/survival.ts';
import { plannedSites, selectCamp } from '../sim/camp.ts';
import { buildZoom, builtViewPose, builtWords } from './builtview.ts';
import { CampPreviewHint, UnpackReminder } from './camp-guide.ts';
import { QuestChanges } from './viewmodels/quest-change.ts';
import { CrossingHints } from './viewmodels/put-in.ts';
import type { BuiltView } from './builtview.ts';
import { ChaseCamera, campCameraPose, lobbyCameraPose, subjectFromState, surfaceFromState } from './camera.ts';
import type { CameraOptions, CameraPose } from './camera.ts';
import type { AudioEngine, FrameInfo, GameInterface, StageName, WorldView } from './contracts.ts';
import type { FrameStats } from './loop.ts';
import { LobbyCanoe } from './lobbycanoe.ts';
import { coversPlayView, topPanel } from './panels.ts';
import { Session } from './session.ts';
import type { SessionOptions, SessionSignal } from './session.ts';
import { landingPose, pickShore, ShoreCamera } from './shore-camera.ts';
import { ArrivalQueue, ToastQueue, arrivalsFromEvents, buildInterfaceModel, buildPinCards, toastsForPlayer } from './viewmodels/index.ts';
import type { InterfaceModel } from './viewmodels/index.ts';

export interface AppOptions extends SessionOptions {
  worldView: WorldView;
  gameInterface: GameInterface;
  audio: AudioEngine;
  /** Frame timing for the fps readout. Omit to never show one. */
  stats?: () => FrameStats;
  /** Show the fps readout whatever the settings say (`&fps=1`). */
  forceFrameRate?: boolean;
}

type AudioScene = Parameters<AudioEngine['setScene']>[0];

export class App {
  readonly session: Session;
  /** Browser requests one draw without map and interaction labels. */
  postcard = false;
  readonly camera = new ChaseCamera();
  private readonly shoreCamera = new ShoreCamera();
  readonly toasts = new ToastQueue();
  private lastRadioHour: number | null = null;
  /** The cards for places the crew has just reached: one at a time, in the middle of the screen. */
  readonly arrivals = new ArrivalQueue();
  private questChanges = new QuestChanges();
  private crossingHints = new CrossingHints();
  private readonly reducedMotion: boolean;
  private campPreview = new CampPreviewHint();
  private unpackReminder = new UnpackReminder();
  /** Extra lines for the debug readout, asked for every frame: the bot's status, the staged shot. */
  debugSource: (() => string[]) | null = null;
  /** The last model handed to the UI. */
  lastModel: InterfaceModel | null = null;
  /** The last camera pose handed to the world view. */
  lastPose: CameraPose | null = null;

  private readonly worldView: WorldView;
  private readonly gameInterface: GameInterface;
  private readonly audio: AudioEngine;
  private readonly stats: (() => FrameStats) | null;
  private readonly forceFrameRate: boolean;
  private elapsedSeconds = 0;
  /** Seconds the lobby's backdrop has stepped: the clock its camera circles on. */
  private lobbySeconds = 0;
  /** The lobby's canoe as the look drew it: its camera keeps its distance by it. */
  private readonly lobbyCanoe = new LobbyCanoe();
  private audioScene: AudioScene | null = null;
  private stage: StageName | null = null;
  private snapCamera = true;
  /** Fit the new piece once, after the world has drawn it. */
  private builtFor: BuiltView | null = null;
  private builtPose: CameraPose | null = null;

  constructor(options: AppOptions) {
    this.worldView = options.worldView;
    this.gameInterface = options.gameInterface;
    this.audio = options.audio;
    this.stats = options.stats ?? null;
    this.forceFrameRate = options.forceFrameRate ?? false;
    this.reducedMotion = options.reducedMotion === true;
    this.session = new Session(options);
    this.session.onLookAround = () => this.camera.lookAround();
    this.session.subscribe((signal) => this.onSignal(signal));
    this.audio.setVolumes(this.session.settings.audio);
    this.worldView.applyGraphicsSettings(this.session.settings.graphics);
  }

  private onSignal(signal: SessionSignal): void {
    switch (signal.type) {
      case 'settings_changed':
        this.audio.setVolumes(signal.settings.audio);
        this.worldView.applyGraphicsSettings(signal.settings.graphics);
        break;
      case 'screen_changed':
        this.questChanges = new QuestChanges();
        this.toasts.clear();
        this.arrivals.clear();
        break;
      case 'game_started':
        this.questChanges = new QuestChanges();
        this.crossingHints = new CrossingHints();
        this.lastRadioHour = null;
        this.snapCamera = true;
        this.arrivals.clear();
        this.campPreview = new CampPreviewHint();
        this.unpackReminder = new UnpackReminder();
        break;
      case 'walk_from_build':
        // Take the visible bearing, before the first step is sampled.
        if (this.lastPose && this.builtFor) {
          const { position, target } = this.lastPose;
          this.camera.setOrbit({ yaw: bearingBetween(position.x, position.z, target.x, target.z) });
        }
        break;
      case 'notice':
        this.toasts.add(signal);
        break;
      case 'interface_sound':
        this.audio.playInterface(signal.sound);
        break;
      case 'saved':
        // A save made because a quest completed or a tool was made says nothing: that moment already has its own
        // notes (the quest, the reward, the tool), and one more line would push the oldest of them off the stack.
        if (signal.reason !== 'manual' && signal.reason !== 'quest' && signal.reason !== 'tool') {
          this.toasts.add({ text: this.session.temporarySaves ? 'Saved until reload' : 'Game saved', tone: 'info' });
        }
        break;
      case 'driver_finished':
        break;
    }
  }

  /** A click or touch on the opening shore. A drag still belongs to the normal camera. */
  tapShore(u: number, v: number, aspect: number): void {
    const { session, lastPose } = this;
    const shore = session.shore;
    if (!lastPose || !session.game || !shore || session.paused || session.hasDriver || session.panels.stack.length) return;
    if (shore.phase !== 'inspect' && shore.phase !== 'stroll') return;
    const point = pickShore(session.game, lastPose, u, v, aspect);
    if (point === 'canoe') session.handleIntent({ type: 'shore_action' });
    else if (point && shore.walkTo(session.game, session.game.players[0], point)) session.tripPlan = false;
  }

  private cameraOptions(): CameraOptions {
    const settings = this.session.settings;
    return {
      fieldOfView: settings.graphics.fieldOfView,
      autoCentre: settings.controls.cameraAutoCentre,
      reduceMotion: settings.accessibility.reduceCameraMotion,
    };
  }

  /**
   * The camera moves with the world. `steppedSeconds` is the time the rules stepped the drawn state
   * this frame: the camera eases by that much, so a frame with no step moves neither the canoe nor
   * the camera, and a frame with two steps moves both by two.
   */
  private updateCamera(state: GameState, frameSeconds: number, steppedSeconds: number, zooming = false): CameraPose {
    const session = this.session;
    // Discard panel mouse movement during a zoom so the camera returns to the same bearing.
    const taken = session.input.takeCameraInput();
    const cameraInput = zooming ? { yawDelta: 0, pitchDelta: 0, zoomDelta: 0, dragging: false } : taken;
    const surface = surfaceFromState(state, this.worldView.cameraGround);
    if (session.screen === 'lobby') {
      // The slow circle turns on the backdrop's own steps, not on the frames.
      this.lobbySeconds += steppedSeconds;
      return lobbyCameraPose(state.canoe.position, this.lobbySeconds, this.cameraOptions(), surface, this.lobbyCanoe.framing(this.worldView, this.cameraOptions().fieldOfView));
    }
    // A frozen game does not swing the camera round: only the mouse moves it.
    const subject = {
      ...subjectFromState(state, session.lastInput, session.localPlayerId),
      ...(session.paused ? { moving: false } : {}),
    };
    const options = this.cameraOptions();
    const shore = session.shore;
    if (this.snapCamera) {
      this.camera.snapBehind(subject, session.tripPlan && options.autoCentre && !options.reduceMotion);
      this.shoreCamera.reset(this.camera, subject, shore);
      this.snapCamera = false;
    }
    // While the rules run here, follow on the time they stepped: the camera and the canoe advance together,
    // and a fast replay does not outrun the camera. A frozen game steps nothing: the camera settles on real
    // time and the mouse still turns it. A guest's view is placed between the host's states on frame time.
    const steppedHere = !session.paused && session.guest === null;
    const followSeconds = steppedHere ? steppedSeconds : Math.max(frameSeconds, session.simulatedSeconds);
    const chase = this.camera.update(subject, cameraInput, options, surface, followSeconds);
    return this.shoreCamera.frame(this.camera, subject, shore, cameraInput, chase, surface, options, this.worldView.viewAspect?.() ?? 16 / 9, followSeconds);
  }

  private readonly onSight: NonNullable<FrameInfo['onSight']> = kind => {
    const { game, expedition, localPlayerId } = this.session;
    if (game) expedition.observe(game, localPlayerId, kind);
  };

  /** Listen at the walker's feet, with left and right following the orbit. */
  private readonly onStartle: NonNullable<FrameInfo['onStartle']> = (animal, x, z) => {
    const { game, localPlayerId } = this.session;
    if (!game) return;
    const player = playerOf(game, localPlayerId);
    if (player.mode !== 'foot') return;
    const dx = x - player.position.x;
    const dz = z - player.position.z;
    const distance = Math.hypot(dx, dz);
    const side = dx * Math.cos(this.camera.yaw) + dz * Math.sin(this.camera.yaw);
    this.audio.handleEvents([{ type: 'brush_rustle', playerId: localPlayerId, animal, distance, pan: .8 * side / Math.max(distance, 1) }]);
  };

  /** The stage and the audio scene follow the screen, the pause state and the credits. */
  private followScene(): void {
    const session = this.session;
    const credits = session.screen === 'game' && session.isOpen('credits');
    const stage: StageName = session.screen === 'lobby' ? 'lobby' : credits ? 'credits' : 'game';
    if (stage !== this.stage) {
      this.stage = stage;
      this.worldView.showStage(stage);
    }
    const scene: AudioScene = stage === 'game' && session.paused ? 'paused' : stage;
    if (scene !== this.audioScene) {
      this.audioScene = scene;
      this.audio.setScene(scene);
    }
  }

  /**
   * One frame. `frameSeconds` is the time it stands for, already clamped. `dueSeconds` is the gap
   * the loop meant it to have (what the screen and the frame-rate cap allow), handed on to the look.
   */
  frame(frameSeconds: number, dueSeconds?: number, landingSeconds?: number): void {
    const session = this.session;
    this.elapsedSeconds += frameSeconds;

    // Step, then drain the events once and fan them out. The sound is the local
    // player's; the toasts are theirs plus the crew's news (a new tool is everyone's);
    // the world shows what everyone did.
    const stateBefore = session.activeState;
    const tickBefore = stateBefore.tick;
    const events = session.advance(frameSeconds, this.camera.yaw);
    const state = session.activeState;
    // The time the rules stepped the state that is about to be drawn. A state swapped this frame
    // (a new game, a guest's view, a fresh backdrop) has no steps to count: it gets the frame's time.
    const steppedSeconds = state === stateBefore ? Math.max(0, state.tick - tickBefore) * FIXED_STEP : frameSeconds;
    const ownEvents = eventsFor(events, session.localPlayerId);
    const offerUnpack = this.unpackReminder.update(events, session.localPlayerId, state);
    this.followScene();
    this.audio.handleEvents(ownEvents);
    this.audio.update(state, frameSeconds, session.localPlayerId);
    this.toasts.addAll(toastsForPlayer(events, state, session.localPlayerId));
    // Independent of Web Audio so a muted player gets the same clue.
    const hour = session.screen === 'game' ? hourOfDay(state.time) : null;
    if (hour !== null && this.lastRadioHour !== null && duskClicks(this.lastRadioHour, hour, state.weather.stormLevel)
        && radioHearsTom(state) && nearRadio(playerOf(state, session.localPlayerId), state.canoe)) {
      this.toasts.add({ text: 'Radio clicks · • • •   /   • • •', tone: 'info' });
    }
    this.lastRadioHour = hour;
    // The built view holds the screen with the notes put away: their clocks wait, and they have their full time after it.
    const built = session.builtView;
    if (!built) this.toasts.update(frameSeconds);
    // An arrival card waits for a free screen: never over the built view, a panel, a conversation or the lobby.
    this.arrivals.addAll(arrivalsFromEvents(events));
    const discovered = this.arrivals.update(frameSeconds, session.work !== null || built !== null || session.screen !== 'game' || session.panels.stack.length > 0 || session.tripPlan, session.settings.accessibility.arrivalCards);
    if (discovered) this.audio.playDiscovery();
    if (built !== this.builtFor) {
      this.builtFor = built;
      this.builtPose = null;
    }

    const campOpen = topPanel(session.panels) === 'canoe_builder' && session.panels.boatTab === 'camp';
    const camp = campOpen ? selectCamp(state, session.localPlayerId) : null;
    const footprints = camp ? plannedSites(camp) : [];
    const campView = (focus = false): CameraPose => {
      const sites = focus ? [] : footprints.slice();
      for (const option of focus ? [] : camp?.options ?? []) {
        if (option.packable && option.piece?.position) sites.push(option.piece.position);
      }
      // The inked result shows what was just built. While packing there
      // is no station left to point at, so frame the player's backpack.
      if (focus && built?.piece.kind === 'camp' && built.piece.action !== 'pack') {
        for (const p of state.camp) {
          if (p.owner === session.localPlayerId && p.position && built.piece.stations.includes(p.station)) sites.push(p.position);
        }
      }
      return campCameraPose(subjectFromState(state, session.lastInput, session.localPlayerId),
        surfaceFromState(state, this.worldView.cameraGround), sites, this.worldView.viewAspect?.());
    };
    const pins = session.game ? buildPinCards(session.game, session.localPlayerId) : undefined;
    const pinnedNodes = pins?.length ? new Set<string>() : undefined;
    if (pins && pinnedNodes) {
      for (const card of pins) for (const { source } of card.lines) if (source) pinnedNodes.add(source.nodeId);
    }
    const latestSlot = session.latestSlot();
    const frame: FrameInfo = {
      lake: session.screen === 'lobby' && latestSlot !== null
        ? (this.gameInterface.lakeMoving?.() && !session.hidden ? 'moving' : 'still') : undefined,
      pinnedNodes,
      postcard: this.postcard,
      onSight: session.screen === 'game' && !built && !session.panels.stack.length && !session.tripPlan
        && landingSeconds === undefined ? this.onSight : undefined,
      onStartle: this.audioScene === 'game' && !built && session.panels.stack.length === 0 && !session.tripPlan
        ? this.onStartle : undefined,
      shore: session.shore,
      fireFacing: session.panels.fireFacing,
      fireSeats: session.host?.fireSeats ?? session.guest?.fireSeats,
      ...(landingSeconds === undefined ? {} : { landingSeconds }),
      frameSeconds,
      ...(dueSeconds === undefined ? {} : { dueSeconds }),
      simulatedSeconds: session.simulatedSeconds,
      elapsedSeconds: this.elapsedSeconds,
      paused: session.paused,
      panelOpen: built === null && coversPlayView(session.panels),
      inspectingBuild: built !== null,
      hints: session.settings.gameplay.hints,
      stillHints: session.settings.accessibility.reduceCameraMotion || session.settings.accessibility.arrivalCards !== 'animated',
      reduceMotion: session.settings.accessibility.reduceCameraMotion,
      shoreCampOpen: campOpen,
      offerUnpack,
      campFootprints: built ? [] : footprints,
      trackedQuestTarget: session.game ? selectTrackedQuestTarget(session.game, session.localPlayerId)?.position ?? null : null,
    };
    // The normal camera keeps following the live subject underneath the zoom.
    const chase = this.updateCamera(state, frameSeconds, steppedSeconds, built !== null);
    this.worldView.sync(state, frame);
    this.worldView.handleEvents(events);
    // The lobby's camera frames the canoe the look just drew. Another canoe is measured once, and framed on this same frame.
    const lobby = session.screen === 'lobby' && this.lobbyCanoe.changed(state.canoe, this.worldView)
      ? lobbyCameraPose(state.canoe.position, this.lobbySeconds, this.cameraOptions(), surfaceFromState(state), this.lobbyCanoe.framing(this.worldView, this.cameraOptions().fieldOfView)) : null;
    const overview = camp && playerOf(state, session.localPlayerId).mode === 'foot' && !session.settings.accessibility.reduceCameraMotion
      ? campView() : null;
    let pose = lobby ?? overview ?? chase;
    if (landingSeconds !== undefined && session.shore && !frame.reduceMotion) {
      pose = landingPose(chase, playerOf(state, session.localPlayerId).position, this.worldView.viewAspect?.() ?? 16 / 9, landingSeconds);
    }
    if (built) {
      const surface = surfaceFromState(state, this.worldView.cameraGround);
      this.builtPose ??= built.piece.kind === 'camp'
        ? campView(true)
        : builtViewPose(state, built.piece, this.worldView.canoeBounds?.() ?? null, surface, session.localPlayerId,
          bearingBetween(pose.position.x, pose.position.z, pose.target.x, pose.target.z));
      pose = buildZoom(pose, this.builtPose, built, surface);
    }
    this.lastPose = pose;
    this.worldView.render(pose);

    const showFrameRate = this.stats !== null && (this.forceFrameRate || session.settings.graphics.showFps);
    const stats = this.stats?.();
    const debugLines = this.debugSource?.() ?? [];
    this.lastModel = buildInterfaceModel({
      panels: session.panels,
      settings: session.settings,
      game: session.game,
      playerId: session.localPlayerId,
      hostId: session.hostId,
      hostQuiet: session.hostQuiet,
      offerUnpack,
      pins,
      paused: session.paused,
      paddlingOn: session.mapOverCanoe && session.input.autoPaddle,
      cameraYaw: this.camera.yaw,
      toasts: this.toasts.models((dropId) => session.game !== null && standingDrop(session.game, session.localPlayerId, dropId) !== null),
      slots: session.slotSummaries(),
      latestSlot,
      currentSlot: session.slot,
      expedition: session.expedition.book,
      temporarySaves: session.temporarySaves,
      unsaved: session.unsaved,
      now: session.wallClock(),
      capture: session.input.capture,
      bindingNotice: session.bindingNotice,
      progressText: session.progressText(),
      crew: session.crew?.view() ?? null,
      feedback: session.feedback,
      cast: session.cast,
      fullscreen: session.fullscreen?.view ?? null,
      built: built ? builtWords(built.piece, built.by) : null,
      work: session.work,
      arrival: this.arrivals.model(),
      tripPlan: session.tripPlan,
      shore: session.shore?.phase,
      debug: showFrameRate || debugLines.length > 0 ? {
        showFrameRate,
        framesPerSecond: Math.round(stats?.framesPerSecond ?? 0),
        frameMilliseconds: Math.round((stats?.frameMilliseconds ?? 0) * 10) / 10,
        workMilliseconds: Math.round((stats?.workMilliseconds ?? 0) * 10) / 10,
        lines: showFrameRate && this.worldView.ladderNote ? [this.worldView.ladderNote(), ...debugLines] : debugLines,
      } : null,
    });
    const hud = this.lastModel.hud;
    if (hud) {
      this.questChanges.add(events);
      const covered = built || session.work || session.panels.stack.some(panel => panel !== 'dialogue')
        || session.tripPlan || hud.prompt?.shore;
      hud.questChange = this.questChanges.update(hud.trackers, covered ? 0 : frameSeconds,
        this.reducedMotion || session.settings.accessibility.reduceCameraMotion);
      const player = playerOf(state, session.localPlayerId);
      const preview = this.campPreview.update(state, player, session.settings, ownEvents, campOpen);
      if (!hud.prompt && !hud.hint && !built && !session.panels.stack.length) hud.hint = preview;
      if (session.panels.fireFacing !== undefined && session.settings.gameplay.hints && !hud.hintWarning) {
        hud.hint = 'Resting by the fire. Move to stand up.';
      }
      if (player.mode === 'canoe' && session.input.autoPaddle && !session.hasDriver && hud.canoeLines.length) {
        // Keep the active mode beside the speed after the on/off toast disappears.
        hud.canoeLines[0].text += ' · Auto-paddle';
      }
      if (!session.hasDriver) {
        hud.crossingHint = this.crossingHints.update(state, player, session.settings, this.lastModel, session.input.autoPaddle, frameSeconds);
      }
    }
    this.gameInterface.update(this.lastModel);
  }

  /**
   * A frame nobody sees: a hidden tab that hosts a shared game. The game and
   * the guests go on; nothing is drawn. The notes it made are there to read
   * when the tab comes back.
   */
  frameUnseen(frameSeconds: number): void {
    const session = this.session;
    const events = session.advance(frameSeconds, this.camera.yaw);
    this.questChanges.add(events);
    this.unpackReminder.update(events, session.localPlayerId, session.activeState);
    this.toasts.addAll(toastsForPlayer(events, session.activeState, session.localPlayerId));
    this.arrivals.addAll(arrivalsFromEvents(events));
  }

  /** The tab was hidden or shown: pause and save, and quiet the sound. */
  setHidden(hidden: boolean): void {
    this.session.setHidden(hidden);
    if (hidden) this.audio.suspend();
    else this.audio.resume();
  }

  dispose(): void {
    this.worldView.dispose();
    this.gameInterface.dispose();
    this.audio.dispose();
  }
}

export function createApp(options: AppOptions): App {
  return new App(options);
}
