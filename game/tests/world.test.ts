import { describe, expect, it } from 'vitest';
import {
  ISLANDS, ISLANDS_BY_ID, NODES, NODE_IDS, NODES_BY_ID, NPCS, NPC_IDS, REGIONS, TUNING, WAVE_TABLE, spotPosition,
} from '../src/data/index.ts';
import { findFootPath, walkGoal } from '../src/bot/navigation.ts';
import {
  baseRoughnessAt, currentAt, hullGrounding, islandAt, islandLanding, landingBerth, regionAt, terrainHeight,
  waterRoughnessAt, waveGradient, waveHeight, waveNormal,
} from '../src/sim/index.ts';
import { COUNTRY_BOX, bushDepth, walkable } from '../src/sim/country.ts';
import { WALK_EDGE_MARGIN, canWalk, pastWalkEdge } from '../src/sim/foot.ts';
import { crossing } from './country-support.ts';
import { newGame, run, teleport } from './support.ts';

/**
 * Re-pinned 2026-11-15 to the lake country (layout C, the braid). The old valley was four bands of z between two
 * walls, with a seabed 6 m down; the lake country is a mainland with a chain of lakes, each lake a region. Every
 * check below that named a point of the valley (0, 1150 and the like), a band's edge or a wall now names the lake
 * country's own: a place's landing water, the country's box, a grid of its water. What each check holds is unchanged
 * unless its comment says why.
 */
/** Every point of water on a 10 m grid of the whole country. */
function waterGrid(): { x: number; z: number }[] {
  const points: { x: number; z: number }[] = [];
  for (let x = COUNTRY_BOX.westX; x <= COUNTRY_BOX.eastX; x += 10) {
    for (let z = COUNTRY_BOX.northZ; z <= COUNTRY_BOX.southZ; z += 10) if (terrainHeight(x, z) < 0) points.push({ x, z });
  }
  return points;
}
const landingWater = (islandId: Parameters<typeof islandLanding>[0]): { x: number; z: number } => islandLanding(islandId).approach;

describe('water surface', () => {
  it('is exactly the documented sum over the exported wave table', () => {
    // The formula a GLSL shader would run, written out independently.
    const shader = (x: number, z: number, time: number, roughness: number): number => {
      let sum = 0;
      for (const wave of WAVE_TABLE) {
        sum += wave.amplitude * Math.sin(wave.wavenumber * (wave.directionX * x + wave.directionZ * z)
          - wave.angularFrequency * time + wave.phase);
      }
      return roughness * sum;
    };
    for (const [x, z, time, roughness] of [[0, 0, 0, 1], [123.4, -567.8, 91.2, 2], [-900, 1200, 5000.5, 3.4]]) {
      expect(waveHeight(x, z, time, roughness)).toBe(shader(x, z, time, roughness));
    }
  });

  it('is built from a few unit-direction waves with deep-water speeds', () => {
    expect(WAVE_TABLE.length).toBeGreaterThanOrEqual(3);
    expect(WAVE_TABLE.length).toBeLessThanOrEqual(6);
    for (const wave of WAVE_TABLE) {
      expect(Math.hypot(wave.directionX, wave.directionZ)).toBeCloseTo(1, 12);
      expect(wave.angularFrequency).toBeCloseTo(Math.sqrt(9.81 * wave.wavenumber), 12);
    }
  });

  it('scales with roughness and is flat at roughness 0', () => {
    expect(waveHeight(40, 70, 12, 0)).toBe(0);
    expect(waveHeight(40, 70, 12, 3)).toBeCloseTo(3 * waveHeight(40, 70, 12, 1), 12);
    const peak = WAVE_TABLE.reduce((sum, wave) => sum + wave.amplitude, 0);
    for (let sample = 0; sample < 200; sample += 1) {
      expect(Math.abs(waveHeight(sample * 3.7, sample * -1.9, sample * 0.61, 3))).toBeLessThanOrEqual(3 * peak + 1e-9);
    }
  });

  it('has a normal that matches the slope of the height', () => {
    const [x, z, time, roughness] = [31.5, -12.25, 44.4, 2.5];
    const epsilon = 1e-4;
    const slopeX = (waveHeight(x + epsilon, z, time, roughness) - waveHeight(x - epsilon, z, time, roughness)) / (2 * epsilon);
    const slopeZ = (waveHeight(x, z + epsilon, time, roughness) - waveHeight(x, z - epsilon, time, roughness)) / (2 * epsilon);
    const gradient = waveGradient(x, z, time, roughness);
    expect(gradient.x).toBeCloseTo(slopeX, 6);
    expect(gradient.z).toBeCloseTo(slopeZ, 6);
    const normal = waveNormal(x, z, time, roughness);
    expect(Math.hypot(normal.x, normal.y, normal.z)).toBeCloseTo(1, 12);
    expect(normal.y).toBeGreaterThan(0.9);
    expect(normal.x / normal.y).toBeCloseTo(-slopeX, 6);
    expect(normal.z / normal.y).toBeCloseTo(-slopeZ, 6);
  });
});

