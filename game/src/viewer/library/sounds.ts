import { createEngineCore } from '../../audio/engine.ts';
import { INTERFACE_SOUND_NAMES } from '../../audio/interface-sounds.ts';
import { BRUSH_EXAMPLES, LAB_SOUNDS, LAYER_ROWS, MUSIC_ROWS, cueSeconds } from '../../audio/lab/catalogue.ts';

type Engine = ReturnType<typeof createEngineCore>;
export interface Sound {
  name: string;
  section: 'effects' | 'ambience' | 'music';
  group: string;
  seconds: number;
  start(engine: Engine): void;
  drive?(engine: Engine): void;
}

export const sounds: Sound[] = [
  ...LAB_SOUNDS.map((s): Sound => ({
    name: s.label, group: s.group, section: 'effects', seconds: cueSeconds(s.request) + 1.2,
    start: e => e.inspector.playCue(s.request),
  })),
  ...BRUSH_EXAMPLES.map((s): Sound => ({
    name: s.label + ' rustle', group: 'Wildlife', section: 'effects', seconds: 2,
    start: e => { e.setVolumes({ master: .8, ambience: 1, effects: 0, music: 0 }); e.handleEvents([s.event]); },
  })),
  ...INTERFACE_SOUND_NAMES.map((key): Sound => ({
    name: key[0].toUpperCase() + key.slice(1), group: 'Interface', section: 'effects', seconds: 1.5,
    start: e => e.playInterface(key),
  })),
  ...LAYER_ROWS.map((s): Sound => ({
    name: s.label, group: 'Ambience', section: 'ambience', seconds: s.seconds,
    start: e => e.inspector.applyLayerInputs(s.inputs, 0),
    drive: e => e.inspector.applyLayerInputs(s.inputs, .05),
  })),
  ...MUSIC_ROWS.map((s): Sound => ({
    name: s.label, group: 'Music', section: 'music', seconds: s.seconds,
    start(e) {
      e.setScene(s.scene);
      if (s.inputs) e.inspector.applyLayerInputs(s.inputs, 0);
      if (s.finale) e.handleEvents([{ type: 'game_completed' }]);
    },
  })),
];

/** The same mix as the sound lab. Never leave a loop alive behind a closed preview. */
export function audition(sound: Sound, button: HTMLButtonElement): () => void {
  let engine: Engine | undefined;
  let timer: number | undefined;
  let tick: number | undefined;
  function stop() {
    clearTimeout(timer);
    clearInterval(tick);
    engine?.dispose();
    engine = undefined;
    button.textContent = 'Play sound';
  }
  button.onclick = async () => {
    if (engine) return stop();
    const player = engine = createEngineCore();
    const music = sound.section === 'music';
    player.setVolumes({ master: .8, music: music ? 1 : 0, effects: music ? 0 : 1, ambience: sound.section === 'ambience' ? 1 : 0 });
    player.setScene('game');
    button.textContent = 'Stop';
    try {
      await player.unlock();
      if (engine !== player) return;
      if (!player.inspector.context()) throw Error();
      sound.start(player);
      if (sound.drive) tick = window.setInterval(() => sound.drive?.(player), 50);
      timer = window.setTimeout(stop, sound.seconds * 1000);
    } catch {
      if (engine !== player) return;
      stop();
      button.textContent = 'Playback failed · Retry';
    }
  };
  return stop;
}
