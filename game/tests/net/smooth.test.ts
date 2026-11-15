/**
 * A guest's canoe at sail speed, drawn at sixty frames a second, on three lines: a good one, one with 60 ms of
 * jitter, and one that goes silent for 150 ms now and then. The host's canoe runs at about 5 m/s on a slow turn.
 * What counts is what the guest's eye sees: a frame where the canoe stood while the host's moved, and the largest
 * step between two frames against the even step.
 *
 * `PORTAGE_SMOOTH_PRINT=1` prints the numbers for each line.
 */
import { describe, expect, it } from 'vitest';
import { GuestLink, HostLink, createLoopbackPair } from '../../src/net/index.ts';
import type { GuestOptions, LoopbackConditions } from '../../src/net/index.ts';
import { FIXED_STEP, NEUTRAL_INPUT, drainEvents, hashState, step } from '../../src/sim/index.ts';
import { calmGame, key } from './rig.ts';

const SPEED = 5;
const EVEN_STEP = SPEED * FIXED_STEP;

interface Line {
  conditions: Partial<LoopbackConditions>;
  /** Every this many seconds the line goes silent, both ways, for `holeSeconds`. 0: never. */
  holeEvery: number;
  holeSeconds: number;
  /** Steps the host runs in one of its frames: 1 is sixty frames a second, 3 is twenty. Left out: 1. */
  hostFrameSteps?: number;
  /** The host swings the canoe hard over, one way then the other, this many seconds a side. Left out: one slow turn. */
  weave?: number;
}

const LINES: Record<'good' | 'jitter' | 'holes' | 'longHoles' | 'slowHost' | 'rough' | 'weaveJitter' | 'weaveHoles' | 'weaveLongHoles', Line> = {
  good: { conditions: { delay: 0.03 }, holeEvery: 0, holeSeconds: 0 },
  jitter: { conditions: { delay: 0.03, jitter: 0.06 }, holeEvery: 0, holeSeconds: 0 },
  holes: { conditions: { delay: 0.03, jitter: 0.005 }, holeEvery: 1.7, holeSeconds: 0.15 },
  /** Silent for 300 ms: a lost packet on a line that sends everything again in order, as a relay's does. */
  longHoles: { conditions: { delay: 0.04, jitter: 0.01 }, holeEvery: 2.3, holeSeconds: 0.3 },
  /** The host's own screen at twenty frames a second: it steps and sends on its own frames. */
  slowHost: { conditions: { delay: 0.03, jitter: 0.01 }, holeEvery: 0, holeSeconds: 0, hostFrameSteps: 3 },
  /** Jitter and holes together, and a host at thirty frames a second. */
  rough: { conditions: { delay: 0.05, jitter: 0.06 }, holeEvery: 1.3, holeSeconds: 0.15, hostFrameSteps: 2 },
  /** The canoe thrown from side to side: a run-on guesses its course wrong here, so the less of it the better. */
  weaveJitter: { conditions: { delay: 0.03, jitter: 0.06 }, holeEvery: 0, holeSeconds: 0, weave: 0.6 },
  weaveHoles: { conditions: { delay: 0.03, jitter: 0.005 }, holeEvery: 0.85, holeSeconds: 0.15, weave: 0.6 },
  /** After 250 ms of silence four states land in one frame, each moving the truth under a canoe that ran on. */
  weaveLongHoles: { conditions: { delay: 0.04, jitter: 0.01 }, holeEvery: 2.3, holeSeconds: 0.25, weave: 0.6 },
};

export interface Smoothness {
  frames: number;
  /** Frames where the guest's canoe moved under a tenth of the even step while the host's moved. */
  stood: number;
  /** Frames where the guest's canoe went backwards along its course. */
  backwards: number;
  /** The largest step between two frames, as a multiple of the even step. */
  largestStep: number;
  /** The smallest step between two frames, as a multiple of the even step. */
  smallestStep: number;
  /** The largest step sideways to the canoe's own course between two frames, as a multiple of the even step. */
  largestSideStep: number;
  /** The largest change of the canoe's heading between two frames, against the host's largest, as a multiple. */
  largestTurn: number;
  /** How far behind the host's canoe the guest draws it, in milliseconds: the mean and the worst frame. */
  behindMs: number;
  behindWorstMs: number;
  /** The guest held the host's state exactly at the end, and threw no state away. */
  sound: boolean;
}

