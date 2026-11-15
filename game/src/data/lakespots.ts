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
      { id: 'a-p1', kind: 'portage', from: 'lower-bay', to: 'west-pond', path: [{ x: -458.8, z: 579.6 }, { x: -521.6, z: 577.9 }, { x: -570.2, z: 630.3 }, { x: -628.6, z: 636.2 }] },
      { id: 'a-p2', kind: 'portage', from: 'launch-arm', to: 'east-lake', path: [{ x: 384.5, z: 1060.2 }, { x: 440.6, z: 1043.5 }, { x: 468.2, z: 983 }, { x: 518.1, z: 960.9 }] },
      { id: 'a-p3', kind: 'portage', from: 'broadwater', to: 'far-east', path: [{ x: 860.4, z: -324 }, { x: 875.1, z: -375 }, { x: 842.5, z: -425.7 }, { x: 850, z: -474.7 }] },
      { id: 'a-p4', kind: 'portage', from: 'north-arm', to: 'west-lake', path: [{ x: -721.9, z: -452.3 }, { x: -756, z: -484.2 }, { x: -808.8, z: -479.1 }, { x: -844.2, z: -504.6 }] },
      { id: 'a-p5', kind: 'portage', from: 'headwater', to: 'high-tarn', path: [{ x: 338.3, z: -1101.8 }, { x: 404.9, z: -1101.1 }, { x: 455.3, z: -1157.5 }, { x: 517, z: -1164.8 }] },
    ],
    places: [
      { id: 'a-01', waterId: 'launch-arm', x: 114.1, z: 1234.4, room: 16, landing: { x: 84.9, z: 1216.9 } },
      { id: 'a-02', waterId: 'launch-arm', x: -522.7, z: 1184.2, room: 14, landing: { x: -497.8, z: 1191.7 } },
      { id: 'a-03', waterId: 'launch-arm', x: 377.5, z: 1098.8, room: 16, landing: { x: 367.1, z: 1072.8 } },
      { id: 'a-04', waterId: 'lower-bay', x: -325.7, z: 735.7, room: 18, landing: { x: -314.2, z: 697.4 } },
      { id: 'a-05', waterId: 'lower-bay', islandId: 'a-i4', x: -65, z: 743, room: 9, landing: { x: -65, z: 775 } },
      { id: 'a-06', waterId: 'lower-bay', x: -67.6, z: 972.7, room: 14, landing: { x: -54.2, z: 950.4 } },
      { id: 'a-07', waterId: 'broadwater', islandId: 'a-i1', x: 116, z: 338, room: 14, landing: { x: 168, z: 338 } },
      { id: 'a-08', waterId: 'broadwater', islandId: 'a-i2', x: -48, z: 142, room: 9, landing: { x: -88, z: 142 } },
      { id: 'a-09', waterId: 'broadwater', x: -373.2, z: 278.6, room: 18, landing: { x: -343.7, z: 272.7 } },
      { id: 'a-10', waterId: 'broadwater', x: 399.4, z: 474.7, room: 18, landing: { x: 372.5, z: 461.3 } },
      { id: 'a-11', waterId: 'broadwater', islandId: 'a-i3', x: 476, z: 79, room: 10, landing: { x: 476, z: 128.5 } },
      { id: 'a-12', waterId: 'broadwater', x: 942.7, z: -77.2, room: 16, landing: { x: 915.9, z: -85.2 } },
      { id: 'a-13', waterId: 'broadwater', x: 289.4, z: -212.3, room: 16, landing: { x: 274, z: -186.6 } },
      { id: 'a-14', waterId: 'north-arm', x: 75.2, z: -359.1, room: 16, landing: { x: 49.5, z: -343.7 } },
      { id: 'a-15', waterId: 'north-arm', x: -706.3, z: -732.7, room: 16, landing: { x: -678.8, z: -738.2 } },
      { id: 'a-16', waterId: 'north-arm', islandId: 'a-i5', x: -549.5, z: -646, room: 7, landing: { x: -509.5, z: -646 } },
      { id: 'a-17', waterId: 'headwater', islandId: 'a-i6', x: -54, z: -1151, room: 9, landing: { x: -54, z: -1201.5 } },
      { id: 'a-18', waterId: 'headwater', x: -430.3, z: -1246.1, room: 16, landing: { x: -404.3, z: -1235.7 } },
      { id: 'a-19', waterId: 'headwater', x: 235.2, z: -984, room: 14, landing: { x: 230.1, z: -1009.5 } },
      { id: 'a-20', waterId: 'west-pond', x: -799.2, z: 739.3, room: 14, landing: { x: -778.9, z: 723.1 } },
      { id: 'a-21', waterId: 'east-lake', x: 804.1, z: 576.2, room: 14, landing: { x: 777.3, z: 568.2 } },
      { id: 'a-22', waterId: 'far-east', x: 796.5, z: -941.6, room: 14, landing: { x: 789, z: -916.7 } },
      { id: 'a-23', waterId: 'west-lake', x: -1007.4, z: -708.3, room: 14, landing: { x: -981.5, z: -710.8 } },
      { id: 'a-24', waterId: 'high-tarn', x: 803.5, z: -1398.6, room: 14, landing: { x: 793.8, z: -1374.5 } },
    ],
    spawn: { waterId: 'launch-arm', x: -385.7, z: 1338.4, landing: { x: -382.5, z: 1322.7 } },
    goal: { waterId: 'headwater', x: 72.8, z: -1375.5, landing: { x: 70.5, z: -1359.7 } },
  },
  b: NONE,
  c: NONE,
};
