/**
 * The portages, places, spawn and goal of the lake layout (C, the braid), snapped onto the wobbling shores. Written by a tool,
 * `tools/lake-snap.mjs`, until it went with layouts A and B (2026-12-07): a change now is made here by hand,
 * and `tests/lakes.test.ts` checks each mark against its shore.
 */
export interface LakeSpotPoint { x: number; z: number }

export interface LakeSpots {
  portages: { id: string; kind: 'portage'; from: string; to: string; path: LakeSpotPoint[] }[];
  places: { id: string; waterId: string; islandId?: string; x: number; z: number; room: number; landing: LakeSpotPoint }[];
  spawn: { waterId: string; x: number; z: number; landing: LakeSpotPoint };
  goal: { waterId: string; x: number; z: number; landing: LakeSpotPoint };
}

export const LAKE_SPOTS: Record<'c', LakeSpots> = {
  c: {
    portages: [
      { id: 'c-p1', kind: 'portage', from: 'c-braid-south', to: 'c-s1', path: [{ x: -58, z: 781.2 }, { x: -134.7, z: 759.2 }, { x: -211.2, z: 808.2 }, { x: -284.9, z: 796.9 }] },
      { id: 'c-p2', kind: 'portage', from: 'c-braid-south', to: 'c-s2', path: [{ x: 495, z: 480 }, { x: 554, z: 490 }, { x: 627, z: 444 }, { x: 705, z: 482 }] },
      { id: 'c-p3', kind: 'portage', from: 'c-braid-north', to: 'c-s3', path: [{ x: 548.6, z: -192.6 }, { x: 600.2, z: -167.4 }, { x: 660.4, z: -192.5 }, { x: 711.2, z: -175.2 }] },
      { id: 'c-p4', kind: 'portage', from: 'c-waist', to: 'c-s4', path: [{ x: -541.6, z: 177.4 }, { x: -597.3, z: 163.4 }, { x: -651, z: 200.6 }, { x: -704.2, z: 194.2 }] },
      { id: 'c-p5', kind: 'portage', from: 'c-head', to: 'c-s5', path: [{ x: -79.5, z: -1007.2 }, { x: -20.6, z: -994.8 }, { x: 34.2, z: -1035.9 }, { x: 90.3, z: -1031.5 }] },
      // The longer ridge crossing between side lakes, separate from both short carries to the main chain.
      { id: 'c-p6', kind: 'portage', from: 'c-s2', to: 'c-s3', path: [
        { x: 712, z: 326 }, { x: 728, z: 263 }, { x: 781, z: 205 }, { x: 792, z: 130 },
        { x: 825, z: 65 }, { x: 792, z: -6 }, { x: 783, z: -83 },
      ] },
    ],
    places: [
      { id: 'c-01', waterId: 'c-foot', x: -272.3, z: 1318.3, room: 16, landing: { x: -277.8, z: 1290.8 } },
      { id: 'c-02', waterId: 'c-foot', x: -571.5, z: 1262.6, room: 14, landing: { x: -546.6, z: 1270 } },
      { id: 'c-03', waterId: 'c-braid-south', islandId: 'c-i1', x: 66, z: 715, room: 16, landing: { x: 38, z: 715 } },
      { id: 'c-04', waterId: 'c-braid-south', x: 211.95, z: 256.91, room: 16, landing: { x: 211.95, z: 340 } },
      { id: 'c-05', waterId: 'c-braid-south', x: 6.6, z: 609.3, room: 16, landing: { x: 34, z: 614.8 } },
      { id: 'c-06', waterId: 'c-braid-south', x: 206.5, z: 1188.2, room: 16, landing: { x: 198.4, z: 1161.4 } },
      { id: 'c-07', waterId: 'c-waist', x: -558.6, z: 142.6, room: 16, landing: { x: -532.6, z: 153 } },
      { id: 'c-08', waterId: 'c-waist', islandId: 'c-i4', x: -436, z: 220, room: 8, landing: { x: -436, z: 261.5 } },
      { id: 'c-09', waterId: 'c-waist', x: -231.4, z: 458.8, room: 14, landing: { x: -238.8, z: 433.9 } },
      { id: 'c-10', waterId: 'c-braid-north', islandId: 'c-i2', x: 220, z: -330, room: 16, landing: { x: 190, z: -330 } },
      { id: 'c-11', waterId: 'c-braid-north', x: 561.7, z: -511.7, room: 16, landing: { x: 534.2, z: -517.2 } },
      { id: 'c-12', waterId: 'c-braid-north', x: -89.2, z: -299, room: 16, landing: { x: -63, z: -317.4 } },
      { id: 'c-13', waterId: 'c-braid-north', x: 314.4, z: -17.9, room: 16, landing: { x: 308.9, z: -45.4 } },
      { id: 'c-14', waterId: 'c-braid-north', islandId: 'c-i7', x: 24, z: -380, room: 7, landing: { x: 24, z: -434 } },
      { id: 'c-15', waterId: 'c-head', x: -514.2, z: -1194.2, room: 16, landing: { x: -491.6, z: -1171.6 } },
      { id: 'c-16', waterId: 'c-head', islandId: 'c-i5', x: -400, z: -1122, room: 8, landing: { x: -368.5, z: -1122 } },
      { id: 'c-17', waterId: 'c-head', x: -642.8, z: -1027.4, room: 14, landing: { x: -617.3, z: -1032.5 } },
      { id: 'c-18', waterId: 'c-head', x: -108.3, z: -1043.4, room: 14, landing: { x: -119.9, z: -1020.1 } },
      { id: 'c-19', waterId: 'c-s1', x: -553.8, z: 607.5, room: 14, landing: { x: -542.1, z: 584.3 } },
      { id: 'c-20', waterId: 'c-s2', x: 927.3, z: 627.3, room: 14, landing: { x: 900.5, z: 600.5 } },
      { id: 'c-21', waterId: 'c-s3', x: 926, z: -355.2, room: 14, landing: { x: 896.6, z: -349.3 } },
      { id: 'c-22', waterId: 'c-s4', x: -872.1, z: 172.1, room: 14, landing: { x: -853.7, z: 153.7 } },
      { id: 'c-23', waterId: 'c-s5', x: 239.9, z: -1299.5, room: 14, landing: { x: 233.2, z: -1266.2 } },
      { id: 'c-24', waterId: 'c-braid-south', islandId: 'c-i8', x: 501, z: 665, room: 8, landing: { x: 538, z: 665 } },
    ],
    spawn: { waterId: 'c-foot', x: -499.8, z: 1389, landing: { x: -496.7, z: 1373.3 } },
    goal: { waterId: 'c-head', x: -300, z: -1336.5, landing: { x: -300, z: -1320.5 } },
  },
};
