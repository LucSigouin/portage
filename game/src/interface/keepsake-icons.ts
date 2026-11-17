/**
 * The five keepsakes of Dad's envelope (BUILD.md section 6), drawn in the same hand as every item icon
 * (`interface/icons.ts`): a 24-unit grid, one pen weight, the theme's inks and a watercolour wash behind.
 * Kept in their own file so the side lakes' part adds one line to `ITEM_ICONS`.
 */
const RUST = 'var(--iw-rust)';
const OCHRE = 'var(--iw-ochre)';
const GREY = 'var(--iw-ink-soft)';
const BRIGHT = 'var(--iw-paper-bright)';

const line = (d: string): string => `<path d="${d}"/>`;
const tint = (d: string, colour: string): string => `<path d="${d}" fill="${colour}"/>`;
const dot = (x: number, y: number): string => `<circle cx="${x}" cy="${y}" r=".55" class="iw-dot"/>`;
const drawn = (pen: string, wash: string, washColour: string): string =>
  `<svg class="iw-ico" viewBox="0 0 24 24" aria-hidden="true"><g class="iw-wash" fill="${washColour}">${wash}</g>`
  + `<g class="iw-pen">${pen}</g></svg>`;

/** A teardrop spoon hung from a cedar twig: red, with its white band. */
const SPOON = 'M11 9.6c-2.7 1.9-3.8 5.2-2.8 8.2.8 2.3 2.7 3.3 4.2 2.2 1.7-1.4 1.7-4.6.5-7.3-.6-1.4-1.1-2.3-1.9-3.1Z';
/** The lard pail's body, its rim drawn apart. */
const PAIL = 'M5.8 9.6 7.1 20.2c.1.6.5.9 1.1.9h7.6c.6 0 1-.3 1.1-.9l1.3-10.6';
/** The tin's body, its lid open on its hinge behind. */
const TIN = 'M3.6 12h16.8v6.8c0 .9-.7 1.6-1.6 1.6H5.2c-.9 0-1.6-.7-1.6-1.6Z';

export const KEEPSAKE_ICONS = {
  dads_spoon: drawn(
    line('M2.6 4.6c3.6-1 7.6-1.1 11.6-.2 2.2.5 4.4.4 6.6-.4') + line('M7 4.2 5.4 2.4M15.6 4.5l1.4-2')
    + line('M11 4.4v3.6') + '<circle cx="11" cy="8.8" r=".9"/>' + line(SPOON)
    + line('M12.2 20.4c.3 1.3 1.7 1.6 2.4.5M12.2 20.4l-.6 1.4'),
    line(SPOON) + tint('M8.7 13.4c1.6-.5 3.3-.5 4.8 0l.3 2.4c-1.7-.5-3.4-.5-5.1 0Z', BRIGHT), RUST,
  ),
  berry_pail: drawn(
    line(PAIL) + '<ellipse cx="12" cy="9.6" rx="6.2" ry="1.6"/>' + line('M5.9 9.4C6.1 2.8 17.9 2.8 18.1 9.4')
    + line('M8.8 9v-2h2.6v2M12.8 9V6.8h2.6V9') + line('M7.6 14.6c2.9.8 5.9.8 8.8 0'),
    line(`${PAIL}Z`) + tint('M8.8 9v-2h2.6v2ZM12.8 9V6.8h2.6V9Z', BRIGHT), GREY,
  ),
  // One link, its hole open to the paper, and the ends of the links it held on either side.
  chain_link: drawn(
    '<ellipse cx="12" cy="12" rx="7.6" ry="4.4" transform="rotate(-35 12 12)"/>'
    + '<ellipse cx="12" cy="12" rx="4.6" ry="1.7" transform="rotate(-35 12 12)"/>'
    + line('M2.6 19.4c-.9-1.5-.2-3.2 1.5-3.8M21.4 4.6c.9 1.5.2 3.2-1.5 3.8'),
    '<ellipse cx="12" cy="12" rx="7.6" ry="4.4" transform="rotate(-35 12 12)"/>'
    + `<ellipse cx="12" cy="12" rx="4.6" ry="1.7" transform="rotate(-35 12 12)" fill="${BRIGHT}"/>`, RUST,
  ),
  pilot_compass: drawn(
    '<circle cx="12" cy="13.2" r="7.4"/><circle cx="12" cy="13.2" r="5.2"/><circle cx="12" cy="4.4" r="1.3"/>'
    + line('M12 8.6 13.4 13.2 12 17.8 10.6 13.2Z') + line('M12 8v.9M17.2 13.2h-.9M6.8 13.2h.9') + dot(12, 13.2),
    '<circle cx="12" cy="13.2" r="7.4"/>' + tint('M12 8.6 13.4 13.2H10.6Z', RUST), OCHRE,
  ),
  dads_tin: drawn(
    line(TIN) + line('M4 11.8 6.6 5.6c.2-.5.6-.8 1.2-.8h11c.7 0 1.1.6.9 1.2L17.6 11.8')
    + line('M8.4 11.8 9.8 7.6h6.4l-.9 4.2') + line('M10.6 9.4h3.6') + line('M6.2 15.4h11.6M6.2 17.6h7.4'),
    line(TIN) + tint('M8.4 11.8 9.8 7.6h6.4l-.9 4.2Z', BRIGHT), RUST,
  ),
} as const;
