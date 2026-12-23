// Portage • pen drawings on a 100-unit square. Shapes in painting order, then shadow planes and nib details.

const ink = '#302b28',
  dark = '#49372d',
  gold = '#e7a43e',
  sun = '#ffd677',
  white = '#fff5d6',
  sand = '#e2be85',
  wood = '#ba6940',
  bark = '#764133',
  rust = '#b64930',
  red = '#d4492c',
  wine = '#852e24',
  iron = '#607079',
  steel = '#91a5a8',
  silver = '#c6d3ce',
  deep = '#344249',
  lake = '#47939b',
  mint = '#98d0c4',
  pine = '#235c52',
  leaf = '#758c3e',
  lime = '#b2b952';
const p = (d: string, f: string, w = 2.9, c = ink) =>
  '<path fill="' + f + '" d="' + d + '" stroke="' + (w ? c : 'none') + '" stroke-width="' + w + '"/>';
const fill = (d: string, f: string) => p(d, f, 0),
  l = (d: string, w = 1.45, c = ink) => p(d, 'none', w, c);
const e = (x: number, y: number, rx: number, ry: number, f: string, w = 2.6, c = ink) =>
  '<ellipse cx="' +
  x +
  '" cy="' +
  y +
  '" rx="' +
  rx +
  '" ry="' +
  ry +
  '" fill="' +
  f +
  '" stroke="' +
  (w ? c : 'none') +
  '" stroke-width="' +
  w +
  '"/>';
const dot = (x: number, y: number, r: number, c = ink) => e(x, y, r, r, c, 0),
  g = (x: string, s: string) => '<g transform="' + x + '">' + s + '</g>',
  at = (x: number, y: number, s: string, a = 0, k = 1) =>
    g('translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + k + ')', s);
const repeat = (n: number, fn: (i: number) => string) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const hatch = (x: number, y: number, n: number, s = 3, h = 6, c = dark, w = 1.1) =>
  repeat(n, (i) => l('M' + (x + s * i) + ' ' + (y - i * 0.35) + 'l' + h * 0.57 + ' -' + (h - (i % 3)), w, c));
const cord = (d: string, w = 8, c = wood, hi = sand) => l(d, w + 4.6) + l(d, w, c) + l(d, w * 0.27, hi);
const glint = (x: number, y: number, k = 1) => at(x, y, fill('M0 -8L2 -2L7 0L2 1L0 8L-2 2L-7 0L-2 -2Z', white), 0, k);
const rivet = (x: number, y: number, r = 2.5) => e(x, y, r, r, steel, 1.4) + dot(x - 0.5 * r, y - 0.55 * r, 0.32 * r, white);
// Timber and plants
const mark_driftwood =
  p(
    'M7 72L19 59L32 51L31 42L23 30L25 23L32 26L42 39L46 46L60 42L70 32L77 18L82 16L84 20L80 33L92 29L89 37L71 50L52 60L35 66L25 78L14 84L15 78L8 81Z',
    '#b8956f',
  ) +
  fill('M10 73L26 58L37 52L35 42L26 29L28 27L39 42L43 51L64 44L76 30L80 20L76 37L66 47L31 60L15 76Z', '#f2daa5') +
  fill('M15 81L26 69L31 65L50 56L64 53L86 37L76 47L51 59L35 65L23 78Z', '#735240') +
  l(
    'M20 64L27 59L34 56M37 50Q38 46 34 40L30 34M45 48L49 49L59 46M77 39L80 33M29 67L37 61L49 56M64 47L71 42M22 76L25 72M82 36L86 34',
    1.5,
    dark,
  ) +
  p('M38 75L58 65L69 64L86 54L93 56L81 66L71 70L64 80L59 81L61 73L51 75L40 81Z', '#aa7d53', 2.6) +
  l('M42 76L58 68L71 66L85 59', 2.6, sand) +
  l('M61 70L68 68M49 74L54 72', 1.3);
const mark_log =
  p('M16 48L62 20L71 18L81 22L89 31L93 43L92 53L85 60L37 85Z', '#9e5132') +
  fill('M16 50L62 21L71 20L79 23L59 32L56 36L42 40L27 53Z', '#d9934d') +
  fill('M40 75L78 56L76 54L91 44L91 53L85 59L37 83Z', '#683529') +
  p('M48 44L49 33L45 26L55 22L60 29L59 38', '#a55b32', 2.1) +
  e(50, 24, 5.6, 2.7, sand, 1.9) +
  l(
    'M32 49L43 43M41 59L58 49L65 47L74 40M38 54L52 45M63 35L76 27L81 26M44 70L66 58L71 53L83 47M65 66L87 54M75 37L83 33',
    1.65,
    dark,
  ) +
  l('M39 54L46 50M58 44L71 37M61 27L70 22M48 64L56 60', 1.7, '#f2b562') +
  p('M10 54L17 47L27 46L38 53L45 65L44 77L38 85L26 87L15 81L8 70L7 60Z', '#ad6239') +
  p('M12 55Q21 44 34 55Q47 70 37 81Q26 90 14 75Q7 64 12 55Z', '#f3c481', 1.85) +
  fill('M12 58Q21 47 33 56L37 63Q26 53 12 62Z', '#ffe2a1') +
  l(
    'M33 75C28 82 16 73 16 63C16 52 30 55 35 65Q38 70 35 74M30 72C25 77 18 64 23 62Q27 60 30 66L26 67M34 56L31 62M11 67L17 68M27 78L27 83',
    1.5,
    '#93552f',
  ) +
  hatch(45, 74, 4, 4, 6);
const mark_birch_bark =
  p('M15 26L57 15L69 16L74 24L60 38L22 42Z', '#d49357') +
  p(
    'M15 26Q28 20 45 20L65 15Q57 18 61 27L68 42L67 46L72 49L75 60L88 60L84 74L79 79L46 85L29 84Q20 80 21 67L18 56L22 52L17 51L11 35L11 29Z',
    '#f7e4bd',
  ) +
  fill('M15 29L54 21L42 27L50 30L19 35L15 41L12 32ZM21 55L58 47L42 54L62 55L27 61L23 69Z', '#fffae5') +
  fill('M26 78Q29 69 27 53L34 61L37 71L56 63L74 59L83 72L71 79L39 84L29 82Z', '#dbb680') +
  p('M32 84Q39 81 34 72Q31 67 27 67L70 58Q84 50 89 62Q96 77 81 79Z', '#c1774b', 2.4) +
  p('M81 78C71 76 69 58 80 57C91 55 95 73 86 74C80 75 78 65 83 65L85 68', '#e9ad62', 2.1) +
  fill('M36 68L73 60L71 66L39 73Z', '#fbce84') +
  fill(
    'M12 35L24 34L15 38ZM17 46L29 43L21 47L17 48ZM37 40L46 37L51 39L42 42ZM54 32L61 30L63 34L52 35ZM25 59L34 56L31 59ZM45 56L68 50L56 55L53 54Z',
    dark,
  ) +
  l('M25 29L37 27M34 48L38 47M53 42L62 40M24 63L28 62M47 75L56 73M58 69L64 68', 1.45) +
  hatch(61, 77, 4, 3, 6, bark);
const mark_spruce_gum =
  p('M11 65L23 42L51 29L72 34L83 59L72 79L36 87L13 78Z', '#89502f') +
  fill('M14 67L67 43L77 49L33 76L14 76', wood) +
  l('M19 71L41 62M31 81L57 71M45 81L64 74', 1.6, dark) +
  p(
    'M20 52Q20 39 33 35Q39 32 39 24L48 14Q58 19 60 30Q75 26 79 40L76 51L85 56Q92 71 79 75Q69 79 62 67L52 68L48 76L40 74L36 67L27 66Z',
    '#d7751d',
  ) +
  fill('M23 54Q21 40 38 36L47 18Q59 24 55 42L65 34L74 37L73 48L61 47L55 56L36 62Z', '#ffb72b') +
  fill('M28 46L37 40L44 27L48 24L45 42L32 54L26 53ZM59 48L67 37L70 45L66 48ZM71 62L76 55L85 61L82 69L75 71Z', '#ffdf64') +
  l('M27 47L32 42M42 34L48 22M61 43L66 37M74 62L76 60', 3, white) +
  l('M56 42L59 30M36 66L41 61L46 63M63 66L61 60L65 53M26 55L28 58', 1.7, '#953e17') +
  dot(50, 47, 2.6, white) +
  dot(37, 54, 1.8, white) +
  e(88, 82, 5, 4, gold, 2.1);
const stalk = (x: number, y: number, a: number, k = 1) =>
  at(
    x,
    y,
    l('M0 62Q3 30 0 0', 4.5) +
      l('M0 62Q3 30 0 0', 2.2, lime) +
      p('M-4 21Q-8 2 -3 -3Q2 -8 5 0L5 19Q3 26 -4 21Z', '#91472b', 2.35) +
      l('M-2 2L-1 14', 2.6, '#e59243') +
      l('M1 -5L1 -9', 2),
    a,
    k,
  );
const mark_fiber =
  stalk(61, 17, 20) +
  stalk(42, 21, 5, 0.9) +
  p('M30 88L38 63Q35 42 19 24Q33 28 42 44L36 16Q49 27 50 56L59 40L83 22Q68 47 51 60L73 51L49 66L50 90L42 86L39 91Z', leaf) +
  fill('M33 87L42 62L37 43L44 56L41 27L48 56L71 35L49 63L39 88L39 82Z', '#bccc62') +
  p('M24 82L38 60Q37 44 29 34Q42 41 45 61Q55 44 79 39L54 60L40 90Z', '#9da342', 2.4) +
  fill('M30 80L43 62L36 84L41 81L39 88Z', sand) +
  l('M48 60Q56 51 69 46M35 83L40 74M47 86L45 76', 1.5, pine) +
  g(
    'rotate(14 44 65)',
    p('M33 60Q43 58 55 61L54 71L34 70Z', '#c77536', 2.35) +
      l('M34 63L54 65M34 67L54 68', 1.5, dark) +
      l('M36 61L45 62', 1.6, sun) +
      p('M50 66Q65 66 69 76L57 72L53 84L49 77Z', gold, 2),
  );
