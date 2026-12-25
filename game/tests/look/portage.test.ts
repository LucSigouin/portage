/**
 * The portage as drawn (`look/portage.ts`, `look/portage-trails.ts`): the canoe carried over land, upside down on its
 * carriers' shoulders, and the ten trails worn into the ground.
 *
 * - The look reads who carries from `canoe.portagedBy`, leader first, and stands them bow to stern in that order (as
 *   the rules' `portageSlots` do), the leader at the bow, one alone at the yoke.
 * - For every one of the cast, every hull, one to four carriers, on the trail's own ground: the hull is over, no head
 *   or hat goes through its skin, each foot is on the ground, each hand is on a gunwale.
 * - What would hang through the carriers (a tall fitting, the kit, the bilge, the paddles left across the gunwales) is
 *   drawn only while the canoe is afloat or set down, and all of it is back once it is.
 * - Each trail is one mesh, inside the walkable band, lying on the drawn ground, dry, and drawn only near the eye.
 */
import { MAIN_CARRIES } from '../../src/data/falls.ts';
import { bypasses } from '../../src/data/river.ts';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, ATTACHMENT_IDS, HULL_TIERS } from '../../src/data/index.ts';
import { COUNTRY } from '../../src/data/country.ts';
import { createGame, groundHeight } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { COUNTRY_BOX, TRAIL_HALF_WIDTH } from '../../src/sim/country.ts';
import { trailDistance } from '../../src/sim/lakes.ts';
import { CanoeView } from '../../src/look/canoe.ts';
import { crewOf } from '../../src/look/crew.ts';
import { createCrew, makeHullShape } from '../../src/look/b2/canoe.js';
import { HEAD_HALF_WIDTH, HEAD_SPAN, PORTAGE_STATIONS, gripAhead, gripAt, gripsFor, headAbove, portageCrew, poseCarrier, shoulderHeight, stationsFor } from '../../src/look/portage.ts';
import { trailFloor } from '../../src/look/trail-floor.ts';
import { TRAIL_WANDER } from '../../src/look/portage-trails.ts';
import { buildGround, nearGroundAt } from '../../src/look/ground.ts';
import { FINE_GROUND } from '../../src/look/world/distance.ts';
import { alongTrail, carryAt } from '../../src/client/debug/portagestage.ts';
import { stageShot } from '../../src/client/debug/staging.ts';
import { CHARACTER_IDS, characterOf } from '../../src/data/cast.ts';
import { LINEUPS, castAs } from './cast-lineups.ts';
import { trianglesOf } from './canoe-geometry.ts';
import type { Triangles } from './canoe-geometry.ts';

const FRAME = 1 / 60;
const PORTAGES = [...COUNTRY.links.filter((link) => link.kind === 'portage'), ...MAIN_CARRIES, ...bypasses];

function run(view: CanoeView, state: GameState, seconds: number, start = 0): void {
  for (let time = start; time < start + seconds; time += FRAME) view.sync(state, crewOf(state), FRAME, time, true, false);
}

const setCrew = (state: GameState, ids: number[]): void => {
  (state.canoe as { portagedBy?: number[] }).portagedBy = ids;
};

/** The hull mesh of a tier as the view draws it. */
const hullOf = (view: CanoeView, tier: number): THREE.Object3D =>
  (view as unknown as { tiers: Map<number, { group: THREE.Group }> }).tiers.get(tier)!.group.children[0];

const tierParts = (view: CanoeView, tier: number): { kit: THREE.Mesh; bilge: THREE.Mesh } =>
  (view as unknown as { tiers: Map<number, { kit: THREE.Mesh; bilge: THREE.Mesh }> }).tiers.get(tier)!;

const holdersOf = (view: CanoeView): THREE.Object3D[] => (view as unknown as { attachments: THREE.Group }).attachments.children;

/** Every point a figure is drawn through, in the world. */
function pointsOf(root: THREE.Object3D): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  root.updateMatrixWorld(true);
  root.traverseVisible((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position');
    for (let index = 0; index < position.count; index += 1) points.push(new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld));
  });
  return points;
}

