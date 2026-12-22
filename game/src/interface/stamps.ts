/** The stamp beside an item's kind on its card (feedback 67): what sort of thing it is, by shape first and colour second. */
import type { ItemStamp } from '../client/contracts.ts';

const stamp = (lines: string): string => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'
  + `${lines}</svg>`;

export const STAMPS: Readonly<Record<ItemStamp, string>> = {
  food: stamp('<path d="M12 7.2C9 4.400 4 6.200 4 11.200s4 9.800 8 9.800 8-4.800 8-9.800-5-6.800-8-4Z"/><path d="M12 7.200c0-2 1-3.700 3-4.500"/>'),
  drink: stamp('<path d="M12 2.800c4 5 6.300 7.900 6.300 11.300a6.300 6.300 0 0 1-12.600 0C5.700 10.700 8 7.800 12 2.800Z"/><path d="M9 14.500c.2 1.500 1.100 2.500 2.500 2.900"/>'),
  material: stamp('<path d="M3.200 15 16 5.200l4.800 4L8 19Z"/><path d="m3.200 15 4.800 4M7.300 12l4.600 4M11.600 8.700l4.600 4"/>'),
  part: stamp('<path d="M5 8.500h14v11H5Z"/><path d="M5 12.300h14M9 8.500V5h6v3.500M9.500 12.300v3h5v-3"/>'),
  tool: stamp('<path d="m5 20.800 9.700-11.600"/><path d="m11 5.300 3.100-2.100 6.700 6-2 2.900-3.100-1-2.900-2Z"/>'),
  key: stamp('<circle cx="8" cy="8.500" r="4.200"/><path d="m11 11.500 8.500 8.500M16 16.500l2.300-2.300M18.800 19.300l1.700-1.700"/>'),
};