const rock = (a: string, b: string, c: string, d: string) =>
  p('M8 61L22 34L49 17L71 23L91 54L86 74L56 85L22 80Z', b) +
  fill('M10 60L23 35L49 19L71 24L51 44L32 46L22 66Z', a) +
  fill('M23 78L33 48L54 44L65 62L55 83Z', c) +
  fill('M55 83L66 61L89 54L85 73Z', d) +
  l('M23 78L33 47L53 44L70 24M53 44L66 62L87 55M55 82L61 69M14 57L24 47M72 42L78 50', 1.45) +
  hatch(67, 76, 4, 4, 9, ink) +
  dot(39, 34, 1.9, b) +
  dot(47, 31, 1.1, b) +
  dot(40, 62, 2, d);
const mark_stone =
  rock('#d5d1ba', '#908e8d', '#6e757d', '#4d505b') +
  l('M24 37L48 22M36 45L50 43', 2, white) +
  p('M8 81L14 75L24 83L19 87L10 86Z', steel, 2) +
  dot(31, 88, 1.8);
const mark_clay =
  p('M9 66Q14 53 22 52L23 40Q25 28 41 26L54 19Q78 18 76 42Q93 45 90 64L84 75Q65 85 54 80L31 84Q12 81 9 66Z', '#ad7762') +
  fill('M12 68L24 53L30 52Q22 44 29 34L43 28L51 24Q66 19 72 30L57 29L52 37L34 43L37 53L24 60Z', '#dcac86') +
  fill('M22 78L41 74L52 64L69 60L82 46L88 55L80 68L66 72L74 77L54 78L34 82Z', '#795250') +
  l('M19 55L31 52Q45 54 43 42Q45 36 58 34M75 41Q69 48 54 49M27 69Q40 61 54 65M52 79L59 75M56 57Q70 56 74 51', 2, bark) +
  l('M32 34L41 30M51 28L56 26M21 62L29 59M54 52L61 52', 2.6, sand) +
  hatch(69, 70, 4, 3, 5) +
  e(83, 81, 7, 4, '#c89675', 2);
const mark_scrap_metal =
  p('M7 52L22 21L41 27L51 20L65 26L69 51L51 76L10 65Z', iron) +
  fill('M9 51L23 23L40 29L33 46L26 43L20 56Z', steel) +
  p('M39 64L62 17L78 10L88 19L74 60Z', wood) +
  e(75, 18, 12, 6, '#e4945e', 2) +
  e(75, 18, 7, 3, dark, 0) +
  l('M67 26L55 51M30 32L25 42', 2.5, silver) +
  p('M13 65L32 43L61 52L85 34L94 54L83 72L47 88L22 80Z', '#a75135') +
  fill('M16 65L33 45L63 53L47 65L24 70Z', '#df8553') +
  fill('M47 66L85 37L91 53L82 70L48 85Z', '#763e34') +
  l('M13 65L47 68L86 36M47 68L48 85M63 51L62 56', 1.8) +
  rivet(35, 56, 4) +
  rivet(74, 62, 4) +
  hatch(53, 79, 4, 3, 7) +
  dot(26, 73, 1.7);
const nail = (x: number, y: number, r: number, k = 1) =>
  at(
    x,
    y,
    p('M-4 1L4 1L3 50L0 64L-4 52Z', iron, 2.4) +
      l('M-1 6L-1 45', 2.5, silver) +
      p('M-10 -3Q-1 -7 10 -3L9 3Q0 7 -10 3Z', iron, 2.2) +
      e(0, -3, 10, 3.3, silver, 1.8) +
      l('M0 16L3 13M0 21L3 18M-4 -3L1 -4', 1.2),
    r,
    k,
  );
const mark_nails = nail(23, 39, -57, 1.17) + nail(61, 14, 31, 1.23) + nail(82, 35, 50, 1.16);
const mark_wire =
  cord('M9 66Q22 62 24 39C30 8 79 13 81 37S50 72 36 54S45 24 62 34S83 75 48 79Q34 81 31 71', 7, rust, '#f49655') +
  cord('M20 77L28 62Q33 46 58 51T86 31', 8, pine, '#6ea69a') +
  l('M20 78L16 85M87 30L91 22M8 65L5 60', 4.3, bark) +
  l('M22 75L16 85M87 28L92 20M6 62L11 67', 1.9, '#fa994d');
const mark_cloth =
  p('M9 47L17 32L54 17L87 29L90 46L86 56L92 64L89 75L52 87L13 77L8 65L15 59Z', '#397675') +
  fill('M11 46L19 33L54 19L86 30L48 48Z', '#7db3a4') +
  fill('M49 47L86 30L88 44L73 53L52 58L54 66L88 55L90 71L52 84Z', pine) +
  p('M10 45L48 52L87 36L87 54L51 71L15 61Z', '#458989', 2.1) +
  fill('M11 49L49 57L85 41L85 48L49 63L13 56Z', '#ecc77c') +
  l('M50 54L51 70M14 64L50 75L86 61M52 85L48 75M20 42L43 33M29 46L72 28M44 41L59 34', 1.65) +
  l('M19 36L53 22M15 68L45 77', 1.9, mint) +
  l('M12 73L8 78M23 78L22 82M30 80L29 84M36 81L36 85M82 77L87 79', 1.7) +
  p('M12 43L18 31L32 28L37 46L25 54Z', '#c86337', 2.1) +
  l('M19 35L28 33M20 39L31 36', 1.6, sun);
const strand = (d: string, c = wood, b = sun, w = 9) =>
  l(d, w + 4.6) +
  l(d, w, c) +
  l(d, w * 0.35, b) +
  '<path d="' +
  d +
  '" fill="none" stroke="' +
  ink +
  '" stroke-opacity=".72" stroke-width="' +
  w +
  '" stroke-linecap="butt" stroke-dasharray="1.35 6"/>';
const mark_rope = at(
  49,
  51,
  strand(
    'M36 32L4 36C-52 42 -53 -36 -4 -36C43 -36 42 24 2 24C-34 24 -34 -24 -4 -24C23 -24 23 12 0 12C-18 12 -17 -12 -4 -12Q6 -12 5 -3',
    '#b77234',
    '#ffcd69',
    10,
  ) +
    p('M-3 16L8 17L9 41L-4 42Z', gold, 2.4) +
    l('M-3 20L8 22M-3 24L8 26M-3 28L8 30M-3 32L8 34M-3 36L8 38', 2),
  -14,
);
function jar(jam = false, note = false) {
  return (
    p('M29 23L70 22L71 31Q80 36 80 48L79 80Q79 91 50 91Q20 91 20 80L20 45Q20 36 29 32Z', jam ? '#7d3040' : '#b1d8c8') +
    fill('M23 45L32 32L34 26L42 28L33 41L33 74L40 86L24 81Z', jam ? '#b33d42' : '#e5ecce') +
    fill('M59 29L70 35L76 45L76 80L65 85L70 66L68 42Z', jam ? '#57263a' : '#66a2a0') +
    (note
      ? at(
          49,
          58,
          p('M-14 -23L14 -24L13 22L-15 23Z', '#f9e0a2', 2.2) +
            l('M-9 -15H7M-9 -10H3M-9 11H8', 1.5) +
            p('M-14 -2L14 -4V2L-14 4Z', red, 1.7) +
            dot(2, 1, 5, wine),
          13,
        )
      : '') +
    l('M22 79Q48 87 78 79M30 31Q42 35 68 32', 1.5, jam ? wine : pine) +
    l('M28 43L27 61M28 68L28 72M63 85L71 83', 3.2, white) +
    p('M24 15Q43 6 75 14L76 25Q54 33 24 26Z', jam ? red : gold, 2.8) +
    e(50, 14, 25, 5, jam ? '#ee8658' : sun, 1.95) +
    repeat(8, (i) => l('M' + (29 + i * 6) + ' ' + (20 + Math.sin(i * 0.43) * 2) + 'l0 4', 1.7, dark)) +
    (jam
      ? p('M34 44Q51 49 74 43L74 68Q51 75 34 70Z', white, 2.2) +
        l('M54 55Q50 49 44 51Q48 55 54 55L61 49', 2, pine) +
        e(50, 60, 5, 5, '#6f4355', 1.6) +
        e(59, 59, 5, 5, wine, 1.6) +
        dot(53, 64, 4, rust)
      : glint(38, 43, 1))
  );
}
const mark_glass_jar = jar();
const can = (c: string, hi: string, lo: string) =>
  p('M19 29L81 29L80 78C80 92 20 92 20 78Z', c) +
  fill('M22 35L35 37L35 84L23 80ZM51 37L58 36L58 86L52 86Z', hi) +
  fill('M64 36L79 33L78 79L65 84Z', lo) +
  l('M21 74Q45 84 79 74M22 80Q46 90 76 80M21 42Q48 51 80 42', 1.65) +
  e(50, 29, 31, 10, hi, 2.8) +
  e(50, 29, 25, 6.2, deep, 1.7) +
  l('M29 27Q53 21 69 28', 1.5, c);
const mark_tin_can = g(
  'rotate(9 50 50)',
  can(steel, silver, iron) +
    l('M21 51Q48 60 79 51M22 62Q49 70 79 62', 2) +
    l('M24 55L39 58M24 66L40 69', 2, white) +
    p('M20 38L34 42L34 49L31 55L34 65L24 58L21 60Z', rust, 1.8) +
    hatch(61, 75, 4, 3, 7),
);
const mark_seeds =
  g(
    'rotate(-17 50 50)',
    p('M19 17L69 17L76 75L20 81Z', '#ddad62') +
      p('M19 16L71 15L72 27L19 29Z', '#f7dda0', 2.3) +
      p('M26 36L64 35L65 68L26 71Z', '#f7e4aa', 1.8) +
      p('M45 64Q45 55 34 54L32 45Q45 45 45 57Q43 42 58 41Q59 52 48 54Z', leaf, 2) +
      l('M27 21L58 20M46 64L49 58', 1.25),
  ) +
  [
    [70, 80, 40],
    [83, 71, 10],
    [80, 88, -35],
    [57, 87, 60],
  ]
    .map(([x, y, a]) => at(x, y, p('M0 -7Q10 2 1 6Q-8 7 0 -7Z', wood, 2.3) + l('M0 -2L-1 2', 1.4, sun), a))
    .join('');
