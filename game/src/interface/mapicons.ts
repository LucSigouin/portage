import type { MapMarkerModel } from '../client/contracts.ts';

// One drawing for each pin and its notebook entry. Keep the silhouette readable
// at chart scale, with the same dark ink, ochre and vermilion as the paper.
function miniature(drawing: string, extra = ''): string {
  // Keep SVG indentation out of the text of notebook rows and buttons.
  const ink = drawing.replace(/\n\s*/g, '');
  return `<svg class="iw-ico iw-map-ink${extra}" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="#3b271e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ink}</svg>`;
}

const canoe = miniature(`
  <path d="M4 26l11 1m4-1 8-1" stroke="#35666a"/>
  <path d="M9 20 23 6m-2-1 3 3" stroke-width="3.6"/>
  <path d="M9 20 23 6" stroke="#f4bd5d" stroke-width="1.6"/>
  <path fill="#c13d22" d="M1 11q11 7 30-1-3 12-15 13Q5 24 1 11Z"/>
  <path d="M4 14q10 5 24-1" stroke="#ffda82"/>
  <path fill="#f5b544" d="m15 14-4-1-6 5-1 5 5-1 5-5Z" stroke-width="1.5"/>
`);

const tent = miniature(`
  <path d="m9 4 4 6m1-6-5 7"/>
  <path fill="#e68b30" d="m11 7 11 1 9 16-11 2Z"/>
  <path d="m15 10 7 13 5-1" stroke="#ffcc56"/>
  <path fill="#ffe29a" d="m1 26 10-19 10 19Z"/>
  <path fill="#27474a" d="m6 26 5-11 5 11Z"/>
  <path d="M1 27h23"/>
`);

const flag = miniature(`
  <path d="M3 28q5-3 11-1m-6 0L6 5" stroke-width="2.6"/>
  <path fill="#e79a26" d="M6 6q6-4 12-1t12 0l-5 7 4 6q-6 3-12 0T7 19Z"/>
  <path d="M8 8q5-3 10 0t8 0" stroke="#ffe595"/>
  <path d="m14 9 3 4-3 3-3-4Z" fill="#a63120" stroke="none"/>
`);

const survivor = miniature(`
  <path d="M3 28q1-10 11-10t13 10" fill="#428181"/>
  <path d="M9 18q6 5 13 0l-1 5-5 5Z" fill="#d54d29"/>
  <path d="M9 9h14l-1 6q-1 6-7 6t-6-6Z" fill="#ffce89"/>
  <path d="M7 12q0-6 4-8l8 1 3-1 3 8" fill="#c17a38"/>
  <path d="M2 11q11 3 27 0-4 5-14 4T2 11Z" fill="#f4b94e"/>
`);

// The traveller shoulders an inverted canoe at the portage.
const carry = miniature(`
  <path d="M14 20 8 29m7-9 6 3 2 6" stroke-width="3.6"/>
  <path d="m11 13-3 8 8 2 3-10Z" fill="#497b71"/>
  <circle cx="16" cy="11" r="4" fill="#ffc276"/>
  <path d="m16 19 6-3 2-7" stroke-width="2.8"/>
  <path d="M1 10Q5 2 15 2q12 0 16 8Q18 7 1 10Z" fill="#d54b25"/>
  <path d="M7 6q8-3 17 0" stroke="#ffc36c" stroke-width="1.6"/>
`);

export const shorePack = miniature(`
  <path fill="#578078" d="M5 14h22l3 12-5 1H5l-3-1Z"/>
  <rect x="7" y="5" width="18" height="24" rx="4" fill="#bd7438"/>
  <path d="M7 10h18v6l-9 3-9-3Z" fill="#ecc273"/>
  <rect x="4" y="3" width="24" height="7" rx="3" fill="#79a291"/>
  <path d="M11 3v7m10-7v7m-5 6v6" stroke-width="3"/>
`);

export const safeColour = (color: string): string => /^#[0-9a-fA-F]{6}$/.test(color) ? color : 'none';

function toque(color: string): string {
  return miniature(`
    <circle cx="19" cy="5" r="4" fill="#ffdfaa"/>
    <path class="iw-wash" fill="${safeColour(color)}" d="M5 21Q5 6 17 7q10 1 10 14Z"/>
    <path d="M10 16q1-5 5-6" stroke="#fff4ca" opacity=".7"/>
    <path fill="${safeColour(color)}" d="M4 20q11-4 24-1l1 7q-12-2-26 1Z"/>
    <path d="M8 21v4m5-5v4m6-4v4m5-4v4" stroke-width="1.4"/>
  `, ' iw-toque');
}

function position(degrees: number): string {
  // North is to the right on the landscape chart. Bearings increase clockwise.
  return miniature(`
    <circle cx="16" cy="16" r="14.5" fill="#fffae1"/>
    <circle cx="16" cy="16" r="12" stroke="#c79043" stroke-width="1.5"/>
    <g transform="rotate(${Number.isFinite(degrees) ? degrees : 0} 16 16)">
      <path d="M7 7 29 16 7 25l4-9Z" fill="#d3321b"/>
      <path d="m10 10 16 6H12Z" fill="#ff8a44" stroke="none"/>
    </g>
  `);
}

const drawings = { canoe, respawn: tent, quest: flag, survivor, carry };

export function mapSymbol(marker: MapMarkerModel): string {
  if (marker.kind === 'player') return position(marker.headingDegrees ?? 0);
  if (marker.kind === 'crew') return toque(marker.color ?? '#628780');
  return drawings[marker.kind];
}

const glass = '<circle cx="12" cy="12" r="9" fill="#b3d7cd"/><path d="M6 11q1-5 6-5" stroke="#ffffea"/>'
  + '<path d="m19 19 9 9" stroke-width="6"/><path d="m20 20 8 8" stroke="#c7893e" stroke-width="3"/>';
const plus = '<path d="M7 12h10m-5-5v10" stroke-width="2.6"/>';
export const mapTools = {
  locate: miniature(`
    <circle cx="16" cy="16" r="11" fill="#ffebad"/>
    <path d="M16 1v6m0 18v6M1 16h6m18 0h6" stroke-width="2.6"/>
    <path d="m22 9-4 9-9 5 4-10Z" fill="#cc4526"/>
  `),
  out: miniature(glass + '<path d="M7 12h10" stroke-width="2.6"/>'),
  in: miniature(glass + plus),
  whole: miniature(`
    <path d="m2 7 9-4 10 4 9-4v22l-9 4-10-4-9 4Z" fill="#ffda88"/>
    <path d="m11 3 10 4v22l-10-4Z" fill="#e8b26a"/>
    <path d="m5 19 5-6 9 5 8-8" stroke="#397a79" stroke-width="3"/>
  `),
  book: miniature(`
    <rect x="6" y="3" width="21" height="26" rx="2" fill="#bb522e"/>
    <path d="M10 4v24m4-18h9m-9 5h6" stroke="#ffe5aa"/>
    <path d="M3 8h5m-5 8h5m-5 8h5"/>
  `),
  hide: miniature('<path d="m8 6 11 10L8 26M25 5v22" stroke-width="3.2"/>'),
  close: miniature('<path d="m6 5 20 21M25 5 6 26" stroke="#8f3422" stroke-width="4"/>'),
};
