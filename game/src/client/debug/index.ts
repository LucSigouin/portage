/**
 * Applies the URL switches to a running app. Loaded on demand, so the bot
 * and the staging code stay out of the normal game's first download.
 */
import { BOT_SEED, createBotDriver } from '../../bot/bot.ts';
import type { App } from '../app.ts';
import { subjectFromState } from '../camera.ts';
import type { DebugParameters } from './parameters.ts';
import { addIdleCrew, gameAtQuest, stageShot } from './staging.ts';
import { stageVote } from './votestage.ts';

// `?perf=1`: the performance readout rides in this chunk. A second on-demand chunk would make the bundler
// split the game's data out of the first download, and every normal game would then fetch one file more.
export { runPerfReadout } from '../perf/readout.ts';

export function applyDebugParameters(app: App, parameters: DebugParameters): void {
  const session = app.session;
  const seed = parameters.seed ?? BOT_SEED;
  const lines: string[] = [];
  // With `&cam=`, the readout says where the camera really is, every frame: asked for and got are told apart at a glance.
  const cameraLine = (): string[] => (parameters.cam ? [`cam: ${app.camera.distance.toFixed(1)} m, pitch ${app.camera.pitch.toFixed(2)}, bearing ${app.camera.yaw.toFixed(2)}`] : []);
  app.debugSource = () => [...lines, ...cameraLine()];
  // New games from the lobby get the same crew.
  session.crewSize = parameters.crew;

  if (parameters.shot) {
    const shot = stageShot(parameters.shot, seed, { placeId: parameters.placeId, point: parameters.point });
    if (shot.state) session.adoptGame(stageVote(addIdleCrew(shot.state, parameters.crew), parameters.vote ?? null));
    if (shot.panel) session.handleIntent({ type: 'open_panel', panel: shot.panel });
    // A packed camp can otherwise take precedence over the builder in a staged voyage.
    if (parameters.shot === 'builder') session.handleIntent({ type: 'select_boat_tab', tab: 'builder' });
    if (shot.note) session.showNote(shot.note);
    if (parameters.shot === 'lore') session.handleIntent({ type: 'notebook_page', page: 'trip_plan' });
    // `?shot=cast`: the first slot's "New game here", which leads to the pick screen.
    if (parameters.shot === 'cast') session.handleIntent({ type: 'new_game', slot: 0 });
    if (shot.state) {
      // Run one frame so the camera snaps behind the subject, then place it.
      app.frame(0);
      const subject = subjectFromState(shot.state, session.lastInput);
      if (shot.camera) {
        app.camera.setOrbit({
          yaw: subject.heading + (shot.camera.yawOffset ?? 0), pitch: shot.camera.pitch, distance: shot.camera.distance,
        });
      }
      // `&cam=` places the camera in every staged view, also one that stages no camera of its own (`shot=play`).
      if (parameters.cam) app.camera.setOrbit({ distance: parameters.cam.distance, pitch: parameters.cam.pitch, ...(parameters.cam.yaw === null ? {} : { yaw: subject.heading + parameters.cam.yaw }) });
      session.frozen = !parameters.live;
    }
    if (parameters.shot === 'fishing' || parameters.shot === 'bank') return;
    const lead = shot.state?.players[0];
    const where = !lead || (parameters.shot !== 'place' && parameters.shot !== 'at') ? '' : ` ${lead.mode === 'canoe' ? 'afloat' : 'on foot'} at ${lead.position.x.toFixed(0)}, ${lead.position.z.toFixed(0)}`;
    lines.push(`shot: ${parameters.shot}${where}${!shot.state ? '' : parameters.live ? ' (live)' : ' (held still)'}`);
    // Draw the placed camera now: the picture must not wait on a later frame to show where the camera was put.
    if (shot.state) app.frame(0);
    return;
  }

  if (parameters.atQuest !== null) {
    const state = addIdleCrew(gameAtQuest(seed, parameters.atQuest), parameters.crew);
    session.adoptGame(state);
    // `&cam=` places the camera of a game started at a quest too. One frame first, so the camera has snapped behind.
    if (parameters.cam) {
      app.frame(0);
      const subject = subjectFromState(state, session.lastInput);
      app.camera.setOrbit({ distance: parameters.cam.distance, pitch: parameters.cam.pitch, yaw: subject.heading + (parameters.cam.yaw ?? 0) });
    }
    lines.push(`started at quest ${parameters.atQuest}, seed ${seed}`);
  } else if ((parameters.crew > 1 || parameters.host !== null) && !parameters.bot) {
    // `?crew=N` or `?host=ROOM` alone: straight into a new game, with the crew aboard.
    session.adoptGame(addIdleCrew(gameAtQuest(seed, 1), parameters.crew));
  }
  if (parameters.host !== null) lines.push(`hosting room ${parameters.host}`);
  if (parameters.join !== null) lines.push(`joining room ${parameters.join}`);
  if (parameters.crew > 1) lines.push(`crew of ${parameters.crew}: ${parameters.crew - 1} idle`);

  if (parameters.bot) {
    if (!session.game) session.adoptGame(addIdleCrew(gameAtQuest(seed, 1), parameters.crew));
    const game = session.game;
    if (!game) return;
    let lastAction = 'starting';
    const driver = createBotDriver(game, {
      // The bot sends commands through the session, the same door the keyboard and the UI use.
      dispatch: (command) => session.dispatch(command, true),
      log: (line) => {
        lastAction = line.trim().replace(/^[\d.]+\s+/, '');
      },
    });
    session.attachDriver(driver);
    app.debugSource = () => {
      const minutes = (game.playedSeconds / 60).toFixed(1);
      if (!driver.finished) return [`bot x${session.timeScale}: ${lastAction}`, `${minutes} min played, seed ${seed}`];
      const ending = driver.stoppedBecause ? `stopped: ${driver.stoppedBecause}` : game.flags.beacon_lit ? 'finished: Beacon lit' : 'finished';
      return [`bot ${ending}`, `${minutes} min played, ${game.statistics.fails} fails, seed ${seed}`];
    };
  }
  session.timeScale = parameters.speed;
}
