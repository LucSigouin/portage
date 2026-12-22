import { redrawPrint, hasPrint } from '../beta/art/prints.ts';
import { PLACES_BY_ID } from '../data/places.ts';

/** Small ink landscapes printed on the crew's arrival slips. Reuse the same
 * drawing throughout a reveal. The paper, wash and chop have separate clocks. */
const prints = new Map<string, string>();

function pine(x: number, y: number, size: number, ink: string, lean = 0): string {
  return `<path fill="${ink}" transform="translate(${x} ${y}) rotate(${lean}) scale(${size})" d="M0-61 5-44 3-46 9-35 5-36 12-24 7-26 16-14 9-15 18-7 2-10 1 1H-1L-2-10-16-7-10-15-14-13-7-25-11-22-4-37-9-34-3-46-5-44Z"/>`;
}

const cabin = `<path fill="#a06439" d="M56 67V49L69 39 96 43 101 52V68Z"/><path fill="#49383a" d="M52 52 69 36 95 39 105 52 78 51 68 41 55 53ZM87 41V31H92V41ZM64 66V55H70V66Z"/>
  <path fill="#ffda7a" d="M78 54H86V60H78ZM90 54H96V60H90Z"/><path d="M88 28Q77 25 92 21T101 14" stroke="#617278" stroke-width="2" fill="none" opacity=".65"/>`;
const bell = `<path d="M69 67 71 31H91L93 67ZM78 27V18H82V27Z" fill="#ede3be" stroke="#423c3c" stroke-width="2"/>
  <path fill="#973827" d="M64 34 80 8 98 35Z"/><path fill="#333a39" d="M75 53V44A6 7 0 1 1 87 44V53Z"/>
  <path fill="#e5b354" d="M77 50Q79 49 79 45Q81 40 84 45Q84 48 86 50Z"/>`;
const tower = `<g fill="none" stroke="#263d41" stroke-width="2"><path d="M64 66 72 30H90L99 67M70 32 94 48H68L97 64M92 32 67 48 94 48 65 64M64 30H98"/></g>
  <path d="M69 29V16H93V29Z" fill="#c6784b" stroke="#283d41" stroke-width="2"/><path d="M64 17 79 8 98 17Z" fill="#783e30"/><path d="M72 20H90" stroke="#f5de8a" stroke-width="4"/>`;
const fire = `<path fill="#494143" d="M66 66 98 58 101 63 70 70ZM66 60 68 56 102 67 97 71Z"/>
  <path fill="#c44729" d="M78 62Q67 57 74 40L80 47Q86 38 81 26Q95 39 92 48L98 42Q101 56 89 63Z"/>
  <path fill="#ffc14c" d="M80 62Q74 57 83 47L83 55 90 46Q93 55 86 62Z"/>`;
const plane = `<g transform="rotate(-8 79 52)"><path fill="#dc8f24" stroke="#614134" stroke-width="2" d="M43 47 69 45 77 36 92 38 103 50 114 46 119 32 125 33 124 57 46 59Z"/>
  <path d="M56 35H110M56 64H107M63 58V65M96 58V65M41 40V64" stroke="#283c42" stroke-width="3"/><path d="M82 40H92L99 48H81Z" fill="#344a50"/></g>`;
const canoe = `<path d="M50 72Q77 80 119 71L108 81 63 82Z" fill="#ae3723" stroke="#373b37" stroke-width="1.6"/><path d="M79 69 96 87" stroke="#6c4128" stroke-width="2.8"/>`;

function landmark(id: string): string {
  switch (id) {
    case 'steeple_rock':
      return bell;
    case 'scrapyard_bar':
    case 'cabin_roofs':
    case 'orchard_hill':
    case 'the_boathouse':
    case 'dads_lean_to':
      return cabin;
    case 'fire_tower_ridge':
      return tower;
    case 'plane_bay':
      return plane;
    case 'the_beacon':
    case 'home_knoll':
    case 'supper_rock':
      return fire;
    case 'leaning_pine':
      return pine(69, 68, 1.03, '#25453e', 22);
    default:
      return canoe;
  }
}

export function placeInk(id: string): string {
  if (import.meta.env?.MODE === 'beta' && hasPrint(id)) {
    const key = 'beta:' + id;
    const print = prints.get(key) ?? redrawPrint(id);
    prints.set(key, print);
    return print;
  }
  return originalPlaceInk(id);
}

export function originalPlaceInk(id: string): string {
  const known = prints.get(id);
  if (known) return known;
  const place = PLACES_BY_ID[id];
  const mark = landmark(place.islandId);
  const variant = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 0);
  const sun = 41 + (variant % 23);
  const scene = `<svg viewBox="0 0 156 96" aria-hidden="true" focusable="false">
    <g filter="url(#iw-inkbleed)">
      <path fill="#e2bf76" opacity=".52" d="M14 59 23 36 41 31 25 30 56 18 109 19 127 30 112 32 140 46 148 62Z"/>
      <circle cx="${sun}" cy="31" r="18" fill="#c34c2c"/>
      <path fill="#849995" d="M8 56Q28 46 39 48L64 33 81 44 105 28 149 55 145 64H9Z"/>
      <path fill="#5e8072" d="M7 58Q39 47 59 54T122 42L149 58 141 67 6 66Z"/>
      <path fill="#669292" d="M2 67 147 63 154 71 131 74 149 76 115 83 123 85 73 90 36 86 10 81 27 77 4 75Z"/>
      <path stroke="#f8e7b1" stroke-width="2.5" d="M22 71H80M38 75H72M42 79H61M48 83H65M105 76H133M88 83H109"/>
      ${Array.from({ length: 11 }, (_, i) => pine(14 + 12 * i, 65, 0.25 + ((variant + 17 * i) % 11) / 45, '#3e6353')).join('')}
      <path d="M4 68Q15 53 33 60L62 63 86 59 144 64 140 68Z" fill="#243e38"/>
      ${mark}
      ${pine(26, 67, 0.92, '#1d403b', -4)}${pine(12, 70, 0.57, '#263e3a', 3)}${pine(41, 70, 0.55, '#2b5146')}
      ${pine(136, 68, 0.82, '#193d3a', 5)}${pine(118, 67, mark === plane ? 0.37 : 0.59, '#244942')}
      <path fill="none" stroke="#233638" stroke-width="2" d="M${sun + 9} 11q5 0 7 4 1-4 6-5m2-4q4 0 5 3 1-3 5-3"/>
    </g></svg>`;
  prints.set(id, scene);
  return scene;
}