const spool = (coil: boolean) =>
  g(
    'rotate(' + (coil ? 17 : -24) + ' 50 50)',
    p('M23 20H77V77H23Z', coil ? wood : iron) +
      e(50, 77, 34, 12, coil ? bark : deep) +
      e(50, 72, 34, 11, coil ? gold : steel, 2) +
      repeat(6, (i) => cord('M22 ' + (68 - 7 * i) + 'q28 14 56 0', 6, coil ? '#bb512c' : iron, coil ? '#ffb24f' : silver)) +
      e(50, 25, 34, 12, coil ? '#ca762f' : iron) +
      e(50, 20, 33, 11, coil ? '#f6b64f' : silver, 2.5) +
      e(50, 20, 13, 5, dark, 2) +
      l('M27 17L34 15M65 23L70 21', 2.1, white),
  );
const mark_copper_coil = spool(true) + l('M66 68Q66 82 87 81L89 69', 5) + l('M66 68Q66 82 87 81L89 69', 2.3, '#ea8b3e');
const mark_steel_cable =
  spool(false) + strand('M21 49Q1 71 21 81L50 88', iron, silver, 6) + p('M44 81L56 84L53 94L42 91Z', gold, 2);
const mark_battery =
  p('M11 30L36 20L89 25L88 74L68 85L12 78Z', '#315657') +
  p('M12 40L68 46L68 85L12 78Z', '#427777', 2) +
  p('M9 26L35 17L90 23L91 37L68 49L9 42Z', deep) +
  p('M9 26L36 16L91 23L67 34Z', iron, 2.1) +
  l('M67 34L68 47M71 48L86 40', 1.7) +
  [29, 66]
    .map((x, i) =>
      at(x, 19 + 4 * i, p('M-8 -5L8 -5V4Q4 8 -8 5Z', i ? steel : red, 2.2) + e(0, -5, 8, 3, i ? silver : '#fb865b', 2)),
    )
    .join('') +
  p('M42 50L28 65L38 66L34 79L53 60L42 60Z', sun, 1.8) +
  l('M19 51H26M22 48V55M53 54H60', 2.2, white) +
  hatch(72, 77, 4, 3, 9);
// Food and drink
const sprig = (x: number, y: number, a: number, k = 1) =>
  at(
    x,
    y,
    p('M0 0Q-21 -14 -8 -37Q11 -22 0 0Z', leaf, 2.4) +
      fill('M-9 -32L-2 -8L-8 -15Z', lime) +
      l('M0 2L-7 -27M-3 -10L-9 -16M-5 -17L-2 -21', 1.4, pine),
    a,
    k,
  );
const berry = (x: number, y: number, a: number, k = 1) =>
  at(
    x,
    y,
    p('M-14 1Q-14 -13 -2 -14Q13 -15 15 0Q15 14 1 15Q-12 15 -14 1Z', '#4e668f', 2.65) +
      fill('M-10 7Q4 12 9 -4L10 -8Q20 4 7 12Q-3 17 -10 7Z', '#304468') +
      fill('M-9 -3Q-6 -13 5 -9L8 -3L1 0Z', '#8195ab') +
      fill('M-6 -8L-1 -6L2 -10L4 -6L9 -6L5 -2L5 2L0 0L-5 1L-4 -3Z', '#283349') +
      dot(-7, -6, 2.4, '#e0ebe5'),
    a,
    k,
  );
const mark_berries =
  l('M25 63Q46 45 55 24L54 14M53 32L74 18', 3) +
  sprig(48, 38, -46, 1.12) +
  sprig(53, 32, 81, 1.06) +
  sprig(52, 36, 35, 0.94) +
  berry(34, 48, -23) +
  berry(60, 44, 6, 1.13) +
  berry(73, 67, 22, 1.1) +
  berry(25, 73, -20, 1) +
  berry(48, 68, 21, 1.31);
const mark_apple =
  p('M49 28Q69 14 80 30Q95 47 77 78Q66 93 52 86Q44 85 39 89Q20 89 14 60Q6 27 30 24Q39 23 49 28Z', '#ce412a') +
  fill('M22 71Q39 86 59 71Q83 50 73 26Q92 35 80 66L72 79L61 86L46 83L34 87L27 81Z', '#982e28') +
  fill('M18 57Q13 31 30 27L45 31L34 38L30 55L23 62Z', '#ef7432') +
  p('M48 33L46 19L39 10L46 7Q55 18 53 32Z', wood, 2.3) +
  sprig(52, 22, 80, 0.93) +
  l('M39 31Q49 37 60 30M38 82L44 79M66 77L71 70', 1.8, wine) +
  l('M23 48Q22 42 29 36', 4, '#ffe399') +
  dot(24, 54, 1.6, sun) +
  hatch(61, 81, 4, 3, 6, wine);
const mark_cattail_root =
  stalk(83, 20, 33, 0.7) +
  sprig(64, 45, 16, 1.1) +
  sprig(65, 43, 76, 0.76) +
  p('M12 75Q26 67 24 55Q24 47 37 45L42 35Q46 28 63 33L74 48L65 58L53 61Q49 73 37 72L26 84Z', '#c99157') +
  fill('M20 71L31 50L39 48L47 36L57 35L49 46L57 51L40 58L37 65Z', '#f4cd79') +
  p('M11 73Q20 67 27 81Q22 89 14 86Z', '#f5e0ac', 2.2) +
  l(
    'M25 57Q39 57 38 72M38 46Q53 46 53 61M52 33Q67 37 65 54M39 67Q56 75 50 86M51 57Q70 64 65 74L70 80M41 39Q21 34 25 45M57 60L77 65L82 72M26 69L31 74',
    1.9,
    dark,
  ) +
  l('M13 79L23 83M49 39L45 42', 1.8, white);
const mushroom = at(
  0,
  0,
  p('M-9 -6Q-7 9 -16 25Q-18 36 1 36Q18 35 14 26Q7 12 9 -6Z', '#ffe1ad') +
    fill('M2 0L9 0Q6 12 13 27L6 33L0 30L4 21Z', '#d3a075') +
    l('M-7 28L-4 21M7 28L5 24', 1.4, bark) +
    p('M-33 -1Q-30 -27 -8 -32Q16 -38 31 -13Q42 6 8 9L-19 8Q-37 6 -33 -1Z', '#ae512e') +
    fill('M-30 -6Q-22 -34 5 -30L14 -27L-6 -23L-19 -9Z', '#e68b46') +
    fill('M-2 -5L14 -12L24 -20L33 -4L28 0Z', '#803826') +
    p('M-33 -1Q-1 -10 34 -2Q32 10 -4 10Q-28 9 -33 -1Z', '#e9b06e', 2.2) +
    l('M-25 1L-15 5M-16 -2L-8 5M-6 -3L-3 4M3 -3L2 4M14 -3L7 4M22 -1L14 4', 1.4, bark) +
    l('M-18 -15L-13 -20M-9 -22L-6 -23', 2.9, sun) +
    dot(6, -17, 2, sand) +
    dot(13, -15, 1.4, sand),
);
const mark_mushroom = at(41, 45, mushroom, -12, 1.05) + at(74, 67, mushroom, 19, 0.65);
const fin = (c: string) => p('M22 -1L43 -16L40 -2L44 14L24 6Z', c, 2.4) + l('M29 0L38 -8M30 1L37 6', 1.4, dark);
const fish = (cook = false) =>
  fin(cook ? wood : '#df8133') +
  p('M-22 -14L-17 -25L-10 -22L-8 -26L-1 -22L4 -24L13 -12M-16 11L-8 24L-2 13M6 10L16 19L18 10', cook ? wood : gold, 2.2) +
  p('M-44 0Q-24 -30 9 -15L28 -4L29 5Q15 10 3 16Q-28 24 -44 3Z', cook ? '#d48337' : '#93a14b') +
  fill('M-42 2Q-6 10 25 1L26 4Q-19 32 -42 2Z', cook ? '#efbc68' : '#f7dd8b') +
  fill('M-40 -2Q-15 -32 26 -3L-2 -9L-25 -7Z', cook ? '#9c472a' : '#386358') +
  (cook
    ? l('M-9 -13L-16 6M3 -10L-4 8M13 -6L8 7', 3.8, wine) + l('M-6 -11L-12 4M6 -8L0 6M16 -5L11 6', 2, white)
    : fill('M-17 -15L-9 -17L-10 -2ZM-4 -16L4 -15L-1 0ZM9 -13L16 -9L11 0Z', pine) + p('M-15 2L-2 5L-9 11Z', gold, 1.8)) +
  l('M-23 -10Q-15 0 -24 11M-43 1L-35 2', 1.9) +
  e(-30, -3, 4, 4, white, 1.7) +
  dot(-30, -3, 2.5) +
  l('M-15 13L-6 12', 1.9, white);
