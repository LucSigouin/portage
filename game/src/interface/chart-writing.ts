import { fitAnchors } from './chart-anchors.ts';

/** Ink can sit a little to one side when the crew, their camps or their marks cover the word. */
export type PaperBox = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>;

function offset(box: PaperBox, x: number, y: number): PaperBox {
  return { left: box.left + x, right: box.right + x, top: box.top + y, bottom: box.bottom + y };
}

interface Shift { x: number; y: number }

/** Nearest clear translation of one word (including the bearing and underline).
 * A closest spot is either level with the anchor or flush with a horizontal
 * edge. On each such row, sweep the obstacles from left to right for gaps. */
function nearest(sheet: PaperBox, home: PaperBox, occupied: PaperBox[], gap: number): Shift & { cost: number } {
  const left = sheet.left + gap - home.left, right = sheet.right - gap - home.right;
  const top = sheet.top + gap - home.top, bottom = sheet.bottom - gap - home.bottom;
  const x0 = Math.max(left, Math.min(0, right)), y0 = Math.max(top, Math.min(0, bottom));
  let best = { x: x0, y: y0, cost: Infinity };

  function row(y: number): void {
    if (left > right || y < top || y > bottom || y * y >= best.cost) return;
    let start = left;
    for (const b of occupied) {
      if (y <= b.top - gap - home.bottom || y >= b.bottom + gap - home.top) continue;
      const end = b.left - gap - home.right;
      if (end >= start) {
        // A gap that reaches the anchor beats all gaps farther right.
        if (end >= x0) break;
        const cost = end * end + y * y;
        if (cost < best.cost) best = { x: end, y, cost };
      }
      start = Math.max(start, b.right + gap - home.left);
      if (start > right) return;
    }
    const x = Math.max(start, x0);
    const cost = x * x + y * y;
    if (cost < best.cost) best = { x, y, cost };
  }

  row(y0);
  if (best.cost > 0) {
    for (const b of occupied) {
      row(b.top - gap - home.bottom);
      row(b.bottom + gap - home.top);
    }
  }
  // In a tight corner give up the margin before giving up the word.
  return best.cost === Infinity && gap > 0 ? nearest(sheet, home, occupied, 0) : best;
}

const byLeft = (a: PaperBox, b: PaperBox): number => a.left - b.left;

/** Fit the whole sheet, including everything outside the panned window.
 * Give first choice to names pushed furthest by the fixed marks. If that
 * strands a neighbour, let it go earlier on the next pass. Keep the layout
 * with the least total squared movement, in the caller's original order. */
export function fitWriting(sheet: PaperBox, labels: readonly PaperBox[], marks: readonly PaperBox[], em: number): Shift[] {
  // Extra space between names on the same line keeps them from reading as one.
  const gap = em * .15, space = em * .4;
  const fixed = marks.slice().sort(byLeft);
  const order = labels.map((home, i) => ({ home, i, priority: nearest(sheet, home, fixed, gap).cost }));
  const minimum = order.reduce((sum, word) => sum + word.priority, 0);
  let best: Shift[] = [], least = Infinity;
  for (let pass = 0; pass < 4; pass++) {
    const occupied = fixed.slice(), shifts: Shift[] = [];
    let total = 0;
    order.sort((a, b) => b.priority - a.priority);
    for (const word of order) {
      const { x, y, cost } = nearest(sheet, word.home, occupied, gap);
      shifts[word.i] = { x, y };
      total += cost;
      word.priority += cost;
      const box = offset(word.home, x, y);
      occupied.push({ ...box, left: box.left - space, right: box.right + space });
      occupied.sort(byLeft);
    }
    if (pass === 0 || total < least) {
      best = shifts;
      least = total;
    }
    // Every word is as close as it could be on its own.
    if (least <= minimum) break;
  }
  return best;
}

/** On the whole map the names share out the paper. By double size, centre
 * each one on its own ground. Scaling the overview gap with the sheet puts
 * Pointer Landing across the channel on Supper Rock. Pan never changes it. */
export function nameAnchor(overview: number, place: number, zoom: number): number {
  if (zoom <= 1) return overview;
  if (zoom >= 2) return place;
  return overview + (place - overview) * (zoom - 1);
}