describe('regions', () => {
  it('are the four bands of the brief with roughness 1, 2, 3, 3', () => {
    expect(REGIONS.map((region) => [region.id, region.roughness])).toEqual([
      ['shallows', 1], ['reach', 2], ['narrows', 3], ['fog', 3],
    ]);
    expect(REGIONS.filter((region) => region.fogWall).map((region) => region.id)).toEqual(['fog']);
    // South to north up the chain: the water off the first camp, Steeple Rock, the dam and the Beacon.
    const chain = (['home_knoll', 'steeple_rock', 'dam_crest', 'the_beacon'] as const).map(landingWater);
    expect(chain.map((water) => regionAt(water.x, water.z).id)).toEqual(['shallows', 'reach', 'narrows', 'fog']);
    for (let index = 1; index < chain.length; index += 1) expect(chain[index].z).toBeLessThan(chain[index - 1].z - 100);
  });

  it('puts every island in the region the table says, apart from the bridge that spans two', () => {
    for (const island of ISLANDS) {
      if (island.id === 'truss_bridge') continue;
      expect(regionAt(island.center.x, island.center.z).id, island.id).toBe(island.regionId);
      const landing = islandLanding(island.id);
      expect(regionAt(landing.approach.x, landing.approach.z).id, `${island.id} landing`).toBe(island.regionId);
    }
  });

  it('ramps roughness up along a narrows and nowhere else: a lake is one roughness, its own', () => {
    // A band's edge at one z is gone: a region is a lake, and the ramp lies along the narrows between two lakes.
    // The water at every landing is its lake's own roughness, exactly.
    for (const island of ISLANDS) {
      const water = landingWater(island.id);
      expect(baseRoughnessAt(water.x, water.z), island.id).toBe(regionAt(water.x, water.z).roughness);
    }
    // Never above the rougher region, never below the calmer one, on all the water there is.
    const grid = waterGrid();
    expect(grid.length).toBeGreaterThan(13000);
    let ramping = 0;
    for (const point of grid) {
      const roughness = baseRoughnessAt(point.x, point.z);
      expect(roughness).toBeGreaterThanOrEqual(1);
      expect(roughness).toBeLessThanOrEqual(3);
      if (roughness !== Math.round(roughness)) ramping += 1;
    }
    // There is a ramp, and it is a small part of the water: 211 of 13 471 grid points when this was written.
    expect(ramping).toBeGreaterThan(100);
    expect(ramping / grid.length).toBeLessThan(0.03);
  });

  it('adds the storm level to roughness everywhere', () => {
    const calm = landingWater('home_knoll');
    const chop = landingWater('steeple_rock');
    expect(waterRoughnessAt(calm.x, calm.z, 0)).toBe(1);
    expect(waterRoughnessAt(calm.x, calm.z, 1)).toBe(2);
    expect(waterRoughnessAt(chop.x, chop.z, 0.5)).toBe(2.5);
  });

  it('runs a current only in the Narrows', () => {
    const speedAt = (point: { x: number; z: number }): number => Math.hypot(currentAt(point.x, point.z).x, currentAt(point.x, point.z).z);
    // Still water off every landing outside the Narrows; the full 0.6 m a second off the three in it, running south.
    // A side lake runs none, a dead end (the side lakes, wave 7): Plane Bay on Fishhook is fast water with no pull.
    for (const island of ISLANDS) {
      const water = landingWater(island.id);
      if (island.regionId === 'narrows' && island.id !== 'plane_bay') {
        expect(currentAt(water.x, water.z).z, island.id).toBeCloseTo(0.6, 6);
        expect(currentAt(water.x, water.z).x, island.id).toBe(0);
      } else expect(currentAt(water.x, water.z), island.id).toEqual({ x: 0, z: 0 });
    }
    // On all the water: never faster than the Narrows' own, and outside the Narrows only where it fades out along a
    // narrows into the next lake (22 of 13 471 grid points when this was written), slower than the full current.
    let outside = 0;
    for (const point of waterGrid()) {
      const speed = speedAt(point);
      expect(speed).toBeLessThanOrEqual(0.6 + 1e-6);
      if (speed > 0 && regionAt(point.x, point.z).id !== 'narrows') {
        expect(speed).toBeLessThan(0.6);
        outside += 1;
      }
    }
    expect(outside).toBeLessThan(40);
  });

  // The check above counts moving water outside the Narrows and never looks at the Narrows' own side of a door, so a
  // current that ran at full speed to the last metre of a narrows passed it (builder 3e's break H, seen green). This
  // one walks the middle of each way in or out of the Narrows, from its door into the Narrows: next to nothing at the
  // door, part of the way at 30 m, whole at 120 m, and never slower farther in. Measured when written, from the Reach:
  // 0.012 at 2 m, 0.236 at 30 m, 0.599 at 80 m; toward the Fog: 0.001, 0.152, 0.594.
  it('fades the current out along a narrows on the Narrows\' own side: still at the door, whole 120 m in', () => {
    const ways: [string, ReturnType<typeof crossing>, 1 | -1][] = [
      ['from the Reach', crossing('reach', 'narrows'), 1], // into the Narrows is past the door
      ['toward the Fog', crossing('narrows', 'fog'), -1], // the Narrows lies back from the door
    ];
    for (const [name, way, side] of ways) {
      const speedIn = (metres: number): number => {
        const x = way.door.x + way.inX * metres * side;
        const z = way.door.z + way.inZ * metres * side;
        expect(regionAt(x, z).id, `${name}, ${metres} m in`).toBe('narrows');
        return Math.hypot(currentAt(x, z).x, currentAt(x, z).z);
      };
      expect(speedIn(2), `${name}, at the door`).toBeLessThan(0.05);
      expect(speedIn(30), `${name}, 30 m in`).toBeGreaterThan(0.05);
      expect(speedIn(30), `${name}, 30 m in`).toBeLessThan(0.4);
      expect(speedIn(120), `${name}, 120 m in`).toBeGreaterThan(0.59);
      // By a millimetre a second: once whole, the lattice's blend between nodes wobbles in the fifth place (0.59998 after 0.60000).
      for (let metres = 10; metres <= 120; metres += 10) {
        expect(speedIn(metres), `${name}, ${metres} m in against ${metres - 10}`).toBeGreaterThanOrEqual(speedIn(metres - 10 || 2) - 0.001);
      }
    }
  });
});

