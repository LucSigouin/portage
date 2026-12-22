/** Menu controls and the illustrated fittings and stations they open. */
import { illustrations } from './illustrations.ts';
import type { AttachmentId } from '../data/index.ts';

const RUST = 'var(--iw-rust)';
const OCHRE = 'var(--iw-ochre)';
const GREY = 'var(--iw-ink-soft)';

const line = (d: string): string => `<path d="${d}"/>`;
const tint = (d: string, colour: string): string => `<path d="${d}" fill="${colour}"/>`;

const drawn = (pen: string, wash: string, washColour: string): string =>
  `<svg class="iw-ico" viewBox="0 0 24 24" aria-hidden="true"><g class="iw-wash" fill="${washColour}">${wash}</g>`
  + `<g class="iw-pen">${pen}</g></svg>`;

const HULL = 'M2.500 13.800c2.800 1.300 6 1.900 9.500 1.900s6.700-.6 9.500-1.900c-1.200 4.200-4.700 6.600-9.500 6.600s-8.300-2.400-9.500-6.600Z';
const HAMMER_HEAD = 'M8.600 5.300 13 3l1.500 2.700-4.400 2.300Z';

/** The canoe builder: the hull, and a hammer over it. */
export const BUILDER_ICON = drawn(
  line(HULL) + line('M8.300 15.500v4.300M15.700 15.500v4.300') + line(HAMMER_HEAD) + line('M11.800 6.700l3.600 5.700') + line('M14.600 12.900l1.700-1'),
  line(HULL) + tint(HAMMER_HEAD, GREY), RUST,
);

/** Crafting tabs are a subset of the parts shown in the builder. */
export const STATION_ICON_IDS = ['firebox'] satisfies AttachmentId[];

export const fittingIcon = (id: AttachmentId): string => illustrations[id];

/** The icon of a tab of the boat's menu: the canoe builder, or a crafting attachment. */
const BAG = 'M4 9Q4 6 8 6L16 5.8Q20 6 20 10L19.6 19Q19 21 17 21L7 21Q4 21 4 18Z';
export const PACK_ICON = drawn(
  line(BAG + ' M9 6V4Q12 1 15 4V6 M4 10Q11 14 20 10M7 11L7 15M16.5 11L16.5 15M9 16L15.4 16L15 20.6H9ZM2 12L4 12V19H2ZM20 12H22V19H20Z'),
  line(BAG) + tint('M6 11L8 11.4L8 15H6ZM16 11.5L18 11L18 15H16Z', RUST), OCHRE,
);
const POT = 'M3 10Q8 12 15 10L14 20Q9 22 4 20ZM3 10V8Q8 6 15 8V10M5 9L12 9';
const BRUSH = 'M14 14Q18 12 19 6L16 4Q12 5 11 10ZM16 4L20 1.5Q23 .8 22 4L19 6M12 8L16 11M13 13L14 11';
export const PAINT_ICON = drawn(line(POT + BRUSH), line(POT) + tint(BRUSH, OCHRE), RUST);
export const stationIcon = (tab: 'builder' | 'camp' | 'paint' | AttachmentId): string =>
  tab === 'camp' ? PACK_ICON : tab === 'paint' ? PAINT_ICON : tab === 'builder' ? BUILDER_ICON : fittingIcon(tab);

/** An open hand, for what is made with no station at all (the crafting panel, Round 4). */
const HAND = 'M9.500 21v-3.600L6.600 13.800c-.800-1.100.700-2.300 1.600-1.400l1.500 1.500V6c0-1.300 1.900-1.300 1.900 0v5.200V4.300c0-1.300 1.900-1.300 1.900 0v6.900V4.900'
  + 'c0-1.300 1.900-1.300 1.900 0v6.500V7.200c0-1.300 1.900-1.300 1.900 0v7.600c0 2.500-.500 4.400-1.300 6.200Z';
const HAND_ICON = drawn(line(HAND), line(HAND), OCHRE);

/** The same marks for the crafting panel's lines about a station that is not here: a fire, a bench, a smoker, a forge. */
const COT = 'M2 13L22 12.5V16L2 16.5ZM3.5 16.5V20M20.5 16V19.5M2 13L2 7M22 12.5V10';
const QUILT = 'M9 12.8V8.3Q12 7 17 7.8Q21 8 21 12.5Z';
export const STATION_KIND_ICON: Record<'hands' | 'fire' | 'bench' | 'smoker' | 'forge' | 'bed', string> = {
  bed: drawn(line(COT + QUILT + 'M3 13Q2 9 6 9Q9 9 9 12.8M13 8V12.7M16 8V12.5'), line(COT) + tint(QUILT, RUST), OCHRE),
  hands: HAND_ICON,
  fire: illustrations.fire,
  bench: illustrations.bench,
  smoker: illustrations.smoker,
  forge: illustrations.forge,
};
