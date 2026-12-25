// Five washes to a kind: the joined shade under the spray, two of the body, a lit needle and the last few in the sun.
const WASHES: Record<string, readonly [string, string, string, string, string]> = {
  pineOld: ['#1b302b', '#24443a', '#376045', '#54804a', '#7fa457'],
  pineNew: ['#23403a', '#355f48', '#55834e', '#86a552', '#b9c56b'],
  larchGreen: ['#28493a', '#40704a', '#5c8c50', '#8aa955', '#bcc56a'],
  larchGold: ['#7a4322', '#a8702d', '#cf9238', '#edb34b', '#ffd57f'],
  scaleOld: ['#142d2a', '#254a3c', '#41724a', '#6b9656', '#a5bd6a'],
  scaleNew: ['#193a36', '#336449', '#558a50', '#8fb35c', '#cdd57a'],
  needleOld: ['#132c2b', '#25483d', '#3f6a4e', '#649064', '#9dbb7e'],
  needleNew: ['#183936', '#32624a', '#558a54', '#94b656', '#d3da74'],
};

// A shoot on its way out: where it starts, which side of the limb it takes, how it turns forward and how much sun it gets.
interface Shoot { x: number; y: number; s: number; a: number; curl: number; long: number; sun: number; beat: number }

/** A single branch, painted from its socket to the growing tip. The three
 * folded strips in the near canopy meet along the woody centre line. */
