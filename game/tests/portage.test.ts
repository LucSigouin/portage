/**
 * The portage (stage 6a, `src/sim/portage.ts`): carrying the canoe over land. Lift only a beached canoe; the first to
 * lift leads and steers; others can take hold; set down anywhere walkable (ashore beached, at a shore
 * afloat); a carrier who drops out sets it down at once; everything stays in the canoe; the five side lakes open, solo
 * and as a crew. All on the rules, no wire: the wire's side is in `tests/net/portage.test.ts`.
 */
import { DRAW_CARRY } from '../src/data/falls.ts';
import { describe, expect, it } from 'vitest';
import { FISH_BLAZE } from '../src/data/hourglass.ts';
import { cargoSlots, countHeld } from '../src/sim/inventory.ts';
import { buildMapPanel } from '../src/client/viewmodels/gamepanels.ts';
import { carryHint } from '../src/client/viewmodels/portage.ts';
import { createDefaultSettings } from '../src/settings/index.ts';
import { TUNING } from '../src/data/index.ts';
import { COUNTRY } from '../src/data/country.ts';
import type { LakePortage } from '../src/data/lakes.ts';
import { createSaveStore, deserialize, serialize, SAVE_VERSION, SAVE_MIGRATIONS } from '../src/save/index.ts';
import {
  FIXED_STEP, NEUTRAL_INPUT, STATE_VERSION, addPlayer, bearingDifference, dispatch, drainEvents, portageSpeed, removePlayer, setConnected, step,
  terrainHeight,
} from '../src/sim/index.ts';
import type { GameState, PlayerState, StepInput } from '../src/sim/index.ts';
import { waterDistances } from '../src/sim/lakes.ts';
import { walkable } from '../src/sim/country.ts';
import { distanceToHull } from '../src/sim/interact.ts';
import { newGame } from './support.ts';

const PORTAGES = COUNTRY.links.filter((link): link is LakePortage => link.kind === 'portage');

/** Bearing from one point to another, radians (0 north, clockwise), as the rules measure it. */
const bearing = (from: { x: number; z: number }, to: { x: number; z: number }): number => Math.atan2(to.x - from.x, -(to.z - from.z));

/** The id of the water nearest a point. */
function waterAt(x: number, z: number): string {
  const distances: number[] = COUNTRY.waters.map(() => 0);
  waterDistances(COUNTRY, x, z, distances);
  let nearest = 0;
  for (let index = 1; index < distances.length; index += 1) if (distances[index]! < distances[nearest]!) nearest = index;
  return COUNTRY.waters[nearest]!.id;
}

/**
 * A game with `crew` players, the canoe beached at the first point of a portage with its bow up the trail, and every
 * player on foot beside its hull. Nobody aboard.
 */
function atTrailHead(link: LakePortage, crew = 1, seed = 7): GameState {
  const game = newGame(seed, { crew });
  const [first, second] = [link.path[0]!, link.path[1]!];
  const heading = bearing(first, second);
  game.canoe.position = { x: first.x, y: terrainHeight(first.x, first.z), z: first.z };
  game.canoe.heading = heading;
  game.canoe.speed = 0;
  game.canoe.beached = true;
  game.canoe.waterLevel = 0;
  game.players.forEach((player, index) => {
    // A step to the side of the hull, along it.
    const along = 0.6 * index;
    const x = first.x + Math.sin(heading) * along + Math.cos(heading) * 0.8;
    const z = first.z - Math.cos(heading) * along + Math.sin(heading) * 0.8;
    Object.assign(player, { mode: 'foot', seat: null, position: { x, y: terrainHeight(x, z), z }, heading });
  });
  drainEvents(game);
  return game;
}

/** Inputs for the crew: the leader walks toward `target`; everyone else holds the keys toward the bush (they must not move). */
function toward(game: GameState, leader: PlayerState, target: { x: number; z: number }): StepInput[] {
  return game.players.map((player) => (player === leader
    ? { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: bearing(leader.position, target) }
    : { ...NEUTRAL_INPUT, moveX: 1, run: true, cameraYaw: 0 }));
}

