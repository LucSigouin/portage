/** A bench on a whole app with a fake world view and interface: the verbs run as they do in the browser, nothing is drawn. */
import { createApp } from '../../src/client/app.ts';
import { createSilentAudio } from '../../src/client/contracts.ts';
import type { GameInterface, InterfaceModel, WorldView } from '../../src/client/contracts.ts';
import { FIXED_STEP } from '../../src/sim/index.ts';
import { Bench } from '../../src/bench/bench.ts';
import { FakeStorage } from '../support.ts';

export interface FakeBench { bench: Bench; models: InterfaceModel[]; renders: number }

export function fakeBench(): FakeBench {
  const models: InterfaceModel[] = [];
  const counts = { renders: 0 };
  const worldView: WorldView = {
    mount: () => {}, resize: () => {}, applyGraphicsSettings: () => {}, showStage: () => {},
    sync: () => {}, handleEvents: () => {}, render: () => void (counts.renders += 1), dispose: () => {},
  };
  const gameInterface: GameInterface = { mount: () => {}, update: (model) => { models.length = 0; models.push(model); }, dispose: () => {} };
  const app = createApp({ worldView, gameInterface, audio: createSilentAudio(), storage: new FakeStorage(), now: () => 5000, randomSeed: () => 42 });
  const errors: string[] = [];
  const bench = new Bench({
    app, look: worldView, errors,
    waitFrames: async (count) => { for (let frame = 0; frame < count; frame += 1) app.frame(FIXED_STEP); },
  });
  return { bench, models, get renders() { return counts.renders; } };
}
