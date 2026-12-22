import { describe, expect, it } from 'vitest';
import { buildCanoeBuilderPanel, buildMapPanel, mapCamps } from '../../src/client/viewmodels/index.ts';
import { DEFAULT_KEY_BINDINGS } from '../../src/settings/index.ts';
import { dispatch, drainEvents, setPlayerName } from '../../src/sim/index.ts';
import { newGame, run, standOn } from '../support.ts';

describe('the shore camp index', () => {
  it('gives a walker the view bearing after a stationary turn and a paddler the heading of the bow', () => {
    const game = newGame(6);
    const pin = (yaw: number) => buildMapPanel(game, 0, yaw).markers.find((m) => m.kind === 'player')!;
    game.canoe.heading = Math.PI;
    expect(pin(0)).toMatchObject({ bearingText: 'Bow S', headingDegrees: 180 });
    standOn(game, 'fire_tower_ridge');
    game.players[0].heading = 3 * Math.PI / 4;
    expect(pin(Math.PI / 4)).toMatchObject({ bearingText: 'Looking NE', headingDegrees: 45 });
    expect(pin(-Math.PI / 2)).toMatchObject({ bearingText: 'Looking W', headingDegrees: 270 });
    expect(game.players[0].heading).toBe(3 * Math.PI / 4);
  });

  it('gives the walker their own bearings and conditions without naming an uncharted place', () => {
    const game = newGame(6, { crew: 2 });
    standOn(game, 'birch_islet');
    const { x, z } = game.players[0].position;
    game.players[0].heading = 0;
    game.canoe.position = { x: x + 41, y: 0, z };
    game.players[1].mode = 'foot';
    game.players[1].position = { x: x + 41, y: 0, z: z - 5 };
    game.weather.kind = 'rain';
    const sheet = buildMapPanel(game, 0);
    expect(sheet.margin).toMatchObject({ place: 'On shore', weather: 'rain', conditions: expect.stringContaining('Rain') });
    expect(sheet.markers.find((m) => m.kind === 'player')?.bearingText).toBe('Facing N');
    expect(sheet.markers.find((m) => m.kind === 'canoe')?.bearingText).toBe('E · 41 m');
    expect(buildMapPanel(game, 1).markers.find((m) => m.kind === 'canoe')?.bearingText).toBe('S · 5 m');
    game.discoveredIslands.push('birch_islet');
    const updated = buildMapPanel(game, 0);
    const island = updated.islands.find((i) => i.islandId === 'birch_islet')!;
    expect(updated.margin?.place).toBe(island.name);
    expect(island.bearingText).toBe('');
  });

  it('charts the first landing before autosave, even when opening a menu stops the next step', () => {
    const game = newGame();
    standOn(game, 'birch_islet');
    expect(dispatch(game, { type: 'board' }).ok).toBe(true);
    drainEvents(game);
    expect(game.discoveredIslands).not.toContain('birch_islet');
    expect(dispatch(game, { type: 'disembark' }).ok).toBe(true);
    expect(game.discoveredIslands).toContain('birch_islet');
    const events = drainEvents(game).map((e) => e.type);
    expect(events.indexOf('island_discovered')).toBeGreaterThan(events.indexOf('landed'));
    expect(events.indexOf('island_discovered')).toBeLessThan(events.indexOf('autosave_requested'));
    expect(run(game, {}, 1).some((event) => event.type === 'island_discovered')).toBe(false);
  });

  it('shares a single pin with names, but gives each reader a bearing to their own workbench', () => {
    const game = newGame(6, { crew: 2 });
    setPlayerName(game, 0, 'Luc');
    setPlayerName(game, 1, 'Sam');
    const { x, z } = game.players[0].position;
    game.players[1].position = { ...game.players[0].position };
    game.camp = [
      { station: 'fire', owner: 0, position: { x, z: z - 14 }, heading: 0, islandId: 'home_knoll' },
      { station: 'bench', owner: 1, position: { x: x - 41, z }, heading: 0, islandId: 'home_knoll' },
      { station: 'bench', owner: 0, position: { x: x + 16, z }, heading: 0, islandId: 'home_knoll' },
      { station: 'smoker', owner: 1, position: null, heading: 0, islandId: null },
    ];
    const host = buildMapPanel(game);
    expect(host.fullChart).toBe(false);
    expect(host.islands.map((place) => place.bearingText)).toEqual(['']);
    expect(host.camps).toHaveLength(1);
    const camp = host.camps![0];
    expect(camp).toMatchObject({ name: 'First Fire', bearingText: 'E · 16 m', owners: [
      { id: 0, name: 'You', stations: 'Campfire, Workbench' },
      { id: 1, name: 'Sam', stations: 'Workbench' },
    ] });
    expect(camp.pieces).toHaveLength(3);
    expect(camp.pieces[2]).toMatchObject({ left: camp.left, top: camp.top });
    const guest = mapCamps(game, 1)[0];
    expect(guest.owners.map((owner) => owner.name)).toEqual(['Luc', 'You']);
    expect(guest.bearingText).toBe('W · 41 m');
    expect(guest.left).toBeLessThan(camp.left);
    expect(game.pings).toBeUndefined();
    expect(buildCanoeBuilderPanel(game, 0, 'camp', { ...DEFAULT_KEY_BINDINGS, map: ['KeyP'] }).camp!
      .rows.find((row) => row.station === 'bench')?.status).toBe('First Fire · E · 16 m · Map (P)');
  });

  it('omits unvisited sites and updates immediately when crew members pack their own gear', () => {
    const game = newGame(6, { crew: 2 });
    const item = { station: 'bench', position: { x: 0, z: 0 }, heading: 0 } as const;
    game.camp = [
      { ...item, owner: 0, islandId: 'home_knoll' },
      { ...item, owner: 1, islandId: 'birch_islet' },
    ];
    expect(mapCamps(game).map((camp) => camp.name)).toEqual(['First Fire']);
    game.discoveredIslands.push('birch_islet');
    expect(mapCamps(game)).toHaveLength(2);
    for (const [i, piece] of game.camp.entries()) {
      piece.position = null;
      piece.islandId = null;
      expect(mapCamps(game, 1)).toHaveLength(game.camp.length - i - 1);
    }
  });
});