/** Walk the leader along `points`, one after the other. Returns the seconds it took, or throws when stuck. */
function carryAlong(game: GameState, leader: PlayerState, points: readonly { x: number; z: number }[]): number {
  let seconds = 0;
  for (const point of points) {
    let last = { ...leader.position };
    let still = 0;
    while (Math.hypot(point.x - leader.position.x, point.z - leader.position.z) > 1.5) {
      step(game, toward(game, leader, point), FIXED_STEP);
      drainEvents(game);
      seconds += FIXED_STEP;
      still = Math.hypot(leader.position.x - last.x, leader.position.z - last.z) < 1e-6 ? still + 1 : 0;
      last = { ...leader.position };
      if (still > 120) throw new Error(`stuck at ${leader.position.x.toFixed(1)}, ${leader.position.z.toFixed(1)} on the way to ${point.x}, ${point.z}`);
      if (seconds > 900) throw new Error('took too long');
    }
  }
  return seconds;
}

/** Walk the leader on along `heading` for up to `metres`, stopping once standing in this much water. */
function wadeOut(game: GameState, leader: PlayerState, heading: number, metres: number, depth: number): void {
  const start = { ...leader.position };
  for (let steps = 0; steps < 60 * 30; steps += 1) {
    if (terrainHeight(leader.position.x, leader.position.z) < -depth) return;
    if (Math.hypot(leader.position.x - start.x, leader.position.z - start.z) >= metres) return;
    step(game, game.players.map((player) => (player === leader ? { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: heading } : NEUTRAL_INPUT)), FIXED_STEP);
    drainEvents(game);
  }
}

/** Seconds a carry takes to cover `metres` in a straight line along the trail's first leg, from a stand. */
function speedOver(game: GameState, leader: PlayerState, target: { x: number; z: number }, seconds: number): number {
  for (let index = 0; index < 60; index += 1) step(game, toward(game, leader, target), FIXED_STEP);
  const from = { ...leader.position };
  const steps = Math.round(seconds / FIXED_STEP);
  for (let index = 0; index < steps; index += 1) step(game, toward(game, leader, target), FIXED_STEP);
  drainEvents(game);
  return Math.hypot(leader.position.x - from.x, leader.position.z - from.z) / seconds;
}

const P1 = PORTAGES[0]!;

describe('the portage: lifting the canoe', () => {
  it('the country has five carries off the main chain and a sixth across the divide', () => {
    expect(PORTAGES).toHaveLength(6);
    expect(PORTAGES.filter(link => COUNTRY.mainLine.includes(link.from))).toHaveLength(5);
    expect(PORTAGES.find(link => link.id === 'c-p6')).toMatchObject({ from: 'c-s2', to: 'c-s3' });
    for (const link of PORTAGES) expect(COUNTRY.waters.find((water) => water.id === link.to)!.kind).toBe('side');
  });

  it('lifts a beached canoe from beside its hull: the lifter leads, the hull comes onto them, nothing is beached', () => {
    const game = atTrailHead(P1);
    const me = game.players[0]!;
    expect(dispatch(game, { type: 'portage_lift' }, me.id)).toMatchObject({ ok: true });
    expect(me.mode).toBe('portage');
    expect(game.canoe.portagedBy).toEqual([me.id]);
    expect(game.canoe.beached).toBe(false);
    expect(me.heading).toBe(game.canoe.heading);
    // Alone the canoe is carried by its middle: the hull's centre is the carrier's spot.
    expect(game.canoe.position.x).toBeCloseTo(me.position.x, 9);
    expect(game.canoe.position.z).toBeCloseTo(me.position.z, 9);
    expect(drainEvents(game).map((event) => event.type)).toContain('portage_lifted');
  });

  it('refuses a canoe that floats, one with someone in it, one out of reach, and a carrier worn to nothing', () => {
    const afloat = atTrailHead(P1);
    afloat.canoe.beached = false;
    expect(dispatch(afloat, { type: 'portage_lift' })).toMatchObject({ ok: false, reason: 'canoe_not_beached' });

    const aboard = atTrailHead(P1, 2);
    Object.assign(aboard.players[1]!, { mode: 'canoe', seat: 0 });
    expect(dispatch(aboard, { type: 'portage_lift' }, 0)).toMatchObject({ ok: false, reason: 'crew_aboard' });
    // Even one who is away, sitting in it: nobody is carried in the canoe.
    setConnected(aboard, 1, false, true);
    expect(dispatch(aboard, { type: 'portage_lift' }, 0)).toMatchObject({ ok: false, reason: 'crew_aboard' });

    const far = atTrailHead(P1);
    far.players[0]!.position.x += 6;
    expect(dispatch(far, { type: 'portage_lift' })).toMatchObject({ ok: false, reason: 'not_at_canoe' });

    const tired = atTrailHead(P1);
    tired.players[0]!.energy = 2;
    expect(dispatch(tired, { type: 'portage_lift' })).toMatchObject({ ok: false, reason: 'too_tired' });

    const seated = atTrailHead(P1);
    Object.assign(seated.players[0]!, { mode: 'canoe', seat: 0 });
    expect(dispatch(seated, { type: 'portage_lift' })).toMatchObject({ ok: false, reason: 'already_aboard' });
  });
});