const mark_raw_fish = at(50, 50, fish(), -22, 1.02);
// The catch is seen broadside, as in the notebook. The perch keeps the pack's raw fish drawing.
export function catchDrawing(species: string): string {
  if (species === 'Yellow perch') return illustrations.raw_fish;
  const pike = species === 'Northern pike';
  const markings = pike
    ? repeat(15, i => e(-18 + (i % 8) * 5.6, i < 8 ? -4 + Math.sin(i) : .6 + Math.cos(i), 1.6, .85, '#f4db80', 0))
    : repeat(12, i => dot(-17 + i * 3.6, -5 + Math.sin(i*3.9)*3, 1, '#f8d689'))
      + repeat(6, i => e(-10 + i*5.4, .7 + Math.sin(i*4), 1, 1, '#b83822', .7, '#f5c584'));
  const profile = pike
    ? 'M-48 0L-38 -3L-30 -8Q-17 -14 13 -9L31 -4L31 4Q3 11 -20 9L-36 6L-48 4Z'
    : 'M-44 1Q-33 -15 -12 -14Q3 -16 29 -4L29 4Q9 15 -14 15Q-34 13 -44 4Z';
  const body = fin(pike ? '#c18736' : '#b05433')
    + p(pike ? 'M11 -7L22 -17L26 -13L28 -4M12 7L25 15L24 4' : 'M-10 -13L-4 -23L7 -21L12 -10M9 10L19 18L20 5', pike ? leaf : '#b06037', 2)
    + p(profile, pike ? '#718547' : '#597769', 2.3)
    + fill(pike ? 'M-43 3Q-9 5 27 2Q-5 13 -30 6Z' : 'M-40 3Q-10 8 26 2Q-18 25 -40 3Z', pike ? '#edd99e' : '#f69852')
    + fill(pike ? 'M-35 -4Q-17 -15 23 -6L-10 -7Z' : 'M-36 -4Q-16 -21 22 -6Q-17 -13 -36 -4Z', pine)
    + markings + p('M-21 4L-10 5L-6 12L-14 10Z', pike ? gold : '#cb5634', 1.6)
    + l('M-25 -6Q-20 2 -25 7M-43 2L-34 1', 1.5)
    + e(-31,-3,3,3,sun,1.4) + dot(-31,-3,1.7) + dot(-31.5,-3.7,.55,white);
  return frame(at(50, 50, body, -16), 1, 50, 50);
}

const steam = (x: number, y: number, k = 1) => at(x, y, l('M0 0C-8 -8 8 -10 0 -20', 2.9, '#675d4f'), 0, k);
const mark_cooked_fish =
  steam(32, 32, 0.8) + steam(46, 25, 0.9) + at(49, 52, cord('M-55 0L54 0', 4, wood, sand) + fish(true), -32, 0.92);
const mark_smoked_fish =
  cord('M10 16L90 16', 6, wood, sand) +
  [33, 66].map((x, i) => l('M' + x + ' 16v52', 3.2) + at(x, 58, fish(true), i ? 83 : 96, 0.72)).join('') +
  l('M26 24L40 24M59 25L72 25', 3.6, ink);
const drop = (clean: boolean) =>
  p('M50 8Q56 23 73 43Q96 79 54 91Q16 95 17 58Q18 45 39 24Z', clean ? '#4ba8c0' : '#a28b40') +
  fill('M21 56Q23 44 49 13L58 32L45 37L32 61Z', clean ? '#a5dfdc' : '#d8ba5d') +
  fill('M20 60Q25 84 51 73Q63 67 69 48L76 52Q85 81 55 89Q24 92 20 60Z', clean ? '#317496' : '#6a6335') +
  l('M29 58Q31 49 38 41M32 71L30 68', 4, white) +
  (clean
    ? glint(54, 54, 1.3) + l('M73 10L73 24M66 17L80 17M84 29H91M87 25L87 33', 3, pine) + l('M48 83L59 80', 2.6, mint)
    : l('M40 64Q46 58 53 63T71 60', 2.7, dark) +
      dot(47, 48, 3.4) +
      dot(59, 53, 2.4) +
      dot(44, 75, 2.6) +
      dot(61, 72, 4, bark));
const mark_dirty_water = drop(false);
const mark_clean_water = drop(true);
const root = (x: number, y: number, a: number, k = 1) =>
  at(
    x,
    y,
    p('M-26 4Q-26 -7 -12 -11L18 -12Q34 -8 26 6L11 11L-19 10Z', '#9a4626', 2.8) +
      fill('M-23 3L-20 -4L-12 -8L19 -10L14 -4L-8 6Z', '#e69334') +
      l('M-14 -7L-9 1M-4 -10L2 -2M4 -10L11 -5M-16 5L-11 7M-3 7H9', 2.3, dark) +
      e(21, -1, 7, 10.5, sun, 2) +
      l('M19 -6L21 0', 2, white),
    a,
    k,
  );
const mark_roast_roots = steam(33, 33, 0.85) + steam(48, 27, 0.78) + root(43, 53, -25, 1.23) + root(54, 72, 8, 1.27);
const mark_stew =
  steam(40, 29) +
  steam(55, 26, 0.94) +
  steam(69, 30, 0.72) +
  cord('M69 55C103 37 97 65 77 67M23 55C-2 39 3 64 25 66', 5, iron, silver) +
  p('M15 49H85L80 76Q76 91 44 89Q22 86 20 75Z', pine) +
  fill('M21 56L34 60L42 85L27 80Z', lake) +
  fill('M61 61L82 52L78 75L61 85Z', deep) +
  e(50, 48, 35, 14, silver, 3) +
  e(50, 49, 30, 10, '#be4928', 1.9) +
  p('M28 47L36 37L47 41L43 52L34 54ZM50 54L57 43L70 48L63 57Z', sun, 2) +
  sprig(49, 45, 45, 0.46) +
  l('M21 60Q46 73 80 60M28 75L31 79', 2.4, white) +
  dot(49, 49, 3, leaf) +
  dot(60, 39, 3, wood) +
  hatch(61, 82, 4, 3, 8, ink);
const mark_jam = jar(true);
const slice = (x: number, y: number, r: number) =>
  at(
    x,
    y,
    '<path fill-rule="evenodd" fill="#de7934" stroke="' +
      ink +
      '" stroke-width="3" d="M-27 -2Q-24 -20 -7 -17Q8 -15 14 -16Q32 -9 25 5Q29 21 6 20Q-27 18 -27 -2ZM-8 1Q-4 -5 7 -2Q15 6 0 6Z"/><path fill-rule="evenodd" fill="#f9d57e" stroke="' +
      bark +
      '" stroke-width="1.7" d="M-27 -4Q-24 -22 -7 -20Q8 -17 14 -19Q31 -14 25 2Q25 16 6 15Q-27 13 -27 -4ZM-8 -2Q-3 -8 8 -5Q13 3 -1 4Q-9 2 -8 -2Z"/>' +
      l('M-21 -4L-16 -3M-15 -13L-10 -9M15 -11L11 -8M-10 7L-8 5M12 6L16 9', 1.7, wood),
    r,
  );
const mark_dried_apple = slice(39, 40, -40) + slice(40, 69, 19) + slice(65, 58, -42);
// Refined materials
const board = (x: number, y: number, a: number, k = 1) =>
  at(
    x,
    y,
    p('M-39 -7L-26 -14L43 -11L42 5L29 14L-40 11Z', '#cc813f') +
      p('M-39 -7L-26 -14L43 -11L28 -4Z', '#ffcf80', 2.1) +
      p('M28 -4L43 -11L42 5L29 14Z', '#955431', 1.9) +
      l('M-35 -1L-17 -1Q-8 -5 0 -1L19 1M-32 6L-2 7M3 4L23 7M33 6L40 1M33 1L39 -3', 1.5, '#814328') +
      l('M-28 -8L-7 -9M-27 3L-2 3M4 9L18 10', 1.65, '#f9c875') +
      e(-8, 1, 4, 1.4, bark, 0),
    a,
    k,
  );
const mark_plank = board(44, 58, -29, 0.96) + board(55, 54, -30, 0.97) + board(47, 41, -32, 0.99);
const mark_pitch =
  p('M13 48L67 43L62 79Q44 90 19 81Z', wood) +
  l('M19 62L22 78M28 62L30 82M41 65L41 81M54 65L53 81', 2, dark) +
  p('M17 71Q35 79 64 70L63 79Q35 88 18 78Z', iron, 2) +
  e(40, 47, 27, 10, sand, 2.7) +
  p('M18 48Q21 42 43 42L63 32L69 39L56 46Q68 50 54 53Q46 55 47 66Q44 74 39 67L38 56L28 52Z', '#363037', 2.3) +
  cord('M60 41L89 11', 7, wood, sand) +
  l('M59 42L71 30', 13, ink) +
  l('M28 46L36 45M42 57L43 63M62 40L71 30', 2.5, '#a99fa4') +
  p('M74 69Q66 82 76 84Q89 84 74 69Z', ink, 2.5) +
  steam(35, 34, 0.85);
const coal = at(
  0,
  0,
  p('M-14 -18L-3 -24L14 -18L17 13L8 24L-13 15Z', '#393940') +
    p('M-14 -18L-3 -24L14 -18L4 -9Z', '#717074', 2.2) +
    fill('M4 -9L12 -15L16 13L8 21Z', '#222329') +
    l('M4 -9L5 3L0 7L2 13M-12 -6L-3 -1L-6 3L-5 16M7 8L12 6', 1.9, '#181719') +
    l('M-11 -13L-9 -8M-1 1L1 5M-5 -19L2 -16', 1.7, steel),
);
const mark_charcoal =
  at(32, 47, coal, -22, 1.15) +
  at(66, 42, coal, 34, 1.14) +
  at(49, 70, coal, 78, 1.06) +
  p('M75 83L80 73L91 79L86 87Z', iron, 2.5) +
  dot(23, 82, 3) +
  dot(29, 86, 2);