/** Run a host and one guest for `seconds` on a line and measure where the guest draws the canoe each frame. */
export function measure(line: Line, seconds = 24, guest: Partial<GuestOptions> = {}, seed = 11): Smoothness {
  const game = calmGame(1);
  const host = new HostLink({ game, hostPlayerId: 0, session: 42 });
  const pair = createLoopbackPair(line.conditions, seed);
  host.accept(pair.host);
  const link = new GuestLink(pair.guest, { name: 'Mate', key: key('Mate'), ...guest });

  const result: Smoothness = { frames: 0, stood: 0, backwards: 0, largestStep: 0, smallestStep: Infinity, largestSideStep: 0, largestTurn: 0, behindMs: 0, behindWorstMs: 0, sound: true };
  const warmUp = 4;
  let held = 0;
  let last: { x: number; z: number; heading: number } | null = null;
  let behindSum = 0;
  let hostTurn = 0;
  let guestTurn = 0;
  const bend = (from: number, to: number): number => Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));
  const frames = Math.round(seconds / FIXED_STEP);
  for (let frame = 0; frame < frames; frame += 1) {
    const clock = frame * FIXED_STEP;
    // The line: silent through a hole, then everything that was held arrives at once.
    const inHole = line.holeEvery > 0 && clock > warmUp / 2 && clock % line.holeEvery < line.holeSeconds;
    held += FIXED_STEP;
    if (!inHole) {
      pair.advance(held);
      held = 0;
    }
    // The host: a canoe at sail speed on a slow turn.
    const hostSteps = line.hostFrameSteps ?? 1;
    const before = { ...game.canoe.position };
    if (frame % hostSteps === hostSteps - 1) {
      for (let count = 0; count < hostSteps; count += 1) {
        game.canoe.speed = SPEED;
        const headingBefore = game.canoe.heading;
        const steer = line.weave ? (Math.floor(clock / line.weave) % 2 === 0 ? 1 : -1) : 0.25;
        step(game, host.crewInput({ ...NEUTRAL_INPUT, steer }, 0), FIXED_STEP);
        if (clock >= warmUp) hostTurn = Math.max(hostTurn, bend(headingBefore, game.canoe.heading));
      }
      host.afterFrame(drainEvents(game), FIXED_STEP * hostSteps);
    }
    const hostMoved = hostSteps > 1 ? EVEN_STEP : Math.hypot(game.canoe.position.x - before.x, game.canoe.position.z - before.z);
    // The guest: one frame.
    link.update(FIXED_STEP);
    link.sendInput({ ...NEUTRAL_INPUT });
    link.takeEvents();
    const view = link.view();
    if (!view) continue;
    const drawn = { x: view.canoe.position.x, z: view.canoe.position.z, heading: view.canoe.heading };
    if (last && clock >= warmUp) {
      const moved = Math.hypot(drawn.x - last.x, drawn.z - last.z);
      const along = (drawn.x - last.x) * Math.sin(view.canoe.heading) - (drawn.z - last.z) * Math.cos(view.canoe.heading);
      const side = (drawn.x - last.x) * Math.cos(view.canoe.heading) + (drawn.z - last.z) * Math.sin(view.canoe.heading);
      result.largestSideStep = Math.max(result.largestSideStep, Math.abs(side) / EVEN_STEP);
      guestTurn = Math.max(guestTurn, bend(last.heading, drawn.heading));
      result.frames += 1;
      if (hostMoved > EVEN_STEP / 2 && moved < EVEN_STEP / 10) result.stood += 1;
      if (along < -EVEN_STEP / 10) result.backwards += 1;
      result.largestStep = Math.max(result.largestStep, moved / EVEN_STEP);
      result.smallestStep = Math.min(result.smallestStep, moved / EVEN_STEP);
      const behind = Math.hypot(game.canoe.position.x - drawn.x, game.canoe.position.z - drawn.z) / SPEED * 1000;
      behindSum += behind;
      result.behindWorstMs = Math.max(result.behindWorstMs, behind);
    }
    last = drawn;
  }
  result.behindMs = behindSum / Math.max(1, result.frames);
  result.largestTurn = guestTurn / Math.max(1e-9, hostTurn);
  // Let the line empty with the host standing: the truth must be the host's state, exactly.
  for (let frame = 0; frame < 120; frame += 1) {
    pair.advance(FIXED_STEP);
    host.afterFrame([], FIXED_STEP);
    link.update(FIXED_STEP);
    link.sendInput({ ...NEUTRAL_INPUT });
  }
  result.sound = link.mismatches === 0 && link.truth !== null && hashState(link.truth) === hashState({ ...game, events: [] });
  if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PORTAGE_SMOOTH_PRINT) {
    console.log(`smooth ${JSON.stringify(line.conditions)} hole ${line.holeSeconds}/${line.holeEvery}: stood ${result.stood}/${result.frames}, backwards ${result.backwards}, `
      + `step ${result.smallestStep.toFixed(2)}x to ${result.largestStep.toFixed(2)}x, side ${result.largestSideStep.toFixed(3)}x, turn ${result.largestTurn.toFixed(2)}x, behind ${result.behindMs.toFixed(0)} ms (worst ${result.behindWorstMs.toFixed(0)}), sound ${result.sound}`);
  }
  return result;
}