describe('terrain', () => {
  it('stands every place above the water, the tall three at their full rise, and floors the lakes at 4.5 m', () => {
    for (const island of ISLANDS) {
      const middle = terrainHeight(island.center.x, island.center.z);
      // A tall place is a rise built onto the country (the quarry, the ridge, the Beacon): whole at its middle, as
      // every island was. A low place stands on the country's own ground and adds nothing to it, so its middle is
      // as high as the land there is, not its old island's peak: dry by a metre and a half (1.6 to 8.0 m measured;
      // `tests/seats.test.ts` holds each plan whole on dry ground).
      if (island.peakHeight >= 20) expect(middle, island.id).toBeGreaterThan(island.peakHeight * 0.9);
      // Whistle Rock is a bare islet whose top is 1.51 m: its plan's middle stands 1.50 m up, on the red canoe's pad.
      else expect(middle, island.id).toBeGreaterThan(island.id === 'whistle_rock' ? 1.4 : 1.5);
    }
    // The valley's flat seabed 6 m down is gone: a lake deepens from its shores to 4.5 m and no further.
    const depths = waterGrid().map((point) => terrainHeight(point.x, point.z));
    expect(Math.min(...depths)).toBe(-4.5);
    expect(depths.filter((depth) => depth === -4.5).length).toBeGreaterThan(depths.length / 4);
  });

  it('has twenty-five places, none overlapping, all inside the country', () => {
    // Fifteen until the lore's places (`scratch/portage/map/lore/BUILD.md`, section 1), twenty with them, twenty-five
    // since the side lakes (wave 7).
    expect(ISLANDS).toHaveLength(25);
    for (const island of ISLANDS) {
      const reach = Math.max(island.radiusX, island.radiusZ);
      expect(island.center.x - reach, island.id).toBeGreaterThan(COUNTRY_BOX.westX);
      expect(island.center.x + reach, island.id).toBeLessThan(COUNTRY_BOX.eastX);
      expect(island.center.z - reach, island.id).toBeGreaterThan(COUNTRY_BOX.northZ);
      expect(island.center.z + reach, island.id).toBeLessThan(COUNTRY_BOX.southZ);
      for (const other of ISLANDS) {
        if (other === island) continue;
        // Two places on one mainland need no water between them (two islands had seabed there). What keeps them
        // apart is ground: more than 80 m of it between the widest circles round their plans (86.7 m at the
        // nearest pair, the Boathouse and Heron Marsh).
        const between = Math.hypot(island.center.x - other.center.x, island.center.z - other.center.z) - reach - Math.max(other.radiusX, other.radiusZ);
        expect(between, `${island.id} / ${other.id}`).toBeGreaterThan(80);
      }
    }
  });

  it('closes the lakes with land: no water runs off the edge of the country', () => {
    // The valley's two walls are gone, and nothing stands in for "too steep to climb": the mainland is walked, and
    // what holds a walker to shores, camps and trails is the bush of stage 4. What is left of this check is that the
    // water is shut in: all round the country's box the ground is dry and high (8.5 m at its lowest).
    for (let share = 0; share <= 1; share += 0.002) {
      const x = COUNTRY_BOX.westX + (COUNTRY_BOX.eastX - COUNTRY_BOX.westX) * share;
      const z = COUNTRY_BOX.northZ + (COUNTRY_BOX.southZ - COUNTRY_BOX.northZ) * share;
      for (const [edgeX, edgeZ] of [[x, COUNTRY_BOX.northZ], [x, COUNTRY_BOX.southZ], [COUNTRY_BOX.westX, z], [COUNTRY_BOX.eastX, z]]) {
        expect(terrainHeight(edgeX, edgeZ), `${edgeX.toFixed(0)}, ${edgeZ.toFixed(0)}`).toBeGreaterThan(5);
      }
    }
  });

  it('a walker cannot leave the box: the bush stands before the line, nobody gets past either, and anyone past it walks back in', () => {
    const edge = {
      westX: COUNTRY_BOX.westX + WALK_EDGE_MARGIN, eastX: COUNTRY_BOX.eastX - WALK_EDGE_MARGIN,
      northZ: COUNTRY_BOX.northZ + WALK_EDGE_MARGIN, southZ: COUNTRY_BOX.southZ - WALK_EDGE_MARGIN,
    };
    // Every place's own ground lies inside the line: the line takes nothing of the game away.
    for (const island of ISLANDS) {
      const reach = Math.max(island.radiusX, island.radiusZ);
      expect(pastWalkEdge(island.center.x - reach, island.center.z - reach), island.id).toBe(0);
      expect(pastWalkEdge(island.center.x + reach, island.center.z + reach), island.id).toBe(0);
    }
    // Camera yaw 0 looks north: moveY 1 walks north (-z), moveX 1 walks east (+x).
    const sides = [
      { name: 'north', out: { moveY: 1 }, along: { moveX: 1, moveY: 1 }, at: (share: number) => ({ x: edge.westX + (edge.eastX - edge.westX) * share, z: edge.northZ + 4 }) },
      { name: 'south', out: { moveY: -1 }, along: { moveX: 1, moveY: -1 }, at: (share: number) => ({ x: edge.westX + (edge.eastX - edge.westX) * share, z: edge.southZ - 4 }) },
      { name: 'west', out: { moveX: -1 }, along: { moveX: -1, moveY: 1 }, at: (share: number) => ({ x: edge.westX + 4, z: edge.northZ + (edge.southZ - edge.northZ) * share }) },
      { name: 'east', out: { moveX: 1 }, along: { moveX: 1, moveY: 1 }, at: (share: number) => ({ x: edge.eastX - 4, z: edge.northZ + (edge.southZ - edge.northZ) * share }) },
    ] as const;
        // Re-pinned for the thick bush (stage 4, 2026-11-15). Every drop here, 4 m inside the line, is in the bush (asked
    // below): the shores lie hundreds of metres in. Before the bush, at least 5 of 10 a side reached the line and 3
    // slid along it. Now nobody walks there from a shore: the line is a backstop behind the bush, and someone put in
    // the bush may only take steps that shorten their walk out (`bushDepth`), so pushed at the line they creep along
    // it or stand. The two counts are no longer asked. What is: nobody ends past the line, nobody's walk out of the
    // bush grows, and the slide along a wall is the bush's own (`tests/bush.test.ts`, "turned along it").
    for (const side of sides) {
      for (let share = 0.05; share < 1; share += 0.1) {
        const from = side.at(share);
        const label = `${side.name} at ${share.toFixed(2)}`;
        expect(walkable(from.x, from.z), label).toBe(false);
        const walker = newGame();
        teleport(walker, 'home_knoll', from.x, from.z);
        const player = walker.players[0];
        const began = bushDepth(player.position.x, player.position.z);
        // Straight out for 12 s, running, then at a slant into the line for 6 s.
        run(walker, { ...side.out, run: true, cameraYaw: 0 }, 12);
        expect(pastWalkEdge(player.position.x, player.position.z), label).toBe(0);
        expect(bushDepth(player.position.x, player.position.z), label).toBeLessThanOrEqual(began + 1e-6);
        run(walker, { ...side.along, cameraYaw: 0 }, 6);
        expect(pastWalkEdge(player.position.x, player.position.z), `${label}, along`).toBe(0);
        expect(bushDepth(player.position.x, player.position.z), `${label}, along`).toBeLessThanOrEqual(began + 1e-6);
      }
    }
    // Someone put past the line (no rule does it) is not held there: a step back toward it is allowed, a step on is not.
    expect(canWalk(edge.eastX + 30, 0, edge.eastX + 29.9, 0)).toBe(true);
    expect(canWalk(edge.eastX + 30, 0, edge.eastX + 30.1, 0)).toBe(false);
    expect(canWalk(edge.eastX + 30, 0, edge.eastX + 30, 0.1)).toBe(false);
    // The canoe needs no line: no water comes near the box (the lake data keeps 60 m of land round it, checked on
    // the baked grid by `tests/lakes.test.ts`, and the test above holds the box's own edge dry and high).
  });

  it('gives every island a landing: shore at the waterline, deep water off it, a free berth', () => {
    for (const island of ISLANDS) {
      const landing = islandLanding(island.id);
      expect(Math.abs(terrainHeight(landing.shore.x, landing.shore.z)), island.id).toBeLessThan(0.05);
      // An island's side fell to a 6 m seabed and its landing water was 3 m deep. A lake's landing water lies on a
      // shelving shore: 0.65 m (the quarry) to 1.83 m. What "deep water off it" is for is a hull afloat, so that is
      // held: the smallest and the largest hull float at the landing's water, bow to the shore.
      expect(terrainHeight(landing.approach.x, landing.approach.z), island.id).toBeLessThan(-0.6);
      for (const tier of [0, 3]) {
        const berth = landingBerth(island.id, tier);
        expect(hullGrounding(landing.approach.x, landing.approach.z, berth.heading, tier), `${island.id} afloat at its landing water`).toBeLessThanOrEqual(0);
        expect(hullGrounding(berth.x, berth.z, berth.heading, tier), island.id).toBeLessThanOrEqual(0);
        expect(Math.hypot(berth.x - landing.shore.x, berth.z - landing.shore.z), island.id).toBeLessThan(25);
      }
    }
  });
});

