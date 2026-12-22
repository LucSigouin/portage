import { describe, expect, it } from 'vitest';
import { fitWriting, nameAnchor } from '../../src/interface/chart-writing.ts';
import type { PaperBox } from '../../src/interface/chart-writing.ts';

const box = (left: number, top: number, width: number, height: number): PaperBox =>
  ({ left, top, right: left + width, bottom: top + height });
const move = (b: PaperBox, x: number, y: number): PaperBox =>
  box(b.left + x, b.top + y, b.right - b.left, b.bottom - b.top);
const overlaps = (a: PaperBox, b: PaperBox): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

// The cluster around Windbound Rock on the 1280 by 720 map table, rounded
// to sheet pixels. The boxes include the bearing under each name.
const sheet = box(0, 0, 354, 483);
const names = [
  box(68, 299, 78, 26), box(97, 342, 46, 25), box(51, 260, 53, 24),
  box(5, 298, 51, 24), box(58, 371, 51, 24),
];
const marks = [
  box(94, 289, 18, 19), box(107, 307, 13, 12), box(101, 302, 17, 23),
  box(144, 308, 18, 19), box(158, 327, 13, 12), box(59, 317, 18, 19),
  box(72, 336, 13, 12), box(165, 327, 18, 19), box(90, 280, 12, 21),
  box(81, 247, 18, 19), box(94, 265, 13, 12), box(58, 248, 17, 23),
];

describe('lettering the paper map', () => {
  it('uses the whole-sheet spacing only at overview, returning to the island by double size', () => {
    const overview = .76, island = .68;
    expect(nameAnchor(overview, island, 1)).toBe(overview);
    expect(nameAnchor(overview, island, 1.5)).toBeCloseTo(.72);
    expect(nameAnchor(overview, island, 2)).toBe(island);
    expect(nameAnchor(overview, island, 6)).toBe(island);
  });

  it('makes room among flags, staffs, markers and a ping without losing any bearings', () => {
    const shifts = fitWriting(sheet, names, marks, 11);
    expect(shifts).toHaveLength(names.length);
    const placed = shifts.map(({ x, y }, i) => move(names[i]!, x, y));
    for (const [i, word] of placed.entries()) {
      expect(word.left).toBeGreaterThanOrEqual(sheet.left);
      expect(word.right).toBeLessThanOrEqual(sheet.right);
      expect(word.top).toBeGreaterThanOrEqual(sheet.top);
      expect(word.bottom).toBeLessThanOrEqual(sheet.bottom);
      expect([...marks, ...placed.slice(0, i)].some((other) => overlaps(word, other))).toBe(false);
    }
  });

  it('keeps the same shifts when the paper pans and the marks arrive in a different order', () => {
    const pan = (b: PaperBox) => move(b, -294.5, -131.25);
    const before = fitWriting(sheet, names, marks, 11);
    const after = fitWriting(pan(sheet), names.map(pan), marks.map(pan).reverse(), 11);
    for (const [i, shift] of before.entries()) {
      expect(after[i]!.x).toBeCloseTo(shift.x);
      expect(after[i]!.y).toBeCloseTo(shift.y);
    }
  });

  it('separates two neighbouring names and lets both return home as the sheet zooms in', () => {
    const left = box(80, 120, 50, 20), right = box(132, 120, 50, 20);
    const [a, b] = fitWriting(sheet, [left, right], [], 10);
    expect(right.left + b!.x - (left.right + a!.x)).toBeGreaterThanOrEqual(5);
    const zoomed = fitWriting(box(0, 0, 708, 966), [move(left, 105, 130), move(right, 157, 130)], [], 10);
    expect(zoomed).toEqual([{ x: 0, y: 0 }, { x: 0, y: 0 }]);
  });

  it('leaves clear writing at its anchor and moves only the ink that would fall off the sheet', () => {
    const clear = box(100, 80, 50, 18), edge = box(320, 470, 50, 18);
    const [still, shifted] = fitWriting(sheet, [clear, edge], [], 10);
    expect(still).toEqual({ x: 0, y: 0 });
    expect(edge.right + shifted!.x).toBeLessThanOrEqual(sheet.right);
    expect(edge.bottom + shifted!.y).toBeLessThanOrEqual(sheet.bottom);
  });

  it('gives up the paper margin when the name only just fits', () => {
    const word = box(-1, 10, 60, 20);
    expect(fitWriting(box(0, 0, 60, 40), [word], [], 10)).toEqual([{ x: 1, y: 0 }]);
  });
});