describe('the portage: carrying', () => {
  it('alone the canoe goes at the carry speed, turned the way the leader walks, and the energy goes down', () => {
    const game = atTrailHead(P1);
    const me = game.players[0]!;
    dispatch(game, { type: 'portage_lift' });
    const energy = me.energy;
    const speed = speedOver(game, me, P1.path[1]!, 4);
    expect(speed).toBeCloseTo(3.15, 1);
    expect(game.canoe.heading).toBeCloseTo(me.heading, 9);
    expect(Math.hypot(game.canoe.position.x - me.position.x, game.canoe.position.z - me.position.z)).toBeLessThan(1e-9);
    expect(game.canoe.beached).toBe(false);
    // 5 s of carrying at 0.18 a second: no rest, no gain.
    expect(energy - me.energy).toBeGreaterThan(5 * TUNING.portage.energyPerSecond * 0.9);
  });

  it('a walker\'s energy comes back while one under the canoe tires: the carry costs', () => {
    const walker = atTrailHead(P1);
    const carrier = atTrailHead(P1);
    dispatch(carrier, { type: 'portage_lift' });
    speedOver(walker, walker.players[0]!, P1.path[1]!, 4);
    speedOver(carrier, carrier.players[0]!, P1.path[1]!, 4);
    expect(walker.players[0]!.energy).toBeGreaterThan(carrier.players[0]!.energy + 0.9);
  });

  it('a second carrier takes hold: they go to the stern, the leader is at the bow, their keys do nothing', () => {
    const game = atTrailHead(P1, 2);
    const [lead, other] = game.players as [PlayerState, PlayerState];
    dispatch(game, { type: 'portage_lift' }, lead.id);
    expect(dispatch(game, { type: 'portage_lift' }, other.id)).toMatchObject({ ok: true });
    expect(game.canoe.portagedBy).toEqual([lead.id, other.id]);
    expect(other.mode).toBe('portage');
    const speed = speedOver(game, lead, P1.path[1]!, 4);
    expect(speed).toBeCloseTo(TUNING.portage.speedByCarriers[1], 1);
    const forwardX = Math.sin(game.canoe.heading);
    const forwardZ = -Math.cos(game.canoe.heading);
    const along = (player: PlayerState): number => (player.position.x - game.canoe.position.x) * forwardX + (player.position.z - game.canoe.position.z) * forwardZ;
    expect(along(lead)).toBeCloseTo(TUNING.portage.leadOffset, 6);
    expect(along(other)).toBeCloseTo(-TUNING.portage.leadOffset, 6);
    expect(other.heading).toBeCloseTo(lead.heading, 9);
  });

  it('boosts a lone carrier by 50% on every hull and keeps speeds for two to four carriers unchanged', () => {
    for (const [i, speed] of [2.1, 2.85, 3.3, 3.3].entries()) {
      for (const tier of [0, 1, 2, 3]) {
        expect(portageSpeed(i + 1, tier)).toBeCloseTo((speed - tier * 0.15) * (i === 0 ? 1.5 : 1), 9);
      }
    }
    expect(portageSpeed(1, 20)).toBe(TUNING.portage.slowestSpeed);
  });

  it('one trip: the cargo, the hull and every part go with the canoe, and the hull\'s weight slows it', () => {
    const game = atTrailHead(P1);
    game.canoe.cargo = [{ itemId: 'driftwood', count: 7 }];
    game.canoe.hullTier = 2;
    game.canoe.attachments = ['outrigger_port' as never];
    dispatch(game, { type: 'portage_lift' });
    const speed = speedOver(game, game.players[0]!, P1.path[1]!, 4);
    expect(speed).toBeCloseTo(portageSpeed(1, 2), 1);
    expect(game.canoe.cargo).toEqual([{ itemId: 'driftwood', count: 7 }]);
    expect(game.canoe.attachments).toEqual(['outrigger_port']);
  });

  it('a carrier\'s hands are full, and a carried canoe takes nobody aboard', () => {
    const game = atTrailHead(P1, 2);
    dispatch(game, { type: 'portage_lift' }, 0);
    for (const type of ['board', 'scavenge', 'sleep', 'fill_water'] as const) {
      expect(dispatch(game, { type, ...(type === 'fill_water' ? { count: 1 } : {}) } as never, 0)).toMatchObject({ ok: false, reason: 'hands_full' });
    }
    expect(dispatch(game, { type: 'portage_lift' }, 0)).toMatchObject({ ok: false, reason: 'hands_full' });
    expect(dispatch(game, { type: 'board' }, 1)).toMatchObject({ ok: false, reason: 'canoe_carried' });
    expect(dispatch(game, { type: 'portage_set_down' }, 1)).toMatchObject({ ok: false, reason: 'not_carrying' });
  });
});

