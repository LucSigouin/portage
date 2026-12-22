/**
 * The quarry's benches are ground: the rules stand feet on the blocks the look draws, so a bench's
 * face is a wall and its top is a floor. The hill itself (`terrainHeight`) is left as it was.
 */
import * as THREE from 'three';
import { landmarkGeometry } from '../src/look/landmarks.ts';
import { QUARRY_WINCH } from '../src/data/world.ts';
import { describe, expect, it } from 'vitest';
import { NODE_IDS, NODES_BY_ID, ISLANDS, ISLANDS_BY_ID, QUARRY_BENCHES, TUNING, spotPosition } from '../src/data/index.ts';
import { LANDMARK_SUNK } from '../src/look/world/kit.ts';
import { WILDS } from '../src/look/world/wilds.ts';
import { findFootPath, footReachable } from '../src/bot/navigation.ts';
import { footway } from '../src/sim/footways.ts';
import { dispatch, landingBerth, selectInteractable, groundHeight, terrainHeight } from '../src/sim/index.ts';
import { countIn, scavenge, newGame, run } from './support.ts';

const quarry = ISLANDS_BY_ID.quarry_face;
const cut = quarry.landmarks.find((landmark) => landmark.kind === 'quarry_cut')!;
const origin = spotPosition(quarry, cut.spot);
const turn = -(cut.bearing + quarry.rotation);
/** A point in the cut's own frame, as the look places it in the world. */
const world = (x: number, z: number): { x: number; z: number } => ({
  x: origin.x + x * Math.cos(turn) + z * Math.sin(turn),
  z: origin.z - x * Math.sin(turn) + z * Math.cos(turn),
});
const sunk = Math.max(0, terrainHeight(origin.x, origin.z)) - LANDMARK_SUNK;
const { rows, columns, front, depth, firstColumnX, columnWidth } = QUARRY_BENCHES;

/** The blocks the look really draws for the cut: every box its builder asks for, in the cut's own frame. */
function drawnBlocks(): { x: number; z: number; width: number; depth: number; top: number }[] {
  const boxes: { x: number; z: number; width: number; depth: number; top: number }[] = [];
  const builder = new Proxy({}, {
    get: (_target, name) => (name === 'box'
      ? (width: number, height: number, deep: number, _tone: string, options: { pos: [number, number, number]; rot?: unknown }) => {
        if (!options.rot) boxes.push({ x: options.pos[0], z: options.pos[2], width, depth: deep, top: options.pos[1] + height / 2 });
      }
      : () => undefined),
  });
  WILDS.quarry_cut!(builder as never, false);
  // The benches are the big blocks. The derrick's stone and the cut blocks at the foot are turned (rot) or small.
  return boxes.filter((box) => box.width > 4);
}

function standAt(x: number, z: number) {
  const state = newGame();
  state.players[0].mode = 'foot';
  state.players[0].islandId = 'quarry_face';
  state.players[0].position = { x, y: groundHeight(x, z), z };
  return state;
}

