/**
 * A small offline renderer for one cue, in plain TypeScript, so a test can measure what a recipe sounds like without
 * a browser: its peak, its RMS, how long it sounds, and where its energy sits in the spectrum.
 *
 * It mirrors `voices.ts` and `graph.ts`: the same envelope (linear attack, hold, exponential fall to -60 dB, 12 ms
 * to silence), oscillators with glides, contours, detune and vibrato, the same pink and brown noise at the same RMS,
 * the Web Audio spec's biquads (low-pass and high-pass Q in dB, band-pass with a 0 dB peak), sweeps as exponential
 * ramps, and the two-operator bell. Mono, dry, before any bus: no pan, no reverb, no bus calibration, no limiter.
 * It is a measuring stick that agrees with the engine on shape and level, not the engine itself: the sound lab's
 * self-test (`audio-lab.html`) renders the real graph in the browser.
 */
import { NOISE_LEVEL, createSeededRandom } from '../../src/audio/graph.ts';
import { CUES } from '../../src/audio/cues.ts';
import type { CueRequest } from '../../src/audio/cues.ts';
import type { BellOptions, FilterOptions, NoiseOptions, ToneOptions, VoiceBuilder } from '../../src/audio/voices.ts';

export const RENDER_RATE = 44100;
const TAIL = 0.05;

/** Gain of the envelope at `time` seconds after the sound's own start. */
function envelopeAt(time: number, peak: number, attack: number, hold: number, decay: number): number {
  const level = Math.max(peak, 1e-5);
  const attackEnd = Math.max(attack, 0.0005);
  const decayStart = attackEnd + Math.max(hold, 0);
  const decayEnd = decayStart + Math.max(decay, 0.005);
  if (time < 0) return 0;
  if (time < attackEnd) return (level * time) / attackEnd;
  if (time < decayStart) return level;
  if (time < decayEnd) return level * 0.001 ** ((time - decayStart) / (decayEnd - decayStart));
  if (time < decayEnd + 0.012) return level * 0.001 * (1 - (time - decayEnd) / 0.012);
  return 0;
}

const envelopeEnd = (attack: number, hold: number, decay: number): number =>
  Math.max(attack, 0.0005) + Math.max(hold, 0) + Math.max(decay, 0.005) + 0.012;

/** An exponential ramp of a value through (time, value) points; held after the last. */
function rampAt(points: readonly { time: number; value: number }[], time: number): number {
  if (time <= points[0].time) return points[0].value;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    if (time <= to.time) {
      const share = (time - from.time) / Math.max(1e-9, to.time - from.time);
      return from.value * (to.value / from.value) ** share;
    }
  }
  return points[points.length - 1].value;
}

/** A biquad per the Web Audio spec, its frequency following a ramp. Coefficients are refreshed every 32 samples. */
function makeBiquad(settings: FilterOptions, lifetime: number): (input: number, time: number) => number {
  const ramp = settings.sweepTo === undefined
    ? [{ time: 0, value: settings.frequency }]
    : [{ time: 0, value: settings.frequency }, { time: settings.sweepSeconds ?? lifetime, value: Math.max(settings.sweepTo, 10) }];
  const quality = settings.quality ?? 0.707;
  let b0 = 0; let b1 = 0; let b2 = 0; let a1 = 0; let a2 = 0;
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  let counter = 0;
  const update = (time: number): void => {
    const frequency = Math.min(rampAt(ramp, time), RENDER_RATE / 2 - 1);
    const w0 = (2 * Math.PI * frequency) / RENDER_RATE;
    const cos = Math.cos(w0);
    const sin = Math.sin(w0);
    let a0 = 1;
    if (settings.type === 'lowpass' || settings.type === 'highpass') {
      const alpha = sin / (2 * 10 ** (quality / 20));
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      if (settings.type === 'lowpass') { b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; } else { b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; }
    } else if (settings.type === 'bandpass') {
      const alpha = sin / (2 * quality);
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; b0 = alpha; b1 = 0; b2 = -alpha;
    } else {
      throw new Error(`The renderer has no ${settings.type} filter`);
    }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  };
  return (input: number, time: number): number => {
    if (counter % 32 === 0) update(time);
    counter += 1;
    const output = b0 * input + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = input; y2 = y1; y1 = output;
    return output;
  };
}

