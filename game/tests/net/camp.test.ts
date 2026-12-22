import { expect, it } from 'vitest';
import { deserialize, serialize } from '../../src/save/index.ts';
import { CAMP_COSTS, dispatch, groundHeight, selectCamp } from '../../src/sim/index.ts';
import type { Command, GameState } from '../../src/sim/index.ts';
import { standOn } from '../support.ts';
import { createRig } from './rig.ts';

/** Seat 1 stands one metre farther up the beach, facing inland. */
function land(game: GameState, islandId: 'home_knoll' | 'birch_islet'): void {
  standOn(game, islandId);
  const { heading } = game.canoe;
  const x = game.players[0].position.x + Math.sin(heading);
  const z = game.players[0].position.z - Math.cos(heading);
  Object.assign(game.players[1], { mode: 'foot', seat: null, islandId, heading, position: { x, y: groundHeight(x, z), z } });
}

it('a guest builds a shared bench, packs it, rejoins a saved crew and sets up on another island', () => {
  const rig = createRig({ conditions: { delay: 0.06 } });
  const guest = rig.join('Sam');
  rig.run(0.5);
  land(rig.game, 'home_knoll');
  rig.game.players[1].backpack = CAMP_COSTS.bench.map((stack) => ({ ...stack }));
  guest.link.sendCommand({ type: 'build_camp', station: 'bench' });
  rig.run(0.5);
  expect(rig.settle()).toBe(true);
  expect(guest.results.at(-1)?.result).toMatchObject({ ok: true, spent: CAMP_COSTS.bench });
  expect(rig.game.camp).toMatchObject([{ owner: 1, station: 'bench', islandId: 'home_knoll' }]);
  expect(guest.link.view()!.camp).toEqual(rig.game.camp);
  expect(selectCamp(rig.game, 0).options.find((entry) => entry.station === 'bench')).toMatchObject({ inReach: true, packable: false });

  guest.link.sendCommand({ type: 'pack_camp' });
  rig.run(0.5);
  expect(rig.settle()).toBe(true);
  expect(guest.link.view()!.camp).toMatchObject([{ owner: 1, position: null, islandId: null }]);
  expect(selectCamp(rig.game, 0).options.find((entry) => entry.station === 'bench')?.inReach).toBe(false);
  guest.link.close();
  rig.run(0.25);
  const loaded = deserialize(serialize(rig.game, 123));
  if (!loaded.ok) throw new Error(loaded.reason);
  const next = createRig({ game: loaded.state });
  const returning = next.join('Sam');
  next.run(0.5);
  expect(returning.link.playerId).toBe(1);
  expect(returning.link.view()!.camp).toEqual(rig.game.camp);
  land(next.game, 'birch_islet');
  returning.link.sendCommand({ type: 'unpack_camp' });
  next.run(0.5);
  expect(next.settle()).toBe(true);
  expect(returning.results.at(-1)?.result).toMatchObject({ ok: true });
  expect(returning.link.view()!.camp).toEqual(next.game.camp);
  expect(next.game.camp).toMatchObject([{ owner: 1, station: 'bench', islandId: 'birch_islet' }]);
  const placed = deserialize(serialize(next.game, 456));
  expect(placed.ok && placed.state.camp).toEqual(next.game.camp);
});

it('four players keep their own workbenches through simultaneous and repeated requests', () => {
  const rig = createRig({ conditions: { delay: .08, jitter: .025 } });
  const guests = ['Sam', 'Agathe', 'Jules'].map((name) => rig.join(name));
  rig.run(1);
  const state = rig.game;
  expect(state.players).toHaveLength(4);
  function setDown(islandId: 'home_knoll' | 'birch_islet') {
    standOn(state, islandId);
    const { heading } = state.canoe;
    const origin = state.players[0].position;
    for (const [i, p] of state.players.entries()) {
      const side = [0, -1.05, 1.05, 2.1][i];
      const x = origin.x + 3 * Math.sin(heading) + side * Math.cos(heading);
      const z = origin.z - 3 * Math.cos(heading) + side * Math.sin(heading);
      Object.assign(p, { mode: 'foot', position: { x, z, y: groundHeight(x, z) }, heading, islandId, seat: null });
    }
  }
  const together = (command: Command, twice = false) => {
    const start = guests.map((g) => g.results.length);
    for (const g of guests) {
      g.link.sendCommand(command);
      if (twice) g.link.sendCommand(command);
    }
    expect(dispatch(state, command)).toMatchObject({ ok: true });
    if (twice) expect(dispatch(state, command).ok).toBe(false);
    rig.run(.55);
    expect(rig.settle()).toBe(true);
    for (const [i, g] of guests.entries()) {
      const results = g.results.slice(start[i]);
      expect(results.filter((result) => result.result.ok)).toHaveLength(1);
      expect(g.link.view()!.camp).toEqual(state.camp);
    }
    expect(state.camp.map((piece) => piece.owner).sort()).toEqual([0, 1, 2, 3]);
  };

  setDown('home_knoll');
  for (const p of state.players) p.backpack = CAMP_COSTS.bench.map((item) => ({ ...item }));
  together({ type: 'build_camp', station: 'bench' });
  together({ type: 'pack_camp' }, true);
  expect(state.camp.every((piece) => piece.position === null && piece.islandId === null)).toBe(true);
  setDown('birch_islet');
  together({ type: 'unpack_camp' }, true);
  for (const [i, piece] of state.camp.entries()) {
    expect(piece.islandId).toBe('birch_islet');
    for (const other of state.camp.slice(i + 1)) {
      expect(Math.hypot(piece.position!.x - other.position!.x, piece.position!.z - other.position!.z)).toBeGreaterThan(1.7);
    }
  }
});

