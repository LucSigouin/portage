import { Session } from '../../../game/src/client/session.ts';
import { stageLastAct } from '../../../game/src/client/debug/lastactstage.ts';
import { createSaveStore } from '../../../game/src/save/index.ts';
import { strict as assert } from 'node:assert';
const cache = new Map(),
  storage = {
    getItem: (k) => cache.get(k) ?? null,
    setItem: (k, v) => cache.set(k, v),
    removeItem: (k) => cache.delete(k),
  };
const boot = () => {
  const s = new Session({ storage, now: () => 300000, randomSeed: () => 3 });
  assert(s.loadGame(0));
  return s;
};
const store = createSaveStore(storage, () => 300000);
const { state } = stageLastAct('plane', 3);
const stamp = (s) => s.game.time - s.game.beaconLitAt;
for (const reload of [42, 45, 50, 53, null]) {
  assert(store.save(0, structuredClone(state)));
  let s = boot();
  assert(Math.abs(stamp(s) - 41) < 0.01);
  const run = (t) => {
    for (let i = 0; i < 1500 && stamp(s) < t && !s.paused; i++) s.advance(1 / 60, 0);
  };
  if (reload) {
    run(reload);
    assert(stamp(s) >= reload);
    assert(s.saveNow());
    console.log('saved', stamp(s).toFixed(2), s.game.flags.plane_passed);
    s = boot();
    assert(stamp(s) >= reload);
  }
  run(59);
  console.log(
    'resume',
    reload,
    'final',
    stamp(s).toFixed(2),
    'plane',
    s.game.flags.plane_passed,
    'panels',
    s.panels.stack,
  );
}