/** The furthest behind the host's canoe the guest may draw it on each line, in milliseconds. The line's own delay is in it. */
const BEHIND_MS: Record<keyof typeof LINES, number> = { good: 135, jitter: 190, holes: 200, longHoles: 215, slowHost: 170, rough: 250, weaveJitter: 190, weaveHoles: 200, weaveLongHoles: 215 };

describe('a guest watching the canoe at sail speed', () => {
  for (const name of ['good', 'jitter', 'holes', 'longHoles', 'slowHost', 'rough'] as const) {
    it(`never sees it stand or lurch on the ${name} line`, () => {
      const seen = measure(LINES[name]);
      expect(seen.sound).toBe(true);
      expect(seen.frames).toBeGreaterThan(1000);
      expect(seen.stood).toBe(0);
      expect(seen.backwards).toBe(0);
      // No frame's step is far off the even one. Before the view followed the line: 1.09 with jitter, 1.15 after a hole, 0 in one.
      expect(seen.largestStep).toBeLessThan(1.06);
      expect(seen.smallestStep).toBeGreaterThan(0.85);
      // Friends talk while they play: the canoe is never drawn a quarter of a second behind the host's.
      expect(seen.behindWorstMs).toBeLessThan(BEHIND_MS[name]);
    });
  }

  // A canoe thrown from side to side is where a guess at its course is wrong. Two rules keep that out of sight: the
  // view falls back on an uneven line, so it seldom has to guess (without that the heading jumps 3 times the host's
  // sharpest turn with jitter, 11 times after a hole), and a guess that missed is eased out, not dropped (without
  // that: 3 times, and a sideways step of a quarter of an even one).
  it('never sees a weaving canoe twitch on a line with jitter', () => {
    const seen = measure(LINES.weaveJitter);
    expect(seen.sound).toBe(true);
    expect(seen.stood).toBe(0);
    expect(seen.largestStep).toBeLessThan(1.06);
    expect(seen.smallestStep).toBeGreaterThan(0.85);
    expect(seen.largestTurn).toBeLessThan(1.5);
    expect(seen.largestSideStep).toBeLessThan(0.05);
    expect(seen.behindWorstMs).toBeLessThan(BEHIND_MS.weaveJitter);
  });

  it('never sees a weaving canoe twitch when the truth lands after a hole', () => {
    const seen = measure(LINES.weaveHoles);
    expect(seen.sound).toBe(true);
    expect(seen.stood).toBe(0);
    expect(seen.largestStep).toBeLessThan(1.06);
    expect(seen.smallestStep).toBeGreaterThan(0.85);
    expect(seen.largestTurn).toBeLessThan(2);
    expect(seen.largestSideStep).toBeLessThan(0.2);
    expect(seen.behindWorstMs).toBeLessThan(BEHIND_MS.weaveHoles);
  });

  it('eases every late state in when several land in one frame', () => {
    const seen = measure(LINES.weaveLongHoles);
    expect(seen.sound).toBe(true);
    expect(seen.stood).toBe(0);
    expect(seen.largestStep).toBeLessThan(1.1);
    expect(seen.smallestStep).toBeGreaterThan(0.85);
    // Each one's miss is added to what is still being eased. Dropped instead: 19 times the host's sharpest turn, a whole step sideways.
    expect(seen.largestTurn).toBeLessThan(4);
    expect(seen.largestSideStep).toBeLessThan(0.6);
    expect(seen.behindWorstMs).toBeLessThan(BEHIND_MS.weaveLongHoles);
  });

  it('gives the same numbers on other draws of the same lines', () => {
    for (const seed of [3, 29, 101]) {
      for (const name of ['jitter', 'holes', 'rough'] as const) {
        const seen = measure(LINES[name], 16, {}, seed);
        expect(seen.stood, `${name} ${seed}`).toBe(0);
        expect(seen.largestStep, `${name} ${seed}`).toBeLessThan(1.06);
        expect(seen.smallestStep, `${name} ${seed}`).toBeGreaterThan(0.85);
        expect(seen.behindWorstMs, `${name} ${seed}`).toBeLessThan(BEHIND_MS[name]);
      }
    }
  });
});