/** Band-limited enough for measuring: PolyBLEP saw and square, plain sine and triangle. */
function waveform(type: OscillatorType, phase: number, increment: number): number {
  const blep = (position: number): number => {
    if (position < increment) { const t = position / increment; return t + t - t * t - 1; }
    if (position > 1 - increment) { const t = (position - 1) / increment; return t * t + t + t + 1; }
    return 0;
  };
  switch (type) {
    case 'sine': return Math.sin(2 * Math.PI * phase);
    case 'triangle': return 1 - 4 * Math.abs(phase - 0.5);
    case 'sawtooth': return 2 * phase - 1 - blep(phase);
    case 'square': return (phase < 0.5 ? 1 : -1) + blep(phase) - blep((phase + 0.5) % 1);
    default: throw new Error(`The renderer has no ${type} wave`);
  }
}

/** Raw coloured noise, before any scaling: the same recipes as `graph.ts`. */
function rawNoise(color: 'white' | 'pink' | 'brown', random: () => number): () => number {
  let low = 0; let middle = 0; let high = 0; let brown = 0;
  return (): number => {
    const white = random() * 2 - 1;
    if (color === 'white') return white;
    if (color === 'pink') {
      low = 0.99765 * low + white * 0.099046;
      middle = 0.963 * middle + white * 0.2965164;
      high = 0.57 * high + white * 1.0526913;
      return low + middle + high + white * 0.1848;
    }
    brown = 0.995 * brown + white * 0.1;
    return brown;
  };
}

/** The scale that brings each colour to `NOISE_LEVEL` RMS, measured over five seconds as `graph.ts` does. */
const NOISE_SCALE = Object.fromEntries((['white', 'pink', 'brown'] as const).map((color) => {
  const next = rawNoise(color, createSeededRandom(5));
  let sum = 0;
  const count = 5 * RENDER_RATE;
  for (let index = 0; index < count; index += 1) sum += next() ** 2;
  return [color, NOISE_LEVEL / Math.sqrt(sum / count)];
})) as Record<'white' | 'pink' | 'brown', number>;

/** The engine's noise, coloured and scaled to the same RMS. */
function noiseSource(color: 'white' | 'pink' | 'brown', random: () => number): () => number {
  const next = rawNoise(color, random);
  const scale = NOISE_SCALE[color];
  return (): number => Math.max(-1, Math.min(1, next() * scale));
}

/** Render one cue, dry and mono, at `RENDER_RATE`, with the cue's own trim. */
export function renderCue(request: CueRequest, seed = 1): Float32Array {
  return renderRecipe((voice) => CUES[request.cue].play(voice, request), CUES[request.cue].gain ?? 1, seed);
}