describe('node placement', () => {
  const footNodes = NODES.filter((node) => node.reach === 'foot');

  it('puts every foot node on dry ground and every buoy in open water', () => {
    for (const node of footNodes) {
      expect(terrainHeight(node.position.x, node.position.z), node.id).toBeGreaterThan(0.2);
      expect(islandAt(node.position.x, node.position.z), node.id).toBe(node.islandId);
    }
    const buoys = NODES.filter((node) => node.reach === 'canoe');
    expect(buoys).toHaveLength(4);
    for (const buoy of buoys) expect(terrainHeight(buoy.position.x, buoy.position.z), buoy.id).toBeLessThan(-3);
  });

  it('keeps nodes far enough apart to tell which one you mean', () => {
    for (const island of ISLANDS) {
      const nodes = footNodes.filter((node) => node.islandId === island.id);
      for (let first = 0; first < nodes.length; first += 1) {
        for (let second = first + 1; second < nodes.length; second += 1) {
          const gap = Math.hypot(nodes[first].position.x - nodes[second].position.x, nodes[first].position.z - nodes[second].position.z);
          expect(gap, `${nodes[first].id} / ${nodes[second].id}`).toBeGreaterThan(3);
        }
      }
    }
  });

  it('lets you walk from the landing to every node, camp and survivor', () => {
    for (const island of ISLANDS) {
      const shore = islandLanding(island.id).shore;
      const targets = footNodes.filter((node) => node.islandId === island.id).map((node) => ({ label: node.id, ...node.position }));
      if (island.camp) targets.push({ label: `${island.id} camp`, ...spotPosition(island, island.camp.spot) });
      for (const npcId of NPC_IDS) {
        if (NPCS[npcId].islandId === island.id) targets.push({ label: npcId, ...spotPosition(island, NPCS[npcId].spot) });
      }
      for (const target of targets) {
        // Where the rules let you stand to use it: the fire and the landmarks are solid (Luc's list, line 1).
        expect(findFootPath(island.id, shore, walkGoal(target, TUNING.foot.nodeRange).target), target.label).not.toBeNull();
      }
    }
  });

  it('lands the Truss Bridge in the Reach, signal hut and all', () => {
    const landing = islandLanding('truss_bridge');
    expect(regionAt(landing.approach.x, landing.approach.z).id).toBe('reach');
    expect(baseRoughnessAt(landing.approach.x, landing.approach.z)).toBe(2);
    // The old bridge spanned two bands: landed in the Reach, its signal hut stood in the Narrows at its far end.
    // On the lake country a place is in one lake. The bridge has a seat of its own on the Reach's bank
    // (`OWN_SLOTS` `s-01`), because the radio's crystal, found only in this hut, is asked for before any hull
    // takes the Narrows (`tests/seats.test.ts`, "within reach of the hull the old valley asked for").
    const hut = NODES_BY_ID[NODE_IDS.signalHut];
    expect(regionAt(hut.position.x, hut.position.z).id).toBe('reach');
    expect(ISLANDS_BY_ID.truss_bridge.regionId).toBe('reach');
  });
});
