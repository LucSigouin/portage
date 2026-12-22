import { describe, expect, it } from 'vitest';
import { Vector4 } from 'three';
import { TUNING } from '../src/data/index.ts';
import {
  BELL_HOURS, BELL_PIER, BELL_POST, TOLLS, TOLL_INTERVAL,
  bearingBetween, bodyBlocked, dispatch, groundHeight, hullGrounding, selectInteractable, terrainHeight,
} from '../src/sim/index.ts';
import { BELL_END, dockPoint, onGangway } from '../src/sim/dock.ts';
import { canWalk } from '../src/sim/foot.ts';
import { bellAt, bellRings } from '../src/look/bell.ts';
import { lowMistAt } from '../src/look/weather.ts';
import { floatCanoeAt, newGame, run } from './support.ts';

describe('Bell Dock from the water', () => {
  function comeIn(tier: number, across: number, along: number, target: number, crew = 1) {
    const s = newGame(3, { crew });
    const from = dockPoint(across, along), to = dockPoint(0, target);
    s.canoe.hullTier = tier;
    floatCanoeAt(s, from.x, from.z, bearingBetween(from.x, from.z, to.x, to.z));
    s.weather.windSpeed = s.weather.windTarget = 0;
    for (let i = 0; i < 150 && !s.canoe.beached; i++) run(s, { paddle: 1 }, .1);
    const { position, heading, lastBeached } = s.canoe;
    expect(s.canoe.beached).toBe(true);
    expect(lastBeached.islandId).toBe('steeple_rock');
    expect(terrainHeight(position.x, position.z)).toBeLessThan(-.6);
    expect(hullGrounding(position.x, position.z, heading, tier)).toBeLessThanOrEqual(0);
    return s;
  }

  it('stops before the piles and lets all four step off, board again and push off from either side', () => {
    for (const tier of [0, 1, 2, 3]) {
      for (const [x, z, end] of [[0, 54, 38], [12, 34, 34], [-12, 33, 33], [15, 46, 37], [-12, 43, 36]]) {
        const s = comeIn(tier, x, z, end, 4);
        const places = [];
        for (const p of s.players) {
          expect(selectInteractable(s, p.id)).toMatchObject({ command: { type: 'disembark' } });
          expect(dispatch(s, { type: 'disembark' }, p.id).ok).toBe(true);
          expect(p.islandId).toBe('steeple_rock');
          expect(onGangway(p.position.x, p.position.z)).toBe(true);
          expect(p.position.y).toBeCloseTo(.645, 2);
          for (const other of places) expect(Math.hypot(other.x - p.position.x, other.z - p.position.z)).toBeGreaterThan(.59);
          places.push(p.position);
        }
        run(s, {}, .25);
        for (const p of s.players) {
          expect(p.islandId).toBe('steeple_rock');
          expect(selectInteractable(s, p.id)).toMatchObject({ command: { type: 'board' } });
          expect(dispatch(s, { type: 'board' }, p.id).ok).toBe(true);
        }
        run(s, { paddle: -1 }, 3);
        expect(s.canoe.beached).toBe(false);
      }
    }
  });

  it('walks from the skiff to the post and round the corner to the cabin without touching the water', () => {
    const s = comeIn(0, 0, 52, 38);
    dispatch(s, { type: 'disembark' });
    const { position: p } = s.players[0];
    const corner = dockPoint(0, 0);
    const cameraYaw = bearingBetween(p.x, p.z, corner.x, corner.z);
    for (let i = 0; i < 145; i++) {
      run(s, { moveY: 1, cameraYaw }, .1);
      expect(p.y).toBeGreaterThan(.6);
      expect(p.y).toBe(groundHeight(p.x, p.z));
    }
    expect(Math.hypot(p.x - BELL_POST.x, p.z - BELL_POST.z)).toBeLessThan(3);
    let last = corner;
    for (let step = 1; step <= 108; step++) {
      const next = dockPoint(step * .04, 0);
      expect(bodyBlocked(next.x, next.z)).toBe(false);
      expect(canWalk(last.x, last.z, next.x, next.z)).toBe(true);
      last = next;
    }
    const edge = dockPoint(0, BELL_END + .31);
    expect(groundHeight(edge.x, edge.z)).toBeLessThan(-TUNING.foot.wadeDepth);
  });

  it('ties a carried canoe alongside the pier and leaves room to launch', () => {
    for (const [x, z] of [[0, 51], [11, 34], [-11, 34]]) {
      const s = comeIn(3, x, z, x === 0 ? 38 : z);
      for (const type of ['disembark', 'portage_lift', 'portage_set_down', 'board'] as const) {
        expect(dispatch(s, { type }).ok, type).toBe(true);
      }
      const { position: p, heading } = s.canoe;
      expect(hullGrounding(p.x, p.z, heading, 3)).toBeLessThan(0);
      run(s, { paddle: 1 }, 3);
      expect(s.canoe.beached).toBe(false);
    }
  });
});

describe('Wren’s seven tolls', () => {
  const [dawn, dusk] = BELL_HOURS.map(h => h * TUNING.time.hourSeconds);

  it('opens on the first toll, holds overnight and shuts after the morning tolls, even across sleep', () => {
    expect(bellAt(dusk - .01, false)).toMatchObject({ panes: 0, shutters: 0, porch: 0, swing: 0 });
    expect(bellAt(dusk + .45, false).shutters).toBeGreaterThan(.4);
    expect(bellAt(dusk + .45, false).shutters).toBeLessThan(.8);
    for (let i = 1; i <= TOLLS; i++) {
      expect(bellAt(dusk + i * TOLL_INTERVAL, false).panes).toBe(i);
      expect(bellAt(dawn + i * TOLL_INTERVAL, false).panes).toBe(TOLLS - i);
    }
    const next = TUNING.time.daySeconds;
    expect(bellAt(next + 40, false)).toMatchObject({ panes: TOLLS, shutters: 1, porch: 1, swing: 0 });
    expect(bellAt(next + dawn + 13, false)).toMatchObject({ panes: 0, shutters: 0, porch: 0, swing: 0 });
    expect(bellAt(dusk + .55, true).swing).toBe(0);
    expect(bellAt(dusk + .55, true).shutters).toBe(1);
  });

  it('starts a new ring at the striped post with each swing, exactly seven times', () => {
    for (const mark of [dawn, dusk]) {
      for (let beat = -1; beat <= TOLLS + 3; beat++) {
        const { since, swing } = bellAt(mark + beat * TOLL_INTERVAL + .3, false);
        const rings = [new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)];
        bellRings(since, rings);
        const start = beat >= 0 && beat < TOLLS;
        expect(swing > 0).toBe(start);
        expect(rings.some(r => r.w > 0 && r.z < 2)).toBe(start);
        for (const ring of rings.filter(r => r.w > 0)) {
          expect(ring.x).toBe(BELL_PIER.x);
          expect(ring.y).toBe(BELL_PIER.z);
        }
      }
    }
  });

  it('burns off the morning vapour and keeps the fog weather', () => {
    expect(lowMistAt(7, { rain: 0, veil: 0 })).toBeGreaterThan(.5);
    expect(lowMistAt(7, { rain: 1, veil: 0 })).toBe(0);
    expect(lowMistAt(10, { rain: 0, veil: 0 })).toBe(0);
    expect(lowMistAt(14, { rain: 0, veil: 1 })).toBe(1);
  });
});