/** The lowest intersection of the inverted hull and a vertical line. The cells only discard triangles
 * whose box cannot contain the query. All heights still come from the exact triangle at each vertex. */
function undersideOf({ corners, boxes, count }: Triangles): (x: number, z: number) => number {
  const cell = (v: number) => Math.floor(v * 8);
  const cells = new Map<string, number[]>();
  for (let triangle = 0; triangle < count; triangle += 1) {
    const box = triangle * 6;
    for (let i = cell(boxes[box]); i <= cell(boxes[box + 3]); i++) {
      for (let j = cell(boxes[box + 2]); j <= cell(boxes[box + 5]); j++) {
        const key = `${i},${j}`;
        const bin = cells.get(key);
        if (bin) bin.push(triangle);
        else cells.set(key, [triangle]);
      }
    }
  }
  return (x, z) => {
    let lowest = Infinity;
    for (const triangle of cells.get(`${cell(x)},${cell(z)}`) ?? []) {
      const box = triangle * 6;
      if (x < boxes[box] || x > boxes[box + 3] || z < boxes[box + 2] || z > boxes[box + 5]) continue;
      const at = triangle * 9;
      const ax = corners[at], az = corners[at + 2], bx = corners[at + 3], bz = corners[at + 5];
      const cx = corners[at + 6], cz = corners[at + 8];
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(area) < 1e-12) continue;
      const u = ((bx - x) * (cz - z) - (cx - x) * (bz - z)) / area;
      const v = ((cx - x) * (az - z) - (ax - x) * (cz - z)) / area;
      const w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      lowest = Math.min(lowest, u * corners[at + 1] + v * corners[at + 4] + w * corners[at + 7]);
    }
    return lowest;
  };
}

/** A carry staged on the first portage trail, a share of the way along it. */
function staged(count: number, tier: number, lineup = LINEUPS[0], share = 0.45, link = PORTAGES[0]): { view: CanoeView; state: GameState } {
  const state = castAs(createGame(7, { crew: count }), lineup);
  state.canoe.hullTier = tier;
  state.canoe.attachments = [];
  carryAt(state, alongTrail(link.path, share));
  const view = new CanoeView();
  run(view, state, 0.25);
  return { view, state };
}

describe('who carries, and where they stand', () => {
  it.each(CHARACTER_IDS)('allows enough room for the %s’s full hat when leaning under the canoe', (id) => {
    const carrier = createCrew(undefined, id);
    poseCarrier(carrier, 0, 0, 0, (at, left, right) => {
      left.set(0.34, 1.55, at);
      right.set(-0.34, 1.55, at);
    }, 0.17, 0);
    carrier.root.updateMatrixWorld(true);
    const shoulder = shoulderHeight(id);
    // Only the torso carries the hat. The blanket roll, collar and straps sit below this cut.
    const hat = pointsOf(carrier.root.children[0]).filter(p => p.y > shoulder + 0.16);
    const bounds = new THREE.Box3().setFromPoints(hat);
    expect(bounds.max.y - shoulder).toBeCloseTo(headAbove(id), 2);
    expect(bounds.min.z).toBeGreaterThanOrEqual(HEAD_SPAN[id][0]);
    expect(bounds.max.z).toBeLessThanOrEqual(HEAD_SPAN[id][1]);
    expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThanOrEqual(HEAD_HALF_WIDTH[id]);
  });

  it('reads the carriers from the canoe, leader first, and none on a new game or when nobody holds it', () => {
    const state = createGame(7, { crew: 3 });
    expect(portageCrew(state)).toEqual([]);   // the rules' field is always there since map-s6: a new game carries nothing
    setCrew(state, []);
    expect(portageCrew(state)).toEqual([]);
    setCrew(state, [2, 0, 1]);
    expect(portageCrew(state)).toEqual([2, 0, 1]);
  });

  it('stands one alone at the yoke and more bow to stern in the order they took hold, the leader at the bow', () => {
    expect(PORTAGE_STATIONS[1]).toHaveLength(1);
    expect(Math.abs(PORTAGE_STATIONS[1][0])).toBeLessThan(0.08);
    for (let count = 2; count <= 4; count += 1) {
      const stations = PORTAGE_STATIONS[count];
      expect(stations).toHaveLength(count);
      // Bow to stern, as `portageSlots` in the rules lists them: the name over each head is on the right figure.
      for (let index = 1; index < count; index += 1) expect(stations[index], `${count} carry`).toBeLessThan(stations[index - 1]);
      // Inside the hull's ends, and the load shared fore and aft.
      expect(Math.max(...stations.map(Math.abs))).toBeLessThan(0.4);
      expect(stations[0] + stations[count - 1]).toBeCloseTo(0, 6);
    }
  });

  it('moves a carrier off the crew size\'s station only so far, keeps them bow to stern and a stride apart', () => {
    for (const [tier, { dimensions }] of HULL_TIERS.entries()) {
      const shape = makeHullShape(dimensions);
      for (const lineup of LINEUPS) {
        for (let count = 1; count <= 4; count += 1) {
          const characters = lineup.cast.slice(0, count);
          const stations = stationsFor(shape, tier, characters);
          expect(stations).toHaveLength(count);
          stations.forEach((along, index) => {
            if (index > 0) expect(stations[index - 1] - along).toBeGreaterThanOrEqual(0.55);
            // Never far from where the crew size wants them (a trapper's brim, the widest, moves furthest: off a seat or the thwart).
            expect(Math.abs(along - PORTAGE_STATIONS[count][index] * dimensions.length), `${lineup.name} ${count}: ${index}`).toBeLessThan(0.8);
          });
        }
      }
    }
  });
});

