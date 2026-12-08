/** A bench on a whole app with a fake world view and interface: the verbs run as they do in the browser, nothing is drawn. */
import { createApp } from '../../src/client/app.ts';
import type { App } from '../../src/client/app.ts';
import { createSilentAudio } from '../../src/client/contracts.ts';
import type { GameInterface, InterfaceModel, WorldView } from '../../src/client/contracts.ts';
import { FIXED_STEP } from '../../src/sim/index.ts';
import { CrewLobby } from '../../src/client/crewlobby.ts';
import { FeedbackDesk } from '../../src/client/feedback.ts';
import { Bench } from '../../src/bench/bench.ts';
import { FakeStorage } from '../support.ts';

export interface FakeBench { bench: Bench; app: App; models: InterfaceModel[]; renders: number }

export function fakeBench(): FakeBench {
  const models: InterfaceModel[] = [];
  const counts = { renders: 0 };
  const worldView: WorldView = {
    mount: () => {}, resize: () => {}, applyGraphicsSettings: () => {}, showStage: () => {},
    sync: () => {}, handleEvents: () => {}, render: () => void (counts.renders += 1), dispose: () => {},
  };
  const gameInterface: GameInterface = { mount: () => {}, update: (model) => { models.length = 0; models.push(model); }, dispose: () => {} };
  const app = createApp({ worldView, gameInterface, audio: createSilentAudio(), storage: new FakeStorage(), now: () => 5000, randomSeed: () => 42 });
  // The crew lobby and the feedback desk, as main.ts makes them on a game with a relay: their panels can open. Nothing dials.
  const storage = new FakeStorage();
  app.session.crew = new CrewLobby({
    session: app.session, address: 'ws://relay.invalid/relay', pageAddress: 'http://localhost/', storage, invite: null,
    open: () => { throw new Error('the bench tests never dial the relay'); },
  });
  app.session.feedback = new FeedbackDesk({
    address: null, version: 'test', storage, context: () => [],
    fetch: () => Promise.reject(new Error('the bench tests never send feedback')),
  });
  const errors: string[] = [];
  const bench = new Bench({
    app, look: worldView, errors,
    waitFrames: async (count) => { for (let frame = 0; frame < count; frame += 1) app.frame(FIXED_STEP); },
  });
  return { bench, app, models, get renders() { return counts.renders; } };
}
