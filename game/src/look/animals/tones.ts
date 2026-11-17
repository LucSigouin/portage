/**
 * The animals' colours, in the same key as `PAL` and the wild country's `WILD` (`world/wilds.ts`): a few washes
 * the palette has no word for (a loon's black, a heron's blue-grey, a moose's legs). Everything else is `PAL`'s.
 */
import { PAL } from '../b2/palette.js';

export const FUR = {
  loonBlack: '#26292e', loonHead: '#2a3836', loonWhite: PAL.paper, loonChick: '#8a8478', loonChickPale: '#b8b0a2',
  heronBlue: '#7f8f9c', heronPale: '#c7cbc6', heronNeck: '#a9a49c', heronDark: '#353a42', heronLegs: '#5c5249', heronBill: '#d9b047',
  beaver: '#6c4e37', beaverDark: '#4b3628', beaverTail: '#3b3836',
  otter: '#4f3c2f', otterBack: '#3f3027', otterThroat: '#b6a487',
  moose: '#3a2d26', mooseHump: '#2e2420', mooseLegs: '#a69c8e', mooseMuzzle: '#4b3b32', antler: '#c8b48e', antlerDark: '#a8946c',
  gullWhite: '#f5f1e8', gullMantle: '#b7bfc4', gullTip: '#2b2c31', gullBill: '#e0bf4f', gullSpot: PAL.rust, gullLegs: '#d6a596',
  gullYoung: '#9f8b74', gullYoungDark: '#7b6957',
  jay: '#8e9193', jayDark: '#4a4c52', jayPale: '#ece6d8',
  raven: '#1e1f25', ravenSheen: '#2a3240',
  water: PAL.foam,
  eye: PAL.ink,
} as const;