export function paintConiferTip(p: CanvasRenderingContext2D, r: () => number, kind: string): void {
  const pine = kind.startsWith('pine'), larch = kind.startsWith('larch'), cedar = kind.startsWith('scale');
  const older = kind.endsWith('Old');
  const wash = WASHES[kind] ?? WASHES.needleOld!;
  p.translate(-122, 116);
  const limb = (x: number) => (pine || larch ? 1.6 : 2.7) * Math.sin(x * .043);
  // Marks of one wash are filled together, so they run into one mass instead of lying there one by one.
  const marks: number[][] = [[], [], [], [], []];
  const needle = (tone: number, x: number, y: number, turn: number, long: number, wide: number, bend: number) => {
    marks[tone < 0 ? 0 : tone > 4 ? 4 : Math.round(tone)]!.push(x, y, turn, long, wide, bend);
  };
  const lay = () => marks.forEach((list, tone) => {
    if (!list.length) return;
    p.beginPath();
    for (let k = 0; k < list.length; k += 6) {
      const x = list[k]!, y = list[k + 1]!, turn = list[k + 2]!, long = list[k + 3]!, wide = list[k + 4]!, bend = list[k + 5]!;
      const c = Math.cos(turn), n = Math.sin(turn), e = turn + bend;
      if (cedar) {
        // Cedar has flat scales with a round end.
        p.moveTo(x + c * long, y + n * long);
        p.ellipse(x + c * long * .5, y + n * long * .5, long * .5, wide * .5, turn, 0, 2 * Math.PI);
        continue;
      }
      // A needle is broadest a third of the way out and ends in a point that leans forward.
      const mx = x + c * long * .42, my = y + n * long * .42, u = -n * wide * .5, v = c * wide * .5;
      p.moveTo(x - u * .6, y - v * .6);
      p.lineTo(mx - u, my - v);
      p.lineTo(x + Math.cos(e) * long, y + Math.sin(e) * long);
      p.lineTo(mx + u, my + v);
      p.lineTo(x + u * .6, y + v * .6);
      p.closePath();
    }
    p.fillStyle = wash[tone]!;
    p.fill();
    list.length = 0;
  });
  // A shoot bends steadily forward along the limb. This is its place and its heading a share `t` of the way out.
  const at = (q: Shoot, t: number): [number, number, number] => {
    const turn = q.a - q.curl * t;
    return [
      Math.min(232, q.x + q.long * (Math.sin(q.a) - Math.sin(turn)) / q.curl),
      Math.max(-108, Math.min(108, q.y + q.s * q.long * (Math.cos(turn) - Math.cos(q.a)) / q.curl)),
      q.s * turn,
    ];
  };
  const wood = (q: Shoot, tone: string, wide: number, to = 1) => {
    p.strokeStyle = tone;
    for (let k = 0; k < 4; k++) {
      const [x, y] = at(q, to * k / 4), [u, v] = at(q, to * (k + 1) / 4);
      p.lineWidth = wide * (1 - .17 * k);
      p.beginPath();
      p.moveTo(x, y);
      p.lineTo(u, v);
      p.stroke();
    }
  };
  const shoots: Shoot[] = [];
  const pairs = pine ? 9 : larch ? 10 : 8;
  // A limb grows by fits: a year with two strong side branches, then a few poor ones. So neither the gaps between the shoots,
  // nor their length, nor the way they lean go by a rule, and no two sides are alike.
  for (const s of [-1, 1]) {
    let year = 6.28 * r(), before = 0;
    for (let j = 0; j < pairs; j++) {
      const t = Math.min(.97, Math.max(.01, (j + (s > 0 ? .5 : .1) + .72 * (r() - .5)) / pairs));
      year += 1.7 + 1.1 * r();
      // The shoot after a strong one stays small: it stands in its shade.
      const vigour = Math.max(-1, Math.min(1, Math.sin(year) + .5 * (r() - .5) - .5 * before));
      before = vigour;
      const shoulder = Math.min(1, .56 + 2.4 * t) * (1 - t) ** .5;
      const x = 8 + (pine ? 206 : 196) * t;
      shoots.push({
        x, y: limb(x), s,
        long: (pine ? 84 : larch ? 90 : cedar ? 106 : 112) * shoulder * (.87 + .33 * vigour) + (pine ? 12 : 14),
        // Strong ones lean out along the limb, weak ones stand off it, and one in five goes across its neighbours.
        a: 1.42 - .46 * t - .2 * vigour + .3 * (r() - .5) - (r() < .2 ? .36 : 0),
        curl: .16 + .95 * r() - .2 * t,
        sun: .16 * s + .42 * t + .2 * vigour + .12 * r() - .07,
        beat: 6.28 * r(),
      });
    }
  }
  // Long shoots fork, and their side shoots lie over the neighbours. That is what gives the spray its layers.
  for (const q of [...shoots]) {
    const forks = pine ? 0 : (q.long > 96 ? 4 : q.long > 72 ? 3 : q.long > 42 ? 2 : 0) + (cedar && q.long > 44 ? 1 : 0), first = r() < .5 ? 0 : 1;
    for (let k = 0; k < forks; k++) {
      const t = (cedar ? .16 : .22) + (.62 / forks) * (k + .7 * r()), side = (k + first) % 2 ? 1 : -1, [x, y, turn] = at(q, t);
      shoots.push({ x, y, s: q.s, a: q.s * turn + side * (.42 + .36 * r()), curl: side * (.2 + .5 * r()), long: q.long * (.54 - .36 * t) * (.72 + .5 * r()),
        sun: q.sun - .06 - .1 * side + .16 * r(), beat: 6.28 * r() });
    }
  }
  // The limb itself ends in a growing shoot.
  shoots.push({ x: 176, y: limb(176), s: 1, a: .02, curl: .1, long: pine ? 40 : 54, sun: .3, beat: 2 });
  shoots.sort((a, b) => a.sun - b.sun);

  const size = pine ? 27 : larch ? 13.5 : cedar ? 10.5 : 13;
  // Clothe a shoot in needles that sweep forward: long over its middle, short and sparse toward its soft tip.
  // `coat` 0 is the shade beneath, 1 the body, 2 the few that catch the sun.
  const clothe = (q: Shoot, coat: number) => {
    const girth = Math.min(1, .55 + q.long / 130);
    const count = Math.round(q.long / (cedar ? [3.6, 2.5, 3.6][coat]! : [3.2, 2.15, 3.4][coat]!)) + 3;
    for (let k = 0; k < count; k++) {
      const t = coat === 2 ? .3 + .7 * (k + r()) / count : (k + .5 + .5 * (r() - .5)) / count;
      const [x, y, turn] = at(q, t);
      const swell = (.6 + .46 * Math.sin(Math.PI * (.2 + .7 * t))) * girth;
      // Needles gather in tufts. A whole tuft is light or dark, never one needle in two.
      const tuft = Math.sin(t * q.long * .16 + q.beat);
      const side = coat === 2 ? (k % 4 === 3 ? q.s : -q.s) : k % 2 ? 1 : -1, fore = side * q.s < 0;
      const lean = (.92 - .46 * t) * (.78 + .4 * r()) * (coat === 2 ? .86 : 1);
      const long = size * swell * (.8 + .34 * r() + .08 * tuft) * (coat ? .95 : 1.16);
      const wide = cedar ? [7.4, 4.9, 2.6][coat]! * (.72 + .4 * swell) : [5.6, 3.5, 2][coat]! * (larch ? .82 : 1);
      if (coat === 0) needle(0, x, y, turn + side * lean, long, wide, -.2 * side);
      else if (coat === 1) needle(.72 + 1.4 * q.sun + 1.4 * t + (fore ? .42 : -.42) + .12 * tuft + (older ? -.2 : .1), x, y, turn + side * lean, long, wide, -.24 * side);
      else if (q.sun + .12 * tuft + 1.05 * t > .84) needle(q.sun + .8 * t + .12 * tuft > .98 ? 4 : 3, x + Math.cos(turn) * 2, y + Math.sin(turn) * 2, turn + side * lean, long * .86, wide, -.2 * side);
    }
  };
  // Pine carries its needles in brushes at the ends of the twigs, tamarack in small rosettes all along them.
  const brush = (q: Shoot, t: number, wide: number, long: number, coat: number) => {
    const lit = q.sun + .5 * t + .16 * Math.sin(9 * t + q.beat);
    const count = coat === 2 ? (pine ? 6 : 3) : larch ? 9 : coat ? 24 : 17;
    for (let k = 0; k < count; k++) {
      // They spring from the last stretch of the twig, not from one point.
      const [x, y, turn] = at(q, t - (pine ? 15 : 5) * r() / q.long);
      const fan = coat === 2 ? -q.s * (.1 + .6 * r()) * wide : (2 * (k + r()) / count - 1) * wide;
      const reach = long * (1 - .3 * (Math.abs(fan) / wide) ** 2) * (pine ? .58 + .58 * r() : .7 + .42 * r());
      const tone = coat === 0 ? 0 : coat === 1 ? (larch ? 1.25 : 1.12) + 1.3 * lit - .75 * fan * q.s / wide + .5 * (r() - .5) - (older ? .3 : 0) : lit > .72 ? 4 : 3;
      if (coat < 2 || lit > .38) needle(tone, x, y, turn + fan, reach * (coat ? 1 : 1.08), (coat === 0 ? 5 : coat === 1 ? 3.1 : 1.9) * (larch ? .78 : 1), (pine ? -.26 : -.16) * fan + (pine ? .4 * Math.sin(5 * k + q.beat) : 0));
    }
  };
  const brushes = (q: Shoot, coat: number) => {
    if (pine) for (const t of q.long > 58 ? [.42, .7, .98] : q.long > 34 ? [.55, .98] : [.9]) brush(q, t, 2.15 - .6 * t, size * (.76 + .3 * t) * Math.min(1, .6 + q.long / 90), coat);
    else for (let d = 8; d < q.long + 5; d += 10.5) brush(q, Math.min(1, d / q.long), 2.5 - .9 * d / q.long, size * (1.02 - .22 * d / q.long), coat);
  };
  const dress = pine || larch ? brushes : clothe;

  // First the shade of the whole spray in one piece, so the twigs above it hang together.
  p.strokeStyle = wash[0];
  p.lineWidth = 3;
  p.beginPath();
  p.moveTo(140, limb(140));
  p.lineTo(226, limb(226));
  p.stroke();
  for (const q of shoots) {
    wood(q, wash[0], pine ? 5 : larch ? 3.4 : cedar ? 7 : 6);
    if (!pine && !larch) wood(q, wash[0], 15, .5);
    dress(q, 0);
    lay();
  }
  if (pine) for (let k = 0; k < 40; k++) {
    // Old needles along the limb close the gap between its twigs.
    const x = 40 + 176 * (k + r()) / 40, s = k % 2 ? 1 : -1;
    needle(k % 5 ? 0 : 1, x, limb(x), s * (.35 + .5 * r()), 24 + 13 * r(), 5, -.12 * s);
  }
  lay();
  for (const q of shoots) {
    if (pine || larch) wood(q, older ? '#3d4a35' : kind === 'larchGold' ? '#6d4526' : '#4c5a3b', pine ? 2.6 : 1.8, .9);
    dress(q, 1);
    dress(q, 2);
    lay();
    // The twig of a shoot shows between its needles, until they close over it.
    if (!pine && !larch && q.long > 40) wood(q, older ? '#5d4934' : '#7d6242', 1.7, .62);
  }
  // One continuous limb lies over the sockets, bark below, sun along the top. It thins out under the last needles.
  const bark = (tone: string, wide: number, drop: number, to: number) => {
    p.strokeStyle = tone;
    for (let k = 0; k < to; k++) {
      const x = k * 17;
      p.lineWidth = wide * (1 - .083 * k);
      p.beginPath();
      p.moveTo(x, limb(x) + drop);
      p.lineTo(x + 17, limb(x + 17) + drop);
      p.stroke();
    }
  };
  bark('#2a3124', 8.6, 0, 9);
  bark('#7a553a', 6.2, .4, 8);
  bark('#b98d5d', 1.9, 1.9, 6);
  // Tufts grow across the limb here and there.
  for (let k = 0; k < 7; k++) {
    const x = 104 + 16 * k + 9 * r(), s = k % 2 ? 1 : -1;
    for (let n = 0; n < 4; n++) needle(1 + (k + n) % 2 + (n === 3 ? .6 : 0), x + 3 * n, limb(x) - 2 * s, s * (.2 + .5 * r()), size * (.7 + .3 * r()), cedar ? 7 : 4, -.1 * s);
  }
  lay();
}
