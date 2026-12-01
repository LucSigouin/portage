/**
 * The names on the paper map. Luc's ruling on names (2026-11-15): the whole country shows from the start, with no
 * names; a place's name is written on it once the crew has found it, "kinda like you scribble it in real life when
 * you find it"; a water gets no name until the lore gives it one. So:
 * - no water's name is anywhere in the panel, whatever the crew has found;
 * - a place's name is in the panel once found, and not before (not in a name, not in a bearing, nowhere);
 * - each name is scribbled in the place's own hand: a lean and a wobble fixed for the place;
 * - each of the fifteen has its own spot, on the paper, clear of the others, the same whoever has found what.
 *
 * Before the paper map this file held where a water's name went on the old round chart (`regionNameSpot`): gone
 * with the waters' names. The map panel's page (`e2e/tests/mapmarks.spec.ts`) holds the names on the paper as drawn.
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS, REGIONS } from '../../src/data/index.ts';
import { LAKE_BOX } from '../../src/data/lakes.ts';
import { PLACE_NAME, buildMapPanel, nameOverlap, placeHand, placeNameBox, placeNameSpot } from '../../src/client/viewmodels/gamepanels.ts';
import { newGame } from '../support.ts';

describe('the names on the paper map', () => {
  it('writes no water\'s name: at the start, half way, and with every place found and a map table aboard', () => {
    const start = newGame();
    const half = newGame();
    half.discoveredIslands = [...new Set([...half.discoveredIslands, ...ISLANDS.slice(0, 8).map((island) => island.id)])];
    const whole = newGame();
    whole.discoveredIslands = ISLANDS.map((island) => island.id);
    whole.canoe.attachments.push('map_table');
    for (const [title, state] of [['start', start], ['half', half], ['whole', whole]] as const) {
      const text = JSON.stringify(buildMapPanel(state));
      // Was 1, 4 and 4 waters named (start, half, whole): the names went with the fog. None until the lore names one.
      // As a word of its own, not inside a place's name: Fogbound is a place, and the region's name is "Fog".
      for (const region of REGIONS) expect(text, `${title}: ${region.name}`).not.toMatch(new RegExp(`\\b${region.name}\\b`));
    }
  });

  it('names a place only once the crew has found it: not in the panel at all before', () => {
    const state = newGame();
    const first = buildMapPanel(state).islands.map((island) => island.name);
    expect(first).toEqual([ISLANDS.find((island) => island.id === state.discoveredIslands[0])!.name]);
    const unfound = ISLANDS.filter((island) => !state.discoveredIslands.includes(island.id));
    const text = JSON.stringify(buildMapPanel(state));
    for (const island of unfound) {
      expect(text, island.name).not.toContain(island.name);
      expect(text, island.id).not.toContain(island.id);
    }
    // And with the map table aboard, before the canoe comes in sight: still nothing of them.
    state.canoe.attachments.push('map_table');
    const tabled = JSON.stringify(buildMapPanel(state));
    for (const island of unfound) expect(tabled, island.name).not.toContain(island.name);
    const next = unfound[0]!;
    state.discoveredIslands.push(next.id);
    const panel = buildMapPanel(state);
    expect(panel.islands.map((island) => island.name)).toContain(next.name);
    const written = panel.islands.find((island) => island.islandId === next.id)!;
    expect(written.hand.letters.map((letter) => letter.letter).join('')).toBe(next.name);
  });

  it('scribbles each name in its place\'s own hand: a slight lean and wobble, the same every time, different place to place', () => {
    const hands = ISLANDS.map((island) => placeHand(island.id, island.name));
    hands.forEach((hand, index) => {
      const island = ISLANDS[index]!;
      expect(placeHand(island.id, island.name), island.id).toEqual(hand);
      expect(Math.abs(hand.tilt), island.id).toBeLessThanOrEqual(3.5);
      expect(Math.abs(hand.strokeTilt), island.id).toBeLessThanOrEqual(2.5);
      expect(hand.strokeLength, island.id).toBeGreaterThanOrEqual(0.55);
      expect(hand.strokeLength, island.id).toBeLessThanOrEqual(0.9);
      expect(hand.letters.map((letter) => letter.letter).join('')).toBe(island.name);
      for (const letter of hand.letters) {
        expect(Math.abs(letter.rise)).toBeLessThanOrEqual(0.08);
        expect(Math.abs(letter.turn)).toBeLessThanOrEqual(4.5);
      }
      // A scribble, not type: its letters do not all sit on one line.
      expect(new Set(hand.letters.map((letter) => letter.rise)).size, island.id).toBeGreaterThan(2);
    });
    // No two places lean the same way by the same amount.
    expect(new Set(hands.map((hand) => `${hand.tilt}|${hand.strokeTilt}`)).size).toBe(ISLANDS.length);
  });

  it('gives each of the fifteen a spot of its own, on the paper, clear of every other name, near its place', () => {
    const boxes = ISLANDS.map((island) => {
      const spot = placeNameSpot(island.id);
      return { island, box: placeNameBox(island.name, spot.x, spot.z) };
    });
    for (const { island, box } of boxes) {
      // On the paper, the sheet's margin kept.
      expect(box.x - box.wide / 2, island.id).toBeGreaterThanOrEqual(LAKE_BOX.westX + PLACE_NAME.margin - 0.01);
      expect(box.x + box.wide / 2, island.id).toBeLessThanOrEqual(LAKE_BOX.eastX - PLACE_NAME.margin + 0.01);
      expect(box.z - box.tall / 2, island.id).toBeGreaterThanOrEqual(LAKE_BOX.northZ + PLACE_NAME.margin - 0.01);
      expect(box.z + box.tall / 2, island.id).toBeLessThanOrEqual(LAKE_BOX.southZ - PLACE_NAME.margin + 0.01);
      // Near its place: within a name's height or two of where it would hang, a third of its width aside at most.
      const ground = ISLANDS.find((each) => each.id === island.id)!;
      expect(Math.abs(box.z - ground.center.z), island.id).toBeLessThan(PLACE_NAME.below + 3.2 * box.tall);
    }
    for (let first = 0; first < boxes.length; first += 1) {
      for (let second = first + 1; second < boxes.length; second += 1) {
        expect(nameOverlap(boxes[first]!.box, boxes[second]!.box), `${boxes[first]!.island.id} and ${boxes[second]!.island.id}`).toBe(0);
      }
    }
    // The same spot whoever has found what: the panel's share is the spot's.
    const state = newGame();
    state.discoveredIslands = ISLANDS.map((island) => island.id);
    for (const written of buildMapPanel(state).islands) {
      const spot = placeNameSpot(written.islandId);
      expect(written.nameLeft).toBeCloseTo((spot.x - LAKE_BOX.westX) / (LAKE_BOX.eastX - LAKE_BOX.westX), 9);
      expect(written.nameTop).toBeCloseTo((spot.z - LAKE_BOX.northZ) / (LAKE_BOX.southZ - LAKE_BOX.northZ), 9);
    }
  });

  it('counts the places found and names none of the rest', () => {
    // Was "1 of 15 places charted, N% of the lake seen": there is no share of the lake to see any more.
    expect(buildMapPanel(newGame()).summary).toBe(`1 of ${ISLANDS.length} places found`);
  });
});
