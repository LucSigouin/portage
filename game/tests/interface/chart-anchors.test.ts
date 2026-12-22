import { describe, expect, it } from 'vitest';
import { paintedMarks } from '../../src/interface/chart.ts';
import { fitAnchors } from '../../src/interface/chart-anchors.ts';
import { fitWriting } from '../../src/interface/chart-writing.ts';
import type { PaperBox } from '../../src/interface/chart-writing.ts';
import { campPins } from '../../src/interface/mapmarks.ts';

const paper = { left: 0, top: 0, right: 354, bottom: 483 };
const tight = [
  { kind: 'player', x: 180, y: 290 },
  { kind: 'canoe', x: 177, y: 287 },
  { kind: 'respawn', x: 179.65, y: 286 },
];
const flag = { left: 154, top: 254, right: 172, bottom: 273 };
const overlap = (a: PaperBox, b: PaperBox): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe('the points on the paper under the map drawings', () => {
  it('keeps the crosshair clear of the painted tent at Tower Landing at detailed zoom', () => {
    // 450px across at 6x, centred on the walker just outside the tent.
    const scale = 450 * 6 / 2200;
    const left = 225 - (565.75 + 1100) * scale, top = 308 - (1500 - 454.75) * scale;
    const sheet = { left, top, right: left + 2200 * scale, bottom: top + 3000 * scale };
    const walker = { kind: 'player', x: 225, y: 308 };
    const canoe = { kind: 'canoe', x: 225 - 24 * scale, y: 308 - 53 * scale };
    const tents = paintedMarks(sheet, []);
    const here = tents.find(b => b.left < walker.x && b.right > walker.x && Math.abs(b.bottom - walker.y) < 1)!;
    expect(here).toBeDefined();
    const { drawings, boxes } = fitAnchors(sheet, [walker, canoe], tents, 21);
    expect(drawings[0]!.leader).toBeDefined();
    expect(overlap(boxes[0]!, here)).toBe(false);
    expect(drawings[1]!.x).toBeLessThan(canoe.x);
    expect(drawings[1]!.y).toBeLessThan(canoe.y);
  });

  it('separates walkers a few metres apart and leaves a clear toque on its own spot', () => {
    const markers = [600, 591.5, 400].map((x, i) => ({
      kind: 'crew' as const, label: 'Mate ' + i, crewIndex: i + 1, left: (x + 1100) / 2200, top: .35,
    }));
    const points = campPins({ markers });
    expect(points).toHaveLength(3);
    const sheet = { left: 0, top: 0, right: 2700, bottom: 3682 };
    const pins = points.map(({ attributes }, i) => {
      expect(attributes['data-left']).toBe(markers[i]!.left);
      expect(attributes['data-marker']).toBe(i);
      return { kind: String(attributes['data-kind']), x: Number(attributes['data-left']) * sheet.right, y: .35 * sheet.bottom };
    });
    const { drawings } = fitAnchors(sheet, pins, [], 21);
    expect(drawings[0]!.leader).toBeDefined();
    expect(drawings[1]!.leader).toBeDefined();
    expect(drawings[0]!.x - drawings[1]!.x).toBeGreaterThan(21);
    expect(drawings[2]).toMatchObject({ x: pins[2]!.x, y: pins[2]!.y, leader: undefined });
  });

  it('gives a close canoe, respawn and player separate strokes to their own spots, away from camp', () => {
    const { drawings, boxes } = fitAnchors(paper, tight, [flag], 17);
    for (const [i, { x, y, leader }] of drawings.entries()) {
      const start = tight[i]!;
      expect(leader).toBeDefined();
      // Follow the line from the dot to its own drawing.
      expect(Math.abs(start.x + leader!.x - x)).toBeLessThan(8.5);
      expect(Math.abs(start.y + leader!.y - y)).toBeLessThan(8.5);
      const icon = { left: x - 8.5, right: x + 8.5, top: y - 8.5, bottom: y + 8.5 };
      expect(overlap(icon, flag)).toBe(false);
      expect(tight.some(p => p.x > icon.left && p.x < icon.right && p.y > icon.top && p.y < icon.bottom)).toBe(false);
    }
    const name = { left: 142, top: 280, right: 218, bottom: 306 };
    const [ink] = fitWriting(paper, [name], [flag, ...boxes], 11);
    expect(boxes.some(b => overlap(b, {
      left: name.left + ink!.x, right: name.right + ink!.x, top: name.top + ink!.y, bottom: name.bottom + ink!.y,
    }))).toBe(false);
  });

  it('shares one leader among passengers and the canoe and leaves a clear crosshair alone', () => {
    const canoe = { kind: 'canoe', x: 38, y: 26 };
    const crew = Array.from({ length: 3 }, () => ({ ...canoe, kind: 'crew' }));
    const { drawings, boxes } = fitAnchors(paper, [tight[0]!, canoe, ...crew], [], 19);
    expect(drawings[0]).toMatchObject({ x: 180, y: 290, leader: undefined });
    expect(drawings.filter(d => d.leader)).toHaveLength(1);
    expect(drawings[1]!.group).toBeDefined();
    expect(new Set(drawings.slice(2).map(d => d.x)).size).toBe(3);
    expect(boxes.every(b => b.left >= 0 && b.top >= 0 && b.right <= paper.right && b.bottom <= paper.bottom)).toBe(true);
  });

  it('shares a stroke at one pixel and separates the close bearings as the sheet zooms', () => {
    const far = tight.map(p => ({ ...p, x: p.x / 6, y: p.y / 6 }));
    expect(fitAnchors(paper, far, [], 17).drawings.filter(d => d.leader)).toHaveLength(1);
    expect(fitAnchors(paper, tight, [], 17).drawings.filter(d => d.leader)).toHaveLength(3);
  });

  it('keeps the same offsets and strokes through a pan, even with a ping on the canoe', () => {
    const ping = { left: 171, top: 276.5, right: 183, bottom: 297.5 };
    const pan = (b: PaperBox) => ({ left: b.left - 216, right: b.right - 216, top: b.top - 519, bottom: b.bottom - 519 });
    const { drawings } = fitAnchors(paper, tight, [flag, ping], 17);
    const after = fitAnchors(pan(paper), tight.map(p => ({ ...p, x: p.x - 216, y: p.y - 519 })), [pan(flag), pan(ping)], 17);
    for (const [i, d] of drawings.entries()) {
      expect(after.drawings[i]!.x).toBeCloseTo(d.x - 216);
      expect(after.drawings[i]!.y).toBeCloseTo(d.y - 519);
      expect(after.drawings[i]!.leader).toEqual(d.leader);
    }
  });
});