describe('the portage: setting it down', () => {
  it('set down on the trail: it rests beached where it is, and its carrier stands beside it on walkable ground', () => {
    const game = atTrailHead(P1);
    const me = game.players[0]!;
    dispatch(game, { type: 'portage_lift' });
    carryAlong(game, me, [P1.path[1]!]);
    drainEvents(game);
    expect(dispatch(game, { type: 'portage_set_down' })).toMatchObject({ ok: true });
    expect(me.mode).toBe('foot');
    expect(game.canoe.portagedBy).toEqual([]);
    expect(game.canoe.beached).toBe(true);
    expect(game.canoe.lastBeached.x).toBeCloseTo(game.canoe.position.x, 9);
    expect(walkable(me.position.x, me.position.z)).toBe(true);
    // Beside the hull, not inside it, and still in reach of it.
    const aside = distanceToHull(game, me.position.x, me.position.z);
    expect(aside).toBeGreaterThan(0.9);
    expect(aside).toBeLessThanOrEqual(TUNING.canoe.boardRange);
    const events = drainEvents(game);
    expect(events).toContainEqual({ type: 'portage_set_down', afloat: false, playerId: me.id });
    expect(events.map((event) => event.type)).toContain('autosave_requested');
    // It may be lifted again where it lies.
    expect(dispatch(game, { type: 'portage_lift' })).toMatchObject({ ok: true });
  });

  it('a second carrier lets go: the leader regains the solo bonus in co-op', () => {
    const game = atTrailHead(P1, 2);
    const [lead, other] = game.players as [PlayerState, PlayerState];
    dispatch(game, { type: 'portage_lift' }, lead.id);
    dispatch(game, { type: 'portage_lift' }, other.id);
    expect(dispatch(game, { type: 'portage_set_down' }, other.id)).toMatchObject({ ok: true });
    expect(other.mode).toBe('foot');
    expect(lead.mode).toBe('portage');
    expect(game.canoe.portagedBy).toEqual([lead.id]);
    expect(speedOver(game, lead, P1.path[1]!, 4)).toBeCloseTo(3.15, 1);
  });

  it('a carrier who goes away sets it down at once, where it is, for everyone holding it', () => {
    const game = atTrailHead(P1, 2);
    const [lead, other] = game.players as [PlayerState, PlayerState];
    dispatch(game, { type: 'portage_lift' }, lead.id);
    dispatch(game, { type: 'portage_lift' }, other.id);
    carryAlong(game, lead, [P1.path[1]!]);
    const where = { ...game.canoe.position };
    setConnected(game, other.id, false);
    expect(game.canoe.portagedBy).toEqual([]);
    expect(lead.mode).toBe('foot');
    expect(other.mode).toBe('foot');
    expect(game.canoe.position.x).toBe(where.x);
    expect(game.canoe.position.z).toBe(where.z);
    expect(game.canoe.beached).toBe(true);
  });

  it('a leader who goes away, or is taken out, sets it down at once too', () => {
    const away = atTrailHead(P1, 2);
    dispatch(away, { type: 'portage_lift' }, 1);
    setConnected(away, 1, false);
    expect(away.canoe.portagedBy).toEqual([]);
    expect(away.players[1]!.mode).toBe('foot');

    const out = atTrailHead(P1, 2);
    dispatch(out, { type: 'portage_lift' }, 1);
    dispatch(out, { type: 'portage_lift' }, 0);
    expect(removePlayer(out, 1)).not.toBeNull();
    expect(out.canoe.portagedBy).toEqual([]);
    expect(out.players[0]!.mode).toBe('foot');
    expect(out.canoe.beached).toBe(true);
  });

  it('a carrier worn out under it sets it down where it is before they wake at camp', () => {
    const game = atTrailHead(P1, 2);
    const [lead] = game.players as [PlayerState, PlayerState];
    dispatch(game, { type: 'portage_lift' }, lead.id);
    carryAlong(game, lead, [P1.path[1]!]);
    const where = { ...game.canoe.position };
    lead.energy = 0.001;
    // One step: on the very step the energy runs out, not on a later one.
    step(game, toward(game, lead, P1.path[2]!), FIXED_STEP);
    expect(game.statistics.fails).toBe(1);
    expect(game.canoe.portagedBy).toEqual([]);
    expect(lead.mode).toBe('foot');
    expect(Math.hypot(game.canoe.position.x - where.x, game.canoe.position.z - where.z)).toBeLessThan(0.2);
  });

  it('a save made with a carrier away (a host\'s crew reloaded) sets the canoe down on the first step', () => {
    const game = atTrailHead(P1, 2);
    dispatch(game, { type: 'portage_lift' }, 0);
    dispatch(game, { type: 'portage_lift' }, 1);
    game.players[1]!.connected = false;
    step(game, NEUTRAL_INPUT, FIXED_STEP);
    expect(game.canoe.portagedBy).toEqual([]);
    expect(game.players.map((player) => player.mode)).toEqual(['foot', 'foot']);
  });
});