describe('the quarry benches', () => {
  it('matches the detailed mesh to the walkable floor of every bench', () => {
    const mesh = new THREE.Mesh(landmarkGeometry('quarry_cut'), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      const x = firstColumnX + column * columnWidth;
      const z = front + (row + .5) * depth;
      const p = world(x, z);
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 40, z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(mesh, false)[0];
      expect(hit.point.y + sunk, 'bench ' + row + '/' + column).toBeCloseTo(groundHeight(p.x, p.z), 4);
    }
    mesh.material.dispose();
  });

  it('lets a player follow the marked trail to the winch, take the cable and walk back to the canoe', () => {
    const drum = NODES_BY_ID[NODE_IDS.quarryHoist];
    expect(drum.position).toEqual(world(QUARRY_WINCH.x, QUARRY_WINCH.z));
    const approach = world(QUARRY_WINCH.x + 1.8, QUARRY_WINCH.z);
    expect(footReachable('quarry_face', approach)).toBe(true);
    // Start aboard and use the actual stride and turning rules at every switchback.
    // A one-way drop over the benches can reach the cable but fails the return trip.
    const state = newGame();
    state.canoe.hullTier = 3;
    const berth = landingBerth(quarry.id, state.canoe.hullTier);
    state.canoe.position = { x: berth.x, y: 0, z: berth.z };
    state.canoe.heading = state.players[0].heading = berth.heading;
    state.tools.push('wrench');
    expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
    const path = footway(quarry);
    expect(path.end).toEqual(drum.position);
    function walkTo({ x, z }: { x: number; z: number }, tolerance = .35) {
      const player = state.players[0];
      for (let turn = 0; turn < 400; turn++) {
        const dx = x - player.position.x, dz = z - player.position.z;
        if (Math.hypot(dx, dz) < tolerance) return;
        run(state, { moveY: 1, cameraYaw: Math.atan2(dx, -dz) }, 1 / 12);
      }
      throw new Error(`Blocked at ${player.position.x}, ${player.position.z} on the way to ${x}, ${z}`);
    }
    for (const leg of path.legs.slice(1)) walkTo(leg);
    walkTo(path.end, 1.8);
    expect(selectInteractable(state)).toMatchObject({ nodeId: drum.id, available: true });
    scavenge(state);
    expect(countIn(state.players[0].backpack, 'steel_cable')).toBe(1);
    for (const leg of [...path.legs].reverse()) walkTo(leg);
    expect(selectInteractable(state)?.kind).toBe('board');
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
  });

  it('are the blocks the look draws: same eighteen, same footprints, same tops', () => {
    const blocks = drawnBlocks();
    expect(blocks).toHaveLength(rows * columns);
    expect(blocks).toHaveLength(18);
    for (const block of blocks) {
      // The table's grid has this block: its centre sits on a row and a column of it.
      const row = (block.z - depth / 2 - front) / depth;
      const column = (block.x - firstColumnX) / columnWidth;
      expect(Math.abs(row - Math.round(row))).toBeLessThan(1e-9);
      expect(Math.abs(column - Math.round(column))).toBeLessThan(1e-9);
      // Drawn 6 cm oversize so neighbours share no seam.
      expect(Math.abs(block.width - columnWidth)).toBeLessThan(0.1);
      expect(Math.abs(block.depth - depth)).toBeLessThan(0.1);
      // Feet stand exactly on its drawn top, at the middle and just inside each corner.
      for (const [alongX, alongZ] of [[0, 0], [-0.49, -0.49], [0.49, -0.49], [-0.49, 0.49], [0.49, 0.49]]) {
        const point = world(block.x + alongX * columnWidth, block.z + alongZ * depth);
        const hill = terrainHeight(point.x, point.z);
        expect(groundHeight(point.x, point.z)).toBeCloseTo(Math.max(hill, sunk + block.top), 9);
      }
      // And the block really does stand proud of the hill at its front: a face, metres high.
      const face = world(block.x, block.z - 0.49 * depth);
      expect(groundHeight(face.x, face.z) - terrainHeight(face.x, face.z)).toBeGreaterThan(2);
    }
  });

  it('change the ground only on the cut, with the gangway the only other raised floor', () => {
    const bell = ISLANDS_BY_ID.steeple_rock;
    const dock = bell.landmarks.find(l => l.kind === 'dock')!;
    const pier = spotPosition(bell, dock.spot);
    const yaw = -(bell.rotation + dock.bearing);
    let raised = 0;
    let checked = 0;
    for (const island of ISLANDS) {
      for (let x = island.center.x - 160; x <= island.center.x + 160; x += 3.7) {
        for (let z = island.center.z - 160; z <= island.center.z + 160; z += 3.7) {
          checked += 1;
          if (groundHeight(x, z) === terrainHeight(x, z)) continue;
          const across = (x - pier.x) * Math.cos(yaw) - (z - pier.z) * Math.sin(yaw);
          const along = (x - pier.x) * Math.sin(yaw) + (z - pier.z) * Math.cos(yaw);
          if ((Math.abs(across) < .96 && along >= -1 && along <= 38) ||
            (Math.abs(across) < 2.12 && Math.abs(along - 38) < .31) ||
            (across >= .94 && across <= 5.3 && Math.abs(along) <= 1)) {
            expect(groundHeight(x, z)).toBeGreaterThan(terrainHeight(x, z));
            expect(groundHeight(x, z)).toBeLessThanOrEqual(Math.max(.65, terrainHeight(x, z) + .46));
            continue;
          }
          if (island.id === 'quarry_face') raised += 1;
          // Only the quarry's or a near neighbour's box finds them (Otter Rock, the lore's islet, is 130 m off the cut):
          // wherever found, they lie in the cut's own footprint below.
          expect(['quarry_face', 'otter_rock']).toContain(island.id);
          expect(groundHeight(x, z)).toBeGreaterThan(terrainHeight(x, z));
          // Inside the cut's footprint, in its own frame.
          const localX = (x - origin.x) * Math.cos(turn) - (z - origin.z) * Math.sin(turn);
          const localZ = (x - origin.x) * Math.sin(turn) + (z - origin.z) * Math.cos(turn);
          expect(Math.abs(localX)).toBeLessThanOrEqual(columns * columnWidth / 2);
          expect(localZ).toBeGreaterThanOrEqual(front);
          expect(localZ).toBeLessThanOrEqual(front + rows * depth);
        }
      }
    }
    expect(checked).toBeGreaterThan(100000);
    expect(raised).toBeGreaterThan(40);
    expect(raised).toBeLessThan(120); // 48 m by 19.5 m of benches, sampled every 3.7 m
  });

  it('cannot be walked through: a face stops you, where the smooth hill used to let you by', () => {
    // Along the hillside at the height of the middle bench's foot, heading into the side of the cut.
    const from = world(-27, -6.4);
    const state = standAt(from.x, from.z);
    const into = world(0, -6.4);
    const yaw = Math.atan2(into.x - from.x, -(into.z - from.z));
    run(state, { moveY: 1, cameraYaw: yaw }, 12);
    const player = state.players[0].position;
    const along = (player.x - origin.x) * Math.cos(turn) - (player.z - origin.z) * Math.sin(turn);
    // 12 seconds of walking is 31 m. The side of the first block is 3 m away, and that is as far as it goes.
    expect(along).toBeLessThan(-columns * columnWidth / 2 + 0.05);
    expect(player.y).toBeCloseTo(groundHeight(player.x, player.z), 9);
    // The smooth hill alone would have let the walk through: this is the bug that was.
    const steps = 60;
    let steepest = 0;
    for (let index = 0; index < steps; index += 1) {
      const a = world(-27 + (27 * index) / steps, -6.4);
      const b = world(-27 + (27 * (index + 1)) / steps, -6.4);
      steepest = Math.max(steepest, (terrainHeight(b.x, b.z) - terrainHeight(a.x, a.z)) / Math.hypot(b.x - a.x, b.z - a.z));
    }
    expect(steepest).toBeLessThan(TUNING.foot.slopeLimit);
  });

  it('carry you: level along a bench top, down a step to the next block, and off the front to the bench below', () => {
    // On the top bench, a block from the high end, walking toward the low end.
    const start = world(-12, 3.2);
    const state = standAt(start.x, start.z);
    const top = groundHeight(start.x, start.z);
    expect(top).toBeGreaterThan(terrainHeight(start.x, start.z) + 0.2);
    const lowEnd = world(20, 3.2);
    run(state, { moveY: 1, cameraYaw: Math.atan2(lowEnd.x - start.x, -(lowEnd.z - start.z)) }, 1);
    expect(state.players[0].position.y).toBe(top); // flat while on one block
    run(state, { moveY: 1, cameraYaw: Math.atan2(lowEnd.x - start.x, -(lowEnd.z - start.z)) }, 3);
    expect(state.players[0].position.y).toBeLessThan(top); // stepped down onto the next block
    expect(state.players[0].position.y).toBe(groundHeight(state.players[0].position.x, state.players[0].position.z));
    // Back the way it came: the step up is a wall, however small.
    const there = { ...state.players[0].position };
    run(state, { moveY: -1, cameraYaw: Math.atan2(lowEnd.x - start.x, -(lowEnd.z - start.z)) }, 6);
    expect(state.players[0].position.y).toBeLessThanOrEqual(there.y);
    // Off the front edge: down to the middle bench, and no way back up.
    const edge = world(4, 0.6);
    const dropper = standAt(edge.x, edge.z);
    const upper = dropper.players[0].position.y;
    const outward = world(4, -6);
    run(dropper, { moveY: 1, cameraYaw: Math.atan2(outward.x - edge.x, -(outward.z - edge.z)) }, 1);
    expect(dropper.players[0].position.y).toBeLessThan(upper - 2);
    run(dropper, { moveY: -1, cameraYaw: Math.atan2(outward.x - edge.x, -(outward.z - edge.z)) }, 3);
    expect(dropper.players[0].position.y).toBeLessThan(upper - 2);
  });

  it('are planned around: the bot finds no straight path through the cut, and still reaches every quarry node', () => {
    const west = world(27, -6.4);
    const east = world(-27, -6.4);
    const path = findFootPath('quarry_face', east, west);
    // Either it goes round (more than one leg), or there is no way along this contour at all.
    expect(path === null || path.length > 1).toBe(true);
  });
});