const mark_sailcloth = g(
  'rotate(-22 50 50)',
  p('M11 32Q13 17 26 20L85 27L78 75L19 72Q8 67 11 32Z', '#eac996') +
    fill('M19 25L81 30L79 48L15 43Z', white) +
    p('M10 45Q26 50 65 45L84 42L79 70L65 81L24 75Z', '#ffedbd', 2.2) +
    p('M13 52L83 52L81 62L18 61Z', rust, 1.6) +
    p('M28 44Q27 18 14 25Q0 34 15 61Q26 77 28 57Q28 38 19 35Q12 34 16 47L21 49L19 43', '#f6dbab', 2.4) +
    l('M30 67L36 67M40 68L46 68M51 69L57 69M62 70H67M34 30L59 31', 1.6) +
    p('M43 22L51 23L53 47L47 78L39 77L45 48Z', '#95603b', 2.3) +
    rivet(71, 66, 4),
);
const plate = (x: number, y: number, a: number) =>
  at(
    x,
    y,
    p('M-42 -6L-6 -22L42 0L40 6L6 23L-42 0Z', iron) +
      p('M-42 -6L-6 -22L42 0L7 17Z', steel, 2.3) +
      fill('M-29 -11L-18 -15L15 11L6 15ZM-11 -19L-8 -20L23 8L20 9Z', '#d5e3da') +
      l('M-29 -8L-12 -15M6 16V21M17 -4L24 -1M23 -3L27 -1', 1.5) +
      dot(-28, -6, 1.9) +
      dot(7, 10, 1.9) +
      dot(29, 0, 1.8),
    a,
  );
const mark_metal_sheet = plate(49, 61, -9) + plate(50, 49, -5) + plate(50, 37, -11);
const bolt = at(
  0,
  0,
  p('M-6 -24H7L6 29L0 33L-7 29Z', steel) +
    l('M-3 -19L-4 26', 2.4, white) +
    repeat(6, (i) => l('M-7 ' + (9 + 4 * i) + 'l14 -4', 1.7)) +
    p('M-16 -28L-8 -35L11 -34L16 -27L15 -17L-9 -16L-16 -19Z', iron) +
    p('M-16 -28L-8 -35L11 -34L16 -27L7 -25L-8 -25Z', silver, 2) +
    l('M-8 -25V-17M8 -24V-17', 1.6),
);
const nut =
  p('M-20 -5L-10 -16L9 -16L20 -5L19 7L10 17L-9 17L-21 8Z', iron) +
  p('M-20 -5L-10 -16L9 -16L20 -5L11 6L-10 6Z', silver, 2.4) +
  e(0, -5, 8.3, 5.2, deep, 2) +
  l('M-10 6V16M11 6V16M-8 -2Q0 -7 7 -2', 1.5);
const mark_hardware =
  at(35, 44, bolt, -34, 1.04) + at(66, 44, bolt, 34, 0.92) + at(34, 73, nut, -10, 1.1) + at(74, 71, nut, 18, 0.9);
// Tools and their missing parts
const axeBlade =
  p('M-20 -11L-7 -15L6 -14Q21 -15 30 -20Q42 0 28 22Q14 12 -5 12L-20 10Z', iron) +
  fill('M-18 -9L-6 -13L7 -12L26 -16L22 -6L-16 2Z', steel) +
  p('M21 -15L30 -20Q42 0 28 22L18 16Q28 1 21 -15Z', silver, 2) +
  l('M28 -14L31 -3M30 4L27 12M-14 -8L1 -11', 2, white) +
  l('M-9 -12L-8 10M-2 -5L4 -9M-1 -1L9 -9M11 -3L13 -5', 1.4) +
  fill('M-16 8L-17 1L-12 4L-9 1L-10 9ZM9 12L12 6L18 9L16 13Z', rust);
const mark_hatchet_head = at(37, 52, axeBlade + e(-3, -11, 7, 3, dark, 1.2), -20, 1.5);
const woodGrip =
  p('M-5 -17L5 -17Q3 23 8 40L12 64L8 73L-4 71Q0 57 -4 36Z', '#b86a36') +
  l('M-2 8L1 44L4 60M1 67L7 68', 2, '#f7bc5e') +
  l('M3 29L4 40M8 50L8 60', 1.5, bark);
const bind = (y = 11) => at(0, y, p('M-8 0L7 -1L9 13L-7 15Z', '#a55330', 2.35) + l('M-7 3L7 2M-6 7L8 6M-5 11L8 10', 2, sun));
const mark_hatchet = at(58, 29, woodGrip + axeBlade + bind(11), 36, 1.01);
const mark_hammer = at(
  64,
  33,
  woodGrip +
    bind(9) +
    p('M-33 -10L-18 -10L-13 -6L-8 -12L12 -12L18 -8L26 -9L26 11L17 11L13 8L8 12L-10 12L-15 6L-20 10L-34 10Z', iron) +
    p('M-34 -10L-22 -10L-22 10L-34 10ZM17 -8L26 -9L26 11L17 11Z', silver, 2) +
    fill('M-20 -7L-13 -3L-7 -10H10L16 -6L13 -2L-19 2Z', steel) +
    l('M-31 -7V5M-5 -7H8', 2.5, white) +
    rivet(1, 0, 4),
  40,
  0.99,
);
const mark_stone_knife = at(
  50,
  50,
  p('M-6 -2L7 -1L8 40L5 49L-7 49Z', wood) +
    l('M-3 12L-3 43', 2.7, sand) +
    rivet(1, 42, 2.6) +
    p('M-8 1L-14 -9L-11 -19L-13 -22L-9 -32L-10 -34L-2 -53L6 -43L13 -25L11 -21L14 -15L9 -3L6 2Z', iron) +
    fill('M-2 -49L0 -12L-8 -2L-12 -10L-7 -19L-11 -22L-6 -33L-8 -35Z', silver) +
    l('M-8 -6L3 -14L10 -13M0 -13L-1 -26L8 -31M-2 -29L-7 -33M2 -44L3 -35', 1.55) +
    bind(-2) +
    l('M-5 22L5 28M-5 29L5 35', 1.55, bark),
  44,
  1.04,
);
const mark_bailing_can =
  g(
    'rotate(-10 50 50)',
    l('M22 56Q9 9 44 9Q85 7 72 56', 4) +
      at(
        2,
        16,
        can('#c84227', '#eb7143', '#8d2d22') +
          p('M21 44Q48 53 79 44L79 62Q53 73 21 64Z', white, 2) +
          fill('M37 62L44 51L49 58L56 49L66 63Z', pine) +
          rivet(24, 42, 3.5),
        0,
        0.89,
      ) +
      cord('M34 11L58 10', 5, wood, sand),
  ) + at(84, 64, p('M0 -9Q-13 8 0 9Q11 7 0 -9Z', lake, 2.2), 14, 0.93);
const mark_pry_bar = at(
  48,
  48,
  p(
    'M-6 37L-6 -32Q-6 -51 12 -51Q30 -51 29 -27L25 -20L15 -25Q20 -41 10 -40Q5 -40 6 -31L6 37L12 50L3 56L0 47L-3 56L-12 53Z',
    iron,
  ) +
    l('M-2 35V-30Q-2 -48 15 -47M19 -45L23 -39M-8 51L-5 44', 2.5, silver) +
    p('M-8 -15L7 -17L8 20L-8 22Z', rust, 2.4) +
    repeat(6, (i) => l('M-7 ' + (i * 6 - 11) + 'l13 -4', 1.7, dark)) +
    l('M-4 -8V15', 2.3, '#e9904c'),
  40,
  0.98,
);
const blade =
  p('M-43 -9L43 -9L44 10' + 'l-3 -5l-4 6'.repeat(12) + 'L-44 6Z', steel, 2.45) +
  fill('M-40 -7L-5 -7L-10 0L-39 3ZM-1 -7H7L0 1H-9Z', silver) +
  l('M-37 -6L22 -6', 1.6, white) +
  dot(-36, -1, 2.4) +
  dot(36, -1, 2.4);
const mark_saw_blade = at(
  50,
  50,
  blade + p('M-11 -13L8 -14L15 12L-6 15Z', '#af773a', 2.5) + l('M-7 -10L8 5M-7 -6L6 8M-1 -10L9 1', 1.6, sun),
  -36,
  1.12,
);
const mark_saw = at(
  58,
  62,
  blade +
    cord('M-38 0L-36 -23L-25 -33L28 -33L39 -24L39 -3', 7, red, '#f3964e') +
    p('M-45 -21L-34 -22L-31 8L-41 8Z', wood, 2) +
    rivet(-38, -1, 3.4) +
    rivet(38, -1, 3.4),
  -33,
  0.94,
);
const hook = l('M0 -13V3C0 19 -21 17 -17 -2L-12 4', 3.5) + fill('M-18 -4L-10 3L-15 4Z', ink);
const mark_fishing_rod =
  cord('M13 86Q46 25 85 11', 4, '#c98334', sun) +
  cord('M12 87L27 63', 10, wood, sand) +
  e(37, 72, 11, 11, iron, 2.9) +
  e(37, 72, 6, 6, gold, 2) +
  l('M37 72L48 78M36 61L86 11L84 73', 1.8) +
  dot(48, 78, 3) +
  at(84, 68, hook, 0, 0.95) +
  e(85, 46, 5.8, 10, red, 2.2) +
  l('M81 42H89', 3.5, white) +
  l('M44 41L49 46M59 26L63 32M77 13L81 18', 2.4);