export function layWriting(card: HTMLElement, sheet: PaperBox, painted: PaperBox[], zoom: number): void {
  for (const name of card.querySelectorAll<HTMLElement>('.iw-place-name')) {
    const { nameX, nameY, placeX, placeY } = name.dataset;
    name.style.left = `${100 * nameAnchor(Number(nameX), Number(placeX), zoom)}%`;
    name.style.top = `${100 * nameAnchor(Number(nameY), Number(placeY), zoom)}%`;
  }
  const icons = [...card.querySelectorAll<HTMLElement>('.iw-marker')];
  const points = [...card.querySelectorAll<HTMLElement>('.iw-map-point')];
  const moving = points.map(p => icons[Number(p.dataset.marker)]!);
  // The panel can reuse a marker element for a different kind of symbol.
  for (const icon of icons) {
    if (icon.hasAttribute('data-pinned') && !moving.includes(icon)) {
      icon.removeAttribute('data-pinned');
      icon.style.translate = '';
    }
  }
  const words = [...card.querySelectorAll<HTMLElement>('.iw-place-writing')];
  const em = words.length ? parseFloat(getComputedStyle(words[0]!).fontSize) : 0;
  const marks = painted.slice();
  for (const symbol of card.querySelectorAll<HTMLElement>('.iw-marker, .iw-site-pin, .iw-site-piece')) {
    if (moving.includes(symbol)) continue;
    const b = symbol.getBoundingClientRect();
    if (!b.width) continue;
    marks.push(b);
    if (symbol.classList.contains('iw-site-pin')) {
      // The staff scales with the flag, even when the hand is smaller on a wide window.
      marks.push({ left: b.right - .25 * b.width, right: b.right + .46 * b.width, top: b.bottom, bottom: b.bottom + .68 * b.width });
    }
  }
  const labels = words.map((word) => {
    const base = word.parentElement!.getBoundingClientRect();
    const { width, height } = word.getBoundingClientRect();
    const x = (base.left + base.right) / 2, y = (base.top + base.bottom) / 2;
    return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
  });
  const width = sheet.right - sheet.left, height = sheet.bottom - sheet.top;
  const size = moving[0]?.querySelector('.iw-ico')?.getBoundingClientRect().width;
  if (size) {
    const pins = points.map(p => ({
      x: sheet.left + width * Number(p.dataset.left), y: sheet.top + height * Number(p.dataset.top), kind: p.dataset.kind!,
    }));
    const { drawings, boxes } = fitAnchors(sheet, pins, marks, size);
    marks.push(...boxes);
    drawings.forEach(({ x, y, leader, group }, i) => {
      const icon = moving[i]!, point = points[i]!;
      // The original icon shares are rounded to two decimal places. Translate
      // from there, leaving both the true spot and the zoom control untouched.
      const dx = x - sheet.left - width * parseFloat(icon.style.left) / 100;
      const dy = y - sheet.top - height * parseFloat(icon.style.top) / 100;
      icon.setAttribute('data-pinned', '');
      icon.style.translate = `${dx}px ${dy}px`;
      point.hidden = !leader;
      if (leader) {
        const stroke = point.querySelector<HTMLElement>('.iw-map-leader')!;
        stroke.style.width = `${Math.hypot(leader.x, leader.y)}px`;
        stroke.style.transform = `rotate(${Math.atan2(leader.y, leader.x)}rad)`;
        const pin = pins[i]!;
        const separation = Math.min(6, ...pins.map((p, j) =>
          j !== i && drawings[j]!.leader ? Math.hypot(p.x - pin.x, p.y - pin.y) : Infinity));
        point.style.setProperty('--dot-limit', `${Math.max(2, separation - .75)}px`);
        point.toggleAttribute('data-shared', !!group);
        if (group) {
          point.style.setProperty('--group-x', `${group.left - pin.x}px`);
          point.style.setProperty('--group-y', `${group.top - pin.y}px`);
          point.style.setProperty('--group-width', `${group.right - group.left}px`);
          point.style.setProperty('--group-height', `${group.bottom - group.top}px`);
        }
      }
    });
  }
  if (!words.length) return;
  fitWriting(sheet, labels, marks, em).forEach(({ x, y }, i) => {
    words[i]!.style.translate = x || y ? `${x}px ${y}px` : '';
  });
}