describe('?shot=portage', () => {
  it('stages the crew carrying the canoe on the first trail, on its band, each under the drawn hull', () => {
    // (The crew's size comes from the address, `&crew=`: here, the staging's own.)
    {
      const state = stageShot('portage', undefined, {}).state!;
      expect(portageCrew(state).length).toBeGreaterThan(0);
      expect(portageCrew(state)).toEqual(state.players.slice(0, 4).map((player) => player.id));
      expect(trailDistance(COUNTRY, state.canoe.position.x, state.canoe.position.z)).toBeLessThan(TRAIL_HALF_WIDTH);
      const view = new CanoeView();
      run(view, state, 0.1);
      const plan = view.carryPlan()!;
      for (const place of plan.carriers) {
        const player = state.players.find((candidate) => candidate.id === place.id)!;
        expect(Math.hypot(player.position.x - place.x, player.position.z - place.z)).toBeLessThan(0.01);
      }
    }
  });
});

describe('the canoe over the carriers', () => {
  // Every one of the cast in every place, every hull, one to four, at three points on the first trail.
  const cases = HULL_TIERS.flatMap((_, tier) => [1, 2, 3, 4].flatMap((count) => LINEUPS.slice(0, 4 + (count > 1 ? 4 : 0)).map((lineup, turn) => ({ tier, count, lineup, share: [0.2, 0.45, 0.7][turn % 3] }))));

  it.each(cases.map((entry) => [`tier ${entry.tier}, ${entry.count} carrying, ${entry.lineup.name}`, entry] as const))('%s: the hull over, heads inside it, feet on the ground, hands on the rails', (_, { tier, count, lineup, share }) => {
    const { view, state } = staged(count, tier, lineup, share);
    const plan = view.carryPlan()!;
    expect(plan).not.toBeNull();
    expect(plan.carriers.map((carrier) => carrier.id)).toEqual(state.players.map((player) => player.id));
    // Upside down: the hull's up points down, tipped no more than the carry allows.
    const group = view.group;
    group.updateMatrixWorld(true);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(group.matrixWorld);
    expect(up.y).toBeLessThan(-Math.cos(0.3) + 1e-6);
    const shape = makeHullShape(HULL_TIERS[tier].dimensions);
    const underside = undersideOf(trianglesOf(hullOf(view, tier)));
    const across = new THREE.Vector3(1, 0, 0).transformDirection(group.matrixWorld).setY(0).normalize();
    const reports = view.figures();
    for (const place of plan.carriers) {
      const player = state.players.find((candidate) => candidate.id === place.id)!;
      expect(reports.find((report) => report.id === place.id)!.carrying).toBe(true);
      const points = pointsOf(view.figureOf(place.id)!);
      // Feet on the trail: the lowest point of the figure is on the ground under it.
      const lowest = points.reduce((low, point) => Math.min(low, point.y), Infinity);
      expect(lowest - groundHeight(place.x, place.z), `feet of ${place.id}`).toBeGreaterThan(-0.03);
      expect(lowest - groundHeight(place.x, place.z), `feet of ${place.id}`).toBeLessThan(0.04);
      // The head and headgear: everything well above the shoulders, within a head's width of the station's line, and
      // not the hands (on the rails, which close in toward the ends).
      const grips = gripsFor(shape, tier, place.along, plan.carriers.length === 1).map((grip) => grip.clone().applyMatrix4(group.matrixWorld));
      const shoulder = place.y + shoulderHeight(characterOf(player));
      const width = Math.max(0.22, HEAD_HALF_WIDTH[characterOf(player)]);
      const head = points.filter((point) => point.y > shoulder + 0.08 && Math.abs((point.x - place.x) * across.x + (point.z - place.z) * across.z) <= width
        && grips.every((grip) => grip.distanceTo(point) > 0.13));
      expect(head.length, `head of ${place.id}`).toBeGreaterThan(20);
      let tightest = Infinity;
      for (const point of head) {
        const over = underside(point.x, point.z);
        if (!Number.isFinite(over)) throw new Error(`Head of ${place.id} outside the hull at ${point.x}, ${point.z}`);
        tightest = Math.min(tightest, over - point.y);
      }
      expect(tightest, `head of ${place.id} inside the hull`).toBeGreaterThan(0.005);
      // Hands on the gunwales: a mitt's middle on each rail, a little ahead of the station (back toward it where the
      // hull rides high over this one, so the arm reaches).
      const rig = (view as unknown as { members: Map<number, { figure: { paddler: { L: { mitt: THREE.Mesh }; R: { mitt: THREE.Mesh } } } }> }).members.get(place.id)!.figure.paddler;
      const toCanoe = group.matrixWorld.clone().invert();
      for (const mitt of [rig.L.mitt, rig.R.mitt]) {
        const inCanoe = mitt.getWorldPosition(new THREE.Vector3()).applyMatrix4(toCanoe);
        const at = -inCanoe.z;
        expect(at, `hand of ${place.id} along`).toBeGreaterThan(place.along - 0.07);
        expect(at, `hand of ${place.id} along`).toBeLessThan(gripAhead(place.along, plan.carriers.length === 1) + 0.01);
        const nearest = Math.min(...gripAt(shape, tier, at).map((rail) => rail.distanceTo(inCanoe)));
        expect(nearest, `hand of ${place.id} on the rail`).toBeLessThan(0.025);
      }
    }
  });

  it('takes the rail nearer the shoulder when the hull rides too high over a carrier for the arm to reach where it would', () => {
    const figure = createCrew(undefined, 'voyageur');
    // A rail 0.48 m over the shoulders, out at the sides: out of reach 0.3 m ahead, in reach nearer.
    const railAt = (at: number, left: THREE.Vector3, right: THREE.Vector3): void => {
      left.set(0.42, 1.7, at);
      right.set(-0.42, 1.7, at);
    };
    poseCarrier(figure, 0, 0, 0, railAt, 0.3, -0.06);
    const rig = figure.paddler as unknown as { L: { S: THREE.Vector3; H: THREE.Vector3 }; R: { S: THREE.Vector3; H: THREE.Vector3 } };
    for (const side of [rig.L, rig.R]) {
      expect(side.H.z).toBeLessThan(0.3);
      expect(side.H.z).toBeGreaterThanOrEqual(-0.06);
      // The hand is on its rail, not short of it.
      expect(Math.hypot(Math.abs(side.H.x) - 0.42, side.H.y - 1.7)).toBeLessThan(0.01);
    }
  });

  it('takes every carrier off the canoe\'s seats: no paddle in a hand or across the gunwales while it is over', () => {
    const { view } = staged(4, 1);
    for (const report of view.figures()) {
      expect(report.seat).toBeNull();
      expect(report.paddle).toBeNull();
    }
  });
});