const mark_wrench = at(
  50,
  51,
  p(
    'M-7 28L-8 -17Q-29 -30 -11 -48L-9 -32L3 -29L10 -36L7 -51Q29 -36 8 -15L7 26Q26 38 7 51L7 40L-1 36L-8 40L-8 51Q-25 39 -7 28Z',
    steel,
  ) +
    fill('M4 -15L15 -30L12 -43L16 -39L17 -30L6 -15L5 28L13 37L10 44L9 39L2 34Z', iron) +
    l('M-4 -13L-4 24M-12 -27L-15 -35M-10 34L-7 31', 2.4, white) +
    l('M1 -11V21', 3, iron) +
    l('M-9 -24L-4 -20M4 30L6 33', 1.6) +
    p('M-7 -7L7 -9L7 18L-7 20Z', pine, 2) +
    l('M-6 -2L7 -4M-6 4L7 2M-6 10L7 8M-6 16L7 14', 1.6, mint),
  43,
  1.04,
);
const mark_lens = g(
  'rotate(-25 50 50)',
  e(50, 55, 41, 32, '#a25229', 3) +
    e(50, 49, 41, 32, gold, 2.7) +
    e(50, 49, 34, 26, lake, 2.6) +
    fill('M19 46Q25 24 55 25L70 32L35 68Q17 59 19 46ZM44 71L73 35L78 41L54 72Z', mint) +
    l('M26 43Q32 35 43 33M40 75L53 76M65 62L71 59', 3.3, white) +
    glint(45, 49, 1.3) +
    hatch(38, 85, 6, 4, 4),
);
const mark_lodestone =
  at(
    3,
    6,
    rock('#6a7b84', '#495762', '#34414d', '#262934') +
      l('M20 61L38 43L43 46L59 35L70 38L75 33M54 40L58 53L66 58', 2.2, silver),
    0,
    0.86,
  ) +
  nail(75, 75, 81, 0.65) +
  nail(89, 44, 49, 0.62) +
  l('M18 29L12 22M25 23L21 14M80 26L86 21', 2.6, rust);
const mark_radio_crystal =
  p('M16 55L84 54L76 81Q45 96 23 81Z', '#b66a2a') +
  fill('M26 62L43 65L45 85L33 82Z', gold) +
  e(50, 54, 34, 13, sun) +
  e(50, 55, 26, 8, bark, 1.9) +
  p('M28 56L24 35L39 27L40 17L57 9L71 21L65 34L79 42L67 58L45 62Z', '#586080') +
  fill('M41 18L56 11L64 20L52 25L53 45L44 49ZM27 36L38 30L40 41L29 46Z', '#a0bcca') +
  fill('M55 27L69 22L63 36L73 43L60 57L52 58Z', '#383651') +
  l('M39 27L44 54L51 59M26 35L42 42M41 18L53 26L69 21M46 47L64 34M27 72Q47 83 78 71', 2) +
  l('M43 21L45 34M27 66L40 70', 2.7, white) +
  glint(55, 25, 0.86) +
  hatch(58, 83, 5, 3, 6);
// The route and Dad’s things
const chart =
  p('M10 21L39 13L61 21L89 13L91 76L63 87L39 78L11 87Z', '#f7e0a5') +
  fill('M39 15L60 22L62 84L40 77Z', '#dcb779') +
  fill('M12 35L24 27L32 35L34 51L24 56L40 68L40 76L18 63L12 74ZM89 25L80 34L69 34L71 46L88 51Z', '#73aea4') +
  l('M39 15L40 78M61 24L63 83M13 41L23 33L28 40M81 38L88 33M74 72L86 68M72 77L82 74', 1.3, bark);
const mark_beacon_bearing = g(
  'rotate(-8 50 50)',
  chart +
    l('M30 68L73 31', 3.4, rust) +
    l('M64 32L74 29L73 40M20 62L33 72M32 60L22 72', 3, wine) +
    e(76, 28, 10, 10, 'none', 2.3) +
    p('M48 59L48 48L60 50L51 53Z', red, 1.45),
);
const flying =
  p('M26 14Q41 8 57 20Q73 32 92 24L66 44L88 58Q68 65 52 54Q42 46 26 51Z', '#d3412c') +
  fill('M29 17Q44 12 55 22L51 40L47 28L29 24ZM54 48L61 25Q69 32 82 29L69 38L64 54Z', '#ef6738') +
  fill('M30 44L46 41L50 51L39 48L29 49ZM52 52L60 25L61 49L77 58L66 58Z', '#9e2a22') +
  p('M26 14L34 13L33 49L26 51Z', white, 1.9) +
  l('M54 21L50 38M68 44L64 45', 1.5, wine);
const mark_signal_flag = g(
  'rotate(8 45 50)',
  cord('M23 90V10', 5, wood, sand) + flying + e(23, 10, 5, 5, gold, 2) + l('M18 13L29 18M18 48L29 53', 2.4),
);
const loon =
  p('M5 36L23 28Q32 12 46 23Q53 30 48 41Q44 46 61 47Q77 50 93 65L85 72Q32 87 25 52L24 39Z', '#273d3e') +
  fill('M31 46Q33 61 51 66Q68 71 88 65Q44 87 30 61Z', white) +
  p('M6 36L25 29L26 39Z', '#c99755', 1.7) +
  l('M29 41L46 38', 4.5, white) +
  l('M32 39L33 43M37 38L38 42M42 37L43 41', 1.2) +
  dot(34, 30, 4, wine) +
  dot(35, 29, 2.5, '#ff633b') +
  fill('M38 52Q57 40 83 63Q59 69 38 52Z', pine) +
  l('M43 53L49 51M51 57L57 54M58 60L64 57M67 62L72 60', 2.5, white) +
  l('M30 27Q37 20 44 28', 1.6, steel);
const mark_carved_figurehead =
  p('M24 67L82 59L83 80L33 86L24 81Z', '#b6612f') + l('M34 78L67 75M42 82L56 80', 1.7, sand) + loon;
const mark_dads_spoon = at(
  55,
  41,
  l('M0 -23V34', 3) +
    e(0, -29, 6, 7, 'none', 3.7) +
    p('M0 -26Q10 -27 17 4Q20 26 3 30Q-13 32 -16 16Q-17 -5 -7 -20Z', red) +
    fill('M-6 26Q11 24 9 -10L15 5L15 17L10 24L4 28Z', wine) +
    p('M-13 -7Q0 3 14 6L16 19Q-2 16 -15 6Z', white, 1.7) +
    l('M-6 -14L-2 -20M-11 10L-9 15', 2.5, sun) +
    dot(1, 25, 2.4) +
    at(1, 43, hook + l('M0 3C0 19 19 16 17 0L11 5', 3), 0, 0.97),
  28,
  1,
);
const mark_berry_pail =
  cord('M14 47Q13 7 53 9Q85 10 85 44', 3, iron, silver) +
  e(50, 44, 38, 11, iron) +
  at(21, 25, jar(), -11, 0.46) +
  at(53, 16, jar(), 9, 0.47) +
  p('M12 43Q50 61 88 43L81 80Q48 95 19 80Z', '#dbbd7d') +
  fill('M21 49L37 53L38 85L28 82Z', white) +
  fill('M65 52L85 46L79 79L61 85Z', '#ae8554') +
  l('M16 56Q48 71 84 56M19 75Q49 89 81 74', 3.5, rust) +
  rivet(19, 49, 3) +
  rivet(81, 49, 3) +
  at(50, 71, berry(0, 0, -5, 0.55) + sprig(1, -3, 72, 0.32));
const mark_chain_link = at(
  51,
  51,
  cord('M-23 -19H23C49 -19 49 19 23 19H-23C-49 19 -49 -19 -23 -19', 14, '#ad4e2a', '#e3844b') +
    l('M-26 -22L-18 -22M6 -22H21M-41 4L-39 10M-12 16L14 16', 2.4, '#f7b372') +
    l('M-10 -26L-7 -12M-7 -26L-4 -12M-4 -26L-1 -12M17 13L23 20M-22 19L-24 25M35 10L40 12', 1.9, dark) +
    dot(11, -15, 2, bark) +
    dot(-32, 11, 2.3, bark),
  -39,
  1,
);
const compass =
  e(50, 14, 10, 10, 'none', 4) +
  e(50, 14, 10, 10, 'none', 1.65, gold) +
  p('M42 20H58V31H42Z', gold, 2) +
  e(50, 57, 37, 36, '#a3602b', 3) +
  e(50, 54, 37, 35, gold, 2.6) +
  e(50, 54, 30, 29, white, 2.8) +
  repeat(16, (i) => g('rotate(' + 22.5 * i + ' 50 54)', l('M50 28V' + (i % 4 === 0 ? 34 : 31), i % 4 === 0 ? 2.6 : 1.5))) +
  g(
    'rotate(27 50 54)',
    p('M50 28L58 54L50 79L42 54Z', deep, 2.3) + p('M50 28L58 54L42 54Z', red, 1.8) + l('M50 35L47 50', 1.9, '#ff9662'),
  ) +
  e(50, 54, 4, 4, gold, 2) +
  l('M19 48Q22 33 33 29M70 78L78 70', 2.5, white);
const mark_pilot_compass = compass;
const mark_dads_tin = g(
  'rotate(-11 50 50)',
  p('M17 58L22 20Q23 14 30 14L83 17Q91 17 89 24L82 57Z', '#a7412f') +
    p('M23 53L28 21L83 23L76 55Z', gold, 2) +
    p('M9 66L20 47L82 50L90 69L89 82Q89 88 83 88L14 85Q8 84 9 79Z', rust) +
    p('M10 67L19 49L81 50L89 69L85 72L13 71Z', '#633e32', 1.9) +
    g(
      'rotate(10 47 45)',
      p('M29 24H69V66H29Z', white, 2.2) +
        p('M34 29L65 29L64 58H33Z', steel, 1.4) +
        fill('M34 50L45 35L52 46L64 38L64 57H34Z', iron) +
        dot(42, 43, 4) +
        dot(55, 40, 4.5) +
        fill('M36 57L38 48L45 46L49 52L52 45L59 45L62 57Z', ink),
    ) +
    l('M16 78L80 80', 2.4, gold) +
    p('M41 72H57V82H41Z', gold, 1.9),
);
const mark_message_bottle = g('rotate(12 50 50)', jar(false, true));
// Shore camp
const flames =
  p('M40 70Q14 58 32 28L38 40Q53 28 48 6Q72 21 67 40L75 31Q89 57 63 71Z', '#eb5223') +
  fill('M48 69Q28 57 40 45L44 50L55 27L64 51L71 46Q76 62 59 69Z', '#ffb51b') +
  fill('M45 65L53 48L61 64L57 71Z', white) +
  dot(33, 18, 3, red) +
  dot(73, 21, 2.6, gold);