/** Render any recipe that plays on a voice (a cue, an ambience grain), dry and mono, times `trim`. */
export function renderRecipe(play: (voice: VoiceBuilder) => void, trim = 1, seed = 1): Float32Array {
  const parts: ((buffer: Float32Array) => void)[] = [];
  let end = 0;
  const random = createSeededRandom(seed);
  const noiseRandom = createSeededRandom(seed + 77);

  const voice: VoiceBuilder = {
    start: 0,
    random,
    tone(settings: ToneOptions): void {
      const at = settings.at ?? 0;
      const attack = settings.attack ?? 0.004;
      const hold = settings.hold ?? 0;
      const lifetime = attack + hold + settings.decay;
      const span = envelopeEnd(attack, hold, settings.decay);
      end = Math.max(end, at + span);
      const ramp = settings.contour !== undefined
        ? [{ time: 0, value: settings.frequency }, ...settings.contour.map((point) => ({ time: point.time, value: Math.max(point.frequency, 10) }))]
        : settings.glideTo !== undefined
          ? [{ time: 0, value: settings.frequency }, { time: settings.glideSeconds ?? lifetime, value: Math.max(settings.glideTo, 10) }]
          : [{ time: 0, value: settings.frequency }];
      const detune = 2 ** ((settings.detune ?? 0) / 1200);
      const filter = settings.filter ? makeBiquad(settings.filter, lifetime) : null;
      parts.push((buffer) => {
        let phase = 0;
        const first = Math.floor(at * RENDER_RATE);
        const count = Math.ceil(span * RENDER_RATE);
        for (let index = 0; index < count && first + index < buffer.length; index += 1) {
          const time = index / RENDER_RATE;
          let frequency = rampAt(ramp, time);
          if (settings.vibrato) {
            const wobbleTime = time - (settings.vibrato.delay ?? 0);
            if (wobbleTime > 0) frequency += Math.min(1, wobbleTime / 0.25) * settings.vibrato.depth * Math.sin(2 * Math.PI * settings.vibrato.rate * wobbleTime);
          }
          const increment = Math.min(0.5, Math.max(0, (frequency * detune) / RENDER_RATE));
          let sample = waveform(settings.type ?? 'sine', phase, increment);
          phase = (phase + increment) % 1;
          if (filter) sample = filter(sample, time);
          buffer[first + index] += sample * envelopeAt(time, settings.gain, attack, hold, settings.decay);
        }
      });
    },
    noise(settings: NoiseOptions): void {
      const at = settings.at ?? 0;
      const attack = settings.attack ?? 0.004;
      const hold = settings.hold ?? 0;
      const lifetime = attack + hold + settings.decay;
      const span = envelopeEnd(attack, hold, settings.decay);
      end = Math.max(end, at + span);
      const source = noiseSource(settings.color ?? 'white', noiseRandom);
      const first = makeBiquad(settings.filter, lifetime);
      const second = settings.secondFilter ? makeBiquad(settings.secondFilter, lifetime) : null;
      parts.push((buffer) => {
        const start = Math.floor(at * RENDER_RATE);
        const count = Math.ceil(span * RENDER_RATE);
        for (let index = 0; index < count && start + index < buffer.length; index += 1) {
          const time = index / RENDER_RATE;
          let sample = first(source(), time);
          if (second) sample = second(sample, time);
          buffer[start + index] += sample * envelopeAt(time, settings.gain, attack, hold, settings.decay);
        }
      });
    },
    bell(settings: BellOptions): void {
      const at = settings.at ?? 0;
      const attack = settings.attack ?? 0.004;
      const hold = settings.hold ?? 0;
      const span = envelopeEnd(attack, hold, settings.decay);
      end = Math.max(end, at + span);
      const peakDepth = settings.index * settings.frequency;
      const depthRamp = [{ time: 0, value: peakDepth }, { time: settings.indexDecay ?? settings.decay / 3, value: Math.max(peakDepth * 0.02, 0.01) }];
      parts.push((buffer) => {
        let carrier = 0;
        let modulator = 0;
        const start = Math.floor(at * RENDER_RATE);
        const count = Math.ceil(span * RENDER_RATE);
        for (let index = 0; index < count && start + index < buffer.length; index += 1) {
          const time = index / RENDER_RATE;
          const frequency = settings.frequency + rampAt(depthRamp, time) * Math.sin(2 * Math.PI * modulator);
          modulator = (modulator + (settings.frequency * settings.ratio) / RENDER_RATE) % 1;
          carrier = (carrier + frequency / RENDER_RATE) % 1;
          buffer[start + index] += Math.sin(2 * Math.PI * carrier) * envelopeAt(time, settings.gain, attack, hold, settings.decay);
        }
      });
    },
    length: () => end,
  };

  play(voice);
  const buffer = new Float32Array(Math.ceil((end + TAIL) * RENDER_RATE));
  for (const part of parts) part(buffer);
  if (trim !== 1) for (let index = 0; index < buffer.length; index += 1) buffer[index] *= trim;
  return buffer;
}