it('packs and positions a single guest station without moving the other straps or the host’s camp', () => {
  const rig = createRig({ conditions: { delay: .06 } });
  const sam = rig.join('Sam');
  rig.run(.5);
  land(rig.game, 'home_knoll');
  const site = selectCamp(rig.game, 1).options[0].preview!;
  const guest = rig.game.players[1];
  guest.backpack = CAMP_COSTS.fire.map(x => ({ ...x }));
  const target = { ...site.position, heading: .321 };
  const send = (command: Command) => {
    sam.link.sendCommand(command);
    rig.run(.5);
    expect(rig.settle()).toBe(true);
    return sam.results.at(-1)!.result.ok;
  };
  expect(send({ type: 'place_camp', station: 'fire', build: true, ...target })).toBe(true);
  expect(guest.backpack.filter(stack => CAMP_COSTS.fire.some(cost => cost.itemId === stack.itemId))).toEqual([]);
  expect(sam.results.at(-1)!.result).toMatchObject({ spent: CAMP_COSTS.fire });
  expect(dispatch(rig.game, { type: 'pack_camp', station: 'fire' }, 0).ok).toBe(false);
  expect(send({ type: 'pack_camp', station: 'fire' })).toBe(true);
  rig.game.camp.push({ owner: 1, station: 'bench', islandId: null, position: null, heading: .8 });
  const packed = structuredClone(rig.game.camp);
  expect(send({ type: 'place_camp', station: 'fire', build: false, ...target, x: target.x + 40 })).toBe(false);
  expect(rig.game.camp).toEqual(packed);
  expect(send({ type: 'place_camp', station: 'fire', build: false, ...target })).toBe(true);
  expect(rig.game.camp[0]).toMatchObject({ position: site.position, heading: .321, owner: 1 });
  expect(rig.game.camp[1]).toEqual(packed[1]);
  expect(sam.link.view()!.camp).toEqual(rig.game.camp);
  const saved = deserialize(serialize(rig.game, 123));
  expect(saved.ok && saved.state.camp).toEqual(rig.game.camp);
});

it('shares only valid fireside poses with the crew without changing the saved simulation', () => {
  const rig = createRig();
  const guest = rig.join('Sam');
  const observer = rig.join('Alex');
  rig.run(.5);
  guest.fireRest = true;
  rig.run(.25);
  expect(rig.host.fireSeats).toBe(0); // aboard
  land(rig.game, 'home_knoll');
  rig.run(.25);
  expect(rig.host.fireSeats).toBe(0); // no fire at the landing
  const { x, z } = rig.game.players[1].position;
  rig.game.camp.push({ station: 'fire', position: { x: x + 1, z }, islandId: 'home_knoll', heading: 0, owner: 1 });
  rig.hostFireRest = true;
  const before = rig.hostHash();
  rig.stand(.25);
  expect(rig.host.fireSeats).toBe(3);
  expect(observer.link.fireSeats).toBe(3);
  expect(guest.link.fireSeats).toBe(3);
  expect(rig.hostHash()).toBe(before);
  guest.input.moveY = 1;
  rig.run(.25);
  expect(observer.link.fireSeats).toBe(1);
  rig.game.camp.length = 0;
  rig.run(.25);
  expect(observer.link.fireSeats).toBe(0);
});