describe('the portage: saved on a trail', () => {
  it('a canoe set down half way along a trail is saved and loaded there, and carried on to the side lake', () => {
    const game = atTrailHead(P1);
    const me = game.players[0]!;
    dispatch(game, { type: 'portage_lift' });
    carryAlong(game, me, [P1.path[1]!, P1.path[2]!]);
    dispatch(game, { type: 'portage_set_down' });
    const store = new Map<string, string>();
    const saves = createSaveStore({ getItem: (key) => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value), removeItem: (key) => void store.delete(key) }, () => 5);
    saves.save(1, game);
    const loaded = saves.load(1);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    const back = loaded.state;
    expect(back.version).toBe(SAVE_VERSION);
    expect(back.canoe.portagedBy).toEqual([]);
    expect(back.canoe.beached).toBe(true);
    expect(back.canoe.position.x).toBeCloseTo(game.canoe.position.x, 6);
    expect(back.canoe.position.z).toBeCloseTo(game.canoe.position.z, 6);
    // On it goes from the save.
    const again = back.players[0]!;
    expect(dispatch(back, { type: 'portage_lift' })).toMatchObject({ ok: true });
    carryAlong(back, again, [P1.path[3]!]);
    expect(waterAt(back.canoe.position.x, back.canoe.position.z)).toBe(P1.to);
  });

  it('a save made in the middle of a carry loads still carried, and the carry goes on', () => {
    const game = atTrailHead(P1);
    dispatch(game, { type: 'portage_lift' });
    carryAlong(game, game.players[0]!, [P1.path[1]!]);
    const loaded = deserialize(serialize(game, 0));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.state.canoe.portagedBy).toEqual([0]);
    expect(loaded.state.players[0]!.mode).toBe('portage');
    carryAlong(loaded.state, loaded.state.players[0]!, [P1.path[2]!]);
    expect(loaded.state.canoe.portagedBy).toEqual([0]);
  });

  it('the state is version 7 or later, and a version 6 save of the beta is refused with no step to it', () => {
    // 7 came with the portage; the side lakes (wave 7) took it to 8, with no step from 7 either.
    expect(STATE_VERSION).toBeGreaterThanOrEqual(7);
    expect(SAVE_VERSION).toBe(STATE_VERSION);
    expect(SAVE_MIGRATIONS[6]).toBeUndefined();
  });
});

