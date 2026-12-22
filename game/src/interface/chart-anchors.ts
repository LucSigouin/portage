import type { PaperBox } from './chart-writing.ts';

interface Point { x: number; y: number }
interface Pin extends Point { kind: string }
interface Drawing extends Point { leader?: Point; group?: PaperBox }

const around = (x: number, y: number, w: number, h: number): PaperBox =>
  ({ left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 });

function overlaps(a: PaperBox, b: PaperBox): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/** Fit a short pen stroke from each real position to its drawing. Work on the entire
 * sheet so that dragging never changes which side of a spot the drawing occupies. */
export function fitAnchors(sheet: PaperBox, pins: readonly Pin[], fixed: readonly PaperBox[], size: number) {
  const result: Drawing[] = [];
  const groups: { point: Pin; members: number[] }[] = [];
  pins.forEach((pin, i) => {
    // Don't fan several lines out from one pixel. Unpack the symbols as zoom resolves the gap.
    const group = groups.find(({ point }) => Math.hypot(pin.x - point.x, pin.y - point.y) < 1.25);
    if (group) group.members.push(i);
    else groups.push({ point: pin, members: [i] });
  });
  const occupied = fixed.slice();
  for (const { point: anchor, members } of groups) {
    const { x, y, kind } = anchor;
    // A crew in the boat shares its leader. Keep the toques together above the hull.
    const crew = members.filter(i => pins[i]!.kind === 'crew');
    const icons = members.filter(i => pins[i]!.kind !== 'crew');
    const rows = [crew, icons].filter(row => row.length);
    const w = Math.max(icons.length, 1 + (crew.length - 1) * .72) * size;
    const h = (1 + (rows.length - 1) * .76) * size;
    let best = Infinity, dx = 0, dy = 0, leader: Point | undefined;

    // Favour the side away from neighbouring points. On a close bearing the
    // canoe drawing then reinforces the direction shown by its dot.
    let aimX = 0, aimY = 0;
    for (const { point } of groups) {
      const d = Math.hypot(x - point.x, y - point.y);
      if (d && d < 3 * size) {
        const weight = point.kind === 'player' && kind === 'canoe' ? 2 : 1;
        aimX += weight * (x - point.x) / d;
        aimY += weight * (y - point.y) / d;
      }
    }
    const aim = Math.hypot(aimX, aimY) > .1 ? Math.atan2(aimY, aimX)
      : kind === 'canoe' ? -3 * Math.PI / 4 : kind === 'player' ? Math.PI / 2 : -Math.PI / 4;
    const home = around(x, y, w + 4, h + 4);
    // A clear crosshair or toque marks the spot itself, without a stroke.
    const centred = (kind === 'player' || kind === 'crew') && members.length === 1 && !occupied.some(b => overlaps(home, b))
      && groups.every(({ point }) => point === anchor || Math.hypot(point.x - x, point.y - y) > size)
      && home.left >= sheet.left && home.right <= sheet.right && home.top >= sheet.top && home.bottom <= sheet.bottom;

    if (!centred) {
      for (const length of [.62, 1.18, 1.8]) {
        for (let turn = 0; turn < 16; turn++) {
          const angle = turn * Math.PI / 8;
          const u = Math.cos(angle), v = Math.sin(angle);
          const reach = length * size;
          const distance = reach + Math.min(w / (2 * Math.abs(u)), h / (2 * Math.abs(v)));
          const box = around(x + u * distance, y + v * distance, w + 2, h + 2);
          if (box.left < sheet.left || box.right > sheet.right || box.top < sheet.top || box.bottom > sheet.bottom) continue;
          const stroke = around(x + u * reach / 2, y + v * reach / 2, Math.abs(u * reach) + 2, Math.abs(v * reach) + 2);
          let cost = distance / size + .8 * (1 - Math.cos(angle - aim));
          for (const b of occupied) {
            if (overlaps(box, b)) cost += 100;
            else if (overlaps(stroke, b)) cost += 2;
          }
          for (const { point } of groups) {
            const a = point.x - x, b = point.y - y;
            if (overlaps(box, around(point.x, point.y, 6, 6))) cost += 100;
            // A line passing over a different point would give it the wrong symbol.
            const along = a * u + b * v;
            if (along > .5 && along < reach && Math.abs(a * v - b * u) < 3) cost += 8;
          }
          if (cost >= best) continue;
          best = cost;
          dx = u * distance;
          dy = v * distance;
          leader = { x: u * (reach + .12 * size), y: v * (reach + .12 * size) };
        }
      }
    }

    const box = around(x + dx, y + dy, w, h);
    occupied.push(box);
    if (leader) {
      const { x: a, y: b } = leader;
      occupied.push(around(x + a / 2, y + b / 2, Math.abs(a) + 5, Math.abs(b) + 5));
    }
    rows.forEach((row, j) => row.forEach((index, i) => {
      result[index] = {
        x: x + dx + (i - (row.length - 1) / 2) * size * (row === crew ? .72 : 1),
        y: y + dy + (j - (rows.length - 1) / 2) * size * .76,
        leader: index === members[0] ? leader : undefined,
        group: index === members[0] && members.length > 1 ? box : undefined,
      };
    }));
  }
  // Lettering also has to clear the dots, the pen strokes and the whole group of symbols.
  return { drawings: result, boxes: occupied.slice(fixed.length) };
}
