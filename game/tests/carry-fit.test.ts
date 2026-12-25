import { describe, expect, it } from 'vitest';
import { HULL_TIERS } from '../src/data/canoe.ts';
import { COUNTRY } from '../src/data/country.ts';
import { TUNING } from '../src/data/tuning.ts';
import { WalkPredictor } from '../src/net/walk.ts';
import { FIXED_STEP, NEUTRAL_INPUT, dispatch } from '../src/sim/index.ts';
import { stepPortage } from '../src/sim/portage.ts';
import { restCircles, restFrame, restStops } from '../src/sim/rest-stops.ts';
import { trailRows, trailSeed } from '../src/sim/trail-rows.ts';
import { groundHeight } from '../src/sim/world.ts';
import { newGame } from './support.ts';

const index = COUNTRY.links.findIndex(link => link.id === 'c-p1');
const link = COUNTRY.links[index];
if (link.kind !== 'portage') throw new Error('Expected the first carry');
const frame = restFrame(trailRows(link, trailSeed(link, index)), restStops[link.id]);
const along = Math.atan2(frame.acrossZ, frame.acrossX);
const intoRail = along - Math.PI / 2;
const props = restCircles().filter(c => Math.hypot(c.x - frame.x, c.z - frame.z) < 6);

/** Stage the lift relative to the rail. Measure the closest any carrier or point along the keel comes to a prop. */
function carry(crew: number, u: number, v: number, heading: number, tier = 0) {
  const game = newGame(7, { crew });
  const x = frame.x + u * frame.acrossZ + v * frame.acrossX;
  const z = frame.z - u * frame.acrossX + v * frame.acrossZ;
  const position = { x, z, y: groundHeight(x, z) };
  Object.assign(game.canoe, { position, heading, beached: true, hullTier: tier });
  for (const player of game.players) Object.assign(player, { mode: 'foot', seat: null, position: { ...position }, heading });
  for (const player of game.players) expect(dispatch(game, { type: 'portage_lift' }, player.id).ok).toBe(true);
  const player = game.players[0];
  const half = HULL_TIERS[tier].dimensions.length / 2;
  function walk(cameraYaw: number, steps: number) {
    const input = { ...NEUTRAL_INPUT, moveY: 1, cameraYaw };
    let hull = Infinity, crew = Infinity;
    for (let i = 0; i < steps; i++) {
      stepPortage(game, [{ player, input }], FIXED_STEP);
      const { position, heading } = game.canoe;
      for (const c of props) {
        for (const p of game.players) crew = Math.min(crew, Math.hypot(p.position.x - c.x, p.position.z - c.z) - c.radius);
        const dx = c.x - position.x, dz = c.z - position.z;
        const at = Math.max(-half, Math.min(half, dx * Math.sin(heading) - dz * Math.cos(heading)));
        hull = Math.min(hull, Math.hypot(dx - at * Math.sin(heading), dz + at * Math.cos(heading)) - c.radius);
      }
    }
    return { hull, crew };
  }
  return { game, walk, player };
}

describe('walking a canoe past a trail rest', () => {
  it('stops the bow before the leader walks into the crossbar and still lets them turn away', () => {
    const { walk, player } = carry(1, 0, 2, intoRail);
    expect(walk(intoRail, 100).hull).toBeGreaterThanOrEqual(0);
    const start = { ...player.position };
    expect(walk(along, 160).hull).toBeGreaterThanOrEqual(0);
    expect(Math.hypot(player.position.x - start.x, player.position.z - start.z)).toBeGreaterThan(4);
  });

  it('keeps the stern carrier clear on an about-face and lets the leader walk away', () => {
    const { walk, player } = carry(2, 1.5, 0, along);
    const pivot = walk(along + Math.PI * .99, 120);
    expect(pivot.crew).toBeGreaterThanOrEqual(TUNING.foot.bodyRadius);
    expect(pivot.hull).toBeGreaterThanOrEqual(0);
    const start = { ...player.position };
    expect(walk(along + Math.PI / 2, 120).hull).toBeGreaterThanOrEqual(0);
    expect(Math.hypot(player.position.x - start.x, player.position.z - start.z)).toBeGreaterThan(2);
  });

  it('predicts a blocked pivot from the leader even with the last canoe position held still', () => {
    const { game, player, walk } = carry(2, 1.5, 0, along);
    const guest = new WalkPredictor();
    const snapshot = structuredClone(game);
    const input = { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: along + Math.PI * .99 };
    for (let i = 0; i < 80; i++) guest.advance(FIXED_STEP, input, true, snapshot, player.id, 0);
    walk(input.cameraYaw, 80);
    expect(guest.shown?.position).toEqual(player.position);
    expect(guest.shown?.heading).toEqual(player.heading);
  });

  it('allows a lift with the stern across a rail to walk clear', () => {
    const away = intoRail + Math.PI;
    const { walk, player } = carry(1, 0, 0, away);
    const start = { ...player.position };
    walk(away, 60);
    expect(Math.hypot(player.position.x - start.x, player.position.z - start.z)).toBeGreaterThan(2);
    expect(walk(away, 1).hull).toBeGreaterThan(1);
  });

  it('fits the long canoe and four carriers along the open trail', () => {
    const { walk, player } = carry(4, -6, 0, along, 3);
    const start = { ...player.position };
    expect(walk(along, 260).hull).toBeGreaterThan(.5);
    expect(Math.hypot(player.position.x - start.x, player.position.z - start.z)).toBeGreaterThan(11);
  });
});
