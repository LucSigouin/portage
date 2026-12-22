import { describe, expect, it } from 'vitest';
import { createEngineCore } from '../../src/audio/engine.ts';
import { FakeAudioContext, FakeAudioNode, fakeGain } from './fake-audio-context.ts';

describe('spoken readings', () => {
  it('routes one dry stream straight to the limiter and releases music on pause, buffering and end', async () => {
    const context = new FakeAudioContext();
    const source = new FakeAudioNode(context, 'narration');
    const audio = context.asAudioContext();
    audio.createMediaElementSource = () => source as unknown as MediaElementAudioSourceNode;
    const media = Object.assign(new EventTarget(), { paused: false, pause() { this.paused = true; } });
    const engine = createEngineCore({
      contextFactory: () => audio, narration: media as HTMLAudioElement, autoTick: false, followPageVisibility: false,
    });
    await engine.unlock();
    const nodes = engine.inspector.nodes()!;
    expect([...source.outputs]).toEqual([nodes.limiter]);
    const music = fakeGain(nodes.musicDuck).gain;
    for (const end of ['pause', 'waiting', 'ended', 'error', 'emptied']) {
      media.dispatchEvent(new Event('playing'));
      context.advance(1);
      expect(music.valueAtTime(context.currentTime)).toBeCloseTo(.32, 3);
      media.dispatchEvent(new Event(end));
      context.advance(1);
      expect(music.valueAtTime(context.currentTime)).toBeCloseTo(1, 3);
    }
    engine.dispose();
    expect(source.outputs.size).toBe(0);
    expect(media.paused).toBe(true);
  });
});