describe('what is drawn on a carried hull', () => {
  const tier = HULL_TIERS.length - 1;

  function fitted(): { view: CanoeView; state: GameState } {
    const state = createGame(7, { crew: 2 });
    state.canoe.hullTier = tier;
    state.canoe.attachments = ATTACHMENT_IDS.filter((attachmentId) => ATTACHMENTS[attachmentId].minimumHullTier <= tier);
    const view = new CanoeView();
    run(view, state, 0.1);
    return { view, state };
  }

  it('unships whatever would hang through the carriers, keeps what lies in the hull, and brings it all back set down', () => {
    const { view, state } = fitted();
    const holders = holdersOf(view);
    expect(holders.length).toBe(state.canoe.attachments.length);
    expect(holders.every((holder) => holder.visible)).toBe(true);
    carryAt(state, alongTrail(PORTAGES[0].path, 0.45));
    run(view, state, 0.1, 1);
    const hidden = state.canoe.attachments.filter((_, index) => !holders[index].visible);
    // A mast, a sail, a canopy and the like go; some fittings stay.
    expect(hidden).toContain('mast_sail');
    expect(hidden.length).toBeLessThan(holders.length);
    // What stays drawn lies inside the hull's rails, not over the carriers' heads: in canoe space, no higher than the gunwale.
    const shape = makeHullShape(HULL_TIERS[tier].dimensions);
    const toCanoe = view.group.matrixWorld.clone().invert();
    for (const holder of holders.filter((candidate) => candidate.visible)) {
      for (const point of pointsOf(holder)) {
        point.applyMatrix4(toCanoe);
        expect(point.y, holder.name).toBeLessThan(shape.sheerAt(Math.max(-shape.HL, Math.min(shape.HL, point.z))) - HULL_TIERS[tier].dimensions.draft + 0.081);
      }
    }
    setCrew(state, []);
    state.canoe.beached = true;
    run(view, state, 0.1, 2);
    expect(view.carryPlan()).toBeNull();
    expect(holders.every((holder) => holder.visible)).toBe(true);
  });

  it('draws no kit and no bilge water in a hull carried over, and both again set down', () => {
    const state = createGame(7, { crew: 1 });
    state.canoe.hullTier = 0;
    state.canoe.waterLevel = 3;
    const view = new CanoeView();
    run(view, state, 0.1);
    const { kit, bilge } = tierParts(view, 0);
    expect(kit.visible).toBe(true);
    expect(bilge.visible).toBe(true);
    carryAt(state, alongTrail(PORTAGES[1].path, 0.5));
    state.canoe.waterLevel = 3;
    run(view, state, 0.1, 1);
    expect(kit.visible).toBe(false);
    expect(bilge.visible).toBe(false);
    setCrew(state, []);
    run(view, state, 0.1, 2);
    expect(kit.visible).toBe(true);
    expect(bilge.visible).toBe(true);
  });
});

