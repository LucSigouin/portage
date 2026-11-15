/**
 * Written by `tools/lake-snap.mjs`, not by hand: the portages, places, spawn and goal of
 * each lake layout, snapped onto the wobbling shores. Run the tool again after a shape changes.
 */
export interface LakeSpotPoint { x: number; z: number }

export interface LakeSpots {
  portages: { id: string; kind: 'portage'; from: string; to: string; path: LakeSpotPoint[] }[];
  places: { id: string; waterId: string; islandId?: string; x: number; z: number; room: number; landing: LakeSpotPoint }[];
  spawn: { waterId: string; x: number; z: number; landing: LakeSpotPoint };
  goal: { waterId: string; x: number; z: number; landing: LakeSpotPoint };
}

const NONE: LakeSpots = {
  portages: [],
  places: [],
  spawn: { waterId: '', x: 0, z: 0, landing: { x: 0, z: 0 } },
  goal: { waterId: '', x: 0, z: 0, landing: { x: 0, z: 0 } },
};

export const LAKE_SPOTS: Record<'a' | 'b' | 'c', LakeSpots> = {
  a: {
    portages: [
      { id: 'a-p1', kind: 'portage', from: 'lower-bay', to: 'west-pond', path: [{ x: -460.7, z: 576.9 }, { x: -541.1, z: 570.6 }, { x: -606.7, z: 634.6 }, { x: -682, z: 638.3 }] },
      { id: 'a-p2', kind: 'portage', from: 'launch-arm', to: 'east-lake', path: [{ x: 445.5, z: 1014.9 }, { x: 503.1, z: 997.7 }, { x: 531.5, z: 935.6 }, { x: 582.7, z: 912.8 }] },
      { id: 'a-p3', kind: 'portage', from: 'broadwater', to: 'far-east', path: [{ x: 859.9, z: -332 }, { x: 877.5, z: -393.5 }, { x: 838.3, z: -454.7 }, { x: 847.3, z: -513.8 }] },
      { id: 'a-p4', kind: 'portage', from: 'north-arm', to: 'west-lake', path: [{ x: -732, z: -456.6 }, { x: -759.9, z: -482.8 }, { x: -803.2, z: -478.6 }, { x: -832.2, z: -499.5 }] },
      { id: 'a-p5', kind: 'portage', from: 'headwater', to: 'high-tarn', path: [{ x: 331.3, z: -1099.3 }, { x: 398, z: -1098.6 }, { x: 448.6, z: -1155.2 }, { x: 510.5, z: -1162.5 }] },
    ],
    places: [
      { id: 'a-01', waterId: 'launch-arm', x: 65.6, z: 1205.4, room: 16, landing: { x: 41.6, z: 1191 } },
      { id: 'a-02', waterId: 'launch-arm', x: -514.5, z: 1186.6, room: 14, landing: { x: -489.6, z: 1194.1 } },
      { id: 'a-03', waterId: 'launch-arm', x: 375.5, z: 1093.7, room: 16, landing: { x: 363.6, z: 1064 } },
      { id: 'a-04', waterId: 'lower-bay', x: -338.2, z: 777.4, room: 18, landing: { x: -329.6, z: 748.7 } },
      { id: 'a-05', waterId: 'lower-bay', islandId: 'a-i4', x: -133, z: 707, room: 9, landing: { x: -133, z: 744.5 } },
      { id: 'a-06', waterId: 'lower-bay', x: -5.6, z: 869.3, room: 14, landing: { x: 7.8, z: 847 } },
      { id: 'a-07', waterId: 'broadwater', islandId: 'a-i1', x: 128, z: 314, room: 14, landing: { x: 185, z: 314 } },
      { id: 'a-08', waterId: 'broadwater', islandId: 'a-i2', x: -36, z: 138, room: 9, landing: { x: -74, z: 138 } },
      { id: 'a-09', waterId: 'broadwater', x: -347.7, z: 273.5, room: 18, landing: { x: -318.3, z: 267.7 } },
      { id: 'a-10', waterId: 'broadwater', x: 310.8, z: 430.4, room: 18, landing: { x: 284, z: 417 } },
      { id: 'a-11', waterId: 'broadwater', islandId: 'a-i3', x: 488, z: 95, room: 10, landing: { x: 488, z: 132 } },
      { id: 'a-12', waterId: 'broadwater', x: 920.7, z: -83.8, room: 16, landing: { x: 893.9, z: -91.8 } },
      { id: 'a-13', waterId: 'broadwater', x: 290.9, z: -214.9, room: 16, landing: { x: 276.5, z: -190.9 } },
      { id: 'a-14', waterId: 'north-arm', x: -56.8, z: -279.9, room: 16, landing: { x: -80.8, z: -265.5 } },
      { id: 'a-15', waterId: 'north-arm', x: -694, z: -735.2, room: 16, landing: { x: -666.6, z: -740.7 } },
      { id: 'a-16', waterId: 'north-arm', islandId: 'a-i5', x: -561.5, z: -630, room: 7, landing: { x: -526, z: -630 } },
      { id: 'a-17', waterId: 'headwater', islandId: 'a-i6', x: -46, z: -1119, room: 9, landing: { x: -46, z: -1158.5 } },
      { id: 'a-18', waterId: 'headwater', x: -210.2, z: -1158.1, room: 16, landing: { x: -182.4, z: -1147 } },
      { id: 'a-19', waterId: 'headwater', x: 237.3, z: -973.7, room: 14, landing: { x: 232.2, z: -999.2 } },
      { id: 'a-20', waterId: 'west-pond', x: -851, z: 732.8, room: 14, landing: { x: -824.4, z: 711.5 } },
      { id: 'a-21', waterId: 'east-lake', x: 806.5, z: 577, room: 14, landing: { x: 779.7, z: 568.9 } },
      { id: 'a-22', waterId: 'far-east', x: 794.8, z: -935.9, room: 14, landing: { x: 787.3, z: -911 } },
      { id: 'a-23', waterId: 'west-lake', x: -968.1, z: -712.2, room: 14, landing: { x: -942.2, z: -714.8 } },
      { id: 'a-24', waterId: 'high-tarn', x: 797.7, z: -1384.2, room: 14, landing: { x: 788, z: -1360.1 } },
    ],
    spawn: { waterId: 'launch-arm', x: -390.5, z: 1362.5, landing: { x: -387.4, z: 1346.8 } },
    goal: { waterId: 'headwater', x: 69, z: -1349.8, landing: { x: 66.6, z: -1334 } },
  },
  b: NONE,
  c: NONE,
};