/** A host and a guest that have sailed five seconds on a good line, and what moves them a frame at a time. */
function underWay() {
  const game = calmGame(1);
  const host = new HostLink({ game, hostPlayerId: 0, session: 42 });
  const pair = createLoopbackPair({ delay: 0.03 }, 11);
  host.accept(pair.host);
  const link = new GuestLink(pair.guest, { name: 'Mate', key: key('Mate') });
  /** One frame. `line`: messages cross. `hostSteps`: the host's game runs. The host sends either way. */
  const frame = (line: boolean, hostSteps: boolean): { x: number; z: number } => {
    if (line) pair.advance(FIXED_STEP);
    if (hostSteps) {
      game.canoe.speed = SPEED;
      step(game, host.crewInput({ ...NEUTRAL_INPUT, steer: 0.25 }, 0), FIXED_STEP);
    }
    host.afterFrame(drainEvents(game), FIXED_STEP);
    link.update(FIXED_STEP);
    link.sendInput({ ...NEUTRAL_INPUT });
    const canoe = (link.view() ?? game).canoe;
    return { x: canoe.position.x, z: canoe.position.z };
  };
  for (let count = 0; count < 300; count += 1) frame(true, true);
  return { game, link, frame };
}

describe('a guest whose line goes silent under way', () => {
  it('sees the canoe run on along its course for sixteen steps, then stand', () => {
    const { link, frame } = underWay();
    const truthBefore = hashState(link.truth!);
    let last = frame(true, true);
    const steps: number[] = [];
    for (let count = 0; count < 90; count += 1) {
      const drawn = frame(false, true);
      steps.push(Math.hypot(drawn.x - last.x, drawn.z - last.z) / EVEN_STEP);
      last = drawn;
    }
    // It keeps its pace through the cushion and the run-on: no stop when the last state is reached.
    const moving = steps.findIndex((moved) => moved < 0.9);
    // What was left of the beat when the line went silent (2 to 6 steps of the 6), then the sixteen.
    expect(moving).toBeGreaterThanOrEqual(16 + 2);
    expect(moving).toBeLessThanOrEqual(16 + 7);
    // Then it stands: it does not sail off on a guess.
    expect(Math.max(...steps.slice(moving + 1))).toBeLessThan(0.01);
    const truth = link.truth!.canoe.position;
    const ahead = Math.hypot(last.x - truth.x, last.z - truth.z) / EVEN_STEP;
    expect(ahead).toBeGreaterThan(15);
    expect(ahead).toBeLessThan(16.5);
    // The view alone ran on: the truth is the state the host sent.
    expect(hashState(link.truth!)).toBe(truthBefore);
    expect(link.mismatches).toBe(0);
  });

  it('sees the canoe come to rest on the truth, exactly, when the host\'s game stands', () => {
    const { link, frame } = underWay();
    let last = frame(true, true);
    let largest = 0;
    for (let count = 0; count < 180; count += 1) {
      const drawn = frame(true, false);
      largest = Math.max(largest, Math.hypot(drawn.x - last.x, drawn.z - last.z) / EVEN_STEP);
      last = drawn;
    }
    expect(largest).toBeLessThan(1.06);
    expect(link.view()).toBe(link.truth);
  });
});