describe('the portage trails', () => {
  const ground = buildGround();
  const trails = ground.trails();

  it('supports the crew and the yoke on the drawn surface of every portage', () => {
    const top = trailFloor(trails);
    const state = createGame(7, { crew: 2 });
    const view = new CanoeView();
    view.trailFloor = top;
    try {
      let lifted = 0;
      for (const link of PORTAGES) {
        let onTrail = 0;
        for (let i = 1; i <= 19; i++) {
          const spot = alongTrail(link.path, i / 20);
          if (nearGroundAt(spot.x, spot.z) < .4) continue;
          carryAt(state, spot);
          const original = { ...state.canoe.position };
          view.sync(state, crewOf(state), FRAME, i, true, true);
          expect(state.canoe.position).toEqual(original);
          const plan = view.carryPlan()!;
          expect(plan.carriers).toHaveLength(2);
          for (const { x, y, z } of plan.carriers) {
            const soil = nearGroundAt(x, z);
            if (soil < .25) continue;
            const floor = top(x, z, soil);
            expect(y, link.id).toBeCloseTo(floor, 5);
            if (floor > soil + .01) onTrail++;
          }
        }
        expect(onTrail, link.id).toBeGreaterThan(0);
        lifted += onTrail;
      }
      expect(lifted).toBeGreaterThan(100);
      expect(top(0, 0, 19)).toBe(19);
    } finally {
      view.dispose();
    }
  });

  it('draws each of the ten trails as one mesh, and none of them far from the eye', () => {
    expect(PORTAGES).toHaveLength(10);
    expect(trails).toHaveLength(PORTAGES.length);
    for (const mesh of trails) {
      expect(mesh.isMesh).toBe(true);
      expect(mesh.children).toHaveLength(0);
      expect(mesh.visible).toBe(false);
    }
    PORTAGES.forEach((link, index) => {
      const middle = alongTrail(link.path, 0.5);
      ground.update(middle);
      expect(trails[index].visible, link.id).toBe(true);
    });
    // Out past the fine range of every trail, none is drawn.
    const far = { x: COUNTRY_BOX.eastX + FINE_GROUND[1] * 2, z: COUNTRY_BOX.southZ + FINE_GROUND[1] * 2 };
    expect(PORTAGES.every((link) => link.path.every((point) => Math.hypot(point.x - far.x, point.z - far.z) > FINE_GROUND[1] + 50))).toBe(true);
    ground.update(far);
    expect(trails.filter((mesh) => mesh.visible)).toHaveLength(0);
  });

  it('keeps every trail inside its walkable band, lying on the drawn ground with no gaps, and dry', () => {
    const down = new THREE.Raycaster();
    const towards = new THREE.Vector3(0, -1, 0);
    trails.forEach((mesh, index) => {
      const link = PORTAGES[index];
      mesh.updateMatrixWorld(true);
      const position = mesh.geometry.getAttribute('position');
      for (let vertex = 0; vertex < position.count; vertex += 1) {
        expect(trailDistance(COUNTRY, position.getX(vertex), position.getZ(vertex)), link.id).toBeLessThan(TRAIL_HALF_WIDTH);
      }
      // Along its middle, every 0.9 m: the worn earth is there, a little over the ground, and the ground is above the water.
      const box = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute);
      const steps = Math.floor(link.path.slice(1).reduce((sum, point, at) => sum + Math.hypot(point.x - link.path[at].x, point.z - link.path[at].z), 0) / 0.9);
      let dry = 0;
      let covered = 0;
      for (let step = 1; step < steps; step += 1) {
        const middle = alongTrail(link.path, step / steps);
        const floor = nearGroundAt(middle.x, middle.z);
        if (floor <= 0.3) continue;
        dry += 1;
        // The trail wanders off the straight path: look for it across the band.
        const acrossX = Math.cos(middle.heading);
        const acrossZ = Math.sin(middle.heading);
        let found = false;
        for (let turn = 0; turn <= 2 * (TRAIL_WANDER + 0.7) / 0.1 && !found; turn += 1) {
          // From the path's line outward, each side in turn.
          const offset = (turn % 2 ? -1 : 1) * Math.ceil(turn / 2) * 0.1;
          const x = middle.x + acrossX * offset;
          const z = middle.z + acrossZ * offset;
          down.set(new THREE.Vector3(x, box.max.y + 1, z), towards);
          const hits = down.intersectObject(mesh, false);
          if (hits.length === 0) continue;
          // The worn earth lies a few centimetres over the ground (a stone, a root or the canoe rest may stand on it).
          const lifts = hits.map((hit) => hit.point.y - nearGroundAt(x, z));
          expect(lifts.some((lift) => lift > 0.004 && lift < 0.12), `${link.id} at ${step}: ${lifts.map((lift) => lift.toFixed(3))}`).toBe(true);
          found = true;
        }
        if (found) covered += 1;
      }
      expect(dry, link.id).toBeGreaterThan(10);
      // Every dry stretch of the path is worn (a step at a bend may fall past the curve's inside).
      expect(covered / dry, link.id).toBeGreaterThan(0.97);
      // And nothing of it is drawn out on the water.
      for (let vertex = 0; vertex < position.count; vertex += 23) {
        expect(nearGroundAt(position.getX(vertex), position.getZ(vertex)), link.id).toBeGreaterThan(-0.05);
      }
    });
  });
});