export interface CueMeasure {
  /** Largest sample, 0 to 1 (dry, before any bus). */
  peak: number;
  /** RMS over the sounding part. */
  rms: number;
  /** Seconds until the last sample above -66 dBFS. */
  seconds: number;
  /** Energy-weighted mean frequency, Hz. */
  centroid: number;
  /** Share of the energy below 250 Hz, 250 Hz to 1 kHz, 1 to 4 kHz, above 4 kHz. */
  bands: [number, number, number, number];
}

/** In-place radix-2 FFT of a real frame; returns the power of each bin up to Nyquist. */
function powerSpectrum(frame: Float32Array): Float64Array {
  const size = frame.length;
  const real = Float64Array.from(frame);
  const imaginary = new Float64Array(size);
  for (let index = 1, swap = 0; index < size; index += 1) {
    let bit = size >> 1;
    for (; swap & bit; bit >>= 1) swap ^= bit;
    swap ^= bit;
    if (index < swap) { [real[index], real[swap]] = [real[swap], real[index]]; [imaginary[index], imaginary[swap]] = [imaginary[swap], imaginary[index]]; }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    for (let start = 0; start < size; start += length) {
      for (let offset = 0; offset < length / 2; offset += 1) {
        const cos = Math.cos(angle * offset);
        const sin = Math.sin(angle * offset);
        const a = start + offset;
        const b = a + length / 2;
        const tr = real[b] * cos - imaginary[b] * sin;
        const ti = real[b] * sin + imaginary[b] * cos;
        real[b] = real[a] - tr; imaginary[b] = imaginary[a] - ti;
        real[a] += tr; imaginary[a] += ti;
      }
    }
  }
  const power = new Float64Array(size / 2);
  for (let index = 0; index < size / 2; index += 1) power[index] = real[index] ** 2 + imaginary[index] ** 2;
  return power;
}

export function measure(buffer: Float32Array): CueMeasure {
  let peak = 0;
  let last = 0;
  for (let index = 0; index < buffer.length; index += 1) {
    const level = Math.abs(buffer[index]);
    if (level > peak) peak = level;
    if (level > 0.0005) last = index;
  }
  let sum = 0;
  for (let index = 0; index <= last; index += 1) sum += buffer[index] ** 2;
  const frameSize = 4096;
  const power = new Float64Array(frameSize / 2);
  for (let start = 0; start + frameSize <= Math.max(buffer.length, frameSize); start += frameSize / 2) {
    const frame = new Float32Array(frameSize);
    for (let index = 0; index < frameSize; index += 1) {
      const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (frameSize - 1));
      frame[index] = (buffer[start + index] ?? 0) * hann;
    }
    const spectrum = powerSpectrum(frame);
    for (let index = 0; index < spectrum.length; index += 1) power[index] += spectrum[index];
  }
  let total = 0;
  let weighted = 0;
  const bands: [number, number, number, number] = [0, 0, 0, 0];
  for (let index = 1; index < power.length; index += 1) {
    const frequency = (index * RENDER_RATE) / frameSize;
    total += power[index];
    weighted += power[index] * frequency;
    bands[frequency < 250 ? 0 : frequency < 1000 ? 1 : frequency < 4000 ? 2 : 3] += power[index];
  }
  return {
    peak, rms: Math.sqrt(sum / Math.max(1, last + 1)), seconds: last / RENDER_RATE,
    centroid: total > 0 ? weighted / total : 0,
    bands: bands.map((band) => (total > 0 ? band / total : 0)) as [number, number, number, number],
  };
}

export const decibels = (level: number): number => (level > 0 ? 20 * Math.log10(level) : -Infinity);