const mark_fire =
  flames +
  at(49, 76, cord('M-35 0H35', 11, wood, sand) + e(33, 0, 5, 6, sand, 1.9), 18) +
  at(49, 74, cord('M-35 0H35', 11, bark, wood) + e(-34, 0, 6, 6, sand, 2.4), -16) +
  at(5, 67, rock('#cfbca1', steel, iron, deep), 0, 0.25) +
  at(72, 63, rock(silver, steel, iron, deep), 0, 0.25);
const mark_bench =
  cord('M29 38L15 87M71 38L84 86M25 49L34 75M67 45L60 76', 9, wood, sand) +
  cord('M23 67L78 68', 7, bark, wood) +
  at(48, 42, board(0, 0, -2), 0, 1.04) +
  p('M56 32V13H66V20H76V12H84V33Z', iron) +
  cord('M58 23H47M47 17V28', 3, steel, silver) +
  rivet(16, 42) +
  rivet(75, 42);
const brick =
  p('M16 49L83 50L80 81Q50 88 20 82Z', '#b24b30') +
  p('M16 49L33 38H70L83 50Z', wood, 2.3) +
  l('M18 60H82M19 72H81M31 73V82M64 73V82M46 60V72M25 60V72M70 60V72M36 50V60M59 50V60', 1.8, dark) +
  l('M22 53H32M39 53H55M29 64H42', 1.8, '#e59859');
const mark_smoker =
  steam(40, 23, 0.83) +
  steam(56, 22, 0.96) +
  p('M18 45H80V90H18Z', wood) +
  p('M18 44L79 44V55H18Z', bark, 1.6) +
  p('M11 46L47 22L88 46Z', iron) +
  l('M26 41L46 28L60 36', 2.8, silver) +
  p('M30 53H67V89H30Z', dark) +
  at(49, 67, fish(true), 90, 0.42) +
  rivet(74, 65, 3.4);
const mark_forge =
  at(5, 15, brick, 0, 0.92) +
  p('M7 30H71V39L93 35Q85 53 65 53L60 58L67 70H30L38 54Q12 52 7 30Z', iron) +
  p('M7 29H72V39H11Z', steel, 2.2) +
  l('M13 32H60M42 64L47 54', 2.4, silver) +
  l('M34 21L27 12M47 18L49 6M61 21L70 12', 4, red) +
  dot(16, 18, 2.8, gold);
// Fittings and hulls
const water = l('M16 81Q24 77 34 81T53 81T73 81L84 80M29 89Q38 86 47 89L63 88', 2.5, lake);
const hull = (n = 1) =>
  p('M4 32Q49 51 96 22Q85 73 39 74Q13 73 4 32Z', red) +
  p('M4 32Q52 45 96 22L86 40Q45 65 12 46Z', '#b06537', 2.5) +
  fill('M16 57Q50 73 88 44Q48 94 16 57Z', wine) +
  l('M12 47Q44 68 87 40', 4.4, sun) +
  l('M10 37Q43 51 90 29', 1.9, '#f8c265') +
  (n > 1
    ? l('M21 40L23 50M33 42L35 53M48 41L50 53M62 37L66 49M74 34L77 43', 3.4, dark) + l('M28 39L30 52M58 37L62 51', 3.3, sand)
    : '') +
  [
    n === 0 ? l('M27 53L36 62L31 65L37 74', 3.5) + l('M27 70L37 72M39 71L46 66M38 72L43 62', 2.7, lake) : '',
    n === 1 ? p('M21 52L40 55L45 70L28 67Z', sand, 2) + l('M26 58L31 58M35 64L40 64', 2) : '',
    n === 3 ? p('M71 51L96 22Q93 54 65 68Z', steel, 2.3) + rivet(77, 54) + rivet(86, 41) : '',
  ].join('');
const hullArt = (tier: number) => water + (tier === 3 ? hull(tier) : at(6, 4, hull(tier), 0, 0.89));
const box = (c: string, h: string, s: string) =>
  p('M8 35L32 24L91 30L89 74L65 86L10 80Z', c) +
  p('M9 35L33 23L91 30L66 43Z', h, 2.4) +
  p('M66 43L91 30L89 74L65 86Z', s, 2.4) +
  l('M12 51L66 57L89 44M13 64L65 71L88 57', 1.7, dark) +
  l('M15 39L57 45M15 55L50 59M15 69L37 71', 2, h);
const rack =
  box('#c17f42', '#f5bc65', bark) +
  p('M10 35L31 25L89 31L66 43Z', '#503b30', 2) +
  l('M19 38L21 79M57 42L57 84', 6.8, dark) +
  l('M19 38L21 79M57 42L57 84', 3.4, wood) +
  rivet(19, 44) +
  rivet(57, 48);
const mark_cargo_rack = rack + l('M10 28L65 34L90 21M10 28V38M65 34V42M90 21V31', 4.3, dark);
const mark_planter =
  at(5, 19, rack, 0, 0.91) +
  sprig(38, 54, -28, 1.15) +
  sprig(40, 53, 49, 1.32) +
  sprig(62, 58, 48, 0.84) +
  berry(53, 45, -10, 0.61) +
  berry(65, 39, 10, 0.54);
const mark_rain_catcher =
  cord('M18 24V86M82 24V86', 5, wood, sand) +
  p('M13 21Q54 33 87 20L57 62H45Z', mint) +
  fill('M19 27L47 54L49 30L57 48L72 30L55 60H45Z', lake) +
  at(27, 53, can(steel, silver, iron), 0, 0.43) +
  l('M34 10L29 18M57 8L52 19M71 9L67 16M50 62V68', 3.2, lake);
const mark_firebox =
  at(0, 1, brick) +
  p('M11 79L84 80L92 86L88 92L8 88Z', steel, 2.4) +
  at(9, 2, flames, 0, 0.79) +
  p('M36 78V64Q52 53 63 64V78Z', dark, 2) +
  l('M43 70H57', 3, gold);
const mark_fishing_rig =
  at(5, 10, mark_fishing_rod, 0, 0.67) +
  at(33, 16, mark_fishing_rod, 0, 0.68) +
  at(4, 31, hull(2), 0, 0.81) +
  l('M15 93H76', 2.8, lake);
const float =
  at(37, 8, g('rotate(-90 50 50)', hull(2)), 0, 0.86) +
  cord('M16 21L22 84', 10, wood, sand) +
  cord('M17 34L69 30M18 70L75 65', 5, wood, sand) +
  p('M21 38L51 36L55 61L24 65Z', '#db9751', 2.5) +
  l('M23 45L52 43M25 56L54 52M26 48L50 45', 1.8, bark);
const mark_outrigger_port = float + dot(16, 22, 5, red);
const mark_outrigger_starboard = g('translate(100 0) scale(-1 1)', float) + dot(84, 22, 5, pine);
const mark_mast_sail =
  cord('M44 8L49 88', 5, wood, sand) +
  p('M44 18Q16 44 9 75L44 67Z', white) +
  p('M50 12Q87 34 89 76L53 65Q63 41 50 12Z', '#f5d08a') +
  p('M56 54L86 62L89 72L54 62Z', rust, 1.8) +
  l('M20 66L34 39M64 28L76 49', 1.6, wood) +
  water;
const mark_rudder =
  at(
    52,
    51,
    cord('M-4 -41V35M-27 -37H11', 6, wood, sand) +
      p('M2 -18L18 -12L29 8L26 39L1 39Z', red) +
      p('M3 20L27 11V18L2 29Z', sun, 1.6) +
      l('M7 -10L17 -4L22 6', 2.5, '#ff9a53') +
      p('M-10 -17H9V-8H-10ZM-10 19H8V27H-10Z', steel, 2.4) +
      rivet(-3, -12) +
      rivet(-4, 23),
    29,
  ) + water;
const lantern = at(
  0,
  0,
  e(0, -22, 10, 11, 'none', 3) +
    p('M-17 -14H17L20 19L13 27H-13L-19 19Z', sun) +
    p('M0 -9Q17 11 2 19Q-12 17 -6 3L-1 9Z', white, 1.9, wood) +
    p('M-22 -13L-13 -24H12L21 -13ZM-19 18H20L23 29H-23Z', iron, 2.8) +
    l('M-12 -12L-14 17M13 -13L15 17', 2.1) +
    l('M-13 22H8', 2, silver),
);
const mark_lantern_mast =
  cord('M24 90V14H70', 7, wood, sand) +
  cord('M24 41L47 16', 5, bark, wood) +
  at(63, 51, lantern) +
  l('M90 34L95 28M89 54L96 55M55 87L51 94', 3, gold);
const mark_canopy =
  p('M10 69Q9 32 26 25L64 16Q87 12 92 65L52 81Z', '#c9ad6b') +
  p('M10 69Q9 25 30 25Q52 26 53 81Z', pine, 2.4) +
  p('M19 68Q18 39 30 38Q40 39 43 76Z', deep, 2) +
  p('M42 22L53 19Q75 29 77 71L66 75Q62 31 42 22Z', rust, 2) +
  l('M33 28L40 34L46 56M53 29L58 45', 2.5, white) +
  at(0, 41, g('scale(1 .65)', hull(2)));
const mark_map_table =
  cord('M22 45L18 85M79 44L85 84M55 49L56 90', 8, wood, sand) +
  p('M9 43L37 18L90 30L89 47L57 71L10 60Z', wood) +
  at(13, 14, g('scale(1 .75)', mark_beacon_bearing), 6, 0.83) +
  at(57, 31, mark_lens, 0, 0.32);
const mark_winch =
  cord('M16 87L23 42L74 13M25 58L55 27', 8, wood, sand) +
  e(75, 14, 9, 9, iron) +
  l('M81 15L83 65', 3.5) +
  at(83, 69, hook) +
  at(4, 38, mark_steel_cable, 1, 0.56) +
  rivet(74, 14, 4);