/** Carry the canoe over a portage with `crew` carriers, set it down at the far shore, board, paddle off. */
function crossPortage(link: LakePortage, crew: number): { afloat: boolean; water: string; deep: number } {
  const game = atTrailHead(link, crew);
  // A canoe fit for every side lake once it is there: steady enough for the narrows' water, lit and called through the fog.
  game.canoe.hullTier = 2;
  game.canoe.attachments = ['outrigger_port', 'outrigger_starboard', 'lantern_mast', 'radio'];
  game.canoe.lanternLit = true;
  const lead = game.players[0]!;
  expect(dispatch(game, { type: 'portage_lift' }, lead.id)).toMatchObject({ ok: true });
  for (const other of game.players.slice(1)) expect(dispatch(game, { type: 'portage_lift' }, other.id)).toMatchObject({ ok: true });
  carryAlong(game, lead, link.path.slice(1));
  const last = link.path[link.path.length - 1]!;
  const before = link.path[link.path.length - 2]!;
  // On into the side lake's shallows, a wade deep at most.
  wadeOut(game, lead, bearing(before, last), 12, 0.35);
  drainEvents(game);
  expect(dispatch(game, { type: 'portage_set_down' }, lead.id)).toMatchObject({ ok: true });
  const afloat = !game.canoe.beached;
  for (const player of game.players) expect(dispatch(game, { type: 'board' }, player.id)).toMatchObject({ ok: true });
  // Push out into deep water along the launch bearing. The centre of
  // Button's first reach is on the islet opposite the relocated beach.
  const piece = COUNTRY.waters.find((water) => water.id === link.to)!.pieces[0]!;
  const heading = bearing(before, last);
  const middle = link.id === DRAW_CARRY.id || link.to === 'c-s2' || link.to === 'c-braid-south'
    ? { x: last.x + 45 * Math.sin(heading), z: last.z - 45 * Math.cos(heading) }
    : { x: piece[3], z: piece[4] };
  for (let index = 0; index < 60 * 40; index += 1) {
    if (Math.hypot(middle.x - game.canoe.position.x, middle.z - game.canoe.position.z) < 10) break;
    const steer = Math.max(-1, Math.min(1, 3 * bearingDifference(bearing(game.canoe.position, middle), game.canoe.heading)));
    step(game, game.players.map(() => ({ ...NEUTRAL_INPUT, paddle: 1, steer })), FIXED_STEP);
  }
  drainEvents(game);
  expect(game.statistics.fails).toBe(0);
  return { afloat, water: waterAt(game.canoe.position.x, game.canoe.position.z), deep: -terrainHeight(game.canoe.position.x, game.canoe.position.z) };
}

describe('the portage around Draw Falls', () => {
  for (const crew of [1, 4]) {
    it(`carries both ways and launches with ${crew} aboard`, () => {
      for (const path of [DRAW_CARRY.path, [...DRAW_CARRY.path].reverse()]) {
        const crossed = crossPortage({ ...DRAW_CARRY, path }, crew);
        expect(crossed.water).toBe('c-waist');
        expect(crossed.deep).toBeGreaterThan(1);
      }
    });
  }
});

describe('the portage: the five side lakes open', () => {
  for (const link of PORTAGES) {
    it(`solo: over ${link.id} from ${link.from} to ${link.to}, then afloat on ${link.to}`, () => {
      const crossed = crossPortage(link, 1);
      expect(crossed.water).toBe(link.to);
      expect(crossed.deep).toBeGreaterThan(1);
    });
  }

  it('labels the ridge from either beach on the held map', () => {
    const { path } = PORTAGES.find(link => link.id === 'c-p6')!;
    const game = newGame();
    for (const [end, label] of [[path[0], 'Uphill portage to Fishhook'], [path[path.length - 1], 'Portage to Button']] as const) {
      Object.assign(game.players[0].position, end);
      expect(buildMapPanel(game).markers).toContainEqual(expect.objectContaining({ kind: 'carry', label }));
    }
  });

  for (const id of ['c-p2', 'c-p3', 'c-p6']) {
    it(`returns with the canoe over ${id}`, () => {
      const link = PORTAGES.find(portage => portage.id === id)!;
      const reverse = { ...link, from: link.to, to: link.from, path: [...link.path].reverse() };
      const crossed = crossPortage(reverse, 1);
      expect(crossed.water).toBe(link.from);
      expect(crossed.deep).toBeGreaterThan(1);
    });
  }

  it(`as a crew of three: over ${PORTAGES[4]!.id} to ${PORTAGES[4]!.to}, everyone aboard after`, () => {
    const crossed = crossPortage(PORTAGES[4]!, 3);
    expect(crossed.water).toBe(PORTAGES[4]!.to);
    expect(crossed.deep).toBeGreaterThan(1);
  });

  it('set down standing in the shallows, with water under the whole hull, it floats; with ground under any of it, it is beached', () => {
    // At the far end of the first portage the side lake's bottom falls quickly: 4 m out a wade is deep enough to float the hull.
    const last = P1.path[P1.path.length - 1]!;
    const into = bearing(P1.path[P1.path.length - 2]!, last);
    const setDownAt = (metres: number): { afloat: boolean; game: GameState } => {
      const game = atTrailHead(P1);
      const me = game.players[0]!;
      dispatch(game, { type: 'portage_lift' });
      const x = last.x + Math.sin(into) * metres;
      const z = last.z - Math.cos(into) * metres;
      Object.assign(me, { position: { x, y: terrainHeight(x, z), z }, heading: into });
      step(game, NEUTRAL_INPUT, FIXED_STEP);
      drainEvents(game);
      expect(dispatch(game, { type: 'portage_set_down' })).toMatchObject({ ok: true });
      const setDown = drainEvents(game).find((event) => event.type === 'portage_set_down');
      expect(setDown).toMatchObject({ afloat: !game.canoe.beached });
      expect(me.mode).toBe('foot');
      return { afloat: !game.canoe.beached, game };
    };
    const shallows = setDownAt(4);
    expect(-terrainHeight(shallows.game.canoe.position.x, shallows.game.canoe.position.z)).toBeLessThanOrEqual(TUNING.foot.wadeDepth);
    expect(shallows.afloat).toBe(true);
    expect(setDownAt(0).afloat).toBe(false);
  });
});

describe('addPlayer and the carry', () => {
  it('a player who joins mid-carry starts aboard nothing: they are put in the canoe only when it is not carried', () => {
    // The joining rule seats a newcomer in the canoe. A carried canoe has nobody in it, so a newcomer is set beside the leader.
    const game = atTrailHead(P1);
    dispatch(game, { type: 'portage_lift' });
    const newcomer = addPlayer(game)!;
    expect(newcomer).not.toBeNull();
    expect(newcomer.mode).toBe('foot');
    expect(game.canoe.portagedBy).toEqual([0]);
  });
});

describe('the first leg of Hourglass Portage', () => {
  it('pays for carrying, never for walking out to the sign', () => {
    const game = atTrailHead(P1);
    carryAlong(game, game.players[0], [FISH_BLAZE]);
    expect(game.flags.hourglass_fish).toBeFalsy();
    expect(countHeld(game, 'smoked_fish')).toBe(0);
  });

  it('gives two fish once per crew and removes the lead across a save and return trip', () => {
    const game = atTrailHead(P1, 2);
    const marker = (state: GameState) => buildMapPanel(state).markers.find(m => m.kind === 'carry');
    const settings = createDefaultSettings();
    settings.controls.keyBindings.portage = ['KeyY'];
    expect(carryHint(game, game.players[0], settings)).toContain('Lift with Y');
    expect(marker(game)?.label).toBe('Hourglass Portage');
    for (const player of game.players) dispatch(game, { type: 'portage_lift' }, player.id);
    expect(marker(game)?.label).toBe('Red fish sign');
    carryAlong(game, game.players[0], [P1.path[1]]);
    expect(game.flags.hourglass_fish).toBe(true);
    expect(countHeld(game, 'smoked_fish')).toBe(2);
    const loaded = deserialize(serialize(game, 0));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(marker(loaded.state)).toBeUndefined();
    carryAlong(loaded.state, loaded.state.players[0], [FISH_BLAZE]);
    expect(countHeld(loaded.state, 'smoked_fish')).toBe(2);
  });

  it('queues the reward and requests a save when every slot is full', () => {
    const game = atTrailHead(P1);
    const player = game.players[0];
    const fill = (n: number) => Array.from({ length: n }, () => ({ itemId: 'stone' as const, count: 1 }));
    player.backpack = fill(TUNING.inventory.backpackSlots);
    game.canoe.cargo = fill(cargoSlots(game));
    dispatch(game, { type: 'portage_lift' });
    for (let i = 0; i < 3600 && !game.flags.hourglass_fish; i++) step(game, toward(game, player, FISH_BLAZE), FIXED_STEP);
    expect(game.pendingRewards).toEqual([{ itemId: 'smoked_fish', count: 2 }]);
    expect(drainEvents(game)).toContainEqual(expect.objectContaining({ type: 'autosave_requested', reason: 'carry' }));
  });
});