const mark_radio =
  cord('M51 41L86 7', 3, iron, silver) +
  dot(86, 7, 4) +
  p('M10 36L24 28H90V77L78 86H10Z', bark) +
  p('M10 36H78V86H10Z', '#ae6034', 2.5) +
  p('M17 43H70V56H17Z', sand, 2) +
  l('M21 49H61M26 45V49M32 46V48M44 45V49M54 45V49', 1.55) +
  l('M41 44V54', 2.6, red) +
  repeat(4, (i) => l('M20 ' + (62 + i * 5) + 'h26', 2.5)) +
  e(61, 70, 10, 10, iron) +
  rivet(61, 70, 4.5) +
  l('M53 15L60 22M61 9L67 15', 2.7, lake);
const mark_flag = at(6, 0, mark_signal_flag, 0, 0.85) + at(5, 44, g('scale(1 .67)', hull(2)), 0, 0.93);
const mark_figurehead = at(0, 5, loon, 0, 0.87) + g('translate(100 42) scale(-1 .72)', hull(2));
const chest = (c: string, h: string, s: string, metal: string, hi: string) =>
  box(c, h, s) +
  p('M17 37L38 26L46 27L26 39L26 81L17 80ZM48 41L68 29L77 30L57 42L57 84L48 84Z', metal, 2.4) +
  l('M10 51L64 57L88 44', 3.4) +
  p('M32 49L44 50L43 64L33 64Z', hi, 2) +
  dot(38, 57, 2) +
  [20, 51].map((x) => rivet(x + 1, 45) + rivet(x + 1, 75)).join('');
const mark_plank_chest = chest('#d88840', '#edb262', '#9a4c2d', bark, sun) + l('M33 74L42 75M72 60L83 54', 1.7, sand);
const mark_tin_trunk = chest(steel, silver, iron, deep, sand) + l('M32 71H44M74 72L84 67', 3.5, silver);
const mark_sea_chest =
  p('M8 36Q11 5 48 11Q83 10 91 31L68 44Z', pine) +
  chest(pine, lake, deep, iron, gold) +
  p('M8 35Q17 12 41 17Q65 18 66 42Z', pine, 2.5) +
  l('M23 37Q22 21 36 17M53 39Q52 21 43 17', 6, iron) +
  e(38, 60, 7, 8, gold, 2) +
  dot(38, 60, 2);

// All drawings share one square. Set the optical centre from the painted bounds, including the ends of strokes.
// Construct the strings once so that every slot, recipe and toast reuses the same markup.
function frame(body: string, scale: number, x: number, y: number): string {
  return (
    '<svg class="iw-ico" viewBox="0 0 100 100" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">' +
    '<g transform="translate(50 50) scale(' +
    scale +
    ') translate(-' +
    x +
    ' -' +
    y +
    ')">' +
    body +
    '</g></svg>'
  );
}
export const illustrations = {
  driftwood: frame(mark_driftwood, 0.9775, 50, 50),
  log: frame(mark_log, 0.9775, 50, 52.5),
  birch_bark: frame(mark_birch_bark, 1.0482, 51, 50),
  spruce_gum: frame(mark_spruce_gum, 1.0265, 51.875, 50.5),
  fiber: frame(mark_fiber, 1.0265, 51, 50.125),
  stone: frame(mark_stone, 1.0116, 49.5, 52.75),
  clay: frame(mark_clay, 1.0296, 49.75, 51.75),
  scrap_metal: frame(mark_scrap_metal, 0.9667, 50.5, 49),
  nails: frame(mark_nails, 1.061, 52.75, 43.375),
  wire: frame(mark_wire, 0.9613, 48, 49.375),
  cloth: frame(mark_cloth, 1.0, 50, 52),
  rope: frame(mark_rope, 0.8969, 50.5, 51.875),
  glass_jar: frame(mark_glass_jar, 1.0296, 50, 50.25),
  tin_can: frame(mark_tin_can, 1.15, 50, 53.75),
  seeds: frame(mark_seeds, 1.0087, 49.25, 52.125),
  copper_coil: frame(mark_copper_coil, 1.0029, 49.875, 49.125),
  battery: frame(mark_battery, 1.0235, 50, 48.25),
  steel_cable: frame(mark_steel_cable, 0.9613, 49.625, 49.75),
  plank: frame(mark_plank, 0.9915, 50.375, 47.5),
  pitch: frame(mark_pitch, 1.0419, 53.25, 45.75),
  charcoal: frame(mark_charcoal, 1.0235, 50, 53.25),
  sailcloth: frame(mark_sailcloth, 1.0419, 45, 49),
  metal_sheet: frame(mark_metal_sheet, 0.9831, 49.25, 49.625),
  hardware: frame(mark_hardware, 0.9587, 48.625, 50.75),
  berries: frame(mark_berries, 0.9886, 50.5, 46),
  apple: frame(mark_apple, 1.0205, 49.375, 47.875),
  cattail_root: frame(mark_cattail_root, 1.0116, 50.75, 45),
  mushroom: frame(mark_mushroom, 0.9431, 51.125, 49.875),
  raw_fish: frame(mark_raw_fish, 0.9508, 52.5, 47),
  dirty_water: frame(mark_dirty_water, 1.0058, 49.125, 49.75),
  clean_water: frame(mark_clean_water, 1.0058, 54, 49.75),
  cooked_fish: frame(mark_cooked_fish, 0.933, 48.625, 44.125),
  roast_roots: frame(mark_roast_roots, 1.0875, 52.5, 50),
  stew: frame(mark_stew, 0.8992, 49.875, 48.25),
  smoked_fish: frame(mark_smoked_fish, 0.956, 50, 51.125),
  jam: frame(mark_jam, 1.0296, 50, 50.25),
  dried_apple: frame(mark_dried_apple, 1.0419, 52.75, 53.75),
  bailing_can: frame(mark_bailing_can, 0.9355, 51.5, 50.75),
  stone_knife: frame(mark_stone_knife, 1.0265, 48.125, 49.625),
  hatchet: frame(mark_hatchet, 0.9831, 53.5, 50.75),
  pry_bar: frame(mark_pry_bar, 0.938, 50.375, 52.625),
  saw: frame(mark_saw, 0.9858, 54.875, 58.5),
  hammer: frame(mark_hammer, 0.9431, 52.625, 48.875),
  fishing_rod: frame(mark_fishing_rod, 0.9886, 48.25, 50.5),
  wrench: frame(mark_wrench, 0.9482, 49.75, 50.875),
  hatchet_head: frame(mark_hatchet_head, 0.9534, 46.375, 42.5),
  saw_blade: frame(mark_saw_blade, 0.9231, 50.875, 54.875),
  lens: frame(mark_lens, 1.0265, 50.875, 51.875),
  lodestone: frame(mark_lodestone, 1.0, 52, 47.75),
  radio_crystal: frame(mark_radio_crystal, 1.0545, 50, 48.75),
  beacon_bearing: frame(mark_beacon_bearing, 0.956, 50.25, 50),
  signal_flag: frame(mark_signal_flag, 0.964, 54.75, 46.375),
  carved_figurehead: frame(mark_carved_figurehead, 0.956, 49, 52.25),
  message_bottle: frame(mark_message_bottle, 0.9971, 48.125, 50.125),
  dads_spoon: frame(mark_dads_spoon, 0.9613, 46.375, 52),
  berry_pail: frame(mark_berry_pail, 1.0357, 49.75, 47),
  chain_link: frame(mark_chain_link, 0.928, 50.875, 51),
  pilot_compass: frame(mark_pilot_compass, 0.9405, 50, 48.25),
  dads_tin: frame(mark_dads_tin, 1.0265, 53.625, 51.125),
  fire: frame(mark_fire, 0.964, 50.875, 49.625),
  bench: frame(mark_bench, 0.9803, 49.625, 52.25),
  smoker: frame(mark_smoker, 0.964, 49.5, 46.375),
  forge: frame(mark_forge, 0.9613, 50, 49.25),
  leaky_canoe: frame(hullArt(0), 1.0296, 50.5, 56.25),
  patched_canoe: frame(hullArt(1), 1.0296, 50.5, 56.25),
  ribbed_canoe: frame(hullArt(2), 1.0296, 50.5, 56.25),
  long_canoe: frame(hullArt(3), 0.9158, 50, 55.375),
  cargo_rack: frame(mark_cargo_rack, 1.0116, 49.5, 53.125),
  rain_catcher: frame(mark_rain_catcher, 1.0175, 50, 49),
  firebox: frame(mark_firebox, 0.9915, 50, 49.375),
  fishing_rig: frame(mark_fishing_rig, 0.9721, 50.75, 54.5),
  outrigger_port: frame(mark_outrigger_port, 0.933, 55.375, 51),
  outrigger_starboard: frame(mark_outrigger_starboard, 0.933, 44.625, 51),
  planter: frame(mark_planter, 0.9943, 48.875, 55),
  mast_sail: frame(mark_mast_sail, 0.9667, 49, 48),
  rudder: frame(mark_rudder, 0.8788, 50, 49.75),
  lantern_mast: frame(mark_lantern_mast, 0.9886, 57.75, 52),
  canopy: frame(mark_canopy, 0.9158, 50, 52.25),
  map_table: frame(mark_map_table, 1.0357, 49.5, 56.5),
  winch: frame(mark_winch, 0.9667, 46, 48.5),
  radio: frame(mark_radio, 1.0296, 50, 45.25),
  flag: frame(mark_flag, 0.9667, 51.5, 46),
  figurehead: frame(mark_figurehead, 0.9158, 50, 58.125),
  plank_chest: frame(mark_plank_chest, 1.0116, 49.5, 54.625),
  tin_trunk: frame(mark_tin_trunk, 1.0116, 49.5, 54.625),
  sea_chest: frame(mark_sea_chest, 1.0116, 49.5, 48),
};

export const hullIcons = [
  illustrations.leaky_canoe,
  illustrations.patched_canoe,
  illustrations.ribbed_canoe,
  illustrations.long_canoe,
];
